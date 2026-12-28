import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import App from '../../src/App';
import { iniciarSesion } from '../ayudas';
import { pedidosA, ruta, servidor } from '../servidor';

const LOCAL = { id: 1, nombre: 'Local de prueba', icon: 'store' };
const RUBRO = { id: 10, nombre: 'Proveedores', local_id: 1, icon: 'truck' };
const SUBRUBRO = { id: 100, rubro_id: 10, nombre: 'Distribuidora Ejemplo' };

const abrir = async () => {
  render(<App />);
  const menu = await screen.findByRole('navigation', { name: 'Secciones' });
  await within(menu).findByText(LOCAL.nombre);
  return { user: userEvent.setup(), menu };
};

describe('navegación', () => {
  beforeEach(() => {
    iniciarSesion();
    servidor.use(
      ruta('get', '/locales', [LOCAL]),
      ruta('get', '/rubros', [RUBRO]),
      ruta('get', '/subrubros/:id', [SUBRUBRO]),
      ruta('get', '/dashboard/tendencia/:id', { tendencia: [] }),
      ruta('get', '/dashboard/comparacion/:id', {}),
      ruta('get', '/stock/productos', []),
      ruta('get', '/stock/alertas', []),
    );
  });

  it.each([
    ['Caja del día', 'Registro diario de movimientos'],
    ['Stock', 'Gestión de productos e inventario'],
    ['Inicio', 'Resumen general del sistema'],
  ])('%s muestra su título y su subtítulo', async (seccion, subtitulo) => {
    const { user, menu } = await abrir();
    await user.click(within(menu).getByRole('button', { name: seccion }));
    expect(await screen.findByRole('heading', { level: 1, name: seccion })).toBeInTheDocument();
    expect(screen.getByText(subtitulo)).toBeInTheDocument();
  });

  it('desde el local se llega al rubro y a su lista de subrubros', async () => {
    const { user, menu } = await abrir();
    await user.click(within(menu).getByText(LOCAL.nombre));
    await user.click(await within(menu).findByText(RUBRO.nombre));
    const ubicacion = await screen.findByRole('navigation', { name: 'Ubicación' });
    expect(ubicacion).toHaveTextContent('Local de pruebaProveedores');
    expect(await screen.findByText(SUBRUBRO.nombre)).toBeInTheDocument();
  });

  it('crea un local', async () => {
    servidor.use(ruta('post', '/locales', ({ body }) => ({ id: 2, ...body })));
    const { user, menu } = await abrir();
    await user.click(within(menu).getByRole('button', { name: 'Nuevo local' }));
    await user.type(screen.getByLabelText('Nombre del local'), '  Sucursal  {Enter}');
    expect(await within(menu).findByText('Sucursal')).toBeInTheDocument();
    expect(pedidosA('POST', '/locales')[0].body).toMatchObject({ nombre: 'Sucursal' });
  });

  it('el tema elegido queda guardado', async () => {
    const { user } = await abrir();
    await user.click(screen.getByTitle('Modo oscuro'));
    await waitFor(() => expect(document.documentElement).toHaveClass('dark'));
    expect(localStorage.getItem('theme')).toBe('dark');
  });

  it('cerrar sesión vuelve al login', async () => {
    const { user } = await abrir();
    await user.click(screen.getByRole('button', { name: 'Cerrar sesión' }));
    expect(screen.getByLabelText('Usuario')).toBeInTheDocument();
    expect(localStorage.getItem('token')).toBeNull();
  });
});
