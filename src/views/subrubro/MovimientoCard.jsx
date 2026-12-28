import { useState } from 'react';
import { Trash2, CheckCircle2, Banknote, ArrowLeftRight, Edit3, ChevronDown } from 'lucide-react';
import RowActions from '../../components/RowActions';
import { fmtMoneda as fmt } from '../../utils/formato';
import { fmtFecha } from '../../utils/fecha';
import { TipoBadge, SinAplicarBadge, FocoBtn, AplicadoChip } from './insignias';
import DesgloseVinculos from './DesgloseVinculos';

// Movimiento como card (solo mobile)
// La tabla del detalle arranca en 10 columnas y crece con los campos
// personalizados del rubro: 900px o más contra los 351px útiles de un teléfono.
// Debajo de sm cada movimiento se muestra como card con lo que se consulta
// siempre —fecha, tipo, monto/pago y saldo— y el resto detrás de un acordeón.
export default function MovimientoCard({ m, esDeudaSub, camposNumericos, camposTexto, venc, isAdmin, onEdit, onDelete, foco, onFoco }) {
  const [abierto, setAbierto] = useState(false);

  const esFactura = m.tipo === 'factura';
  const esPago = m.tipo === 'pago';
  const esNC = m.tipo === 'nota_credito';
  const esAjuste = m.tipo === 'ajuste';
  const esAutoAjuste = esAjuste && m._ajuste_pago_id;

  // Un movimiento suma (factura/deuda) o resta (pago/abono/NC/ajuste): se muestra
  // el que corresponda, no las dos columnas con un guion en una.
  const suma = (m.monto || 0) > 0;
  const valor = suma ? m.monto : m.pago;
  const signo = suma ? '+' : '−';
  const colorValor = suma
    ? esDeudaSub
      ? 'text-orange-600 dark:text-orange-400'
      : 'text-slate-800 dark:text-slate-100'
    : esNC
      ? 'text-purple-700 dark:text-purple-400'
      : esAjuste
        ? 'text-orange-700 dark:text-orange-400'
        : esDeudaSub
          ? 'text-green-700 dark:text-green-400'
          : 'text-blue-700 dark:text-blue-400';

  const extras = [
    ...camposNumericos.map(c => {
      const val = m.campos_extra?.[c.nombre];
      const n = Number(val);
      if (val === undefined || val === '' || isNaN(n)) return null;
      return {
        label: c.nombre,
        valor: `${c.tipo === 'suma' ? '+' : '−'}${fmt(n)}`,
        tono: c.tipo === 'suma' ? 'text-green-700 dark:text-green-400' : 'text-red-600 dark:text-red-400',
      };
    }),
    ...camposTexto.map(c => {
      const val = m.campos_extra?.[c.nombre];
      return val ? { label: c.nombre, valor: val } : null;
    }),
  ].filter(Boolean);

  const hayDetalle = extras.length > 0 || esFactura;

  const fondoTipo =
    esFactura && m.pagado
      ? 'bg-green-50/50 dark:bg-green-900/10'
      : esPago || esNC
        ? esDeudaSub
          ? 'bg-green-50/40 dark:bg-green-900/10'
          : 'bg-blue-50/30 dark:bg-blue-900/10'
        : esAjuste
          ? 'bg-orange-50/30 dark:bg-orange-900/10'
          : esDeudaSub && esFactura
            ? 'bg-orange-50/30 dark:bg-orange-900/10'
            : '';

  // Modo foco: el movimiento enfocado y sus vinculados quedan destacados, todo
  // lo demás se atenúa. Sin foco activo, el fondo por tipo de siempre.
  const fondo = foco.activo
    ? foco.esFoco
      ? 'bg-indigo-100/70 dark:bg-indigo-900/40 border-l-4 border-indigo-500'
      : foco.vinculado
        ? 'bg-indigo-50 dark:bg-indigo-950/40 border-l-4 border-indigo-300 dark:border-indigo-700'
        : `${fondoTipo} opacity-40`
    : fondoTipo;

  return (
    <div className={`px-3 py-2.5 transition-opacity ${fondo}`}>
      <div className="flex items-start gap-2">
        <FocoBtn mov={m} activo={foco.esFoco} onToggle={onFoco} />
        <button
          type="button"
          onClick={() => hayDetalle && setAbierto(v => !v)}
          aria-expanded={hayDetalle ? abierto : undefined}
          className="flex-1 min-w-0 text-left"
        >
          <div className="flex items-center gap-1.5 flex-wrap">
            <TipoBadge mov={m} deuda={esDeudaSub} />
            {foco.aplicado && <AplicadoChip monto={foco.aplicado.monto} explicito={foco.aplicado.explicito} />}
            <SinAplicarBadge mov={m} />
            {esFactura && (esDeudaSub || m.documento) && (
              <span
                className={`inline-flex items-center text-xs font-medium px-1.5 py-0.5 rounded ${
                  esDeudaSub
                    ? 'bg-orange-100 dark:bg-orange-900/40 text-orange-700 dark:text-orange-400'
                    : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                {esDeudaSub ? 'Deuda' : m.documento === 'remito' ? 'Remito' : 'Factura'}
              </span>
            )}
            {esPago && m.metodo_pago && (
              <span
                className={`inline-flex items-center gap-1 text-xs font-medium px-1.5 py-0.5 rounded ${
                  m.metodo_pago === 'efectivo'
                    ? 'bg-green-100 dark:bg-green-900/40 text-green-700 dark:text-green-400'
                    : 'bg-sky-100 dark:bg-sky-900/40 text-sky-700 dark:text-sky-400'
                }`}
              >
                {m.metodo_pago === 'efectivo' ? (
                  <>
                    <Banknote size={10} /> Efvo
                  </>
                ) : (
                  <>
                    <ArrowLeftRight size={10} /> Transf
                  </>
                )}
              </span>
            )}
          </div>
          <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
            {m.fecha ? <span className="tabular-nums whitespace-nowrap">{fmtFecha(m.fecha)}</span> : <span className="text-amber-500 italic">Sin fecha</span>}
            {venc && <span className={`text-xs px-1.5 py-0.5 rounded-full border font-medium whitespace-nowrap ${venc.cls}`}>{venc.label}</span>}
            {hayDetalle && <ChevronDown size={12} className={`shrink-0 transition-transform ${abierto ? 'rotate-180' : ''}`} />}
          </p>
        </button>

        <div className="shrink-0 text-right">
          <p className={`text-base font-bold tabular-nums whitespace-nowrap ${colorValor}`}>
            {(valor || 0) > 0 ? `${signo === '+' ? '' : signo}${fmt(valor)}` : <span className="text-slate-300 dark:text-slate-600">—</span>}
          </p>
          {esFactura &&
            ((m.saldo ?? m.monto) <= 0.005 ? (
              <p className="inline-flex items-center gap-1 text-xs text-green-700 dark:text-green-400">
                <CheckCircle2 size={11} /> Saldada
              </p>
            ) : (
              <p
                className={`text-xs tabular-nums ${m.saldo != null && m.saldo < m.monto - 0.005 ? 'text-amber-600 dark:text-amber-400' : 'text-slate-500 dark:text-slate-400'}`}
              >
                Saldo {fmt(m.saldo ?? m.monto)}
              </p>
            ))}
        </div>

        {isAdmin && (
          <RowActions
            title={m.concepto || (esFactura ? 'Factura' : 'Movimiento')}
            acciones={[
              !esAutoAjuste && { key: 'editar', label: 'Editar', icon: <Edit3 size={16} />, onClick: () => onEdit(m) },
              { key: 'borrar', label: 'Borrar', icon: <Trash2 size={16} />, tone: 'danger', onClick: () => onDelete(m) },
            ].filter(Boolean)}
          />
        )}
      </div>

      {/* Desglose factura → pagos/NC (o pago → facturas) al activar el 👁. */}
      {foco.esFoco && (
        <div className="mt-2 pt-2 border-t border-indigo-200 dark:border-indigo-800">
          <DesgloseVinculos mov={m} esDeudaSub={esDeudaSub} visibles={foco.visibles} />
        </div>
      )}

      {abierto && hayDetalle && (
        <div className="mt-2 pt-2 border-t border-slate-200/70 dark:border-slate-700/60 space-y-1">
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-xs text-slate-500 dark:text-slate-400">Total</span>
            <span className={`text-sm font-bold tabular-nums ${m._total >= 0 ? 'text-slate-800 dark:text-slate-100' : 'text-red-600'}`}>{fmt(m._total)}</span>
          </div>
          {extras.map(e => (
            <div key={e.label} className="flex items-baseline justify-between gap-3">
              <span className="text-xs text-slate-500 dark:text-slate-400 shrink-0">{e.label}</span>
              <span className={`text-sm text-right wrap-break-word ${e.tono || 'text-slate-700 dark:text-slate-200'}`}>{e.valor}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
