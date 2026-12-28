import { X, Check } from 'lucide-react';
import { fmtMoneda as fmt } from '../../utils/formato';

// Panel flotante de resumen de la selección múltiple de gastos: total acumulado,
// cantidad y subrubro(s) involucrado(s). Acciones: marcar como pagados / limpiar.
export default function SeleccionPanel({ total, count, sinMetodo = 0, subNames, onClear, onConfirmar, bancos = [], banco = null, onBanco }) {
  const subLabel = subNames.length === 0 ? 'Sin subrubro' : subNames.length === 1 ? subNames[0] : `Múltiples (${subNames.length})`;
  return (
    // En mobile sube por encima de la bottom nav; en desktop conserva su posición
    // de siempre. El offset sale de `.bottom-above-nav` (index.css), que se apoya
    // en el mismo --bottomnav-h que usa la barra: si cambia el alto, se mueven las dos.
    <div
      role="region"
      aria-label="Selección"
      className="fixed bottom-above-nav left-1/2 -translate-x-1/2 z-40 w-[calc(100%-1.5rem)] sm:w-[calc(100%-2rem)] max-w-lg"
    >
      <div className="bg-slate-900 dark:bg-slate-800 text-white rounded-2xl shadow-2xl ring-1 ring-white/10 px-3 sm:px-4 py-2.5 sm:py-3 flex items-center gap-2 sm:gap-3">
        <div className="flex-1 min-w-0">
          <div className="flex items-baseline gap-2">
            <span className="text-xs text-slate-300 hidden sm:inline">A confirmar</span>
            <span className="text-lg font-bold text-green-400 tabular-nums">{fmt(total)}</span>
          </div>
          <div className="text-xs text-slate-300 mt-0.5 truncate">
            {count} {count === 1 ? 'pago' : 'pagos'} · <span className="text-slate-100">{subLabel}</span>
            {sinMetodo > 0 && (
              <>
                {' '}
                · <span className="text-amber-300">{sinMetodo} sin método</span>
              </>
            )}
          </div>
          {/* Multi-banco: banco para todas las transferencias seleccionadas. */}
          {bancos.length > 1 && (
            <label className="mt-1 flex items-center gap-1.5 text-xs text-slate-300">
              Transferencias desde
              <select
                value={banco ?? ''}
                onChange={e => onBanco(e.target.value === '' ? null : Number(e.target.value))}
                className="min-h-9 bg-slate-800 dark:bg-slate-700 border border-slate-600 rounded-md px-1.5 text-xs text-white"
              >
                <option value="">El de cada pago</option>
                {bancos.map(b => (
                  <option key={b.id} value={b.id}>
                    {b.alias || b.nombre}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
        <button
          onClick={onConfirmar}
          disabled={count === 0}
          className="text-sm font-semibold px-3 min-h-11 rounded-lg bg-green-600 hover:bg-green-500 disabled:opacity-40 transition-colors shrink-0 flex items-center gap-1.5"
        >
          <Check size={15} /> Confirmar
        </button>
        <button
          onClick={onClear}
          title="Limpiar selección"
          aria-label="Limpiar selección"
          className="w-11 h-11 flex items-center justify-center text-slate-300 hover:text-white transition-colors shrink-0"
        >
          <X size={18} />
        </button>
      </div>
    </div>
  );
}
