import { useState } from 'react';
import { fmtFecha } from '../../utils/fecha';
import { Plus, Trash2, ChevronDown } from 'lucide-react';
import { fmtMoneda as fmt } from '../../utils/formato';
import { labelMes, hoy } from './ayudas';
import { TH_MUTED } from './estilos';

// Grilla compartida por el encabezado de columnas y por cada fila del listado de
// ventas: es lo que mantiene alineadas las columnas sin repetir un <thead> por mes.
// En mobile la fecha se angosta para que el concepto no quede aplastado.
const GRID_VENTAS = 'grid grid-cols-[4.9rem_1fr_auto_1.25rem] sm:grid-cols-[7rem_1fr_auto_1.75rem] gap-2';

export default function VentasTab({
  isViewer,
  vFecha,
  setVFecha,
  vTotal,
  setVTotal,
  vConcepto,
  setVConcepto,
  onAdd,
  mesesVentas,
  ventasPorMes,
  onDelete,
  totalVentas,
}) {
  // Solo el mes en curso arranca abierto: los anteriores ya se revisaron, y tenerlos
  // desplegados es justamente lo que obligaba a scrollear.
  const [abiertos, setAbiertos] = useState(() => new Set([hoy().slice(0, 7)]));
  const toggleMes = mes =>
    setAbiertos(prev => {
      const next = new Set(prev);
      next.has(mes) ? next.delete(mes) : next.add(mes);
      return next;
    });

  return (
    <div className="space-y-5">
      {!isViewer && (
        <form onSubmit={onAdd} className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-4">
          <div className="grid grid-cols-1 sm:grid-cols-[auto_1fr_1fr_auto] gap-3 items-end">
            <div>
              <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">Fecha</label>
              <input
                type="date"
                value={vFecha}
                onChange={e => setVFecha(e.target.value)}
                className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-600 rounded-lg px-3 py-2 text-sm text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">Monto de ventas</label>
              <input
                type="number"
                inputMode="decimal"
                min="0"
                step="0.01"
                value={vTotal}
                onChange={e => setVTotal(e.target.value)}
                placeholder="0"
                className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-600 rounded-lg px-3 py-2 text-sm text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">Concepto (opcional)</label>
              <input
                type="text"
                value={vConcepto}
                onChange={e => setVConcepto(e.target.value)}
                placeholder="Detalle"
                className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-600 rounded-lg px-3 py-2 text-sm text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
            </div>
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium rounded-lg px-4 py-2 transition-colors"
            >
              <Plus size={15} /> Agregar
            </button>
          </div>
        </form>
      )}

      <p className="text-sm text-slate-500">
        Total ventas IVA: <strong className="text-blue-600 dark:text-blue-400">{fmt(totalVentas)}</strong>
      </p>

      {/* Listado compacto: un solo encabezado de columnas para todos los meses, y cada
          mes como fila divisoria plegable en vez de una card propia. Las columnas se
          alinean con un grid compartido entre el encabezado y las filas. */}
      {mesesVentas.length === 0 ? (
        <p className="text-sm text-slate-500 dark:text-slate-400 text-center py-8">Todavía no hay ventas cargadas.</p>
      ) : (
        <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden">
          <div
            className={`${GRID_VENTAS} sticky top-0 z-10 px-3 py-2 bg-slate-100 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-700 ${TH_MUTED}`}
          >
            <span>Fecha</span>
            <span>Concepto</span>
            <span className="text-right">Total</span>
            <span />
          </div>

          {mesesVentas.map(mes => {
            const filas = ventasPorMes[mes] || [];
            const sub = filas.reduce((s, v) => s + (v.total || 0), 0);
            const abierto = abiertos.has(mes);
            const cantidad = filas.length;

            return (
              <div key={mes}>
                <button
                  type="button"
                  onClick={() => toggleMes(mes)}
                  className="w-full flex items-center gap-2 px-3 py-2 border-t border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-900/40 hover:bg-slate-100 dark:hover:bg-slate-900/70 transition-colors text-left"
                >
                  <ChevronDown size={15} className={`text-slate-500 dark:text-slate-400 shrink-0 transition-transform ${abierto ? '' : '-rotate-90'}`} />
                  <span className="text-sm font-semibold text-slate-700 dark:text-slate-200 truncate">{labelMes(mes)}</span>
                  <span className="text-xs text-slate-500 dark:text-slate-400 shrink-0">({cantidad})</span>
                  <span className="ml-auto text-sm font-bold text-blue-600 dark:text-blue-400 tabular-nums shrink-0">{fmt(sub)}</span>
                </button>

                {/* grid-rows 1fr↔0fr: colapso animado sin medir alturas a mano. */}
                <div className={`grid transition-[grid-template-rows] duration-200 ease-out ${abierto ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`}>
                  <div className="overflow-hidden">
                    {filas.map(v => (
                      <div
                        key={v.id}
                        className={`${GRID_VENTAS} items-center px-3 py-1.5 border-t border-slate-100 dark:border-slate-700/60 group hover:bg-slate-50 dark:hover:bg-slate-700/30`}
                      >
                        <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums truncate">{fmtFecha(v.fecha)}</span>
                        <span className="min-w-0">
                          <span className="text-sm truncate text-slate-700 dark:text-slate-200">{v.concepto || '—'}</span>
                        </span>
                        <span className="text-sm text-right tabular-nums whitespace-nowrap text-slate-700 dark:text-slate-200">{fmt(v.total)}</span>
                        <span className="text-right">
                          {!isViewer && (
                            <button
                              onClick={() => onDelete(v.id)}
                              title="Eliminar"
                              aria-label="Eliminar"
                              className="text-slate-300 hover:text-red-500 [@media(hover:hover)]:opacity-0 group-hover:opacity-100 transition"
                            >
                              <Trash2 size={14} />
                            </button>
                          )}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
