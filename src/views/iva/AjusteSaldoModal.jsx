import { useState } from 'react';
import { confirmar } from '../../utils/confirmar';
import { getErrorMsg } from '../../api';
import Modal from '../../components/Modal';
import { RotateCcw, Check } from 'lucide-react';
import toast from 'react-hot-toast';
import { fmtMoneda as fmt } from '../../utils/formato';
import { labelMes, saldoTexto } from './ayudas';

// Rojo = a pagar, verde = saldo libre, gris = 0. Mismo criterio que <Resultado>.
const tonoSaldo = v => (v > 0 ? 'text-red-600 dark:text-red-400' : v < 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-500 dark:text-slate-400');

// Cada lado de la comparación "original vs nuevo" del modal de ajuste.
const CeldaSaldo = ({ label, valor }) => (
  <div className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2">
    <p className="text-xs uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-0.5">{label}</p>
    <p className={`text-sm font-semibold tabular-nums ${tonoSaldo(valor)}`}>{fmt(valor)}</p>
    <p className="text-xs text-slate-500 dark:text-slate-400">{saldoTexto(valor)}</p>
  </div>
);

// Confirmación explícita antes de pisar un saldo calculado: se muestran los dos
// números uno al lado del otro para que el cambio no se haga a ciegas.
export default function AjusteSaldoModal({ mes, calculado, actual, ajustado, onClose, onGuardar, onRestaurar }) {
  const [monto, setMonto] = useState(String(actual ?? 0));
  const [saving, setSaving] = useState(false);
  const nuevo = Number(monto);
  const valido = monto !== '' && Number.isFinite(nuevo);
  const sinCambios = valido && Math.abs(nuevo - (actual || 0)) < 0.005;

  const guardar = async () => {
    if (!valido || saving) return;
    if (
      !(await confirmar({
        message: `¿Modificar el saldo calculado de ${labelMes(mes)}?`,
        detail: `El valor calculado es ${fmt(calculado)}. Vas a guardar ${fmt(nuevo)}.`,
        confirmLabel: 'Guardar ajuste',
        dangerous: false,
      }))
    )
      return;
    setSaving(true);
    try {
      await onGuardar(nuevo);
      onClose();
    } catch (err) {
      toast.error(getErrorMsg(err));
    } finally {
      setSaving(false);
    }
  };

  const restaurar = async () => {
    if (saving) return;
    if (
      !(await confirmar({
        message: '¿Descartar el ajuste manual?',
        detail: `Vuelve al valor calculado: ${fmt(calculado)}.`,
        confirmLabel: 'Descartar ajuste',
        dangerous: false,
      }))
    )
      return;
    setSaving(true);
    try {
      await onRestaurar();
      onClose();
    } catch (err) {
      toast.error(getErrorMsg(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal title={`Ajustar saldo — ${labelMes(mes)}`} onClose={onClose} size="md">
      <div className="space-y-4">
        <div className="flex gap-2">
          <CeldaSaldo label="Valor calculado" valor={calculado} />
          <CeldaSaldo label={valido ? 'Valor nuevo' : 'Valor actual'} valor={valido ? nuevo : actual} />
        </div>

        <div>
          <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
            Saldo manual
            <span className="ml-1 text-slate-500 dark:text-slate-400">(positivo = a pagar, negativo = saldo libre)</span>
          </label>
          <input
            type="number"
            inputMode="decimal"
            step="0.01"
            value={monto}
            onChange={e => setMonto(e.target.value)}
            autoFocus
            className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-600 rounded-lg px-3 py-2 text-sm text-slate-700 dark:text-slate-200 tabular-nums focus:outline-none focus:ring-1 focus:ring-blue-500"
          />
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
            El valor calculado se conserva: podés volver a él cuando quieras. El cambio queda registrado en Auditoría.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
          {ajustado && (
            <button
              type="button"
              onClick={restaurar}
              disabled={saving}
              className="mr-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm border border-slate-300 dark:border-slate-600 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-40"
            >
              <RotateCcw size={14} /> Restaurar valor calculado
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="px-3.5 py-1.5 rounded-lg text-sm border border-slate-300 dark:border-slate-600 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-40"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={guardar}
            disabled={!valido || sinCambios || saving}
            className="inline-flex items-center gap-1.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium rounded-lg px-3.5 py-1.5 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Check size={15} /> {saving ? 'Guardando…' : 'Guardar ajuste'}
          </button>
        </div>
      </div>
    </Modal>
  );
}
