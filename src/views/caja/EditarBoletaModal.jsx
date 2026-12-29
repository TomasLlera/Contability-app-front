import { useState, useEffect } from 'react';
import { cajaApi } from '../../api';
import { Check, Loader2 } from 'lucide-react';
import toast from 'react-hot-toast';
import Modal from '../../components/Modal';
import { fmtMoneda as fmt } from '../../utils/formato';
import { conceptoLimpio } from './ayudas';
import { inputCls } from './estilos';

// Corrige la factura/remito de un pendiente sin ir al subrubro (importe final y
// percepciones). El cambio se guarda en la factura y el ítem pasa a valer el saldo
// nuevo, así Caja y subrubro no se desincronizan.
export default function EditarBoletaModal({ item, onSaved, onClose }) {
  const [boleta, setBoleta] = useState(null);
  const [form, setForm] = useState({ monto: '', percepcion_iva: '', ingresos_brutos: '' });
  const [guardando, setGuardando] = useState(false);
  const esCobro = item.tipo === 'ingreso_extra';

  useEffect(() => {
    let vivo = true;
    cajaApi
      .getBoleta(item.id)
      .then(b => {
        if (!vivo) return;
        setBoleta(b);
        setForm({
          monto: String(b.monto ?? ''),
          percepcion_iva: b.percepcion_iva ? String(b.percepcion_iva) : '',
          ingresos_brutos: b.ingresos_brutos ? String(b.ingresos_brutos) : '',
        });
      })
      .catch(err => {
        toast.error(err?.response?.data?.error || 'No se pudo cargar la boleta');
        onClose();
      });
    return () => {
      vivo = false;
    };
  }, [item.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const esRemito = boleta?.documento === 'remito';
  const monto = Number(form.monto) || 0;
  const saldoNuevo = boleta ? Math.round((monto - (boleta.pagado || 0)) * 100) / 100 : 0;
  const set = k => e => setForm(f => ({ ...f, [k]: e.target.value }));

  const guardar = async e => {
    e.preventDefault();
    if (monto <= 0 || guardando) return;
    setGuardando(true);
    try {
      await cajaApi.updateBoleta(item.id, {
        monto,
        ...(esRemito || esCobro ? {} : { percepcion_iva: Number(form.percepcion_iva) || 0, ingresos_brutos: Number(form.ingresos_brutos) || 0 }),
      });
      toast.success(saldoNuevo <= 0.005 ? 'Boleta actualizada — quedó saldada' : 'Boleta actualizada');
      onSaved();
    } catch (err) {
      toast.error(err?.response?.data?.error || 'No se pudo guardar la boleta');
      setGuardando(false);
    }
  };

  return (
    <Modal title={esCobro ? 'Editar deuda' : esRemito ? 'Editar remito' : 'Editar boleta'} size="sm" onClose={onClose}>
      {!boleta ? (
        <p className="text-sm text-slate-500 dark:text-slate-400 py-6 text-center flex items-center justify-center gap-2">
          <Loader2 size={14} className="animate-spin" /> Cargando…
        </p>
      ) : (
        <form onSubmit={guardar} className="space-y-3">
          <p className="font-medium text-sm text-slate-800 dark:text-slate-100 truncate">{conceptoLimpio(item)}</p>
          <label className="block">
            <span className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
              Importe de la {esCobro ? 'deuda' : esRemito ? 'boleta (remito)' : 'boleta'}
            </span>
            <input type="number" inputMode="decimal" min="0" step="any" autoFocus className={inputCls} value={form.monto} onChange={set('monto')} />
          </label>
          {!esRemito && !esCobro && (
            <div className="grid grid-cols-2 gap-2">
              <label className="block">
                <span className="block text-xs text-slate-500 dark:text-slate-400 mb-1">Percepción IVA</span>
                <input
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="any"
                  className={inputCls}
                  value={form.percepcion_iva}
                  onChange={set('percepcion_iva')}
                  placeholder="0,00"
                />
              </label>
              <label className="block">
                <span className="block text-xs text-slate-500 dark:text-slate-400 mb-1">Ingresos Brutos</span>
                <input
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="any"
                  className={inputCls}
                  value={form.ingresos_brutos}
                  onChange={set('ingresos_brutos')}
                  placeholder="0,00"
                />
              </label>
            </div>
          )}
          <div className="text-xs text-slate-500 dark:text-slate-400 space-y-0.5">
            {boleta.pagado > 0.005 && (
              <p>
                Ya pagado: <span className="tabular-nums">{fmt(boleta.pagado)}</span>
              </p>
            )}
            <p>
              Queda pendiente en la Caja:{' '}
              <span className={`tabular-nums font-semibold ${saldoNuevo <= 0.005 ? 'text-green-700 dark:text-green-400' : ''}`}>
                {fmt(Math.max(0, saldoNuevo))}
              </span>
            </p>
            <p>El cambio se guarda en la {esCobro ? 'deuda' : 'boleta'} del subrubro.</p>
          </div>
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
              disabled={monto <= 0 || guardando}
              className="flex-1 min-h-11 bg-blue-600 text-white py-2 rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-40 flex items-center justify-center gap-1.5"
            >
              {guardando ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />} Guardar
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
}
