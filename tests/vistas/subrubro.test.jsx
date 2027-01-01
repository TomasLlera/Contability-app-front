import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Toaster } from 'react-hot-toast';
import { describe, expect, it } from 'vitest';
import SubrubroView from '../../src/views/SubrubroView';
import { fallo, pedidosA, ruta, servidor } from '../servidor';

const RUBRO = { id: 10, nombre: 'Proveedores' };
const SUBRUBRO = { id: 100, rubro_id: 10, nombre: 'Distribuidora Ejemplo' };
const factura = datos => ({ tipo: 'factura', documento: 'factura', pago: 0, fecha: '2026-10-01', ...datos });

const MOVS = [
  factura({ id: 1, monto: 1000, saldo: 600, fecha_vencimiento: '2026-10-17' }),
  factura({ id: 2, monto: 500, saldo: 500, fecha: '2026-10-05', fecha_vencimiento: '2026-10-10' }),
  factura({ id: 3, monto: 200, saldo: 0, pagado: true, fecha: '2026-10-06', fecha_vencimiento: '2026-10-08' }),
  { id: 4, tipo: 'pago', monto: 0, pago: 600, fecha: '2026-10-07', metodo_pago: 'efectivo' },
];

const abrir = async ({ movimientos = MOVS, subrubro = {}, role = 'admin', ...datos } = {}) => {
  servidor.use(ruta('get', '/movimientos/:id', { movimientos, monto_base: 0, saldo_total: 1100, saldo_anterior: 0, ...datos }));
  render(
    <>
      <Toaster />
      <SubrubroView rubro={RUBRO} subrubro={{ ...SUBRUBRO, ...subrubro }} role={role} onBack={() => {}} />
    </>
  );
  await screen.findByRole('heading', { name: SUBRUBRO.nombre });
  return userEvent.setup();
};
const tarjeta = titulo => screen.getByText(titulo).parentElement;
const nuevo = async user => {
  await user.click(screen.getByRole('button', { name: '+ Movimiento' }));
  return screen.findByRole('dialog');
};

describe('detalle de un subrubro', () => {
  it('resume facturado, pagado y el vencimiento más próximo por su saldo', async () => {
    await abrir();
    expect(tarjeta('Total facturado')).toHaveTextContent('$ 1.700,00');
    expect(tarjeta('Total pagado')).toHaveTextContent('$ 600,00');
    await waitFor(() => expect(tarjeta('Saldo vencido')).toHaveTextContent('$ 500,00Vencida 4d'));
    expect(tarjeta('Saldo pendiente')).toHaveTextContent('$ 1.100,00');
  });

  it.each([
    ['factura', 'vencida', '2026-10-13', 'Saldo vencido', 'Vencida 1d', 'text-red-600'],
    ['factura', 'que vence hoy', '2026-10-14', 'Saldo a vencer', 'Vence hoy', 'text-amber-700'],
    ['factura', 'que vence después', '2026-10-15', 'Saldo a vencer', 'Vence en 1d', 'text-amber-700'],
    ['deuda', 'vencida', '2026-10-13', 'Deuda vencida', 'Vencida 1d', 'text-red-600'],
    ['deuda', 'que vence hoy', '2026-10-14', 'Deuda a vencer', 'Vence hoy', 'text-amber-700'],
    ['deuda', 'que vence después', '2026-10-15', 'Deuda a vencer', 'Vence en 1d', 'text-amber-700'],
  ])('%s %s: el título y el color lo dicen', async (tipo_subrubro, _caso, fecha_vencimiento, titulo, detalle, color) => {
    await abrir({ subrubro: { tipo_subrubro }, movimientos: [factura({ id: 1, monto: 900, saldo: 700, fecha_vencimiento })] });
    await waitFor(() => expect(tarjeta(titulo)).toHaveTextContent(`$ 700,00${detalle}`));
    expect(within(tarjeta(titulo)).getByText('$ 700,00')).toHaveClass(color);
  });

  it('en la tabla, el total se acumula y una factura saldada no muestra vencimiento', async () => {
    await abrir();
    const filas = within(screen.getByRole('table')).getAllByRole('row').slice(1);
    expect(filas).toHaveLength(4);
    expect(filas[0]).toHaveTextContent('Vence en 3d');
    expect(filas[1]).toHaveTextContent('Vencida 4d');
    expect(filas[2]).not.toHaveTextContent(/Venc/);
    expect(filas[3]).toHaveTextContent('$ 1.100,00');
  });

  it('entra con los últimos 30 días y "Todo" pide el historial completo', async () => {
    const user = await abrir();
    const consultas = () => pedidosA('GET', '/movimientos/100').map(p => p.query);
    expect(consultas()).toEqual(expect.arrayContaining([{ desde: '2026-09-15' }, {}]));
    const antes = consultas().length;
    await user.click(screen.getByRole('button', { name: 'Todo' }));
    await waitFor(() => expect(consultas()).toHaveLength(antes + 1));
    expect(consultas().at(-1)).toEqual({});
  });

  it('el filtro de pendientes deja solo facturas con saldo', async () => {
    const user = await abrir();
    await user.click(screen.getByRole('button', { name: 'Pendientes' }));
    expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(3);
  });

  it('un usuario de solo lectura no ve acciones', async () => {
    await abrir({ role: 'viewer' });
    expect(screen.queryByRole('button', { name: '+ Movimiento' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Vaciar|Borrar|Editar/ })).not.toBeInTheDocument();
  });
});

