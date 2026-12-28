import { useState } from 'react';
import { ArrowLeftRight, ChevronDown } from 'lucide-react';
import { BancoBadge } from '../../components/BancoBadge';
import { fmtMoneda as fmt } from '../../utils/formato';

// Desglose por banco del cierre de Transferencia (colapsable). Mismas cuentas que la
// card de totales, banco por banco, más el neto de los movimientos entre bancos del
// día (solo si hubo). Resta negativa = advertencia en rojo, no bloquea nada.
export default function DesgloseBancos({ porBanco, ocultar = false }) {
  const [abierto, setAbierto] = useState(false);
  const filas = porBanco.filter(b => b.bid !== null || b.disponible || b.gastos || b.sinConfirmar);
  if (filas.length === 0) return null;
  const v = n => (ocultar ? '••••' : fmt(n));
  const negativos = filas.filter(b => b.resta < -0.005).length;
  return (
    <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl">
      <button
        type="button"
        onClick={() => setAbierto(a => !a)}
        aria-expanded={abierto}
        className="w-full min-h-11 flex items-center gap-2 px-4 py-2.5 text-left text-sm font-medium text-slate-700 dark:text-slate-300"
      >
        <ArrowLeftRight size={14} className="text-blue-700 dark:text-blue-400 shrink-0" />
        Transferencia por banco
        {negativos > 0 && <span className="text-xs text-red-600 dark:text-red-400">· {negativos} en negativo</span>}
        <ChevronDown size={14} className={`ml-auto shrink-0 transition-transform ${abierto ? 'rotate-180' : ''}`} />
      </button>
      {abierto && (
        <div className="px-4 pb-3 space-y-3">
          {filas.map(b => (
            <div key={b.bid ?? 'sin'} className="space-y-1 text-sm border-t border-slate-100 dark:border-slate-700 pt-2">
              <BancoBadge banco={b.banco} />
              <div className="flex justify-between text-slate-600 dark:text-slate-300">
                <span>{b.saldo !== null ? 'Saldo en cuenta' : 'Ingresos'}</span>
                <span className="tabular-nums">{v(b.disponible)}</span>
              </div>
              <div className="flex justify-between text-slate-600 dark:text-slate-300">
                <span>Gastos</span>
                <span className="tabular-nums">− {v(b.gastos)}</span>
              </div>
              {Math.abs(b.neto) > 0.005 && (
                <div className="flex justify-between text-slate-600 dark:text-slate-300">
                  <span>Movimientos entre bancos</span>
                  <span className="tabular-nums">
                    {b.neto > 0 ? '+ ' : '− '}
                    {v(Math.abs(b.neto))}
                  </span>
                </div>
              )}
              {b.sinConfirmar > 0 && (
                <div className="flex justify-between text-slate-600 dark:text-slate-300">
                  <span>Sin confirmar</span>
                  <span className="tabular-nums text-amber-700 dark:text-amber-400">{v(b.sinConfirmar)}</span>
                </div>
              )}
              <div className="flex justify-between font-semibold">
                <span className="text-slate-700 dark:text-slate-200">Resta</span>
                <span className={`tabular-nums ${b.resta >= 0 ? 'text-slate-800 dark:text-slate-100' : 'text-red-600 dark:text-red-400'}`}>{v(b.resta)}</span>
              </div>
              {b.sinConfirmar > 0 && (
                <div className="flex justify-between text-xs">
                  <span className="text-slate-500 dark:text-slate-400">Si confirmás todo</span>
                  <span className={`tabular-nums ${b.siConfirma >= 0 ? 'text-slate-500 dark:text-slate-400' : 'text-red-600 dark:text-red-400'}`}>
                    {v(b.siConfirma)}
                  </span>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
