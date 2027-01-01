import { screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { pedidosA, ruta, servidor } from '../servidor';
import { abrirCaja, HOY } from './caja.ayudas';

// Aparte de caja.test.jsx: la lista de bancos queda en memoria mientras dura el archivo.
it('con un solo banco, el saldo en cuenta en 0 se guarda', async () => {
  servidor.use(
    ruta('get', '/bancos', [{ id: 1, nombre: 'Banco Uno', activo: true, es_predeterminado: true }]),
    ruta('put', '/caja/saldos-cuenta', { ok: true })
  );
  const { user } = await abrirCaja();
  await user.click(screen.getByRole('button', { name: 'Ingresar' }));
  await user.type(screen.getByPlaceholderText('Saldo actual en cuenta'), '0{Enter}');
  expect(await screen.findByText('Saldo cargado con éxito ✓')).toBeInTheDocument();
  expect(pedidosA('PUT', '/caja/saldos-cuenta')[0].body).toEqual({ fecha: HOY, saldos: [{ banco_id: 1, monto: 0 }] });
});
