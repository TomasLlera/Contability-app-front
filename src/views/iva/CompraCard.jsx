import { useState } from 'react';
import { fmtFecha } from '../../utils/fecha';
import RowActions from '../../components/RowActions';
import { Trash2, ChevronDown } from 'lucide-react';
import { fmtNum2 as fmtNum } from '../../utils/formato';
import Dato from './Dato';

export default function CompraCard({ c, detalle, isViewer, onDelete }) {
  const [abierto, setAbierto] = useState(false);

  return (
    <div className="px-3 py-2.5">
      <div className="flex items-start gap-2">
        <button type="button" onClick={() => setAbierto(v => !v)} aria-expanded={abierto} className="flex-1 min-w-0 text-left">
          <p className="text-sm font-semibold text-slate-800 dark:text-slate-100 leading-snug break-words">{c.razon_social || '—'}</p>
          <p className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
            <span className="tabular-nums">{fmtFecha(c.fecha)}</span>
            {c.tipo && (
              <>
                <span aria-hidden>·</span>
                <span className="truncate">{c.tipo}</span>
              </>
            )}
            <ChevronDown size={12} className={`shrink-0 transition-transform ${abierto ? 'rotate-180' : ''}`} />
          </p>
        </button>

        <div className="shrink-0 text-right">
          <p className="text-base font-bold text-amber-700 dark:text-amber-400 tabular-nums whitespace-nowrap">{fmtNum(c.imp_total)}</p>
          <p className="text-xs text-sky-600 dark:text-sky-400 tabular-nums whitespace-nowrap">IVA {fmtNum(c.total_iva || c.iva_21)}</p>
        </div>

        {!isViewer && (
          <RowActions
            title={c.razon_social || 'Comprobante'}
            acciones={[
              {
                key: 'eliminar',
                label: 'Eliminar comprobante',
                icon: <Trash2 size={16} />,
                tone: 'danger',
                onClick: () => onDelete(c.id),
              },
            ]}
          />
        )}
      </div>

      {abierto && (
        <div className="mt-2 pt-2 border-t border-slate-100 dark:border-slate-700/60">
          <Dato label="Documento" valor={c.documento || '—'} />
          <Dato label="Nro Doc Emisor" valor={c.nro_doc || '—'} />
          <Dato label="Neto Gravado" valor={fmtNum(c.neto_gravado || c.neto_grav_21)} />
          {detalle && <Dato label="Neto Grav. 21%" valor={fmtNum(c.neto_grav_21)} />}
          {detalle && <Dato label="IVA 21%" valor={fmtNum(c.iva_21)} tono="text-sky-600 dark:text-sky-400" />}
          {detalle && c.otros_atributos && <Dato label="Otros Atrib." valor={c.otros_atributos} />}
          {/* Percepciones en violeta: son pago a cuenta, no suman al Imp. Total. */}
          {(c.percepcion_iva || 0) > 0 && <Dato label="Percep. IVA" valor={fmtNum(c.percepcion_iva)} tono="text-violet-600 dark:text-violet-400" />}
          {(c.ingresos_brutos || 0) > 0 && <Dato label="Ing. Brutos" valor={fmtNum(c.ingresos_brutos)} tono="text-violet-600 dark:text-violet-400" />}
        </div>
      )}
    </div>
  );
}
