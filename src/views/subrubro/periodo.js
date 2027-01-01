import { fmtFecha } from '../../utils/fecha';

// Rango de fechas mostrado
// Al entrar se muestran los últimos 30 días, no el histórico completo: un
// subrubro con años de facturas tardaba en cargar y enterraba lo reciente.
export const DIAS_RANGO_DEFAULT = 30;

const isoLocal = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

function hace(dias) {
  const d = new Date();
  d.setDate(d.getDate() - (dias - 1)); // "últimos 30 días" incluye hoy
  return isoLocal(d);
}

// Params del GET según el rango activo. El rango '30d' NO fija `hasta`: los pagos
// programados desde la Caja se fechan en el vencimiento, que puede ser futuro, y
// cortar en hoy los escondería.
export function paramsDeRango(rango, mesKey, custom) {
  if (rango === 'mes') {
    const [anio, mes] = mesKey.split('-');
    return { anio, mes };
  }
  if (rango === 'custom') return { desde: custom.desde || undefined, hasta: custom.hasta || undefined };
  if (rango === '30d') return { desde: hace(DIAS_RANGO_DEFAULT) };
  return {}; // 'todo'
}

export function vencimientoLabel(fechaVenc) {
  if (!fechaVenc) return null;
  const hoy = new Date();
  hoy.setHours(0, 0, 0, 0);
  const venc = new Date(fechaVenc + 'T00:00:00');
  const dias = Math.ceil((venc - hoy) / (1000 * 60 * 60 * 24));
  if (dias < 0)
    return {
      label: `Vencida ${Math.abs(dias)}d`,
      vencida: true,
      cls: 'bg-red-100 dark:bg-red-900/40 text-red-700 dark:text-red-400 border-red-200 dark:border-red-800',
    };
  if (dias === 0) return { label: 'Vence hoy', cls: 'bg-red-100 dark:bg-red-900/40 text-red-700 dark:text-red-400 border-red-200 dark:border-red-800' };
  if (dias <= 7)
    return { label: `Vence en ${dias}d`, cls: 'bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-800' };
  return { label: fmtFecha(fechaVenc), cls: 'bg-slate-100 dark:bg-slate-700 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-600' };
}

export function parseMes(key) {
  const [y, m] = key.split('-');
  return `${m}/${y}`;
}

export function mesAnterior(key) {
  const [y, m] = key.split('-').map(Number);
  const d = new Date(y, m - 2);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function mesSiguiente(key) {
  const [y, m] = key.split('-').map(Number);
  const d = new Date(y, m);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function mesActualKey() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}
