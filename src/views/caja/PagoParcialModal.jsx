import { useState } from 'react';
import { Check, Loader2 } from 'lucide-react';
import { BancoSelect } from '../../components/BancoBadge';
import useBancos from '../../hooks/useBancos';
import Modal from '../../components/Modal';
import { fmtMoneda as fmt } from '../../utils/formato';
import { conceptoLimpio } from './ayudas';
import { inputCls } from './estilos';

// Pago parcial de un pendiente vinculado a una factura: se paga una parte y el resto
// queda como un pendiente nuevo que se sigue arrastrando (típico en sueldos que se
// pagan por semana). Reemplaza la costumbre de editar el monto del ítem.
export default function PagoParcialModal({ item, onConfirm, onClose }) {
  const [monto, setMonto] = useState('');
  const [enviando, setEnviando] = useState(false);
  const saldo = Number(item.monto) || 0;
  const n = Number(monto) || 0;
  const valido = n > 0 && n < saldo - 0.005;
  const esCobro = item.tipo === 'ingreso_extra';
  // Multi-banco: banco del pago parcial por transferencia.
  const { activos, predeterminado, multi, bancoDe } = useBancos();
  const [banco, setBanco] = useState(item.banco_id ?? null);
  const bancoId = banco ?? predeterminado?.id ?? null;
  const conBanco = multi && item.metodo === 'transferencia';

  const enviar = async e => {
    e.preventDefault();
    if (!valido || enviando) return;
    setEnviando(true);
    try {
      await onConfirm(Math.round(n * 100) / 100, conBanco ? bancoId : undefined);
    } finally {
      setEnviando(false);
    }
  };

  return (
    <Modal title={esCobro ? 'Cobro parcial' : 'Pago parcial'} size="sm" onClose={onClose}>
      <form onSubmit={enviar} className="space-y-3">
        <div className="text-sm text-slate-600 dark:text-slate-300">
          <p className="font-medium text-slate-800 dark:text-slate-100 truncate">{conceptoLimpio(item)}</p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Saldo pendiente: <span className="tabular-nums font-semibold">{fmt(saldo)}</span>
          </p>
        </div>
        <label className="block">
          <span className="block text-xs text-slate-500 dark:text-slate-400 mb-1">{esCobro ? 'Monto que cobrás ahora' : 'Monto que pagás ahora'}</span>
          <input
            type="number"
            inputMode="decimal"
            min="0"
            step="any"
            autoFocus
            className={inputCls}
            value={monto}
            onChange={e => setMonto(e.target.value)}
            placeholder="0,00"
          />
        </label>
        {conBanco && (
          <BancoSelect
            id="parcial-banco"
            opciones={activos}
            value={bancoId}
            onChange={setBanco}
            bancoActual={item.banco_id != null ? bancoDe(item.banco_id) : null}
          />
        )}
        {n > 0 && (
          <p className={`text-xs ${valido ? 'text-slate-500 dark:text-slate-400' : 'text-red-600 dark:text-red-400'}`}>
            {valido ? (
              <>
                Queda pendiente <span className="tabular-nums font-semibold">{fmt(saldo - n)}</span>, que va a seguir apareciendo en la Caja hasta pagarse.
              </>
            ) : n >= saldo ? (
              'Para pagar el total usá el botón ✓ de la fila.'
            ) : (
              'Ingresá un monto mayor a 0.'
            )}
          </p>
        )}
        <div className="flex gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 min-h-11 border border-slate-300 dark:border-slate-600 text-slate-600 dark:text-slate-300 py-2 rounded-lg text-sm"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={!valido || enviando}
            className="flex-1 min-h-11 bg-green-600 text-white py-2 rounded-lg text-sm font-medium hover:bg-green-700 disabled:opacity-40 flex items-center justify-center gap-1.5"
          >
            {enviando ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
            {valido ? `${esCobro ? 'Cobrar' : 'Pagar'} ${fmt(n)}` : esCobro ? 'Cobrar' : 'Pagar'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
