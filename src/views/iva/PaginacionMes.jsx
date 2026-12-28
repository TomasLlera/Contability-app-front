import { ChevronLeft, ChevronRight } from 'lucide-react';
import { FILAS_POR_PAGINA } from './ayudas';

export default function PaginacionMes({ total, pagina, onPagina }) {
  const paginas = Math.ceil(total / FILAS_POR_PAGINA);
  if (paginas <= 1) return null;
  const desde = pagina * FILAS_POR_PAGINA + 1;
  const hasta = Math.min(total, (pagina + 1) * FILAS_POR_PAGINA);
  const btn = 'p-1 rounded text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-30 disabled:hover:bg-transparent transition-colors';
  return (
    <div className="flex items-center justify-between gap-2 px-3 py-1.5 border-t border-slate-100 dark:border-slate-700/60 bg-slate-50/60 dark:bg-slate-900/30 text-xs text-slate-500 dark:text-slate-400">
      <span className="tabular-nums">
        {desde}–{hasta} de {total}
      </span>
      <div className="flex items-center gap-0.5">
        <button onClick={() => onPagina(pagina - 1)} disabled={pagina === 0} title="Página anterior" aria-label="Página anterior" className={btn}>
          <ChevronLeft size={13} />
        </button>
        <span className="px-1 tabular-nums text-slate-500 dark:text-slate-400">
          {pagina + 1}/{paginas}
        </span>
        <button onClick={() => onPagina(pagina + 1)} disabled={pagina >= paginas - 1} title="Página siguiente" aria-label="Página siguiente" className={btn}>
          <ChevronRight size={13} />
        </button>
      </div>
    </div>
  );
}
