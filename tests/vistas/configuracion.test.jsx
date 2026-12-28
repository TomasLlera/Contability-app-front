import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Toaster } from 'react-hot-toast';
import { describe, expect, it } from 'vitest';
import ConfirmHost from '../../src/components/ConfirmHost';
import SettingsView from '../../src/views/SettingsView';
import { iniciarSesion } from '../ayudas';
import { pedidosA, ruta, servidor } from '../servidor';

const USUARIOS = [
  { id: 1, usuario: 'jefa', role: 'superadmin', activo: true },
  { id: 2, usuario: 'ayudante', role: 'viewer', activo: true },
];

const abrir = async (seccion, { role = 'superadmin' } = {}) => {
  iniciarSesion({ usuario: 'jefa', role });
  servidor.use(
    ruta('get', '/config', { email_alertas: 'prueba@example.com', alertas_activas: true, dias_anticipacion: 5, dashboard_tablas: [10] }),
    ruta('get', '/users', USUARIOS),
    ruta('get', '/audit', { items: [], total: 0 })
  );
  render(
    <>
      <Toaster />
      <ConfirmHost />
      <SettingsView />
    </>
  );
  const user = userEvent.setup();
  if (seccion) await user.click(screen.getByRole('button', { name: seccion }));
  return user;
};

describe('alertas', () => {
  it('muestra lo guardado y lo actualiza', async () => {
    servidor.use(ruta('put', '/config', {}));
    const user = await abrir();
    expect(await screen.findByDisplayValue('prueba@example.com')).toBeInTheDocument();
    await user.selectOptions(screen.getByRole('combobox'), '10');
    await user.click(screen.getByRole('button', { name: 'Guardar' }));
    expect(await screen.findByText('Configuración guardada')).toBeInTheDocument();
    expect(pedidosA('PUT', '/config')[0].body).toEqual({ email_alertas: 'prueba@example.com', alertas_activas: true, dias_anticipacion: 10 });
  });
});

describe('dashboard', () => {
  it('guarda los rubros elegidos', async () => {
    servidor.use(
      ruta('put', '/config', {}),
      ruta('get', '/rubros', [
        { id: 10, nombre: 'Uno' },
        { id: 20, nombre: 'Dos' },
      ])
    );
    const user = await abrir('Dashboard');
    expect(await screen.findByLabelText('Uno')).toBeChecked();
    await user.click(screen.getByLabelText('Dos'));
    await user.click(screen.getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(pedidosA('PUT', '/config')[0].body).toEqual({ dashboard_tablas: [10, 20] }));
  });
});

describe('usuarios', () => {
  it('crea un usuario', async () => {
    servidor.use(ruta('post', '/users', {}));
    const user = await abrir('Usuarios');
    await user.type(await screen.findByLabelText('Usuario'), 'nuevo');
    await user.type(screen.getByPlaceholderText(/^Contraseña \(/), 'inventada');
    await user.click(screen.getByRole('button', { name: 'Crear' }));
    expect(await screen.findByText('Usuario creado')).toBeInTheDocument();
    expect(pedidosA('POST', '/users')[0].body).toEqual({ usuario: 'nuevo', password: 'inventada', role: 'viewer' });
  });

  it('cambiar un rol pide confirmación', async () => {
    servidor.use(ruta('put', '/users/:id', {}));
    const user = await abrir('Usuarios');
    await user.selectOptions(await screen.findByLabelText('Rol de ayudante'), 'admin');
    const aviso = await screen.findByRole('alertdialog');
    expect(aviso).toHaveTextContent('¿Cambiar el rol de "ayudante" de Solo lectura a Administrador?');
    await user.click(within(aviso).getByRole('button', { name: 'Cancelar' }));
    expect(pedidosA('PUT', '/users/2')).toHaveLength(0);
    await user.selectOptions(screen.getByLabelText('Rol de ayudante'), 'admin');
    await user.click(await screen.findByRole('button', { name: 'Cambiar rol' }));
    await waitFor(() => expect(pedidosA('PUT', '/users/2')[0].body).toEqual({ role: 'admin' }));
  });

  it('un admin ve la lista, pero no puede crear ni editar', async () => {
    await abrir('Usuarios', { role: 'admin' });
    expect(await screen.findByText('ayudante')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Crear' })).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Rol de ayudante')).not.toBeInTheDocument();
  });

  it('cambiar la propia contraseña exige repetirla y guarda el token nuevo', async () => {
    servidor.use(ruta('put', '/users/me/password', { token: 'token-nuevo' }));
    const user = await abrir('Usuarios');
    await user.type(await screen.findByLabelText('Contraseña actual'), 'anterior');
    // Cada fila de la lista tiene además un ícono con el mismo nombre.
    const enviar = within(screen.getByLabelText('Contraseña actual').closest('form')).getByRole('button', { name: 'Cambiar contraseña' });
    await user.type(screen.getByLabelText('Contraseña nueva'), 'inventada');
    await user.type(screen.getByLabelText('Repetir la contraseña nueva'), 'otra');
    await user.click(enviar);
    expect(await screen.findByText('Las contraseñas nuevas no coinciden')).toBeInTheDocument();
    await user.clear(screen.getByLabelText('Repetir la contraseña nueva'));
    await user.type(screen.getByLabelText('Repetir la contraseña nueva'), 'inventada');
    await user.click(enviar);
    await waitFor(() => expect(localStorage.getItem('token')).toBe('token-nuevo'));
    expect(pedidosA('PUT', '/users/me/password')).toHaveLength(1);
  });
});

