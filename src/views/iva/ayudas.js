import { hoyAR } from '../../utils/fecha';
import { fmtMoneda as fmt } from '../../utils/formato';

// Mismo redondeo que el backend: encadenar restas de acumulados deja restos binarios
// (…0000004) que se colarían en el input del ajuste manual.
export const round2 = n => Math.round((n + Number.EPSILON) * 100) / 100;
const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];

export const labelMes = mes => {
  if (!mes) return '';
  const [y, m] = mes.split('-');
  return `${MESES[Number(m) - 1]} ${y}`;
};

// Una Nota de Crédito resta (no suma). Se detecta por el texto del tipo.
const normTipo = s => (s ?? '').toString().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
export const esNC = tipo => normTipo(tipo).includes('credito');
export const hoy = () => hoyAR();

export const fmtFechaHora = iso => {
  if (!iso) return '';
  const d = new Date(iso);
  return isNaN(d) ? iso : d.toLocaleString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
};

// Etiqueta explícita del signo. El número solo no alcanza: "+$120.000" no dice si
// hay que pagarlo o si sobra, y el signo acá significa lo contrario de lo intuitivo.
export const saldoTexto = valor => {
  if (valor > 0) return 'Saldo a pagar';
  if (valor < 0) return 'Saldo libre disponible';
  return 'Sin saldo';
};

// Detalle del ajuste manual para el tooltip del badge. Si el calculado de hoy no es
// el mismo que había cuando se ajustó, se dicen los dos: esa deriva es justo el dato
// que hace falta para decidir si conviene restaurar.
export const tituloAjuste = m => {
  const quien = `Ajustado por ${m.ajustada_por || 'un usuario'}`;
  const cuando = m.ajustada_at ? ` el ${fmtFechaHora(m.ajustada_at)}` : '';
  const derivo = m.ajuste_base !== null && Math.abs(m.ajuste_base - m.calculada) > 0.005;
  const base = derivo ? ` (al ajustar era ${fmt(m.ajuste_base)})` : '';
  return `${quien}${cuando}. Calculado actual: ${fmt(m.calculada)}${base}.`;
};

// Un mes puede traer cientos de comprobantes: se listan de a tandas para no
// montar miles de <tr> ni obligar a scrollear el mes entero para llegar al que sigue.
export const FILAS_POR_PAGINA = 50;
