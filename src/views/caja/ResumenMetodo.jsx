import { fmtMoneda as fmt } from '../../utils/formato';

export default function ResumenMetodo({ label, icon, color, disponible, gastos, sinConfirmar = 0, labelDisponible }) {
  // Se renombra a mayúscula para usarlo como componente (<Icon />). Como variable
  // con mayúscula, ESLint no lo marca como "sin usar" (sin el plugin de React no
  // cuenta el uso en JSX).
  const Icon = icon;
  const restante = disponible - gastos;
  const restanteSiConfirma = disponible - gastos - sinConfirmar;
  return (
    <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-4 space-y-2">
      <div className="flex items-center gap-2 mb-3">
        <Icon size={15} className={color} />
        <h4 className="text-sm font-semibold text-slate-700 dark:text-slate-300">{label}</h4>
      </div>
      <div className="space-y-1.5 text-sm">
        {/* Disponible y Gastos en neutro: son los datos de entrada del cálculo,
            no alertas. El color se guarda para lo que exige mirar — el ámbar de
            lo sin confirmar y el rojo de una Resta negativa. */}
        <div className="flex justify-between text-slate-600 dark:text-slate-300">
          <span>{labelDisponible || 'Disponible'}</span>
          <span className="font-semibold text-slate-800 dark:text-slate-100 tabular-nums">{fmt(disponible)}</span>
        </div>
        <div className="flex justify-between text-slate-600 dark:text-slate-300">
          <span>Gastos</span>
          <span className="font-semibold text-slate-800 dark:text-slate-100 tabular-nums">− {fmt(gastos)}</span>
        </div>
        {sinConfirmar > 0 && (
          <div className="flex justify-between text-slate-600 dark:text-slate-300">
            <span>Sin confirmar</span>
            <span className="font-semibold text-amber-700 dark:text-amber-400 tabular-nums">{fmt(sinConfirmar)}</span>
          </div>
        )}
        <div className="border-t border-slate-100 dark:border-slate-700 pt-1.5 flex justify-between font-bold">
          <span className="text-slate-700 dark:text-slate-200">Resta</span>
          <span className={`tabular-nums ${restante >= 0 ? 'text-slate-800 dark:text-slate-100' : 'text-red-600 dark:text-red-400'}`}>{fmt(restante)}</span>
        </div>
        {sinConfirmar > 0 && (
          <div className="flex justify-between text-xs">
            <span className="text-slate-500 dark:text-slate-400">Si confirmás todo</span>
            <span className={`font-semibold tabular-nums ${restanteSiConfirma >= 0 ? 'text-slate-500 dark:text-slate-400' : 'text-red-600 dark:text-red-400'}`}>
              {fmt(restanteSiConfirma)}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
