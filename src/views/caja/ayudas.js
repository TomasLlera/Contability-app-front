import { hoyAR, sumarDias, fmtFechaCorta as fmtFechaCortaAR } from '../../utils/fecha';

// "Hoy" en Argentina: con UTC, entre las 21 y las 24 la Caja abría en el día siguiente.
export const todayStr = () => hoyAR();
export const addDays = sumarDias;

export const formatFecha = dateStr => {
  const d = new Date(dateStr + 'T00:00:00');
  const s = d.toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long' });
  return s.charAt(0).toUpperCase() + s.slice(1);
};

// Versión compacta para pantallas angostas: "Mié 13 jul" en vez de "Miércoles, 13 de julio".
export const formatFechaMobile = dateStr => {
  const d = new Date(dateStr + 'T00:00:00');
  const s = d.toLocaleDateString('es-AR', { weekday: 'short', day: 'numeric', month: 'short' });
  return s.charAt(0).toUpperCase() + s.slice(1);
};

export const formatFechaCorta = fmtFechaCortaAR;

// El sync de remitos guarda el concepto con el prefijo "Remito — " (db.js). Con el
// badge de comprobante a la vista el prefijo es redundante, y además mandaría al
// remito a la "R" al ordenar, separándolo de la factura del mismo proveedor. Se
// quita para mostrar y para ordenar; el dato en la base queda intacto.
//
// Lo mismo con las cargas de Sumatoria ("Retiro Antonela — Retiro efectivo"): la fila
// muestra el subrubro y el concepto va en su badge.
export const conceptoLimpio = m => {
  const c = m.concepto || '';
  if (m.documento === 'remito') return c.replace(/^Remito\s+—\s+/, '');
  const sufijo = m.origen === 'sumatoria' && m.sumatoria?.concepto_nombre ? ` — ${m.sumatoria.concepto_nombre}` : null;
  return sufijo && c.endsWith(sufijo) ? c.slice(0, -sufijo.length) : c;
};
