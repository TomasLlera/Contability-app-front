import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import Dashboard from '../../src/views/Dashboard';
import { plano } from '../ayudas';
import { pedidosA, ruta, servidor } from '../servidor';

const LOCALES = [
  { id: 1, nombre: 'Centro' },
  { id: 2, nombre: 'Norte' },
];
const RUBROS = [
  { id: 10, nombre: 'Rubro centro', local_id: 1 },
  { id: 20, nombre: 'Rubro norte', local_id: 2 },
];
const venc = (id, dias_restantes, monto, rubro = RUBROS[0]) => ({ id, dias_restantes, monto, rubro, subrubro: { id: id * 100, nombre: `Proveedor ${id}` } });

const abrir = async (vencimientos, props = {}) => {
  servidor.use(ruta('get', '/movimientos/vencimientos/proximos', vencimientos));
  render(<Dashboard locales={LOCALES} rubros={RUBROS} {...props} />);
  await waitFor(() => expect(pedidosA('GET', '/config')).toHaveLength(1));
  return userEvent.setup();
};
const enPantalla = () => screen.queryAllByText(/^Proveedor \d$/).map(e => e.textContent);

describe('vencimientos en el inicio', () => {
  it('pide 30 días y muestra vencidas y las de los próximos 7, de la más urgente a la menos', async () => {
    await abrir([venc(1, 6, 100), venc(2, -3, 200), venc(3, 0, 300), venc(4, 8, 400)]);
    await waitFor(() => expect(enPantalla()).toEqual(['Proveedor 2', 'Proveedor 3', 'Proveedor 1']));
    expect(pedidosA('GET', '/movimientos/vencimientos/proximos')[0].query).toEqual({ dias: '30' });
    expect(screen.getByText('Vencida hace 3d')).toBeInTheDocument();
    expect(screen.getByText('Vence hoy')).toBeInTheDocument();
  });

  // Venció ayer, vence hoy, mañana, en 7 días y en 8.
  const CINCO = [venc(1, -1, 100), venc(2, 0, 20), venc(3, 1, 3), venc(4, 7, 4000), venc(5, 8, 50000)];
  const tarjeta = nombre => plano(screen.getByText(nombre).parentElement.textContent);

  it('solo cuenta como vencida la que venció antes de hoy; la de hoy va en "Vencen en 7 días"', async () => {
    await abrir(CINCO);
    await waitFor(() => expect(enPantalla()).toEqual(['Proveedor 1', 'Proveedor 2', 'Proveedor 3', 'Proveedor 4']));
    expect(tarjeta('Facturas vencidas')).toBe('1Facturas vencidas$ 100,00 pendiente');
    expect(tarjeta('Vencen en 7 días')).toBe('3Vencen en 7 días$ 4.023,00');
    expect(screen.getByRole('button', { name: '1 factura vencida' })).toBeInTheDocument();
    // Las dos tarjetas suman lo mismo que la lista de 7 días.
    expect(plano(screen.getByText('a pagar en 7 días').parentElement.textContent)).toContain('$ 4.123,00');
  });

  it('en la lista, el rojo queda solo para las vencidas', async () => {
    await abrir(CINCO);
    const fila = async nombre => (await screen.findByText(nombre)).closest('[class*="border-"]').className;
    expect(await fila('Proveedor 1')).toContain('bg-red-50');
    expect(await fila('Proveedor 2')).not.toContain('bg-red-50');
    expect(await fila('Proveedor 2')).toBe(await fila('Proveedor 3'));
  });

  it('si solo hay una que vence hoy, no avisa que hay vencidas', async () => {
    await abrir([venc(1, 0, 300)]);
    expect(await screen.findByText('Vence hoy')).toBeInTheDocument();
    expect(tarjeta('Sin vencidas')).toContain('Todo al día');
    expect(tarjeta('Vencen en 7 días')).toBe('1Vencen en 7 días$ 300,00');
    expect(screen.queryByText(/factura.* vencida/)).not.toBeInTheDocument();
  });

  it('ampliar el rango trae las más lejanas', async () => {
    const user = await abrir([venc(1, 6, 100), venc(4, 12, 400)]);
    await waitFor(() => expect(enPantalla()).toEqual(['Proveedor 1']));
    await user.click(screen.getByRole('button', { name: '14d' }));
    expect(enPantalla()).toEqual(['Proveedor 1', 'Proveedor 4']);
  });

  it('el filtro por local guardado se aplica al entrar', async () => {
    localStorage.setItem('dash_venc_locales', '[2]');
    await abrir([venc(1, 1, 100), venc(2, 2, 200, RUBROS[1])]);
    await waitFor(() => expect(enPantalla()).toEqual(['Proveedor 2']));
  });

  it('tocar un vencimiento abre su subrubro', async () => {
    const onNavigate = vi.fn();
    const user = await abrir([venc(1, 1, 100)], { onNavigate });
    await user.click(await screen.findByText('Proveedor 1'));
    expect(onNavigate).toHaveBeenCalledWith(RUBROS[0], { id: 100, nombre: 'Proveedor 1' });
  });

  it('sin vencimientos lo dice', async () => {
    await abrir([]);
    expect(await screen.findByText('Sin vencimientos en 30 días')).toBeInTheDocument();
    expect(screen.getByText('Todo al día')).toBeInTheDocument();
  });
});
