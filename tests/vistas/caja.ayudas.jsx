import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import CajaView from '../../src/views/CajaView';
import ConfirmHost from '../../src/components/ConfirmHost';
import { Toaster } from 'react-hot-toast';
import { ruta, servidor } from '../servidor';

export const HOY = '2026-10-14';
export const RUBRO = { id: 10, nombre: 'Proveedores', local_id: 1 };
export const SUBRUBRO = { id: 100, rubro_id: 10, nombre: 'Distribuidora Ejemplo', aplica_descuento: true };

export const gasto = datos => ({ tipo: 'gasto', fecha: HOY, metodo: 'efectivo', confirmado: true, ...datos });

// Pendiente que vino de una factura del subrubro.
export const pendiente = datos => gasto({ confirmado: false, auto_sync: true, movimiento_id: 900, subrubro_id: SUBRUBRO.id, documento: 'factura', ...datos });

export async function abrirCaja({ movs = [], anterior = null, cuentaAyer = null, proximos = [], bancos, config } = {}) {
  const extra = config ? [ruta('get', '/caja/config', { empleados: [], proveedores: [], rubros_sync: [], ...config })] : [];
  servidor.use(
    ruta('get', '/subrubros/:id', [SUBRUBRO]),
    ruta('get', '/caja/dia', ({ query }) => ({
      movs: query.fecha === HOY ? movs : [],
      saldo_cuenta_ayer: cuentaAyer,
      saldo_anterior: { saldo: anterior },
      proximos,
      bancos,
    })),
    ...extra
  );
  render(
    <>
      <Toaster />
      <ConfirmHost />
      <CajaView rubros={[RUBRO]} />
    </>
  );
  const cierre = screen.getByRole('complementary', { name: 'Cierre del día' });
  // Los pendientes automáticos se habilitan cuando termina la sincronización.
  await screen.findByTitle(/^Refrescar ahora/);
  return { user: userEvent.setup(), cierre };
}

// Los renglones de un cuadro del cierre: { Disponible: '$ 1,00', Gastos: '− $ 1,00', ... }.
export function cuadro(cierre, titulo) {
  const caja = within(cierre).getByRole('heading', { name: titulo }).parentElement.nextElementSibling;
  const filas = [...caja.querySelectorAll('div')].filter(d => d.children.length === 2 && d.firstElementChild.tagName === 'SPAN');
  return Object.fromEntries(filas.map(f => [...f.children].map(c => c.textContent.replace(/\s/g, ' '))));
}
