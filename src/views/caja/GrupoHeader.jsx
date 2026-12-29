import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { BancoBadge } from '../../components/BancoBadge';
import useBancos from '../../hooks/useBancos';
import { fmtMoneda as fmt } from '../../utils/formato';

// Encabezado de sección de método: ícono, label, contador y subtotal del grupo.
// Sticky: con veinte gastos cargados, al scrollear se pierde de vista si lo que
// estás mirando es efectivo o transferencia. `top-14` lo deja justo debajo del
// header de la app; el fondo opaco es lo que evita que las filas se le transparenten.
export default function GrupoHeader({ grupo }) {
  const Icon = grupo.icon;
  const total = grupo.items.reduce((s, m) => s + (m.monto || 0), 0);
  // Transferencias con varios bancos: subtotales por banco, desplegables.
  const { multi, bancoDe } = useBancos();
  const [verBancos, setVerBancos] = useState(false);
  const porBanco =
    multi && grupo.key === 'transferencia'
      ? [...grupo.items.reduce((acc, m) => acc.set(m.banco_id ?? null, (acc.get(m.banco_id ?? null) || 0) + (m.monto || 0)), new Map())]
      : [];
  return (
    <div className={`sticky top-0 z-10 mb-2 rounded-lg border backdrop-blur-sm ${grupo.bg} ${grupo.border}`}>
      <div className="flex items-center gap-2 px-2.5 py-2">
        <Icon size={14} className={`${grupo.color} shrink-0`} />
        <span className={`text-xs font-semibold uppercase tracking-wide ${grupo.color}`}>{grupo.label}</span>
        <span className="text-xs text-slate-500 dark:text-slate-400">({grupo.items.length})</span>
        {porBanco.length > 0 && (
          <button
            type="button"
            onClick={() => setVerBancos(v => !v)}
            aria-expanded={verBancos}
            className="min-h-11 sm:min-h-0 px-1 text-xs text-blue-700 dark:text-blue-300 hover:underline inline-flex items-center gap-0.5"
          >
            por banco <ChevronDown size={12} className={`transition-transform ${verBancos ? 'rotate-180' : ''}`} />
          </button>
        )}
        <span className="ml-auto text-sm font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap tabular-nums">{fmt(total)}</span>
      </div>
      {verBancos && porBanco.length > 0 && (
        <div className="px-2.5 pb-2 space-y-1">
          {porBanco.map(([bid, sub]) => (
            <div key={bid ?? 'sin'} className="flex items-center justify-between text-xs">
              <BancoBadge banco={bancoDe(bid)} />
              <span className="font-semibold tabular-nums text-slate-600 dark:text-slate-300">{fmt(sub)}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