describe('cargar movimientos en un subrubro', () => {
  it('una factura viaja con vencimiento, documento y clave para no duplicarse', async () => {
    servidor.use(ruta('post', '/movimientos/:id', { id: 9 }));
    const user = await abrir();
    const form = await nuevo(user);
    await user.type(within(form).getByLabelText('Monto'), '1234.5');
    await user.type(within(form).getByLabelText(/^Vencimiento/), '2026-11-01');
    await user.click(within(form).getByRole('button', { name: 'Guardar' }));
    expect(await screen.findByText('Movimiento guardado')).toBeInTheDocument();
    expect(pedidosA('POST', '/movimientos/100')[0].body).toMatchObject({
      tipo: 'factura',
      monto: 1234.5,
      pago: 0,
      fecha: '2026-10-14',
      fecha_vencimiento: '2026-11-01',
      documento: 'factura',
      idempotency_key: expect.any(String),
    });
  });

  it('un pago vinculado toma el saldo de la factura y va por su propia ruta', async () => {
    servidor.use(ruta('post', '/movimientos/:id/pago-vinculado', { id: 9 }));
    const user = await abrir();
    const form = await nuevo(user);
    await user.click(within(form).getByRole('radio', { name: 'Pago' }));
    await user.click(within(form).getAllByRole('checkbox')[0]);
    expect(within(form).getByLabelText('Monto del pago')).toHaveValue(600);
    await user.click(within(form).getByRole('radio', { name: 'Efectivo' }));
    await user.click(within(form).getByRole('button', { name: 'Guardar' }));
    await waitFor(() =>
      expect(pedidosA('POST', '/movimientos/100/pago-vinculado')[0].body).toMatchObject({
        tipo: 'pago',
        monto_pago: 600,
        facturas_vinculadas_ids: [1],
        metodo_pago: 'efectivo',
      })
    );
  });

  it('una nota de crédito no puede aplicarse a dos facturas', async () => {
    const user = await abrir();
    const form = await nuevo(user);
    await user.click(within(form).getByRole('radio', { name: /Nota de Crédito/ }));
    for (const casilla of within(form).getAllByRole('checkbox')) await user.click(casilla);
    expect(within(form).getByRole('alert')).toHaveTextContent('solo puede aplicarse a una boleta');
    await user.click(within(form).getByRole('button', { name: 'Guardar' }));
    expect(pedidosA('POST', '/movimientos/100/pago-vinculado')).toHaveLength(0);
  });

  it('si falla el guardado, el formulario queda abierto con el motivo', async () => {
    servidor.use(ruta('post', '/movimientos/:id', fallo(400, 'Fecha inválida')));
    const user = await abrir();
    const form = await nuevo(user);
    await user.type(within(form).getByLabelText('Monto'), '10');
    await user.click(within(form).getByRole('button', { name: 'Guardar' }));
    expect(await screen.findByText('Fecha inválida')).toBeInTheDocument();
    expect(within(form).getByRole('button', { name: 'Guardar' })).toBeEnabled();
  });

  it('borrar dice qué se borra y espera la confirmación', async () => {
    servidor.use(ruta('delete', '/movimientos/:id', {}));
    const user = await abrir({ movimientos: [MOVS[1]] });
    await user.click(within(screen.getByRole('table')).getByRole('button', { name: 'Borrar' }));
    const aviso = await screen.findByRole('alertdialog');
    expect(aviso).toHaveTextContent('¿Borrar la factura del 05/10/2026 por $ 500,00?');
    expect(pedidosA('DELETE', '/movimientos/2')).toHaveLength(0);
    await user.click(within(aviso).getByRole('button', { name: 'Eliminar' }));
    await waitFor(() => expect(pedidosA('DELETE', '/movimientos/2')).toHaveLength(1));
  });
});

describe('subrubro de deudas', () => {
  it('habla de deudas y abonos', async () => {
    await abrir({ subrubro: { tipo_subrubro: 'deuda' } });
    expect(screen.getByText('Deuda a cobrar')).toBeInTheDocument();
    expect(tarjeta('Total adeudado')).toHaveTextContent('$ 1.700,00');
    expect(tarjeta('Total abonado')).toHaveTextContent('$ 600,00');
  });
});
