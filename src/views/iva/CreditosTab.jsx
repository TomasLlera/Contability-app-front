import { useState } from 'react';
import { fmtFecha } from '../../utils/fecha';
import { confirmar } from '../../utils/confirmar';
import { getErrorMsg } from '../../api';
import InfoTooltip from '../../components/InfoTooltip';
import { Plus, Trash2, ChevronDown, X, Pencil, Check } from 'lucide-react';
import toast from 'react-hot-toast';
import { fmtMoneda as fmt } from '../../utils/formato';
import { labelMes, hoy } from './ayudas';
import { TH_MUTED } from './estilos';
import { TextoTruncado } from './celdas';

// Misma grilla para créditos fiscales, con una columna extra de acciones: además de
// eliminar se pueden editar, así que hacen falta dos botones por fila.
const GRID_CREDITOS = 'grid grid-cols-[4.9rem_1fr_auto_3rem] sm:grid-cols-[7rem_1fr_auto_3.5rem] gap-2';

// Créditos fiscales: carga manual por mes, misma mecánica que Ventas pero con
// edición además de borrado (son ajustes contables que suelen corregirse). El
// acumulado del mes se resta del saldo en la tabla de arriba.
export default function CreditosTab({ isViewer, mesesCreditos, creditosPorMes, onAdd, onUpdate, onDelete, totalCreditos }) {
  const [fecha, setFecha] = useState(hoy());
  const [monto, setMonto] = useState('');
  const [concepto, setConcepto] = useState('');
  const [saving, setSaving] = useState(false);
  const [editando, setEditando] = useState(null); // id en edición | null
  const [abiertos, setAbiertos] = useState(() => new Set([hoy().slice(0, 7)]));

  const toggleMes = mes =>
    setAbiertos(prev => {
      const next = new Set(prev);
      next.has(mes) ? next.delete(mes) : next.add(mes);
      return next;
    });

  const agregar = async e => {
    e.preventDefault();
    if (saving) return;
    if (!monto || Number(monto) <= 0) {
      toast.error('Ingresá un monto válido');
      return;
    }
    setSaving(true);
    try {
      await onAdd({ fecha, monto, concepto });
      setMonto('');
      setConcepto('');
    } catch (err) {
      toast.error(getErrorMsg(err));
    } finally {
      setSaving(false);
    }
  };

  const eliminar = async id => {
    const c = Object.values(creditosPorMes)
      .flat()
      .find(x => x.id === id);
    if (
      !(await confirmar({
        message: c ? `¿Eliminar el crédito fiscal de ${fmt(c.monto)}?` : '¿Eliminar este crédito fiscal?',
        detail: 'El saldo del mes se recalcula.',
        confirmLabel: 'Eliminar',
      }))
    )
      return;
    onDelete(id);
  };

  const inputCls =
    'bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-600 rounded-lg px-3 py-2 text-sm text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-blue-500';

  return (
    <div className="space-y-5">
      {!isViewer && (
        <form onSubmit={agregar} className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-4">
          <div className="grid grid-cols-1 sm:grid-cols-[auto_1fr_1fr_auto] gap-3 items-end">
            <div>
              <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">Fecha</label>
              <input type="date" value={fecha} onChange={e => setFecha(e.target.value)} className={inputCls} />
            </div>
            <div>
              <label className="flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400 mb-1">
                Monto del crédito
                <InfoTooltip text="Se acumula con los demás créditos del mismo mes y se resta del saldo mensual de IVA. Cargalo en positivo: la resta la hace el cálculo." />
              </label>
              <input
                type="number"
                inputMode="decimal"
                min="0"
                step="0.01"
                value={monto}
                onChange={e => setMonto(e.target.value)}
                placeholder="0"
                className={`w-full ${inputCls}`}
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">Concepto (opcional)</label>
              <input
                type="text"
                value={concepto}
                onChange={e => setConcepto(e.target.value)}
                placeholder="Saldo técnico, retención sufrida…"
                className={`w-full ${inputCls}`}
              />
            </div>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center justify-center gap-1.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium rounded-lg px-4 py-2 transition-colors disabled:opacity-40"
            >
              <Plus size={15} /> {saving ? 'Guardando…' : 'Agregar'}
            </button>
          </div>
        </form>
      )}

      <p className="text-sm text-slate-500">
        Total créditos fiscales: <strong className="text-indigo-600 dark:text-indigo-400">{fmt(totalCreditos)}</strong>
      </p>

      {mesesCreditos.length === 0 ? (
        <p className="text-sm text-slate-500 dark:text-slate-400 text-center py-8">
          Todavía no hay créditos fiscales cargados. Los meses sin créditos restan $0.
        </p>
      ) : (
        <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden">
          <div
            className={`${GRID_CREDITOS} sticky top-0 z-10 px-3 py-2 bg-slate-100 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-700 ${TH_MUTED}`}
          >
            <span>Fecha</span>
            <span>Concepto</span>
            <span className="text-right">Monto</span>
            <span />
          </div>

          {mesesCreditos.map(mes => {
            const filas = creditosPorMes[mes] || [];
            const sub = filas.reduce((s, c) => s + (c.monto || 0), 0);
            const abierto = abiertos.has(mes);

            return (
              <div key={mes}>
                <button
                  type="button"
                  onClick={() => toggleMes(mes)}
                  className="w-full flex items-center gap-2 px-3 py-2 border-t border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-900/40 hover:bg-slate-100 dark:hover:bg-slate-900/70 transition-colors text-left"
                >
                  <ChevronDown size={15} className={`text-slate-500 dark:text-slate-400 shrink-0 transition-transform ${abierto ? '' : '-rotate-90'}`} />
                  <span className="text-sm font-semibold text-slate-700 dark:text-slate-200 truncate">{labelMes(mes)}</span>
                  <span className="text-xs text-slate-500 dark:text-slate-400 shrink-0">({filas.length})</span>
                  <span className="ml-auto text-sm font-bold text-indigo-600 dark:text-indigo-400 tabular-nums shrink-0">{fmt(sub)}</span>
                </button>

                <div className={`grid transition-[grid-template-rows] duration-200 ease-out ${abierto ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`}>
                  <div className="overflow-hidden">
                    {filas.map(c =>
                      editando === c.id ? (
                        <CreditoEditRow
                          key={c.id}
                          credito={c}
                          onCancel={() => setEditando(null)}
                          onSave={async payload => {
                            await onUpdate(c.id, payload);
                            setEditando(null);
                          }}
                        />
                      ) : (
                        <div
                          key={c.id}
                          className={`${GRID_CREDITOS} items-center px-3 py-1.5 border-t border-slate-100 dark:border-slate-700/60 group hover:bg-slate-50 dark:hover:bg-slate-700/30`}
                        >
                          <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums truncate">{fmtFecha(c.fecha)}</span>
                          <span className="min-w-0">
                            <TextoTruncado texto={c.concepto} className="text-sm text-slate-700 dark:text-slate-200" />
                          </span>
                          <span className="text-sm text-right tabular-nums whitespace-nowrap text-indigo-600 dark:text-indigo-400">{fmt(c.monto)}</span>
                          <span className="flex items-center justify-end gap-1">
                            {!isViewer && (
                              <>
                                <button
                                  onClick={() => setEditando(c.id)}
                                  title="Editar"
                                  aria-label="Editar"
                                  className="text-slate-300 hover:text-blue-500 [@media(hover:hover)]:opacity-0 group-hover:opacity-100 focus:opacity-100 transition"
                                >
                                  <Pencil size={13} />
                                </button>
                                <button
                                  onClick={() => eliminar(c.id)}
                                  title="Eliminar"
                                  aria-label="Eliminar"
                                  className="text-slate-300 hover:text-red-500 [@media(hover:hover)]:opacity-0 group-hover:opacity-100 focus:opacity-100 transition"
                                >
                                  <Trash2 size={14} />
                                </button>
                              </>
                            )}
                          </span>
                        </div>
                      )
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// Edición en la propia fila: son tres campos cortos, abrir un modal para eso
// obligaría a perder de vista el resto del mes.
function CreditoEditRow({ credito, onSave, onCancel }) {
  const [fecha, setFecha] = useState(credito.fecha || hoy());
  const [monto, setMonto] = useState(String(credito.monto ?? ''));
  const [concepto, setConcepto] = useState(credito.concepto || '');
  const [saving, setSaving] = useState(false);

  const guardar = async () => {
    if (saving) return;
    if (!monto || Number(monto) <= 0) {
      toast.error('Ingresá un monto válido');
      return;
    }
    setSaving(true);
    try {
      await onSave({ fecha, monto, concepto });
    } catch (err) {
      toast.error(getErrorMsg(err));
    } finally {
      setSaving(false);
    }
  };

  const cls =
    'w-full bg-white dark:bg-slate-900 border border-blue-300 dark:border-blue-700 rounded-md px-1.5 py-1 text-xs text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-blue-500';

  return (
    <div className={`${GRID_CREDITOS} items-center px-3 py-1.5 border-t border-slate-100 dark:border-slate-700/60 bg-blue-50/50 dark:bg-blue-900/10`}>
      <input type="date" value={fecha} onChange={e => setFecha(e.target.value)} className={cls} />
      <input type="text" value={concepto} onChange={e => setConcepto(e.target.value)} placeholder="Concepto" className={cls} />
      <input
        type="number"
        inputMode="decimal"
        min="0"
        step="0.01"
        value={monto}
        onChange={e => setMonto(e.target.value)}
        className={`${cls} text-right tabular-nums w-28`}
      />
      <span className="flex items-center justify-end gap-1">
        <button
          onClick={guardar}
          disabled={saving}
          title="Guardar"
          aria-label="Guardar"
          className="text-emerald-700 dark:text-emerald-400 hover:text-emerald-700 disabled:opacity-40"
        >
          <Check size={14} />
        </button>
        <button
          onClick={onCancel}
          disabled={saving}
          title="Cancelar"
          aria-label="Cancelar"
          className="text-slate-500 dark:text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 disabled:opacity-40"
        >
          <X size={14} />
        </button>
      </span>
    </div>
  );
}
