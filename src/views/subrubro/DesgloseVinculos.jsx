import { FileText, ArrowDownCircle, CheckCircle2 } from 'lucide-react';
import { fmtMoneda as fmt } from '../../utils/formato';

// Desglose de la factura hacia sus pagos/NC: monto original − lo aplicado = saldo.
// Esta es la dirección natural de consulta ("¿qué pagos cubren esta factura?"),
// pero en la base la relación se guarda al revés (`facturas_vinculadas_ids` vive
// en el pago), así que el backend la da vuelta y la manda ya resuelta.
// Se lista completa aunque algún pago haya quedado fuera del período mostrado —
// que es justo lo que el resaltado por sí solo no puede mostrar.
export default function DesgloseVinculos({ mov, esDeudaSub, visibles }) {
  const esFactura = mov.tipo === 'factura';
  const items = esFactura ? mov.pagos_aplicados || [] : mov.facturas_aplicadas || [];
  const bruto = esFactura ? mov.monto || 0 : mov.pago || 0;
  const resto = esFactura ? (mov.saldo ?? bruto) : (mov.sin_aplicar ?? 0);

  const fila = (label, valor, extra = '') => (
    <div className={`flex items-baseline justify-between gap-3 ${extra}`}>
      <span className="text-slate-500 dark:text-slate-400">{label}</span>
      <span className="tabular-nums font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap">{valor}</span>
    </div>
  );

  return (
    <div className="text-xs space-y-1 max-w-md">
      {fila(esFactura ? (esDeudaSub ? 'Deuda original' : 'Monto original') : 'Importe del movimiento', fmt(bruto))}

      {items.length === 0 ? (
        <p className="italic text-slate-500 dark:text-slate-400 py-1">
          {esFactura ? `Sin ${esDeudaSub ? 'abonos' : 'pagos'} ni notas de crédito aplicados` : 'No está imputado a ninguna factura'}
        </p>
      ) : (
        items.map(a => (
          <div key={a.mov_id} className="flex items-baseline justify-between gap-3 pl-2 border-l-2 border-indigo-200 dark:border-indigo-800">
            <span className="flex items-center gap-1.5 min-w-0 flex-wrap text-slate-600 dark:text-slate-300">
              {esFactura ? (
                a.tipo === 'nota_credito' ? (
                  <>
                    <FileText size={11} className="text-purple-500 shrink-0" /> NC
                  </>
                ) : (
                  <>
                    <ArrowDownCircle size={11} className="text-blue-600 dark:text-blue-400 shrink-0" /> {esDeudaSub ? 'Abono' : 'Pago'}
                  </>
                )
              ) : (
                <>
                  <FileText size={11} className="text-amber-600 dark:text-amber-400 shrink-0" /> {esDeudaSub ? 'Deuda' : 'Factura'}
                </>
              )}
              <span className="tabular-nums text-slate-500 dark:text-slate-400">{a.fecha || 'sin fecha'}</span>
              {!a.explicito && (
                <span
                  title="Imputado automáticamente por antigüedad (FIFO): no hubo vinculación manual"
                  className="text-xs px-1 rounded bg-slate-200 dark:bg-slate-700 text-slate-500 dark:text-slate-400"
                >
                  auto
                </span>
              )}
              {!visibles.has(a.mov_id) && (
                <span
                  title="Está fuera del período mostrado"
                  className="text-xs px-1 rounded bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-400"
                >
                  fuera del período
                </span>
              )}
            </span>
            <span className="tabular-nums font-semibold text-blue-600 dark:text-blue-400 whitespace-nowrap">−{fmt(a.monto)}</span>
          </div>
        ))
      )}

      <div className="pt-1 border-t border-slate-200 dark:border-slate-700">
        {esFactura
          ? fila(
              'Saldo',
              resto <= 0.005 ? (
                <span className="inline-flex items-center gap-1 text-green-700 dark:text-green-400">
                  <CheckCircle2 size={12} /> Saldada
                </span>
              ) : (
                <span className={items.length ? 'text-amber-600 dark:text-amber-400' : ''}>{fmt(resto)}</span>
              )
            )
          : fila('Sin aplicar', resto <= 0.005 ? fmt(0) : <span className="text-amber-600 dark:text-amber-400">{fmt(resto)}</span>)}
      </div>
    </div>
  );
}
