import { useState, useRef } from 'react';
import { fmtNum2 as fmtNum } from '../../utils/formato';

// Tooltip nativo solo cuando el texto quedó cortado: si entra completo, el title
// repetiría lo que ya se lee.
export function TextoTruncado({ texto, className = '' }) {
  const ref = useRef(null);
  const [title, setTitle] = useState(undefined);
  const medir = () => {
    const el = ref.current;
    if (el) setTitle(el.scrollWidth > el.clientWidth ? texto || '' : undefined);
  };
  return (
    <span ref={ref} onMouseEnter={medir} title={title} className={`block truncate ${className}`}>
      {texto || '—'}
    </span>
  );
}

// Une dos columnas que casi siempre dicen lo mismo (Neto Grav. 21% / Neto Gravado,
// IVA 21% / Total IVA) en un número. Cuando difieren —comprobante con alícuotas
// mezcladas— queda subrayado y la apertura se ve en el tooltip.
export function MontoUnificado({ total, parcial, labelTotal, labelParcial }) {
  const valor = total || parcial || 0;
  const difiere = (total || 0) !== 0 && Math.abs((total || 0) - (parcial || 0)) > 0.005;
  if (!difiere) return fmtNum(valor);
  return (
    <span
      className="underline decoration-dotted decoration-slate-300 dark:decoration-slate-600 underline-offset-2"
      title={`${labelParcial}: ${fmtNum(parcial)} · ${labelTotal}: ${fmtNum(total)}`}
    >
      {fmtNum(valor)}
    </span>
  );
}
