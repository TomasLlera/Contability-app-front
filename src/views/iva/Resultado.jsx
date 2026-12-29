import { TrendingUp, TrendingDown, Minus, Pencil } from 'lucide-react';
import { fmtMoneda as fmt } from '../../utils/formato';
import { saldoTexto } from './ayudas';

// Monto con signo, flecha y color. OJO con la semántica: positivo = hay que pagar
// (rojo), negativo = queda saldo libre (verde). Es al revés de "más es mejor", por
// eso siempre va acompañado de la etiqueta que lo dice con palabras.
export const Resultado = ({ valor, ajustado = false }) => {
  const Icono = valor === 0 ? Minus : valor > 0 ? TrendingUp : TrendingDown;
  const color = valor === 0 ? 'text-slate-500 dark:text-slate-400' : valor > 0 ? 'text-red-600 dark:text-red-400' : 'text-emerald-600 dark:text-emerald-400';
  return (
    <span className={`inline-flex flex-col items-end leading-tight ${color}`}>
      <span className="inline-flex items-center gap-1 tabular-nums">
        <Icono size={12} className="shrink-0" />
        {valor > 0 ? '+' : ''}
        {fmt(valor)}
      </span>
      <span className="text-xs font-normal opacity-80 flex items-center gap-1">
        {ajustado && <Pencil size={9} className="shrink-0" />}
        {saldoTexto(valor)}
      </span>
    </span>
  );
};
