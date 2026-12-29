import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import Dashboard from '../../src/views/Dashboard';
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

  it('las que vencen hoy cuentan como vencidas en el resumen', async () => {
    await abrir([venc(2, -3, 200), venc(3, 0, 300), venc(1, 6, 100)]);
    expect(await screen.findByText('Facturas vencidas')).toBeInTheDocument();
    expect(screen.getByText('$ 500,00 pendiente')).toBeInTheDocument();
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
