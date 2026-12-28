import { useState } from 'react';
import { ChevronDown, Pencil } from 'lucide-react';
import { fmtMoneda as fmt } from '../../utils/formato';
import { labelMes, tituloAjuste } from './ayudas';
import Dato from './Dato';
import { Resultado } from './Resultado';

// Mes del cruce como card (solo mobile)
// La tabla de Diferencia tiene 8 columnas (~900px) contra los 351px útiles de un
// teléfono: entraban Mes, Compras e IVA Compras, y Ventas y Diferencia —los dos
// datos que se vienen a buscar— quedaban detrás de un scroll horizontal. La card
// pone esos dos arriba y guarda el desglose detrás del acordeón.
export default function MesCard({ m, esActual, puedeAjustar, onAjustar }) {
  const [abierto, setAbierto] = useState(false);
  const nada = <span className="text-slate-300 dark:text-slate-600">—</span>;

  return (
    <div
      className={`bg-white dark:bg-slate-800 border rounded-xl overflow-hidden ${
        esActual ? 'border-blue-400 dark:border-blue-500' : 'border-slate-200 dark:border-slate-700'
      }`}
    >
      <button
        type="button"
        onClick={() => setAbierto(v => !v)}
        aria-expanded={abierto}
        className="w-full text-left px-3 py-2.5 active:bg-slate-50 dark:active:bg-slate-700/40 transition-colors"
      >
        <div className="flex items-center gap-1.5">
          <ChevronDown size={15} className={`text-slate-500 dark:text-slate-400 shrink-0 transition-transform ${abierto ? '' : '-rotate-90'}`} />
          <span className="text-sm font-semibold text-slate-700 dark:text-slate-200">{labelMes(m.mes)}</span>
          {esActual && (
            <span className="text-xs font-medium px-1.5 py-0.5 rounded-full bg-blue-100 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300">En curso</span>
          )}
          {m.ajustado && (
            <span
              title={tituloAjuste(m)}
              className="inline-flex items-center gap-0.5 text-xs font-medium px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-400"
            >
              <Pencil size={9} /> Ajustado
            </span>
          )}
        </div>

        {/* Los dos datos clave, uno al lado del otro: Ventas es el número que se
            compara y Diferencia el que se decide. El resto va en el acordeón. */}
        <div className="mt-2 flex items-end justify-between gap-3">
          <span className="min-w-0">
            <span className="block text-xs uppercase tracking-wide text-slate-500 dark:text-slate-400">Ventas</span>
            <span className="block text-sm font-medium tabular-nums text-slate-700 dark:text-slate-200">{fmt(m.ventas)}</span>
          </span>
          <span className="text-right shrink-0">
            <span className="block text-xs uppercase tracking-wide text-slate-500 dark:text-slate-400">Diferencia</span>
            <span className="block text-sm font-semibold">
              <Resultado valor={m.diferencia} />
            </span>
          </span>
        </div>
      </button>

      {abierto && (
        <div className="px-3 pb-2.5 pt-1.5 border-t border-slate-100 dark:border-slate-700/60">
          <Dato label="Compras (Imp. Total)" valor={fmt(m.imp)} tono="text-amber-600 dark:text-amber-400" />
          <Dato label="IVA compras" valor={fmt(m.iva)} tono="text-sky-600 dark:text-sky-400" />
          {/* Violeta: percepciones e IIBB no suman al Imp. Total. IIBB además no
              entra en la Diferencia (es provincial), por eso lleva la aclaración. */}
          <Dato label="Percep. IVA" valor={m.percepcion_iva ? fmt(m.percepcion_iva) : nada} tono="text-violet-600 dark:text-violet-400" />
          <Dato label="Ing. Brutos (no opera)" valor={m.ingresos_brutos ? fmt(m.ingresos_brutos) : nada} tono="text-violet-600 dark:text-violet-400" />
          <Dato label="Créditos fiscales" valor={m.creditos_fiscales ? fmt(m.creditos_fiscales) : nada} tono="text-indigo-600 dark:text-indigo-400" />

          {/* En la tabla el disparador del ajuste es el monto; acá el tap de la
              card ya está tomado por el acordeón, así que el ajuste va explícito. */}
          {puedeAjustar && (
            <button
              type="button"
              onClick={onAjustar}
              className="mt-2 w-full inline-flex items-center justify-center gap-1.5 min-h-11 rounded-lg border border-slate-300 dark:border-slate-600 text-sm text-slate-600 dark:text-slate-300 active:bg-slate-100 dark:active:bg-slate-700/60 transition-colors"
            >
              <Pencil size={14} /> {m.ajustado ? 'Editar o restaurar el saldo' : 'Ajustar saldo a mano'}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
