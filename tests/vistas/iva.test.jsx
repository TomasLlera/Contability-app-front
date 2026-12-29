import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Toaster } from 'react-hot-toast';
import { describe, expect, it } from 'vitest';
import ConfirmHost from '../../src/components/ConfirmHost';
import IvaView from '../../src/views/IvaView';
import { pedidosA, ruta, servidor } from '../servidor';

const COMPRAS = [
  {
    id: 1,
    mes: '2026-10',
    fecha: '2026-10-02',
    tipo: 'Factura A',
    documento: 'A-1',
    nro_doc: '1',
    razon_social: 'Mayorista Uno',
    neto_gravado: 1000,
    total_iva: 210,
    imp_total: 1210,
    lote: 'l1',
  },
  {
    id: 2,
    mes: '2026-10',
    fecha: '2026-10-03',
    tipo: 'Nota de Crédito A',
    documento: 'NC-1',
    nro_doc: '2',
    razon_social: 'Mayorista Dos',
    neto_gravado: 100,
    total_iva: 21,
    imp_total: 121,
    lote: 'l1',
  },
];
const RESUMEN = {
  tipos: [
    { tipo: 'Factura A', es_nc: false },
    { tipo: 'Nota de Crédito A', es_nc: true },
  ],
  meses: [
    {
      mes: '2026-10',
      ventas: 500,
      creditos_fiscales: 30,
      diferencia_ajustada: null,
      compras: {
        percepcion_iva: 11,
        ingresos_brutos: 999,
        por_tipo: { 'Factura A': { imp_total: 1210, total_iva: 210, items: 1 }, 'Nota de Crédito A': { imp_total: 121, total_iva: 21, items: 1, es_nc: true } },
      },
    },
  ],
  totales: { ventas: 500, creditos_fiscales: 30 },
};

const abrir = async ({ role = 'admin', initialTab, resumen = RESUMEN } = {}) => {
  servidor.use(
    ruta('get', '/iva/compras', COMPRAS),
    ruta('get', '/iva/compras/lotes', [{ lote: 'l1', archivo: 'compras.xlsx', filas: 2, fecha: '2026-10-04T12:00:00Z' }]),
    ruta('get', '/iva/ventas', [{ id: 5, mes: '2026-10', fecha: '2026-10-01', total: 500, concepto: 'Ventas' }]),
    ruta('get', '/iva/creditos', [{ id: 7, mes: '2026-10', fecha: '2026-10-01', monto: 30, concepto: 'Retención' }]),
    ruta('get', '/iva/resumen', resumen)
  );
  render(
    <>
      <Toaster />
      <ConfirmHost />
      <IvaView role={role} initialTab={initialTab} />
    </>
  );
  await screen.findByRole('heading', { name: 'Diferencia mensual IVA' });
  return userEvent.setup();
};
const filaDelMes = () => within(screen.getAllByRole('table')[0]).getByRole('row', { name: /Octubre 2026/ });
const campo = etiqueta => screen.getByText(etiqueta).parentElement.querySelector('input');

describe('diferencia mensual', () => {
  it('es ventas − IVA de compras − percepción − créditos; Ingresos Brutos no opera', async () => {
    await abrir();
    // 500 − (210 − 21) − 11 − 30 = 270
    expect(filaDelMes()).toHaveTextContent('$ 270,00');
  });

  it('filtrar por tipo recalcula solo con esos comprobantes', async () => {
    const user = await abrir();
    await user.click(screen.getByTitle('1 comprobante'));
    // 500 − 210 − 11 − 30 = 249
    expect(filaDelMes()).toHaveTextContent('$ 249,00');
  });

  it('un ajuste manual reemplaza al calculado', async () => {
    const mes = { ...RESUMEN.meses[0], diferencia_ajustada: 12345 };
    await abrir({ resumen: { ...RESUMEN, meses: [mes] } });
    expect(filaDelMes()).toHaveTextContent('$ 12.345,00');
  });

  it('sin meses cargados explica qué falta', async () => {
    await abrir({ resumen: { meses: [], tipos: [], totales: {} } });
    expect(screen.getByText('Cargá compras, ventas o créditos fiscales para ver el saldo mensual.')).toBeInTheDocument();
  });
});

describe('compras', () => {
  const tabla = () => screen.getAllByRole('table').at(-1);

  it('lista los comprobantes del mes y busca por razón social', async () => {
    const user = await abrir();
    expect(within(tabla()).getAllByRole('row')).toHaveLength(3);
    await user.type(screen.getByPlaceholderText(/Buscar monto/), 'dos');
    await waitFor(() => expect(within(tabla()).getAllByRole('row')).toHaveLength(2));
    expect(within(tabla()).getByText('Mayorista Dos')).toBeInTheDocument();
  });

  it('borrar un comprobante recalcula el resumen', async () => {
    servidor.use(ruta('delete', '/iva/compras/:id', {}));
    const user = await abrir();
    await user.click(within(tabla()).getAllByRole('button', { name: 'Eliminar comprobante' })[0]);
    await waitFor(() => expect(within(tabla()).getAllByRole('row')).toHaveLength(2));
    await waitFor(() => expect(pedidosA('GET', '/iva/resumen')).toHaveLength(2));
  });

  it('solo lectura no ofrece borrar ni ajustar', async () => {
    await abrir({ role: 'viewer' });
    expect(screen.queryByRole('button', { name: /Eliminar|Ajustar/ })).not.toBeInTheDocument();
  });
});

describe('ventas y créditos fiscales', () => {
  it('registra una venta y limpia el formulario', async () => {
    servidor.use(ruta('post', '/iva/ventas', ({ body }) => ({ id: 6, mes: '2026-10', ...body, total: Number(body.total) })));
    const user = await abrir({ initialTab: 'ventas' });
    await user.type(campo('Monto de ventas'), '750');
    await user.type(campo('Concepto (opcional)'), 'Mostrador');
    await user.click(screen.getByRole('button', { name: 'Agregar' }));
    expect(await screen.findByText('Venta registrada')).toBeInTheDocument();
    expect(pedidosA('POST', '/iva/ventas')[0].body).toEqual({ fecha: '2026-10-14', total: '750', concepto: 'Mostrador' });
    expect(campo('Monto de ventas')).toHaveValue(null);
  });

  it('una venta sin monto no se manda', async () => {
    const user = await abrir({ initialTab: 'ventas' });
    await user.click(screen.getByRole('button', { name: 'Agregar' }));
    expect(await screen.findByText('Ingresá un monto válido')).toBeInTheDocument();
    expect(pedidosA('POST', '/iva/ventas')).toHaveLength(0);
  });

  it('carga un crédito fiscal', async () => {
    servidor.use(ruta('post', '/iva/creditos', ({ body }) => ({ id: 8, mes: '2026-10', ...body, monto: Number(body.monto) })));
    const user = await abrir();
    await user.click(screen.getByRole('button', { name: 'Créditos fiscales' }));
    await user.type(screen.getByPlaceholderText('0'), '40');
    await user.click(screen.getByRole('button', { name: 'Agregar' }));
    expect(await screen.findByText('Crédito fiscal registrado')).toBeInTheDocument();
    expect(pedidosA('POST', '/iva/creditos')[0].body).toMatchObject({ fecha: '2026-10-14', monto: '40' });
  });
});