describe('auditoría', () => {
  it('"Ver historial" de una inconsistencia filtra por ese registro', async () => {
    servidor.use(
      ruta('get', '/audit/inconsistencias', {
        total_errores: 1,
        total_avisos: 0,
        checks: [
          {
            key: 'k',
            titulo: 'Pagos sin caja',
            descripcion: 'd',
            severidad: 'error',
            cantidad: 1,
            items: [{ concepto: 'Caso inventado', detalle: 'x', caja_id: 33 }],
          },
        ],
      })
    );
    const user = await abrir('Auditoría');
    await user.click(await screen.findByRole('tab', { name: 'Inconsistencias' }));
    const caso = (await screen.findByText('Caso inventado')).closest('li');
    await user.click(within(caso).getByRole('button'));
    expect(await screen.findByText('#33')).toBeInTheDocument();
    await waitFor(() => expect(pedidosA('GET', '/audit').at(-1).query).toMatchObject({ recurso: 'caja', recurso_id: '33' }));
  });
});

describe('backup', () => {
  it('importar exige escribir la palabra de confirmación', async () => {
    servidor.use(ruta('post', '/backup/import', { importado: { rubros: 1, caja: 2 } }));
    const user = await abrir('Backup');
    await user.upload(await screen.findByLabelText(/Elegir archivo/), new File(['{}'], 'copia.json', { type: 'application/json' }));
    await user.click(screen.getByRole('button', { name: 'Importar backup' }));
    const aviso = await screen.findByRole('alertdialog');
    expect(within(aviso).getByRole('button', { name: 'Importar' })).toBeDisabled();
    await user.type(within(aviso).getByRole('textbox'), 'importar');
    await user.click(within(aviso).getByRole('button', { name: 'Importar' }));
    expect(await screen.findByText('Backup importado (2 módulos)')).toBeInTheDocument();
  });

  it('un admin no puede usarlo', async () => {
    await abrir('Backup', { role: 'admin' });
    expect(await screen.findByText(/Solo un Super Administrador puede exportar o importar backups/)).toBeInTheDocument();
  });
});

describe('moneda', () => {
  it('muestra compra y venta, y "Actualizar" fuerza la consulta', async () => {
    servidor.use(ruta('get', '/cotizaciones', { dolar: [{ clave: 'oficial', nombre: 'Oficial', compra: 1000, venta: 1050.5 }] }));
    const user = await abrir('Moneda');
    expect(await screen.findByText('1.050,50')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Actualizar' }));
    await waitFor(() => expect(pedidosA('GET', '/cotizaciones').at(-1).query).toEqual({ refresh: '1' }));
  });
});
