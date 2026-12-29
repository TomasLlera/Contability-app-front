import { FileText, Zap, ArrowDownCircle, CheckCircle2, Clock, Eye, EyeOff, Link2, PieChart } from 'lucide-react';
import { fmtMoneda as fmt } from '../../utils/formato';

export function TipoBadge({ mov, deuda = false }) {
  if (mov.tipo === 'nota_credito')
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-purple-700 dark:text-purple-400 bg-purple-100 dark:bg-purple-900/40 border border-purple-200 dark:border-purple-800 px-2 py-0.5 rounded-full">
        <FileText size={11} /> NC
      </span>
    );
  if (mov.tipo === 'ajuste')
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-orange-700 dark:text-orange-400 bg-orange-100 dark:bg-orange-900/40 border border-orange-200 dark:border-orange-800 px-2 py-0.5 rounded-full">
        <Zap size={11} /> {mov.concepto || 'Ajuste'}
      </span>
    );
  if (mov.tipo === 'pago' || ((mov.pago || 0) > 0 && !(mov.monto > 0)))
    return deuda ? (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-green-700 dark:text-green-400 bg-green-100 dark:bg-green-900/40 border border-green-200 dark:border-green-800 px-2 py-0.5 rounded-full">
        <ArrowDownCircle size={11} /> Abono
      </span>
    ) : (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 dark:text-blue-400 bg-blue-100 dark:bg-blue-900/40 border border-blue-200 dark:border-blue-800 px-2 py-0.5 rounded-full">
        <ArrowDownCircle size={11} /> Pago
      </span>
    );
  if (mov.pagado)
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-green-700 dark:text-green-400 bg-green-100 dark:bg-green-900/40 border border-green-200 dark:border-green-800 px-2 py-0.5 rounded-full">
        <CheckCircle2 size={11} /> {deuda ? 'Cobrada' : 'Pagada'}
      </span>
    );
  // Saldada / PARCIAL / pendiente: una factura con pagos o NC que no la cubren del todo no es
  // lo mismo que una intacta.
  if (mov.saldo != null && mov.saldo > 0.005 && mov.saldo < (mov.monto || 0) - 0.005)
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-sky-700 dark:text-sky-400 bg-sky-100 dark:bg-sky-900/40 border border-sky-200 dark:border-sky-800 px-2 py-0.5 rounded-full">
        <PieChart size={11} /> Parcial
      </span>
    );
  return deuda ? (
    <span className="inline-flex items-center gap-1 text-xs font-medium text-red-700 dark:text-red-400 bg-red-100 dark:bg-red-900/40 border border-red-200 dark:border-red-800 px-2 py-0.5 rounded-full">
      <Clock size={11} /> Por cobrar
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-700 dark:text-amber-400 bg-amber-100 dark:bg-amber-900/40 border border-amber-200 dark:border-amber-800 px-2 py-0.5 rounded-full">
      <Clock size={11} /> Pendiente
    </span>
  );
}

// Un pago/NC cuyo importe no llegó a imputarse contra ninguna factura queda como
// crédito a favor. Sin esto era indistinguible de uno aplicado (el backend lo
// reparte FIFO en silencio) y el saldo del subrubro "no cerraba" sin explicación.
export function SinAplicarBadge({ mov }) {
  if (mov.tipo !== 'pago' && mov.tipo !== 'nota_credito') return null;
  if ((mov.sin_aplicar ?? 0) <= 0.005) return null;
  const total = (mov.facturas_aplicadas?.length ?? 0) > 0;
  return (
    <span
      title={total ? 'Parte de este importe no cubre ninguna factura' : 'Este movimiento no está imputado a ninguna factura'}
      className="inline-flex items-center gap-1 text-xs font-medium text-amber-700 dark:text-amber-400 bg-amber-100 dark:bg-amber-900/40 border border-amber-200 dark:border-amber-800 px-1.5 py-0.5 rounded"
    >
      <Link2 size={10} className="opacity-60" /> {total ? 'Sobra' : 'Sin aplicar'} {fmt(mov.sin_aplicar)}
    </span>
  );
}

// Botón 👁 de vinculación: abre el desglose del movimiento y resalta su
// contraparte en la lista. Los ajustes no se imputan contra facturas, así que
// ahí va un espaciador para que las fechas sigan alineadas.
export function FocoBtn({ mov, activo, onToggle }) {
  if (mov.tipo !== 'factura' && mov.tipo !== 'pago' && mov.tipo !== 'nota_credito') return <span className="inline-block w-4 shrink-0" aria-hidden="true" />;
  const vinculos = (mov.pagos_aplicados?.length || 0) + (mov.facturas_aplicadas?.length || 0);
  const Icono = activo ? EyeOff : Eye;
  return (
    <button
      type="button"
      onClick={e => {
        e.stopPropagation();
        onToggle(activo ? null : mov.id);
      }}
      aria-pressed={activo}
      title={
        activo
          ? 'Cerrar el desglose'
          : mov.tipo === 'factura'
            ? vinculos
              ? `Ver los ${vinculos} pagos/NC de esta factura`
              : 'Ver el desglose (no tiene pagos aplicados)'
            : vinculos
              ? `Ver las ${vinculos} facturas que cubre`
              : 'Ver el desglose (no está imputado)'
      }
      aria-label={
        activo
          ? 'Cerrar el desglose'
          : mov.tipo === 'factura'
            ? vinculos
              ? `Ver los ${vinculos} pagos/NC de esta factura`
              : 'Ver el desglose (no tiene pagos aplicados)'
            : vinculos
              ? `Ver las ${vinculos} facturas que cubre`
              : 'Ver el desglose (no está imputado)'
      }
      className={`tap shrink-0 rounded transition-colors ${
        activo
          ? 'text-indigo-600 dark:text-indigo-400'
          : vinculos
            ? 'text-indigo-300 dark:text-indigo-700 hover:text-indigo-500 dark:hover:text-indigo-400'
            : 'text-slate-200 dark:text-slate-700 hover:text-indigo-500 dark:hover:text-indigo-400'
      }`}
    >
      <Icono size={15} />
    </button>
  );
}

// Chip que aparece en modo foco sobre cada movimiento vinculado: cuánto se
// imputó y si fue una vinculación manual o el reparto FIFO automático.
export function AplicadoChip({ monto, explicito }) {
  return (
    <span
      className={`inline-flex items-center gap-1 text-xs font-semibold px-1.5 py-0.5 rounded whitespace-nowrap ${
        explicito
          ? 'bg-indigo-100 dark:bg-indigo-900/50 text-indigo-700 dark:text-indigo-300'
          : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
      }`}
    >
      <Link2 size={10} /> {fmt(monto)}
      {explicito ? '' : ' auto'}
    </span>
  );
}
