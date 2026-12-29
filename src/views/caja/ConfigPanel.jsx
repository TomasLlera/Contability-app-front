import { useState } from 'react';
import { Plus, Trash2, Users, ShoppingCart, Check, Link2, ChevronDown } from 'lucide-react';
import { EntityIcon } from '../../icons';
import Modal from '../../components/Modal';
import { inputCls, selectCls } from './estilos';

export default function ConfigPanel({ config, rubros, allRubros, onSave, onClose }) {
  const [empleados, setEmpleados] = useState(config.empleados || []);
  const [proveedores, setProveedores] = useState(config.proveedores || []);
  const [nuevoEmp, setNuevoEmp] = useState('');
  const [nuevoProv, setNuevoProv] = useState('');
  const [nuevoProvSub, setNuevoProvSub] = useState('');
  const [rubrosSync, setRubrosSync] = useState(config.rubros_sync || []);
  const [diasAnticipacion, setDiasAnticipacion] = useState(config.dias_anticipacion_caja ?? 3);
  const [syncOpen, setSyncOpen] = useState((config.rubros_sync || []).length === 0);
  const [empleadosOpen, setEmpleadosOpen] = useState((config.empleados || []).length === 0);
  const [proveedoresOpen, setProveedoresOpen] = useState((config.proveedores || []).length === 0);

  // Subrubros cuyo rubro ya está sincronizado: sus proveedores aparecen solos.
  const subrubrosSincronizadosIds = new Set(rubros.filter(s => rubrosSync.includes(s.rubro_id)).map(s => s.id));
  const proveedoresVisibles = proveedores.map((p, i) => ({ p, i })).filter(({ p }) => !p.subrubro_id || !subrubrosSincronizadosIds.has(p.subrubro_id));
  const subrubrosVinculables = rubros.filter(s => !rubrosSync.includes(s.rubro_id));

  const addEmpleado = () => {
    if (!nuevoEmp.trim()) return;
    setEmpleados(prev => [...prev, { nombre: nuevoEmp.trim() }]);
    setNuevoEmp('');
  };

  const addProveedor = () => {
    if (!nuevoProv.trim() && !nuevoProvSub) return;
    if (nuevoProvSub) {
      const sub = rubros.find(r => String(r.id) === nuevoProvSub);
      setProveedores(prev => [...prev, { nombre: sub?.nombre || nuevoProvSub, subrubro_id: Number(nuevoProvSub) }]);
      setNuevoProvSub('');
    } else {
      setProveedores(prev => [...prev, { nombre: nuevoProv.trim(), subrubro_id: null }]);
      setNuevoProv('');
    }
  };

  const toggleRubroSync = rubroId => {
    setRubrosSync(prev => (prev.includes(rubroId) ? prev.filter(id => id !== rubroId) : [...prev, rubroId]));
  };

  const handleSave = async () => {
    try {
      await onSave({ empleados, proveedores, rubros_sync: rubrosSync, dias_anticipacion_caja: Number(diasAnticipacion) });
      onClose();
    } catch {
      // error ya mostrado por handleSaveConfig
    }
  };

  return (
    // Modal: en mobile queda full-screen y el botón de guardar se fija al pie, sin recorrer
    // empleados y proveedores enteros para llegar.
    <Modal
      title="Configurar Caja"
      size="md"
      onClose={onClose}
      footer={
        <button
          onClick={handleSave}
          className="w-full min-h-11 bg-blue-600 text-white py-2.5 rounded-lg text-sm font-medium hover:bg-blue-700 flex items-center justify-center gap-2"
        >
          <Check size={15} /> Guardar configuración
        </button>
      }
    >
      <div>
        <div className="mb-5 bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800 rounded-xl overflow-hidden">
          <button
            type="button"
            onClick={() => setSyncOpen(v => !v)}
            className="w-full flex items-center justify-between gap-2 p-4 text-left hover:bg-blue-100/50 dark:hover:bg-blue-900/30 transition-colors"
          >
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-blue-700 dark:text-blue-400 flex items-center gap-1.5">
                <Link2 size={13} /> Sincronizar vencimientos
              </h3>
              {!syncOpen && (
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                  {rubrosSync.length === 0
                    ? 'Sin rubros sincronizados'
                    : `${rubrosSync.length} ${rubrosSync.length === 1 ? 'rubro' : 'rubros'} · ${diasAnticipacion} ${Number(diasAnticipacion) === 1 ? 'día' : 'días'} de anticipación`}
                </p>
              )}
            </div>
            <ChevronDown size={16} className={`text-blue-600 dark:text-blue-400 shrink-0 transition-transform ${syncOpen ? 'rotate-180' : ''}`} />
          </button>
          {syncOpen && (
            <div className="px-4 pb-4 -mt-1">
              <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">
                Las boletas de estos rubros aparecerán automáticamente en la caja cuando estén por vencer.
              </p>
              {allRubros.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">No hay rubros disponibles.</p>
              ) : (
                allRubros.map(r => (
                  <label key={r.id} className="flex items-center gap-2 py-1.5 cursor-pointer">
                    <input type="checkbox" className="accent-blue-600" checked={rubrosSync.includes(r.id)} onChange={() => toggleRubroSync(r.id)} />
                    <span className="text-sm text-slate-700 dark:text-slate-200 inline-flex items-center gap-1">
                      <EntityIcon value={r.icon} size={14} /> {r.nombre}
                    </span>
                  </label>
                ))
              )}
              {rubrosSync.length > 0 && (
                <div className="mt-3 pt-3 border-t border-blue-200 dark:border-blue-800">
                  <label className="text-xs text-slate-500 dark:text-slate-400 block mb-1">Días de anticipación</label>
                  <div className="flex items-center gap-2">
                    {/* numeric y no decimal: son días enteros, sin separador. */}
                    <input
                      type="number"
                      inputMode="numeric"
                      min="0"
                      max="30"
                      value={diasAnticipacion}
                      onChange={e => setDiasAnticipacion(e.target.value)}
                      className="w-20 border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-800 dark:text-slate-100 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                    <span className="text-xs text-slate-500">días antes del vencimiento</span>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="mb-5">
          <button type="button" onClick={() => setEmpleadosOpen(v => !v)} className="w-full flex items-center justify-between gap-2 mb-2 text-left">
            <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
              <Users size={13} className="text-green-700 dark:text-green-400" /> Empleados
              {!empleadosOpen && empleados.length > 0 && <span className="text-xs font-normal text-slate-500 dark:text-slate-400">· {empleados.length}</span>}
            </h3>
            <ChevronDown size={15} className={`text-slate-500 dark:text-slate-400 shrink-0 transition-transform ${empleadosOpen ? 'rotate-180' : ''}`} />
          </button>
          {empleadosOpen && (
            <>
              <div className="space-y-1.5 mb-2">
                {empleados.map((e, i) => (
                  <div key={i} className="flex items-center gap-2 bg-slate-50 dark:bg-slate-700 rounded-lg px-3 py-1.5">
                    <span className="flex-1 text-sm text-slate-700 dark:text-slate-200">{e.nombre}</span>
                    <button
                      onClick={() => setEmpleados(prev => prev.filter((_, j) => j !== i))}
                      aria-label={`Quitar ${e.nombre}`}
                      className="tap shrink-0 text-slate-500 dark:text-slate-400 hover:text-red-500"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                ))}
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  className={inputCls}
                  placeholder="Nombre del empleado"
                  value={nuevoEmp}
                  onChange={e => setNuevoEmp(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && addEmpleado()}
                />
                <button
                  onClick={addEmpleado}
                  aria-label="Agregar empleado"
                  className="shrink-0 w-11 flex items-center justify-center bg-green-600 text-white rounded-lg hover:bg-green-700"
                >
                  <Plus size={17} />
                </button>
              </div>
            </>
          )}
        </div>

        <div className="mb-5">
          <button type="button" onClick={() => setProveedoresOpen(v => !v)} className="w-full flex items-center justify-between gap-2 mb-2 text-left">
            <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
              <ShoppingCart size={13} className="text-red-600 dark:text-red-400" /> Proveedores
              {!proveedoresOpen && proveedoresVisibles.length > 0 && (
                <span className="text-xs font-normal text-slate-500 dark:text-slate-400">· {proveedoresVisibles.length}</span>
              )}
            </h3>
            <ChevronDown size={15} className={`text-slate-500 dark:text-slate-400 shrink-0 transition-transform ${proveedoresOpen ? 'rotate-180' : ''}`} />
          </button>
          {proveedoresOpen && (
            <>
              {proveedores.length > proveedoresVisibles.length && (
                <p className="text-xs text-slate-500 dark:text-slate-400 mb-2 italic">
                  {proveedores.length - proveedoresVisibles.length} oculto{proveedores.length - proveedoresVisibles.length === 1 ? '' : 's'} (ya sincronizado
                  {proveedores.length - proveedoresVisibles.length === 1 ? '' : 's'} por rubro)
                </p>
              )}
              <div className="space-y-1.5 mb-2">
                {proveedoresVisibles.map(({ p, i }) => (
                  <div key={i} className="flex items-center gap-2 bg-slate-50 dark:bg-slate-700 rounded-lg px-3 py-1.5">
                    <span className="flex-1 text-sm text-slate-700 dark:text-slate-200">{p.nombre}</span>
                    {p.subrubro_id && <span className="text-xs text-blue-600 dark:text-blue-400">vinculado</span>}
                    <button
                      onClick={() => setProveedores(prev => prev.filter((_, j) => j !== i))}
                      aria-label={`Quitar ${p.nombre}`}
                      className="tap shrink-0 text-slate-500 dark:text-slate-400 hover:text-red-500"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                ))}
              </div>
              <div className="mb-2">
                <label className="text-xs text-slate-500 dark:text-slate-400 mb-1 block">Vincular a un subrubro existente</label>
                <div className="flex gap-2">
                  <select className={selectCls} value={nuevoProvSub} onChange={e => setNuevoProvSub(e.target.value)}>
                    <option value="">— Elegir subrubro —</option>
                    {subrubrosVinculables.map(r => (
                      <option key={r.id} value={r.id}>
                        {r.nombre}
                      </option>
                    ))}
                  </select>
                  <button
                    onClick={addProveedor}
                    disabled={!nuevoProvSub}
                    aria-label="Vincular subrubro"
                    className="shrink-0 w-11 flex items-center justify-center bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-40"
                  >
                    <Plus size={17} />
                  </button>
                </div>
              </div>
              <div>
                <label className="text-xs text-slate-500 dark:text-slate-400 mb-1 block">O agregar manualmente</label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    className={inputCls}
                    placeholder="Nombre del proveedor"
                    value={nuevoProv}
                    onChange={e => setNuevoProv(e.target.value)}
                    onKeyDown={e => e.key === 'Enter' && addProveedor()}
                  />
                  <button
                    onClick={addProveedor}
                    disabled={!nuevoProv.trim()}
                    aria-label="Agregar proveedor"
                    className="shrink-0 w-11 flex items-center justify-center bg-red-500 text-white rounded-lg hover:bg-red-600 disabled:opacity-40"
                  >
                    <Plus size={17} />
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </Modal>
  );
}
