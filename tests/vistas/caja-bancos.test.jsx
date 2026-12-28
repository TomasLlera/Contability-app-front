import { screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { pedidosA, ruta, servidor } from '../servidor';
import { abrirCaja, cuadro, gasto, HOY, pendiente } from './caja.ayudas';

// Aparte de caja.test.jsx: la lista de bancos queda en memoria mientras dura el archivo.
const BANCOS = [
  { id: 1, nombre: 'Banco Uno', activo: true, es_predeterminado: true },
  { id: 2, nombre: 'Banco Dos', activo: true },
];

describe('caja con varios bancos', () => {
  beforeEach(() => servidor.use(ruta('get', '/bancos', BANCOS)));

  it('separa el cierre por banco y los movimientos entre bancos no cambian el total', async () => {
    const { user, cierre } = await abrirCaja({
      movs: [
        { id: 1, tipo: 'saldo_cuenta', monto: 1000, metodo: 'transferencia', banco_id: 1 },
        { id: 2, tipo: 'saldo_cuenta', monto: 500, metodo: 'transferencia', banco_id: 2 },
        gasto({ id: 3, concepto: 'LUZ', monto: 300, metodo: 'transferencia', banco_id: 1 }),
      ],
      bancos: { saldos_ayer: {}, cierre_ayer: {}, movimientos: [{ id: 9, banco_origen_id: 1, banco_destino_id: 2, monto: 100 }] },
    });
    await waitFor(() => expect(cuadro(cierre, 'Transferencia')).toMatchObject({ Disponible: '$ 1.500,00', Resta: '$ 1.200,00' }));
    await user.click(within(cierre).getByRole('button', { name: /Transferencia por banco/ }));
    const restas = within(cierre)
      .getAllByText('Resta')
      .map(e => e.nextElementSibling.textContent.replace(/\s/g, ' '));
    expect(restas).toEqual(expect.arrayContaining(['$ 600,00', '$ 600,00', '$ 1.200,00']));
  });

  it('un gasto por transferencia manda el banco predeterminado', async () => {
    servidor.use(ruta('post', '/caja', { id: 1 }));
    const { user } = await abrirCaja({ movs: [pendiente({ id: 4, concepto: 'Uno', monto: 10 })] });
    await screen.findByText('Uno');
    await user.click(screen.getAllByRole('button', { name: /Agregar/ }).at(-1));
    const form = await screen.findByRole('dialog');
    await user.type(within(form).getByLabelText('Proveedor o concepto'), 'gas');
    await user.type(within(form).getByLabelText('Monto'), '10');
    await user.click(within(form).getByRole('radio', { name: 'Transferencia' }));
    await user.click(within(form).getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(pedidosA('POST', '/caja')[0].body).toMatchObject({ metodo: 'transferencia', banco_id: 1, fecha: HOY }));
  });
});
