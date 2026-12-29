import { useState } from 'react';
import { Trash2, FileSpreadsheet, FileClock, ChevronDown } from 'lucide-react';
import { fmtMoneda as fmt } from '../../utils/formato';
import { fmtFechaHora } from './ayudas';

// Los archivos importados son referencia, no contenido: la card queda en una línea
// con el resumen y se despliega solo para borrar una importación.
export default function LotesCard({ lotes, isViewer, onDeleteLote }) {
  const [abierto, setAbierto] = useState(false);
  if (lotes.length === 0) return null;
  const filas = lotes.reduce((s, l) => s + (l.filas || 0), 0);
  const total = lotes.reduce((s, l) => s + (l.imp_total || 0), 0);

  return (
    <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden">
      <button
        type="button"
        onClick={() => setAbierto(v => !v)}
        className="w-full flex items-center gap-2 px-3 py-2 text-xs hover:bg-slate-50 dark:hover:bg-slate-700/40 transition-colors text-left"
      >
        <FileClock size={13} className="text-slate-500 dark:text-slate-400 shrink-0" />
        <span className="font-semibold text-slate-600 dark:text-slate-300 shrink-0">Archivos cargados</span>
        <span className="text-slate-500 dark:text-slate-400 shrink-0">({lotes.length})</span>
        <span className="text-slate-500 dark:text-slate-400 truncate hidden sm:inline">· {filas.toLocaleString('es-AR')} filas</span>
        <span className="ml-auto flex items-center gap-2 shrink-0">
          <span className="text-amber-700 dark:text-amber-400 tabular-nums">{fmt(total)}</span>
          <ChevronDown size={13} className={`text-slate-400 transition-transform ${abierto ? '' : '-rotate-90'}`} />
        </span>
      </button>

      <div className={`grid transition-[grid-template-rows] duration-200 ease-out ${abierto ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`}>
        <div className="overflow-hidden">
          <ul className="border-t border-slate-100 dark:border-slate-700/60">
            {lotes.map(l => (
              <li
                key={l.lote}
                className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 px-3 py-1.5 border-b border-slate-100 dark:border-slate-700/60 last:border-0 hover:bg-slate-50 dark:hover:bg-slate-700/40"
              >
                <FileSpreadsheet size={13} className="text-emerald-500 shrink-0" />
                <span className="truncate font-medium">{l.archivo}</span>
                <span className="text-slate-500 dark:text-slate-400 shrink-0 hidden sm:inline">
                  · {l.filas} filas · {fmtFechaHora(l.created_at)}
                </span>
                <span className="ml-auto flex items-center gap-2 shrink-0">
                  <span className="text-amber-700 dark:text-amber-400 tabular-nums">{fmt(l.imp_total)}</span>
                  {!isViewer && (
                    <button
                      onClick={() => onDeleteLote(l.lote)}
                      title="Eliminar importación"
                      aria-label="Eliminar importación"
                      className="text-slate-500 dark:text-slate-400 hover:text-red-500 transition-colors"
                    >
                      <Trash2 size={13} />
                    </button>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
