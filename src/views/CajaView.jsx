import { useState, useEffect, useRef, useId } from 'react';
import { cajaApi, subrubrosApi, bancosApi, newIdemKey } from '../api';
import {
  Plus,
  Trash2,
  Pencil,
  ChevronLeft,
  ChevronRight,
  Users,
  ShoppingCart,
  Banknote,
  ArrowLeftRight,
  Star,
  Clock,
  Wallet,
  Settings,
  X,
  Check,
  Link2,
  ChevronDown,
  RefreshCw,
  Loader2,
  Eye,
  EyeOff,
  FileSpreadsheet,
  ExternalLink,
  HandCoins,
  HelpCircle,
  Percent,
  Coins,
  Receipt,
  RotateCcw,
  Sigma,
} from 'lucide-react';
import toast from 'react-hot-toast';
import SumatoriaMovForm from '../components/SumatoriaMovForm';
import SaldosCuentaModal from '../components/SaldosCuentaModal';
import MovimientoBancoModal from '../components/MovimientoBancoModal';
import { BancoBadge, BancoSelect } from '../components/BancoBadge';
import useBancos from '../hooks/useBancos';
import { EntityIcon } from '../icons';
import ConfirmModal from '../components/ConfirmModal';
import CajaExportModal from '../components/CajaExportModal';
import InfoTooltip from '../components/InfoTooltip';
import RowActions from '../components/RowActions';
import Modal from '../components/Modal';
import { hoyAR, sumarDias, fmtFechaCorta as fmtFechaCortaAR } from '../utils/fecha';
import { confirmar } from '../utils/confirmar';
import { useIsMobile } from '../hooks/useMediaQuery';
import { fmtMoneda, fmtPct } from '../utils/formato';

const fmt = fmtMoneda;
// "Hoy" en Argentina: con UTC, entre las 21 y las 24 la Caja abría en el día siguiente.
const todayStr = () => hoyAR();
const addDays = sumarDias;
const formatFecha = dateStr => {
  const d = new Date(dateStr + 'T00:00:00');
  const s = d.toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long' });
  return s.charAt(0).toUpperCase() + s.slice(1);
};
// Versión compacta para pantallas angostas: "Mié 13 jul" en vez de "Miércoles, 13 de julio".
const formatFechaMobile = dateStr => {
  const d = new Date(dateStr + 'T00:00:00');
  const s = d.toLocaleDateString('es-AR', { weekday: 'short', day: 'numeric', month: 'short' });
  return s.charAt(0).toUpperCase() + s.slice(1);
};
const formatFechaCorta = fmtFechaCortaAR;
const inputCls =
  'w-full border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-800 dark:text-slate-100 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500';
const selectCls = inputCls;

// Botón del toolbar de la Caja. Mobile: columna ícono + etiqueta, repartiéndose
// el ancho a 44px de alto. Desktop: el ícono solo de siempre.
const toolbarBtn =
  'flex-1 sm:flex-none min-h-11 sm:w-auto sm:h-auto sm:p-2 flex flex-col sm:flex-row items-center justify-center gap-0.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 shrink-0';
const toolbarLbl = 'sm:hidden text-xs leading-none font-medium';

function ConfigPanel({ config, rubros, allRubros, onSave, onClose }) {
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

// Formulario de entrada, en un <Modal> con los botones fijos al pie: en línea, en mobile
// Guardar quedaría debajo de la bottom navigation.
// Orden: tipo → concepto → monto → método → (opcional) vincular a subrubro.
function EntryForm({
  fecha,
  onSave,
  onCancel,
  initial,
  tipoForzado,
  empleadosList,
  proveedoresList,
  rubros,
  allSubrubros,
  onElegirSumatoria,
  cargadosHoy = [],
}) {
  const uid = useId();
  const [tipo, setTipo] = useState(tipoForzado || initial?.tipo || 'gasto');
  const [concepto, setConcepto] = useState(initial?.concepto || '');
  const [monto, setMonto] = useState(initial?.monto || '');
  // Si el initial trae metodo=null (gasto auto-sincronizado), preservar null para
  // que el usuario lo elija explícitamente — sin defaultearlo a 'efectivo'.
  const [metodo, setMetodo] = useState(initial && 'metodo' in initial ? initial.metodo : 'efectivo');
  const [esEspecial, setEsEspecial] = useState(initial?.es_especial || false);
  // Multi-banco: banco de la transferencia (el del ítem o el predeterminado). Solo se
  // muestra con 2 o más bancos activos; con uno, el backend asigna el único.
  const { activos: bancosActivos, multi: multiBanco, bancoDe, bancoPara } = useBancos();
  const [bancoElegido, setBancoElegido] = useState(initial?.banco_id ?? null);
  // Errores visibles tras intentar guardar.
  const [errores, setErrores] = useState({});
  const conceptoRef = useRef(null);
  const montoRef = useRef(null);

  // Anti doble-clic: bloqueo síncrono (ref) + estado para deshabilitar/spinner.
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  // Clave de idempotencia estable por apertura del formulario.
  const idemKeyRef = useRef(null);
  if (idemKeyRef.current === null) idemKeyRef.current = newIdemKey();

  const [vincularOpen, setVincularOpen] = useState(false);
  const [rubroSel, setRubroSel] = useState('');
  const [subrubroSel, setSubrubroSel] = useState('');
  // Banco preseleccionado: el del ítem; si no, el por defecto del subrubro vinculado
  // (si sigue activo); si no, el predeterminado.
  const subParaBanco = allSubrubros.find(s => String(s.id) === String(subrubroSel || initial?.subrubro_id || ''));
  const bancoId = bancoElegido ?? bancoPara(subParaBanco?.banco_default_id);
  const [facturasSub, setFacturasSub] = useState([]);
  const [facturaSel, setFacturaSel] = useState('');
  const [loadingFacturas, setLoadingFacturas] = useState(false);

  const subrubrosDel = rubroSel ? allSubrubros.filter(s => String(s.rubro_id) === rubroSel) : [];

  // Elegir subrubro carga sus boletas pendientes. Un subrubro Sumatoria no tiene
  // boletas: la carga pasa a su propio formulario (concepto + método), conservando
  // lo que ya se escribió.
  const elegirSubrubro = id => {
    const subSel = id ? allSubrubros.find(s => String(s.id) === String(id)) : null;
    if (subSel?.tipo_subrubro === 'sumatoria' && onElegirSumatoria) {
      onElegirSumatoria(subSel, { monto, metodo });
      return;
    }
    setSubrubroSel(id);
    setFacturaSel('');
    setFacturasSub([]);
    if (!id) return;
    setLoadingFacturas(true);
    cajaApi
      .getFacturasPendientes(id)
      .then(setFacturasSub)
      .catch(() => setFacturasSub([]))
      .finally(() => setLoadingFacturas(false));
  };

  const handleFacturaSel = id => {
    setFacturaSel(id);
    if (id) {
      const f = facturasSub.find(f => String(f.id) === id);
      if (f) setMonto(f.saldo ?? f.monto);
    }
  };

  const lista = tipo === 'empleado' ? empleadosList : tipo === 'gasto' ? proveedoresList : [];
  const isMobile = useIsMobile();
  // Alta de cajas de empleados: se cargan varias seguidas, así que el formulario queda
  // abierto después de guardar. Los ya cargados hoy se marcan para no repetirlos.
  const sigueAbierto = tipo === 'empleado' && !initial;
  const yaCargado = nombre => sigueAbierto && cargadosHoy.includes(nombre);
  // Botones de la lista (mobile): filtrados por lo escrito. Elegido uno, queda
  // marcado entre los demás para poder cambiarlo con un toque.
  const filtroLista = concepto.trim().toLowerCase();
  const elegidoDeLista = lista.some(i => i.nombre === concepto);
  const sugerencias = (filtroLista && !elegidoDeLista ? lista.filter(i => (i.nombre || '').toLowerCase().includes(filtroLista)) : lista).slice(0, 30);

  // El monto de un ítem vinculado vive en dos lugares (Caja y subrubro): no se edita
  // acá, que lo desincronizaba. El backend también lo rechaza.
  const montoBloqueado = !initial
    ? null
    : initial.origen === 'subrubro'
      ? 'Este pago se cargó en el subrubro: el monto se edita desde ahí.'
      : initial.confirmado === true && initial.pago_mov_id != null
        ? 'Pago confirmado: revertí la confirmación para cambiar el monto.'
        : initial.confirmado === false && initial.movimiento_id != null
          ? 'Para pagar una parte usá "Pago parcial"; para corregir el importe de la boleta, "Editar boleta" (menú de la fila).'
          : null;

  // Un solo campo para el concepto: escribir libre o elegir de la lista (datalist).
  const handleConcepto = val => {
    setConcepto(val);
    if (errores.concepto) setErrores(e => ({ ...e, concepto: null }));
    // Proveedor vinculado a un subrubro → lo auto-selecciona (y carga sus boletas).
    const prov = proveedoresList.find(p => p.nombre === val);
    const sub = prov?.subrubro_id ? allSubrubros.find(s => s.id === prov.subrubro_id) : null;
    if (sub && tipo === 'gasto' && !initial) {
      setVincularOpen(true);
      setRubroSel(String(sub.rubro_id));
      elegirSubrubro(String(sub.id));
    }
  };

  const handleSubmit = async e => {
    e.preventDefault();
    if (savingRef.current) return;
    const nuevosErrores = {
      concepto: !concepto.trim() ? (tipo === 'empleado' ? 'Ingresá el nombre del empleado' : 'Ingresá el concepto o proveedor') : null,
      monto: !Number(monto) ? 'Ingresá un monto mayor a 0' : null,
    };
    if (nuevosErrores.concepto || nuevosErrores.monto) {
      setErrores(nuevosErrores);
      (nuevosErrores.concepto ? conceptoRef : montoRef).current?.focus();
      return;
    }
    const data = {
      // Al editar se conserva la fecha del ítem: editarlo mirando otro día lo mudaba
      // a ese día (un pendiente arrastrado, por ejemplo, saltaba a la fecha vista).
      fecha: initial?.fecha ?? fecha,
      tipo,
      concepto: concepto.trim(),
      monto: Number(monto),
      metodo,
      es_especial: esEspecial,
      // Solo se manda si se eligió (multi-banco): si no, el backend conserva / asigna.
      ...(metodo === 'transferencia' && multiBanco && bancoId != null ? { banco_id: bancoId } : {}),
      idempotency_key: idemKeyRef.current,
    };
    if (subrubroSel) {
      data.subrubro_id = Number(subrubroSel);
      if (facturaSel) data.movimiento_id = Number(facturaSel);
    }
    savingRef.current = true;
    setSaving(true);
    try {
      await onSave(data);
      // Cajas de empleados (alta): se cargan varias seguidas y cada una es de otro
      // empleado. El formulario queda abierto y limpio (método y banco se conservan);
      // el resto de las altas las cierra el padre.
      if (sigueAbierto) {
        setConcepto('');
        setMonto('');
        setErrores({});
        idemKeyRef.current = newIdemKey();
        savingRef.current = false;
        setSaving(false);
        if (!isMobile) conceptoRef.current?.focus();
      }
    } catch {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const TIPOS_FORM = [
    { value: 'empleado', label: 'Empleado' },
    { value: 'gasto', label: 'Gasto' },
    { value: 'ingreso_extra', label: 'Ingreso extra' },
  ];
  const TITULOS = { empleado: 'Caja de empleado', gasto: 'Gasto o pago a proveedor', ingreso_extra: 'Ingreso extra' };

  const esGastoNuevo = tipo === 'gasto' && !initial;
  const labelCls = 'block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1';
  const errCls = 'mt-1 text-xs text-red-600 dark:text-red-400';
  const conError = campo => (errores[campo] ? 'border-red-400 dark:border-red-500 focus:ring-red-500' : '');

  return (
    <Modal
      title={initial ? `Editar — ${TITULOS[tipo] || 'movimiento'}` : TITULOS[tipo] || 'Nuevo movimiento'}
      size="md"
      onClose={saving ? undefined : onCancel}
      closeOnBackdrop={false}
      footer={
        <div className="flex gap-2">
          <button
            type="button"
            onClick={onCancel}
            disabled={saving}
            className="flex-1 min-h-11 bg-white dark:bg-slate-700 border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 py-2 rounded-lg text-sm font-medium disabled:opacity-40"
          >
            {sigueAbierto ? 'Listo' : 'Cancelar'}
          </button>
          <button
            type="submit"
            form={`${uid}-form`}
            disabled={saving}
            className="flex-1 min-h-11 bg-blue-600 text-white py-2 rounded-lg text-sm font-semibold hover:bg-blue-700 disabled:opacity-60 flex items-center justify-center gap-1.5"
          >
            {saving && <Loader2 size={14} className="animate-spin" />}
            {saving ? 'Guardando...' : sigueAbierto ? 'Guardar y seguir' : 'Guardar'}
          </button>
        </div>
      }
    >
      <form id={`${uid}-form`} onSubmit={handleSubmit} noValidate className="space-y-4">
        {!tipoForzado && (
          <div role="radiogroup" aria-label="Tipo" className="flex rounded-lg bg-slate-100 dark:bg-slate-700/60 p-0.5 text-sm font-medium">
            {TIPOS_FORM.map(t => (
              <button
                key={t.value}
                type="button"
                role="radio"
                aria-checked={tipo === t.value}
                onClick={() => {
                  setTipo(t.value);
                  setConcepto('');
                  setRubroSel('');
                  setSubrubroSel('');
                  setFacturasSub([]);
                  setFacturaSel('');
                }}
                className={`flex-1 min-h-11 sm:min-h-9 rounded-md transition-colors ${tipo === t.value ? 'bg-white dark:bg-slate-600 text-slate-800 dark:text-slate-100 shadow-sm' : 'text-slate-500 dark:text-slate-300'}`}
              >
                {t.label}
              </button>
            ))}
          </div>
        )}

        <div>
          <label htmlFor={`${uid}-concepto`} className={labelCls}>
            {tipo === 'empleado' ? 'Empleado' : tipo === 'ingreso_extra' ? 'Descripción' : 'Proveedor o concepto'}
          </label>
          {/* En mobile: sin autoFocus (el teclado se abría solo y tapaba el formulario)
            y sin <datalist>, que los navegadores de celular casi no muestran. La
            lista va como botones tocables debajo del campo. */}
          <input
            id={`${uid}-concepto`}
            ref={conceptoRef}
            type="text"
            list={lista.length && !isMobile ? `${uid}-lista` : undefined}
            className={`${inputCls} ${conError('concepto')}`}
            placeholder={
              lista.length ? (isMobile ? 'Elegí abajo o escribí' : 'Escribí o elegí de la lista') : tipo === 'ingreso_extra' ? 'Ej: venta de cajas' : 'Nombre'
            }
            value={concepto}
            onChange={e => handleConcepto(e.target.value)}
            // Gastos e ingresos manuales se guardan en MAYÚSCULAS (lo hace el servidor):
            // se muestran así mientras se escribe. El placeholder queda normal.
            style={
              concepto && (tipo === 'gasto' || tipo === 'ingreso_extra') && initial?.movimiento_id == null && !initial?.origen
                ? { textTransform: 'uppercase' }
                : undefined
            }
            aria-invalid={!!errores.concepto}
            aria-describedby={errores.concepto ? `${uid}-concepto-err` : undefined}
            autoComplete="off"
            autoFocus={!initial && !isMobile}
          />
          {lista.length > 0 && !isMobile && (
            <datalist id={`${uid}-lista`}>
              {lista.map((item, i) => (
                <option key={i} value={item.nombre} />
              ))}
            </datalist>
          )}
          {isMobile && sugerencias.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label={tipo === 'empleado' ? 'Empleados' : 'Proveedores'}>
              {sugerencias.map(item => (
                <button
                  key={item.nombre}
                  type="button"
                  onClick={() => {
                    handleConcepto(item.nombre);
                    conceptoRef.current?.blur();
                  }}
                  className={`min-h-11 px-3 rounded-full border text-sm font-medium transition-colors ${
                    concepto === item.nombre
                      ? 'bg-blue-600 border-blue-600 text-white'
                      : yaCargado(item.nombre)
                        ? 'bg-green-50 dark:bg-green-950/30 border-green-300 dark:border-green-800 text-green-700 dark:text-green-400'
                        : 'bg-white dark:bg-slate-700 border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 active:bg-slate-100 dark:active:bg-slate-600'
                  }`}
                >
                  {yaCargado(item.nombre) && <Check size={13} className="inline -mt-0.5 mr-1" aria-label="ya cargado hoy" />}
                  {item.nombre}
                </button>
              ))}
            </div>
          )}
          {sigueAbierto && !isMobile && cargadosHoy.length > 0 && (
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              <Check size={11} className="inline -mt-0.5 text-green-600" /> Ya cargados hoy: {cargadosHoy.join(', ')}
            </p>
          )}
          {errores.concepto && (
            <p id={`${uid}-concepto-err`} className={errCls}>
              {errores.concepto}
            </p>
          )}
        </div>

        <div>
          <label htmlFor={`${uid}-monto`} className={labelCls}>
            Monto
          </label>
          <input
            id={`${uid}-monto`}
            ref={montoRef}
            type="number"
            inputMode="decimal"
            min="0"
            step="any"
            className={`${inputCls} text-base font-semibold tabular-nums ${conError('monto')} ${montoBloqueado ? 'opacity-60 cursor-not-allowed' : ''}`}
            placeholder="0,00"
            value={monto}
            onChange={e => {
              setMonto(e.target.value);
              if (errores.monto) setErrores(er => ({ ...er, monto: null }));
            }}
            disabled={!!montoBloqueado}
            aria-invalid={!!errores.monto}
            aria-describedby={errores.monto ? `${uid}-monto-err` : montoBloqueado ? `${uid}-monto-info` : undefined}
          />
          {errores.monto && (
            <p id={`${uid}-monto-err`} className={errCls}>
              {errores.monto}
            </p>
          )}
          {montoBloqueado && (
            <p id={`${uid}-monto-info`} className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {montoBloqueado}
            </p>
          )}
        </div>

        <div>
          <span className={labelCls} id={`${uid}-metodo`}>
            Método
          </span>
          <div role="radiogroup" aria-labelledby={`${uid}-metodo`} className="flex rounded-lg bg-slate-100 dark:bg-slate-700/60 p-0.5 text-sm font-medium">
            {[
              ['efectivo', 'Efectivo'],
              ['transferencia', 'Transferencia'],
            ].map(([v, l]) => (
              <button
                key={v}
                type="button"
                role="radio"
                aria-checked={metodo === v}
                onClick={() => setMetodo(v)}
                className={`flex-1 min-h-11 sm:min-h-9 rounded-md transition-colors ${metodo === v ? 'bg-white dark:bg-slate-600 text-slate-800 dark:text-slate-100 shadow-sm' : 'text-slate-500 dark:text-slate-300'}`}
              >
                {l}
              </button>
            ))}
          </div>
          {metodo == null && <p className="mt-1 text-xs text-amber-700 dark:text-amber-400">Sin método definido: elegí uno para poder confirmar el pago.</p>}
          {metodo === 'transferencia' && multiBanco && (
            <div className="mt-3">
              <BancoSelect
                id={`${uid}-banco`}
                opciones={bancosActivos}
                value={bancoId}
                onChange={setBancoElegido}
                bancoActual={initial?.banco_id != null ? bancoDe(initial.banco_id) : null}
              />
            </div>
          )}
        </div>

        {/* Vincular a subrubro: opcional, plegado para no alargar la carga común. */}
        {esGastoNuevo && rubros.length > 0 && (
          <div className="rounded-lg border border-slate-200 dark:border-slate-700">
            <button
              type="button"
              onClick={() => setVincularOpen(v => !v)}
              aria-expanded={vincularOpen}
              className="w-full min-h-11 flex items-center gap-2 px-3 text-left text-sm text-slate-600 dark:text-slate-300"
            >
              <Link2 size={14} className="text-blue-600 dark:text-blue-400 shrink-0" />
              <span className="flex-1">
                Registrar el pago en un subrubro <span className="text-slate-500 dark:text-slate-400">(opcional)</span>
              </span>
              <ChevronDown size={15} className={`shrink-0 transition-transform ${vincularOpen ? 'rotate-180' : ''}`} />
            </button>
            {vincularOpen && (
              <div className="px-3 pb-3 space-y-2">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <select
                    aria-label="Rubro"
                    className={selectCls}
                    value={rubroSel}
                    onChange={e => {
                      setRubroSel(e.target.value);
                      setSubrubroSel('');
                      setFacturasSub([]);
                      setFacturaSel('');
                    }}
                  >
                    <option value="">— Rubro —</option>
                    {rubros.map(r => (
                      <option key={r.id} value={r.id}>
                        {r.nombre}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Subrubro"
                    className={selectCls}
                    value={subrubroSel}
                    onChange={e => {
                      const id = e.target.value;
                      elegirSubrubro(id);
                      if (id) {
                        const sub = subrubrosDel.find(s => String(s.id) === id);
                        if (sub) setConcepto(sub.nombre);
                      }
                    }}
                    disabled={!rubroSel}
                  >
                    <option value="">— Subrubro —</option>
                    {subrubrosDel.map(s => (
                      <option key={s.id} value={s.id}>
                        {s.nombre}
                        {s.tipo_subrubro === 'sumatoria' ? ' (sumatoria)' : ''}
                      </option>
                    ))}
                  </select>
                </div>
                {subrubroSel &&
                  (loadingFacturas ? (
                    <p className="text-xs text-slate-500 flex items-center gap-1.5">
                      <Loader2 size={12} className="animate-spin" /> Cargando boletas...
                    </p>
                  ) : facturasSub.length === 0 ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400">Sin boletas pendientes.</p>
                  ) : (
                    <select aria-label="Boleta pendiente" className={selectCls} value={facturaSel} onChange={e => handleFacturaSel(e.target.value)}>
                      <option value="">— Boleta pendiente (opcional) —</option>
                      {facturasSub.map(f => (
                        <option key={f.id} value={f.id}>
                          {f.concepto || 'Sin concepto'} — {fmt(f.saldo ?? f.monto)}
                          {f.fecha_vencimiento ? ` — vence ${formatFechaCorta(f.fecha_vencimiento)}` : ''}
                        </option>
                      ))}
                    </select>
                  ))}
              </div>
            )}
          </div>
        )}

        {tipo === 'gasto' && (
          <label className="flex items-center gap-2 min-h-11 sm:min-h-0 cursor-pointer">
            <input type="checkbox" className="w-4 h-4 accent-amber-500" checked={esEspecial} onChange={e => setEsEspecial(e.target.checked)} />
            <span className="text-sm text-slate-600 dark:text-slate-300 flex items-center gap-1">
              <Star size={12} className="text-amber-600 dark:text-amber-400" /> Marcar como pago especial
            </span>
          </label>
        )}
      </form>
    </Modal>
  );
}

function MetodoBadge({ metodo }) {
  if (metodo === 'efectivo')
    return <span className="text-xs px-2 py-0.5 rounded-full bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400">Efectivo</span>;
  if (metodo === 'transferencia')
    return <span className="text-xs px-2 py-0.5 rounded-full bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400">Transf.</span>;
  return (
    <span className="text-xs px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400 border border-dashed border-amber-300 dark:border-amber-700">
      Sin definir
    </span>
  );
}

// Tipo de comprobante de respaldo del movimiento de origen (campo derivado que el
// backend adjunta desde Movimiento.documento). Los gastos manuales no tienen
// comprobante enlazado y no muestran badge.
function DocumentoBadge({ documento }) {
  // Los dos en gris: el tipo de comprobante es una etiqueta, no un estado. En
  // ámbar competía con "Sin confirmar", que sí pide acción.
  const cls = 'text-xs leading-[18px] px-1.5 rounded-full bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 font-medium';
  if (documento === 'factura') return <span className={cls}>Factura</span>;
  if (documento === 'remito') return <span className={cls}>Remito</span>;
  return null;
}

// Agrupación de la lista de pagos
// Orden fijo de secciones: primero transferencias, después efectivo y al final los
// que todavía no tienen método (auto-sync sin confirmar) para que queden a la vista
// como pendientes de definir.
const GRUPOS_METODO = [
  {
    key: 'transferencia',
    label: 'Transferencias',
    icon: ArrowLeftRight,
    color: 'text-blue-600 dark:text-blue-400',
    bg: 'bg-blue-50 dark:bg-blue-950/30',
    border: 'border-blue-200 dark:border-blue-900',
  },
  {
    key: 'efectivo',
    label: 'Efectivo',
    icon: Banknote,
    color: 'text-green-600 dark:text-green-400',
    bg: 'bg-green-50 dark:bg-green-950/30',
    border: 'border-green-200 dark:border-green-900',
  },
  {
    key: null,
    label: 'Sin método',
    icon: HelpCircle,
    color: 'text-amber-600 dark:text-amber-400',
    bg: 'bg-amber-50 dark:bg-amber-950/30',
    border: 'border-amber-200 dark:border-amber-900',
  },
];

// El sync de remitos guarda el concepto con el prefijo "Remito — " (db.js). Con el
// badge de comprobante a la vista el prefijo es redundante, y además mandaría al
// remito a la "R" al ordenar, separándolo de la factura del mismo proveedor. Se
// quita para mostrar y para ordenar; el dato en la base queda intacto.
//
// Lo mismo con las cargas de Sumatoria ("Retiro Antonela — Retiro efectivo"): la fila
// muestra el subrubro y el concepto va en su badge.
const conceptoLimpio = m => {
  const c = m.concepto || '';
  if (m.documento === 'remito') return c.replace(/^Remito\s+—\s+/, '');
  const sufijo = m.origen === 'sumatoria' && m.sumatoria?.concepto_nombre ? ` — ${m.sumatoria.concepto_nombre}` : null;
  return sufijo && c.endsWith(sufijo) ? c.slice(0, -sufijo.length) : c;
};

// sensitivity 'base' para que acentos y mayúsculas no rompan el orden
// ("Álvarez" cae junto a "Alvarez").
const collator = new Intl.Collator('es', { sensitivity: 'base', numeric: true });

// Devuelve solo los grupos con ítems, en el orden de GRUPOS_METODO y con cada grupo
// ordenado A-Z por proveedor. No muta ni filtra datos: es puro reordenamiento de
// presentación.
//
// `nombreDe` resuelve el nombre del proveedor (el subrubro vinculado, con fallback al
// concepto). Ordenar por proveedor y NO por el concepto crudo es lo que mantiene
// juntos al remito y a la factura del mismo proveedor en el mismo día: sus conceptos
// difieren ("Remito — X" vs "X"), su proveedor no.
function agruparPorMetodo(items, nombreDe) {
  const ordenar = (a, b) =>
    collator.compare(nombreDe(a), nombreDe(b)) ||
    // Mismo proveedor: factura primero, remito después. Desempate final por id para
    // que el orden sea estable entre renders.
    (a.documento === 'remito' ? 1 : 0) - (b.documento === 'remito' ? 1 : 0) ||
    a.id - b.id;

  return GRUPOS_METODO.map(g => ({ ...g, items: items.filter(m => (m.metodo || null) === g.key).sort(ordenar) })).filter(g => g.items.length > 0);
}

// Encabezado de sección de método: ícono, label, contador y subtotal del grupo.
// Sticky: con veinte gastos cargados, al scrollear se pierde de vista si lo que
// estás mirando es efectivo o transferencia. `top-14` lo deja justo debajo del
// header de la app; el fondo opaco es lo que evita que las filas se le transparenten.
function GrupoHeader({ grupo }) {
  const Icon = grupo.icon;
  const total = grupo.items.reduce((s, m) => s + (m.monto || 0), 0);
  // Transferencias con varios bancos: subtotales por banco, desplegables.
  const { multi, bancoDe } = useBancos();
  const [verBancos, setVerBancos] = useState(false);
  const porBanco =
    multi && grupo.key === 'transferencia'
      ? [...grupo.items.reduce((acc, m) => acc.set(m.banco_id ?? null, (acc.get(m.banco_id ?? null) || 0) + (m.monto || 0)), new Map())]
      : [];
  return (
    <div className={`sticky top-0 z-10 mb-2 rounded-lg border backdrop-blur-sm ${grupo.bg} ${grupo.border}`}>
      <div className="flex items-center gap-2 px-2.5 py-2">
        <Icon size={14} className={`${grupo.color} shrink-0`} />
        <span className={`text-xs font-semibold uppercase tracking-wide ${grupo.color}`}>{grupo.label}</span>
        <span className="text-xs text-slate-500 dark:text-slate-400">({grupo.items.length})</span>
        {porBanco.length > 0 && (
          <button
            type="button"
            onClick={() => setVerBancos(v => !v)}
            aria-expanded={verBancos}
            className="min-h-11 sm:min-h-0 px-1 text-xs text-blue-700 dark:text-blue-300 hover:underline inline-flex items-center gap-0.5"
          >
            por banco <ChevronDown size={12} className={`transition-transform ${verBancos ? 'rotate-180' : ''}`} />
          </button>
        )}
        <span className="ml-auto text-sm font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap tabular-nums">{fmt(total)}</span>
      </div>
      {verBancos && porBanco.length > 0 && (
        <div className="px-2.5 pb-2 space-y-1">
          {porBanco.map(([bid, sub]) => (
            <div key={bid ?? 'sin'} className="flex items-center justify-between text-xs">
              <BancoBadge banco={bancoDe(bid)} />
              <span className="font-semibold tabular-nums text-slate-600 dark:text-slate-300">{fmt(sub)}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// `bloqueoConfirmar`: motivo por el que un pendiente no se puede confirmar desde la
// vista actual (p. ej. se está mirando un día futuro). Revertir sigue permitido.
// `onPagoParcial` / `onEditarBoleta`: acciones de un pendiente vinculado a una
// factura (pagar una parte; corregir la boleta sin ir al subrubro).
function MovRow({
  m,
  onEdit,
  onDelete,
  onConfirmar,
  colorMonto,
  confirming = false,
  subrubro,
  onGoToSubrubro,
  selectable = false,
  selected = false,
  onToggleSelect,
  hideMetodo = false,
  aplicaDescuento = false,
  bloqueoConfirmar = null,
  onPagoParcial,
  onEditarBoleta,
  compacto = false,
}) {
  // Acordeón de descuento: arranca cerrado siempre (también después de confirmar) para
  // no ocupar espacio; se abre a demanda, ya sea para cargar el descuento o para
  // consultar el detalle de uno ya aplicado.
  const [descOpen, setDescOpen] = useState(false);
  const [descInput, setDescInput] = useState('');
  // Modo de carga del descuento: 'monto' = pesos fijos · 'pct' = porcentaje sobre el
  // bruto. El mismo "7" significa $7 o 7% según este toggle, así que la unidad tiene
  // que estar siempre visible al lado del input.
  const [descModo, setDescModo] = useState('monto');
  const { multi: multiBanco, bancoDe } = useBancos();
  // Cobro de deuda: ingreso auto-sincronizado con ciclo de confirmación (una deuda
  // por cobrar apunta a su movimiento de origen). Los ingresos manuales/espejo de
  // abono no llevan confirmación (confirmado null).
  const esCobro = m.tipo === 'ingreso_extra' && m.movimiento_id != null;
  const esPendiente = (m.tipo === 'gasto' || esCobro) && m.confirmado === false;
  const esConfirmado = (m.tipo === 'gasto' || esCobro) && m.confirmado === true;
  const esGasto = m.tipo === 'gasto';
  // Carga de un subrubro Sumatoria hecha desde la Caja: ya descontó del día, no tiene
  // ciclo de confirmación (ni "Pagar" ni "Sin confirmar").
  const esSumatoria = m.origen === 'sumatoria';
  const confirmable = (esGasto || esCobro) && !esSumatoria;
  // Descuento por pago ya aplicado: el ítem vale el NETO y `descuento` guarda cuánto
  // se descontó. Es lo que pinta la fila de violeta.
  const conDescuento = Number(m.descuento) > 0;
  // El acordeón se ofrece para cargar el descuento (pendiente, subrubro habilitado y
  // vinculado a una factura) o para consultar uno ya aplicado.
  const puedeDescontar = aplicaDescuento && esPendiente && m.movimiento_id != null && !bloqueoConfirmar;
  const confirmarBloqueado = esPendiente && !!bloqueoConfirmar;
  const mostrarAcordeon = puedeDescontar || conDescuento;

  // Jerarquía de color del importe (semáforo de estado):
  //   · pendiente  → ROJO. Plata que todavía debés/no cobraste: es lo que pide acción.
  //   · confirmado → VERDE. Ya está hecho.
  //   · descuento  → VIOLETA, y tiene prioridad sobre los dos anteriores: es el único
  //                  caso donde el número mostrado no es el bruto, y eso hay que
  //                  poder verlo de un vistazo aunque el pago ya esté confirmado.
  // Los ítems no confirmables (empleados, ingresos manuales) conservan el color que
  // les pasa la sección vía `colorMonto`.
  const montoColor = conDescuento
    ? 'text-purple-700 dark:text-purple-400'
    : esGasto || esCobro
      ? esPendiente
        ? 'text-red-600 dark:text-red-400'
        : 'text-green-700 dark:text-green-400'
      : colorMonto;

  const bruto = Number(m.monto_bruto ?? m.monto) || 0;
  const descRaw = Number(descInput) || 0;
  const esPct = descModo === 'pct';
  // En modo % el importe se previsualiza acá, pero el que vale es el que recalcula el
  // backend al confirmar (mismo criterio de redondeo a centavos en un solo lugar).
  const descNum = esPct ? Math.round(bruto * (descRaw / 100) * 100) / 100 : descRaw;
  const netoPreview = bruto - descNum;
  const descValido = esPct ? descRaw > 0 && descRaw < 100 : descRaw > 0 && descRaw < bruto;

  // El borde/fondo repite el semáforo del importe para que el estado se lea de lejos,
  // sin tener que buscar el badge: rojo punteado = falta confirmar, verde =
  // confirmado, violeta = con descuento aplicado.
  return (
    <div
      className={`rounded-xl border transition-colors ${
        selected
          ? 'bg-blue-50 dark:bg-blue-900/30 border-blue-400 dark:border-blue-500 ring-1 ring-blue-400/50'
          : conDescuento
            ? 'bg-purple-50 dark:bg-purple-950/30 border-purple-300 dark:border-purple-800'
            : esPendiente
              ? 'bg-red-50 dark:bg-red-950/20 border-red-300 dark:border-red-900 border-dashed'
              : // Una carga de sumatoria ya salió de la caja: se ve como un pago hecho.
                esConfirmado || esSumatoria
                ? 'bg-green-50 dark:bg-green-950/20 border-green-300 dark:border-green-900'
                : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700'
      }`}
    >
      <div
        onClick={selectable ? () => onToggleSelect(m.id) : undefined}
        className={`flex items-center gap-2 sm:gap-3 px-3 sm:px-4 py-2.5 sm:py-3 ${selectable ? 'cursor-pointer' : ''}`}
      >
        {selectable && (
          <button
            type="button"
            onClick={e => {
              e.stopPropagation();
              onToggleSelect(m.id);
            }}
            title={selected ? 'Deseleccionar' : 'Seleccionar'}
            aria-label={selected ? 'Deseleccionar' : 'Seleccionar'}
            className={`tap shrink-0 w-6 h-6 sm:w-5 sm:h-5 rounded-md border flex items-center justify-center transition-colors ${
              selected ? 'bg-blue-500 border-blue-500 text-white' : 'border-slate-300 dark:border-slate-500 text-transparent hover:border-blue-400'
            }`}
          >
            <Check size={14} className="sm:w-3 sm:h-3" />
          </button>
        )}
        <div className="flex-1 min-w-0">
          {/* El contenedor era `flex-wrap`: con un nombre largo el ícono de "ir al
            subrubro" se iba solo a una segunda línea, sin contexto. Sin wrap, el
            ícono queda siempre pegado al final del nombre y es el texto el que
            cede ancho (min-w-0). El nombre además usa dos líneas en mobile —no
            hay hover para resolver un truncado— y una sola en `sm:`, donde el
            `title` alcanza. */}
          <div className="flex items-center gap-1.5 min-w-0">
            {/* El nombre va en neutro fuerte siempre: lo que falta confirmar es justamente lo que
              hay que mirar. El estado lo dicen color y badge. */}
            <p className="text-sm font-medium line-clamp-2 sm:truncate min-w-0 text-slate-800 dark:text-slate-100" title={conceptoLimpio(m)}>
              {conceptoLimpio(m)}
            </p>
            {m.es_especial && <Star size={11} className="text-amber-600 dark:text-amber-400 shrink-0" />}
            {subrubro && onGoToSubrubro && (
              <button
                type="button"
                onClick={e => {
                  e.stopPropagation();
                  onGoToSubrubro(m);
                }}
                title={`Ir al subrubro: ${subrubro.nombre}`}
                aria-label={`Ir al subrubro: ${subrubro.nombre}`}
                className="tap shrink-0 text-slate-500 dark:text-slate-400 hover:text-blue-500 transition-colors"
              >
                <ExternalLink size={12} />
              </button>
            )}
          </div>
          <div className="flex items-center gap-1 mt-0.5 flex-wrap">
            {/* Dentro de una sección agrupada por método el badge repite lo que ya dice
              el encabezado: se omite y queda solo el tipo de comprobante y el estado. */}
            {!hideMetodo && <MetodoBadge metodo={m.metodo} />}
            {/* Multi-banco: el banco de cada transferencia. */}
            {multiBanco && m.metodo === 'transferencia' && <BancoBadge banco={bancoDe(m.banco_id)} />}
            <DocumentoBadge documento={m.documento} />
            {/* Concepto de la sumatoria con el mismo estilo que Factura/Remito: es una
              etiqueta, no un estado. */}
            {esSumatoria && m.sumatoria && (
              <span className="text-xs leading-[18px] px-1.5 rounded-full bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 font-medium truncate max-w-full">
                {m.sumatoria.concepto_nombre}
              </span>
            )}
            {esSumatoria && m.sumatoria?.descripcion && (
              <span className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-48" title={m.sumatoria.descripcion}>
                {m.sumatoria.descripcion}
              </span>
            )}
            {/* Rojo, igual que el importe y el borde: un solo código de color por estado. */}
            {esPendiente && (
              <span className="inline-flex items-center gap-1 text-xs leading-[18px] px-1.5 rounded-full bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-400 font-medium">
                <Clock size={11} /> {esCobro ? 'Sin cobrar' : 'Sin confirmar'}
              </span>
            )}
            {conDescuento && (
              <span
                title={`Descuento de ${fmt(m.descuento)}${m.descuento_pct ? ` (${m.descuento_pct}%)` : ''} aplicado sobre ${fmt(bruto)}`}
                className="text-xs leading-4.5 px-1 rounded-full bg-purple-100 dark:bg-purple-900/40 text-purple-700 dark:text-purple-300 font-medium inline-flex items-center"
              >
                {/* Solo el ícono: la fila violeta y el botón % ya lo dicen; con el badge
                  del banco el texto mandaba los badges a una segunda línea. */}
                <Percent size={11} aria-hidden />
                <span className="sr-only">Con descuento</span>
              </span>
            )}
          </div>
        </div>
        {/* En mobile el monto se apila sobre las acciones: si van todos en línea, el
          concepto se queda sin ancho y se trunca a nada. */}
        <div className="shrink-0 flex flex-col items-end gap-0.5 sm:flex-row sm:items-center sm:gap-3">
          <p className={`text-base font-bold whitespace-nowrap tabular-nums ${montoColor}`}>{fmt(m.monto)}</p>
          {/* Confirmar es LA acción diaria de la caja: se queda visible y a 44px en mobile.
            Descuento/editar/eliminar van en el menú ⋮ (en escritorio RowActions los dibuja en
            línea). gap-2 = los 8px mínimos entre dos targets táctiles adyacentes (MOBILE.md):
            con gap-1 los bordes de 44px se solapan. */}
          <div className="flex items-center gap-2 sm:gap-3">
            {/* Sumatoria: mismo chip de solo lectura que un pago confirmado (no hay
              nada que confirmar ni revertir). */}
            {esSumatoria && (
              <span
                title="Retirado de la caja"
                className="inline-flex items-center gap-1 min-h-8 px-2 rounded-lg text-xs font-semibold bg-green-100 dark:bg-green-900/40 text-green-800 dark:text-green-300 shrink-0"
              >
                <Check size={13} />
                {compacto ? <span className="sr-only">Retirado</span> : 'Retirado'}
              </span>
            )}
            {confirmable &&
              onConfirmar &&
              (esConfirmado ? (
                // Confirmado: badge de solo lectura. Revertir borra el pago del subrubro, por eso
                // vive en el menú y con confirmación.
                <span
                  title={esCobro ? 'Cobrado' : 'Pagado'}
                  className="inline-flex items-center gap-1 min-h-8 px-2 rounded-lg text-xs font-semibold bg-green-100 dark:bg-green-900/40 text-green-800 dark:text-green-300 shrink-0"
                >
                  {confirming ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} />}
                  {compacto ? <span className="sr-only">{esCobro ? 'Cobrado' : 'Pagado'}</span> : esCobro ? 'Cobrado' : 'Pagado'}
                </span>
              ) : (
                <button
                  onClick={e => {
                    e.stopPropagation();
                    onConfirmar(m);
                  }}
                  disabled={confirming || confirmarBloqueado}
                  title={confirmarBloqueado ? bloqueoConfirmar : esCobro ? 'Confirmar cobro (registra el abono)' : 'Confirmar pago'}
                  aria-label={confirmarBloqueado ? bloqueoConfirmar : `${esCobro ? 'Confirmar cobro' : 'Confirmar pago'}: ${conceptoLimpio(m)}`}
                  className={`min-h-11 sm:min-h-9 ${compacto ? 'min-w-11 sm:min-w-9 px-2' : 'px-3'} flex items-center justify-center gap-1.5 rounded-lg shrink-0 text-sm font-semibold transition-colors
                          border border-green-300 dark:border-green-800 bg-green-50 dark:bg-green-900/30 text-green-800 dark:text-green-300
                          hover:bg-green-100 dark:hover:bg-green-900/60 disabled:opacity-50 ${confirmarBloqueado ? 'disabled:cursor-not-allowed' : 'disabled:cursor-wait'}`}
                >
                  {confirming ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />}
                  {!compacto && (esCobro ? 'Cobrar' : 'Pagar')}
                </button>
              ))}
            <RowActions
              title={conceptoLimpio(m)}
              acciones={[
                esConfirmado &&
                  onConfirmar && {
                    key: 'revertir',
                    label: esCobro ? 'Revertir cobro' : 'Revertir pago',
                    hint: esCobro ? 'Borra el abono del subrubro' : 'Borra el pago del subrubro',
                    icon: <RotateCcw size={16} />,
                    iconDesktop: <RotateCcw size={18} />,
                    tone: 'danger',
                    onClick: async () => {
                      const ok = await confirmar({
                        message: `¿Revertir el ${esCobro ? 'cobro' : 'pago'} de ${fmt(m.monto)} a ${conceptoLimpio(m)}?`,
                        detail: `Se borra el ${esCobro ? 'abono' : 'pago'} registrado en el subrubro y el ítem vuelve a quedar pendiente.`,
                        confirmLabel: 'Revertir',
                      });
                      if (ok) onConfirmar(m);
                    },
                    className:
                      'p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/30 transition-colors shrink-0',
                  },
                mostrarAcordeon && {
                  key: 'descuento',
                  label: conDescuento ? 'Ver detalle del descuento' : 'Aplicar descuento por pago',
                  icon: <Percent size={16} />,
                  iconDesktop: (
                    <>
                      <Percent size={18} />
                      <ChevronDown size={11} className={`transition-transform ${descOpen ? 'rotate-180' : ''}`} />
                    </>
                  ),
                  onClick: () => setDescOpen(v => !v),
                  className: `p-1.5 rounded-lg shrink-0 transition-colors flex items-center gap-0.5 ${
                    conDescuento
                      ? 'bg-purple-100 dark:bg-purple-900/40 text-purple-600 dark:text-purple-300'
                      : 'text-purple-500 hover:bg-purple-100 dark:hover:bg-purple-900/40'
                  }`,
                },
                esPendiente &&
                  m.movimiento_id != null &&
                  onPagoParcial &&
                  !confirmarBloqueado && {
                    key: 'parcial',
                    label: esCobro ? 'Cobro parcial' : 'Pago parcial',
                    hint: 'Pagar una parte: el resto queda pendiente',
                    icon: <Coins size={16} />,
                    iconDesktop: <Coins size={20} />,
                    onClick: () => onPagoParcial(m),
                    className: 'p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-green-600 transition-colors shrink-0',
                  },
                esPendiente &&
                  m.movimiento_id != null &&
                  onEditarBoleta && {
                    key: 'boleta',
                    label: esCobro ? 'Editar deuda' : 'Editar boleta',
                    hint: 'Corregir el importe y las percepciones de la factura',
                    icon: <Receipt size={16} />,
                    iconDesktop: <Receipt size={20} />,
                    onClick: () => onEditarBoleta(m),
                    className: 'p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-blue-500 transition-colors shrink-0',
                  },
                {
                  key: 'editar',
                  label: 'Editar',
                  icon: <Pencil size={16} />,
                  iconDesktop: <Pencil size={20} />,
                  onClick: () => onEdit(m),
                  className: 'p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-blue-500 transition-colors shrink-0',
                },
                {
                  key: 'eliminar',
                  label: 'Eliminar',
                  icon: <Trash2 size={16} />,
                  iconDesktop: <Trash2 size={20} />,
                  tone: 'danger',
                  onClick: () => onDelete(m.id),
                  className: 'p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-red-500 transition-colors shrink-0',
                },
              ]}
            />
          </div>
        </div>
      </div>

      {/* Acordeón de descuento. Cerrado por defecto para no ocupar espacio: se abre
        para cargar el descuento y, una vez confirmado, solo si el usuario quiere
        revisar los números. */}
      {mostrarAcordeon && descOpen && (
        <div onClick={e => e.stopPropagation()} className="px-3 sm:px-4 pb-3 pt-1 border-t border-purple-200 dark:border-purple-900/60 mt-1">
          {conDescuento ? (
            // Ya confirmado con descuento: detalle de solo lectura.
            <div className="space-y-1 text-xs pt-2">
              <div className="flex justify-between text-slate-600 dark:text-slate-300">
                <span>Monto original</span>
                <span className="font-medium">{fmt(bruto)}</span>
              </div>
              <div className="flex justify-between text-purple-700 dark:text-purple-300">
                <span>Descuento aplicado{m.descuento_pct ? ` (${m.descuento_pct}%)` : ''}</span>
                <span className="font-medium">− {fmt(m.descuento)}</span>
              </div>
              <div className="flex justify-between font-bold text-slate-800 dark:text-slate-100 border-t border-purple-200 dark:border-purple-900/60 pt-1">
                <span>Pagado (neto)</span>
                <span>{fmt(m.monto)}</span>
              </div>
              {m.nc_mov_id && (
                <p className="text-xs text-slate-500 dark:text-slate-400 pt-0.5">
                  Nota de crédito #{m.nc_mov_id} generada automáticamente — el saldo de la factura queda en cero.
                </p>
              )}
            </div>
          ) : (
            // Pendiente: carga del descuento y confirmación en un paso.
            <div className="space-y-2 pt-2">
              <div className="flex items-center gap-2">
                <label className="text-xs text-slate-600 dark:text-slate-300 shrink-0">Descuento</label>
                {/* Selector de unidad: sin esto un "7" es ambiguo entre $7 y 7%. */}
                <div className="flex rounded-lg border border-purple-300 dark:border-purple-800 overflow-hidden text-xs font-medium shrink-0">
                  {[
                    ['monto', '$'],
                    ['pct', '%'],
                  ].map(([v, l]) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => setDescModo(v)}
                      className={`w-9 min-h-9 pointer-coarse:w-11 pointer-coarse:min-h-11 transition-colors ${
                        descModo === v ? 'bg-purple-600 text-white' : 'bg-white dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {l}
                    </button>
                  ))}
                </div>
                <input
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="any"
                  autoFocus
                  value={descInput}
                  onChange={e => setDescInput(e.target.value)}
                  placeholder={esPct ? '7' : '0,00'}
                  className="flex-1 min-w-0 min-h-11 sm:min-h-0 border border-purple-300 dark:border-purple-800 bg-white dark:bg-slate-700 text-slate-800 dark:text-slate-100 rounded-lg px-2.5 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
                />
              </div>
              {esPct && descValido && (
                <div className="flex justify-between text-xs text-purple-700 dark:text-purple-300">
                  <span>
                    {descRaw}% de {fmt(bruto)}
                  </span>
                  <span className="font-medium">− {fmt(descNum)}</span>
                </div>
              )}
              <div className="flex justify-between text-xs text-slate-600 dark:text-slate-300">
                <span>Monto neto a pagar</span>
                <span className={`font-bold ${descValido ? 'text-purple-600 dark:text-purple-400' : 'text-slate-500 dark:text-slate-400'}`}>
                  {descValido ? fmt(netoPreview) : fmt(bruto)}
                </span>
              </div>
              {!esPct && descRaw > 0 && descRaw >= bruto && (
                <p className="text-xs text-red-600 dark:text-red-400">El descuento no puede ser mayor o igual al monto de la factura ({fmt(bruto)}).</p>
              )}
              {esPct && descRaw > 0 && descRaw >= 100 && <p className="text-xs text-red-600 dark:text-red-400">El porcentaje debe ser menor a 100.</p>}
              <button
                type="button"
                disabled={!descValido || confirming}
                onClick={() => {
                  onConfirmar(m, esPct ? { descuento_pct: descRaw } : { descuento: descNum });
                  setDescOpen(false);
                  setDescInput('');
                }}
                className="w-full min-h-11 sm:min-h-9 bg-purple-600 text-white py-1.5 rounded-lg text-sm font-medium hover:bg-purple-700 disabled:opacity-40 flex items-center justify-center gap-1.5"
              >
                {confirming ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} />}
                Confirmar pago con descuento
              </button>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Se registra el pago por el neto y una Nota de Crédito por el descuento, para que el saldo de la factura cierre en cero.
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function ResumenMetodo({ label, icon, color, disponible, gastos, sinConfirmar = 0, labelDisponible }) {
  // Se renombra a mayúscula para usarlo como componente (<Icon />). Como variable
  // con mayúscula, ESLint no lo marca como "sin usar" (sin el plugin de React no
  // cuenta el uso en JSX).
  const Icon = icon;
  const restante = disponible - gastos;
  const restanteSiConfirma = disponible - gastos - sinConfirmar;
  return (
    <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-4 space-y-2">
      <div className="flex items-center gap-2 mb-3">
        <Icon size={15} className={color} />
        <h4 className="text-sm font-semibold text-slate-700 dark:text-slate-300">{label}</h4>
      </div>
      <div className="space-y-1.5 text-sm">
        {/* Disponible y Gastos en neutro: son los datos de entrada del cálculo,
            no alertas. El color se guarda para lo que exige mirar — el ámbar de
            lo sin confirmar y el rojo de una Resta negativa. */}
        <div className="flex justify-between text-slate-600 dark:text-slate-300">
          <span>{labelDisponible || 'Disponible'}</span>
          <span className="font-semibold text-slate-800 dark:text-slate-100 tabular-nums">{fmt(disponible)}</span>
        </div>
        <div className="flex justify-between text-slate-600 dark:text-slate-300">
          <span>Gastos</span>
          <span className="font-semibold text-slate-800 dark:text-slate-100 tabular-nums">− {fmt(gastos)}</span>
        </div>
        {sinConfirmar > 0 && (
          <div className="flex justify-between text-slate-600 dark:text-slate-300">
            <span>Sin confirmar</span>
            <span className="font-semibold text-amber-700 dark:text-amber-400 tabular-nums">{fmt(sinConfirmar)}</span>
          </div>
        )}
        <div className="border-t border-slate-100 dark:border-slate-700 pt-1.5 flex justify-between font-bold">
          <span className="text-slate-700 dark:text-slate-200">Resta</span>
          <span className={`tabular-nums ${restante >= 0 ? 'text-slate-800 dark:text-slate-100' : 'text-red-600 dark:text-red-400'}`}>{fmt(restante)}</span>
        </div>
        {sinConfirmar > 0 && (
          <div className="flex justify-between text-xs">
            <span className="text-slate-500 dark:text-slate-400">Si confirmás todo</span>
            <span className={`font-semibold tabular-nums ${restanteSiConfirma >= 0 ? 'text-slate-500 dark:text-slate-400' : 'text-red-600 dark:text-red-400'}`}>
              {fmt(restanteSiConfirma)}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

// Desglose por banco del cierre de Transferencia (colapsable). Mismas cuentas que la
// card de totales, banco por banco, más el neto de los movimientos entre bancos del
// día (solo si hubo). Resta negativa = advertencia en rojo, no bloquea nada.
function DesgloseBancos({ porBanco, ocultar = false }) {
  const [abierto, setAbierto] = useState(false);
  const filas = porBanco.filter(b => b.bid !== null || b.disponible || b.gastos || b.sinConfirmar);
  if (filas.length === 0) return null;
  const v = n => (ocultar ? '••••' : fmt(n));
  const negativos = filas.filter(b => b.resta < -0.005).length;
  return (
    <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl">
      <button
        type="button"
        onClick={() => setAbierto(a => !a)}
        aria-expanded={abierto}
        className="w-full min-h-11 flex items-center gap-2 px-4 py-2.5 text-left text-sm font-medium text-slate-700 dark:text-slate-300"
      >
        <ArrowLeftRight size={14} className="text-blue-700 dark:text-blue-400 shrink-0" />
        Transferencia por banco
        {negativos > 0 && <span className="text-xs text-red-600 dark:text-red-400">· {negativos} en negativo</span>}
        <ChevronDown size={14} className={`ml-auto shrink-0 transition-transform ${abierto ? 'rotate-180' : ''}`} />
      </button>
      {abierto && (
        <div className="px-4 pb-3 space-y-3">
          {filas.map(b => (
            <div key={b.bid ?? 'sin'} className="space-y-1 text-sm border-t border-slate-100 dark:border-slate-700 pt-2">
              <BancoBadge banco={b.banco} />
              <div className="flex justify-between text-slate-600 dark:text-slate-300">
                <span>{b.saldo !== null ? 'Saldo en cuenta' : 'Ingresos'}</span>
                <span className="tabular-nums">{v(b.disponible)}</span>
              </div>
              <div className="flex justify-between text-slate-600 dark:text-slate-300">
                <span>Gastos</span>
                <span className="tabular-nums">− {v(b.gastos)}</span>
              </div>
              {Math.abs(b.neto) > 0.005 && (
                <div className="flex justify-between text-slate-600 dark:text-slate-300">
                  <span>Movimientos entre bancos</span>
                  <span className="tabular-nums">
                    {b.neto > 0 ? '+ ' : '− '}
                    {v(Math.abs(b.neto))}
                  </span>
                </div>
              )}
              {b.sinConfirmar > 0 && (
                <div className="flex justify-between text-slate-600 dark:text-slate-300">
                  <span>Sin confirmar</span>
                  <span className="tabular-nums text-amber-700 dark:text-amber-400">{v(b.sinConfirmar)}</span>
                </div>
              )}
              <div className="flex justify-between font-semibold">
                <span className="text-slate-700 dark:text-slate-200">Resta</span>
                <span className={`tabular-nums ${b.resta >= 0 ? 'text-slate-800 dark:text-slate-100' : 'text-red-600 dark:text-red-400'}`}>{v(b.resta)}</span>
              </div>
              {b.sinConfirmar > 0 && (
                <div className="flex justify-between text-xs">
                  <span className="text-slate-500 dark:text-slate-400">Si confirmás todo</span>
                  <span className={`tabular-nums ${b.siConfirma >= 0 ? 'text-slate-500 dark:text-slate-400' : 'text-red-600 dark:text-red-400'}`}>
                    {v(b.siConfirma)}
                  </span>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// Última respuesta de /caja/dia por fecha. Vive fuera del componente para sobrevivir
// al cambio de vista: volver a la Caja la muestra al instante mientras se refresca.
const cacheDia = new Map();

export default function CajaView({ rubros = [], onNavigate }) {
  const [fecha, setFecha] = useState(todayStr());
  // Ocultar los montos de "Saldo del día" y "Saldo en cuenta" (privacidad). No se persiste:
  // ocultar es la excepción y vive lo que dura la vista. Guardarlo dejaría los saldos tapados
  // en cada entrada a la Caja.
  const [ocultarSaldos, setOcultarSaldos] = useState(false);
  const resumenRef = useRef(null);
  const [movs, setMovs] = useState([]);
  const [refreshing, setRefreshing] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [tipoForm, setTipoForm] = useState(null);
  const [editingMov, setEditingMov] = useState(null);
  // Id del movimiento de caja pendiente de confirmar su eliminación (null = sin modal).
  const [deleteId, setDeleteId] = useState(null);
  // ID del gasto cuya confirmación/reversión está en curso (bloquea doble clic en
  // el botón de confirmar, que de otro modo crearía dos pagos en el subrubro).
  const [confirmingId, setConfirmingId] = useState(null);
  // Pendientes que vencen en los próximos días (solo se cargan mirando hoy): se
  // pueden pagar por adelantado desde acá sin navegar a su fecha.
  const [proximos, setProximos] = useState([]);
  const [showProximos, setShowProximos] = useState(false);
  // Filtro de la ventana de próximos: 'todos' | 'efectivo' | 'transferencia'.
  const [filtroProximos, setFiltroProximos] = useState('todos');
  // Pago parcial en curso: { item, fechaPago } (null = sin modal).
  const [parcialDe, setParcialDe] = useState(null);
  // Ítem cuya boleta se está editando desde la Caja (null = sin modal).
  const [boletaDe, setBoletaDe] = useState(null);
  // Confirmación pendiente de aviso por fecha pasada: { items, opts } mientras el
  // modal pregunta si registrar los pagos en el día visto (null = sin modal).
  const [avisoFecha, setAvisoFecha] = useState(null);
  // Acordeones con memoria: recuerdan si quedaron abiertos/cerrados entre recargas.
  const [gastosOpen, setGastosOpen] = useState(() => localStorage.getItem('cajaGastosOpen') !== '0');
  const [empleadosOpen, setEmpleadosOpen] = useState(() => localStorage.getItem('cajaEmpleadosOpen') !== '0');
  const [deudasOpen, setDeudasOpen] = useState(() => localStorage.getItem('cajaDeudasOpen') !== '0');
  // Filtro "solo pagos con descuento". No persiste: es una lente momentánea, no una
  // preferencia — arrancar el día con la lista filtrada sería confuso.
  const [soloDescuentos, setSoloDescuentos] = useState(false);
  useEffect(() => {
    localStorage.setItem('cajaGastosOpen', gastosOpen ? '1' : '0');
  }, [gastosOpen]);
  useEffect(() => {
    localStorage.setItem('cajaEmpleadosOpen', empleadosOpen ? '1' : '0');
  }, [empleadosOpen]);
  useEffect(() => {
    localStorage.setItem('cajaDeudasOpen', deudasOpen ? '1' : '0');
  }, [deudasOpen]);

  const dateInputRef = useRef(null);
  // Bloqueo síncrono de confirmaciones en vuelo (por id de gasto). El estado
  // confirmingId es para la UI; este ref evita la carrera de dos clics en el mismo
  // tick, donde el estado todavía no se actualizó.
  const confirmingRef = useRef(new Set());

  const [saldoInput, setSaldoInput] = useState('');
  const [editandoSaldo, setEditandoSaldo] = useState(false);
  const [saldoAutoCalculado, setSaldoAutoCalculado] = useState(null);
  const saldoEditRef = useRef(null);

  const [saldoCuentaInput, setSaldoCuentaInput] = useState('');
  const [editandoSaldoCuenta, setEditandoSaldoCuenta] = useState(false);
  const [saldoCuentaAyer, setSaldoCuentaAyer] = useState(null);
  // Multi-banco del día: { saldos_ayer, cierre_ayer, movimientos } (GET /caja/dia).
  const [bancosDia, setBancosDia] = useState({ saldos_ayer: {}, cierre_ayer: {}, movimientos: [] });
  const bancosCtx = useBancos();
  // Modales de multi-banco: saldos por banco y movimiento entre bancos ({ initial }).
  const [showSaldosBancos, setShowSaldosBancos] = useState(false);
  const [movBancoForm, setMovBancoForm] = useState(null);
  // Banco elegido para confirmar en lote las transferencias seleccionadas.
  const [bancoLote, setBancoLote] = useState(null);
  // Desglose de bancos en la card de Saldo en cuenta: plegado por defecto, con memoria.
  const [bancosOpen, setBancosOpen] = useState(() => {
    try {
      return localStorage.getItem('cajaBancosOpen') === '1';
    } catch {
      return false;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem('cajaBancosOpen', bancosOpen ? '1' : '0');
    } catch {
      /* sin storage */
    }
  }, [bancosOpen]);
  const saldoCuentaEditRef = useRef(null);

  const [config, setConfig] = useState({ empleados: [], proveedores: [], rubros_sync: [], dias_anticipacion_caja: 3 });
  const [showConfig, setShowConfig] = useState(false);
  const [showExport, setShowExport] = useState(false);
  const [allSubrubros, setAllSubrubros] = useState([]);
  // Carga de un subrubro Sumatoria desde la Caja (alta o edición):
  // null | { subrubro?, initial?, prefill? }.
  const [sumatoriaForm, setSumatoriaForm] = useState(null);
  const subsSumatoria = allSubrubros.filter(s => s.tipo_subrubro === 'sumatoria');

  // Selección múltiple de gastos (para sumar/agrupar por proveedor/subrubro).
  const [selectedIds, setSelectedIds] = useState(() => new Set());
  const toggleSelection = id =>
    setSelectedIds(prev => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  const clearSelection = () => setSelectedIds(new Set());

  // Última corrida del auto-sync: { fecha, at }. Lo más caro de abrir la Caja es el
  // auto-sync (lee todos los movimientos de los rubros sincronizados); al volver el
  // foco a la ventana se saltea si corrió hace menos de un minuto para la misma fecha.
  const ultimoSyncRef = useRef({ fecha: null, at: 0 });
  const SYNC_MIN_MS = 60 * 1000;

  // `forzarSync: false` = refresco automático (foco): respeta el mínimo entre
  // corridas. Después de una acción del usuario se sincroniza siempre.
  // Las cargas son cadenas de promesas (no async/await): el estado solo se toca en
  // los callbacks, así los efectos que las disparan no hacen setState síncrono.
  // Todas devuelven la promesa.
  // Fecha que se está mirando y fecha de los datos en pantalla. Las respuestas de
  // una fecha que ya no se mira se descartan (navegar rápido entre días), y la caché
  // solo se pinta al cambiar de fecha: después de una acción del usuario el estado
  // en pantalla es más nuevo que la caché.
  const fechaRef = useRef(fecha);
  const mostradoRef = useRef(null);
  useEffect(() => {
    fechaRef.current = fecha;
  }, [fecha]);

  // Auto-syncs en curso. Mientras corre uno, los pendientes auto-sync en pantalla
  // pueden estar desactualizados (factura pagada o con otro saldo): no se confirman.
  const [syncsEnCurso, setSyncsEnCurso] = useState(0);
  const sincronizando = syncsEnCurso > 0;

  const aplicarDia = (f, dia) => {
    if (fechaRef.current !== f) return;
    mostradoRef.current = f;
    setMovs(dia.movs);
    setProximos(dia.proximos || []);
    setSaldoCuentaAyer(dia.saldo_cuenta_ayer ?? null);
    setBancosDia(dia.bancos || { saldos_ayer: {}, cierre_ayer: {}, movimientos: [] });
    // Con saldo_inicial manual cargado hoy, ese manda. saldo === null = nunca se
    // cargó un saldo inicial → la Caja muestra "—" en vez de un cero engañoso.
    const tieneSaldoManual = dia.movs.some(m => m.tipo === 'saldo_inicial');
    setSaldoAutoCalculado(tieneSaldoManual ? null : (dia.saldo_anterior?.saldo ?? null));
  };

  // La Caja se pinta sin esperar al auto-sync (lo que tardaba 6-7 s): primero lo
  // último conocido de esa fecha (caché), en paralelo lo que hay hoy en la base y el
  // auto-sync; si el sync cambió algo, se vuelve a pedir el día.
  const cargar = ({ forzarSync = true } = {}) => {
    const f = fecha;
    if (mostradoRef.current !== f && cacheDia.has(f)) aplicarDia(f, cacheDia.get(f));

    // Una sola request con todo lo del día: ítems, saldo en cuenta de ayer (para el ingreso
    // por transferencia del día), saldo de efectivo de apertura encadenado desde el último
    // saldo_inicial manual y, si es hoy, los próximos vencimientos.
    const traerDia = () =>
      cajaApi
        .getDia(f)
        .then(dia => {
          cacheDia.set(f, dia);
          aplicarDia(f, dia);
        })
        .catch(() => {
          /* se conserva lo último cargado */
        });
    const pasoDia = traerDia();

    // Auto-sync: trae vencimientos (de los rubros configurados) y los crea como
    // gastos pending. Idempotente — no duplica.
    const ult = ultimoSyncRef.current;
    const sincronizar = forzarSync || ult.fecha !== f || Date.now() - ult.at > SYNC_MIN_MS;
    if (!sincronizar) return pasoDia;

    setSyncsEnCurso(n => n + 1);
    const pasoSync = cajaApi
      .autoSync(f)
      .catch(() => null /* sin permisos o sin red: se muestra lo que haya */)
      .then(r => {
        ultimoSyncRef.current = { fecha: f, at: Date.now() };
        const cambio = r && (r.creados || r.actualizados || r.eliminados);
        // Encadenado a la primera lectura: una respuesta vieja no pisa a la nueva.
        return cambio ? pasoDia.then(traerDia) : null;
      })
      .finally(() => setSyncsEnCurso(n => n - 1));
    return Promise.all([pasoDia, pasoSync]);
  };

  const cargarConfig = () => cajaApi.getConfig().then(setConfig);

  const cargarSubrubros = () =>
    Promise.all(rubros.map(r => subrubrosApi.getByRubro(r.id)))
      .then(results => setAllSubrubros(results.flat()))
      .catch(() => {
        /* sin subrubros: las filas muestran solo el concepto */
      });

  // Refresca todo lo que depende de datos del servidor (movimientos del día +
  // reconciliación auto-sync, config y subrubros). Lo usa el botón
  // "Refrescar" y los disparos automáticos al volver el foco a la ventana.
  // `automatico` = disparado por el foco: la Caja se recarga igual, pero el auto-sync
  // (lo pesado) respeta el mínimo de un minuto entre corridas.
  const refrescarTodo = async ({ automatico = false } = {}) => {
    setRefreshing(true);
    try {
      await Promise.all([cargar({ forzarSync: !automatico }), cargarConfig(), automatico ? null : cargarSubrubros()]);
    } finally {
      setRefreshing(false);
    }
  };

  useEffect(() => {
    cargar();
    // `cargar` se recrea en cada render: como dependencia, cada respuesta volvería a pedir el
    // día y a correr el auto-sync. Lo único que usa y cambia es la fecha.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fecha]);
  // Cambiar de día vacía la selección múltiple. Ajuste durante el render (patrón de
  // React en vez de un setState dentro del efecto).
  const [fechaSeleccion, setFechaSeleccion] = useState(fecha);
  if (fechaSeleccion !== fecha) {
    setFechaSeleccion(fecha);
    setSelectedIds(new Set());
  }
  useEffect(() => {
    cargarConfig();
    cargarSubrubros();
    // Una sola vez al abrir la Caja; después los actualiza el botón "Refrescar".
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Auto-refresh: al volver el foco a la ventana o reactivar la pestaña, recarga
  // datos frescos. Así un pago/baja hecho en otra vista (o pestaña) se refleja sin
  // tener que recargar la página a mano. Se omite si hay un formulario abierto para
  // no descartar lo que el usuario está escribiendo.
  useEffect(() => {
    const onFocus = () => {
      if (!showForm && !editandoSaldo && !editandoSaldoCuenta) refrescarTodo({ automatico: true });
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') onFocus();
    };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisible);
    };
    // Sin `refrescarTodo`: se recrea en cada render y volvería a suscribir los eventos cada
    // vez. Se renueva con la fecha, que es lo que define qué día recarga.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fecha, showForm, editandoSaldo, editandoSaldoCuenta]);

  useEffect(() => {
    const handler = e => {
      // Solo con el foco en la barra de fecha: con el foco en cualquier parte de la página se
      // cambiaba de día sin notarlo y se confirmaban pagos mirando otra fecha.
      if (!e.target.closest?.('[data-date-nav]')) return;
      if (e.key === 'ArrowLeft') setFecha(f => addDays(f, -1));
      if (e.key === 'ArrowRight') setFecha(f => addDays(f, 1));
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  useEffect(() => {
    if (!editandoSaldo) return;
    const handler = e => {
      if (saldoEditRef.current && !saldoEditRef.current.contains(e.target)) {
        setEditandoSaldo(false);
        setSaldoInput('');
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [editandoSaldo]);

  useEffect(() => {
    if (!editandoSaldoCuenta) return;
    const handler = e => {
      if (saldoCuentaEditRef.current && !saldoCuentaEditRef.current.contains(e.target)) {
        setEditandoSaldoCuenta(false);
        setSaldoCuentaInput('');
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [editandoSaldoCuenta]);

  const handleSave = async data => {
    try {
      if (editingMov) {
        await cajaApi.update(editingMov.id, data);
        toast.success('Actualizado');
      } else {
        await cajaApi.create(data);
        const msgCreado =
          {
            ingreso_extra: 'Ingreso cargado ✓',
            empleado: 'Caja ingresada ✓',
            gasto: 'Pago ingresado ✓',
          }[data.tipo] || 'Guardado — confirmá el pago para que descuente de la caja';
        toast.success(data.tipo === 'empleado' ? `${data.concepto}: caja ingresada ✓` : msgCreado);
      }
      // Alta de caja de empleado: el formulario sigue abierto para el próximo (lo
      // limpia el propio formulario). El resto se cierra.
      if (editingMov || data.tipo !== 'empleado') {
        setShowForm(false);
        setEditingMov(null);
        setTipoForm(null);
      }
      cargar();
    } catch (err) {
      toast.error('Error al guardar');
      throw err;
    }
  };

  // Validación día visto vs hoy antes de confirmar pagos. Devuelve true si se puede
  // seguir ya mismo; si no, avisa (día futuro: bloqueado) o abre el modal que pide
  // confirmar el registro en un día pasado y devuelve false.
  const validarFechaPago = (items, opts, fechaPago) => {
    const hoy = todayStr();
    if (fechaPago > hoy) {
      toast.error(`Estás viendo un día futuro (${formatFechaCorta(fechaPago)}). Los pagos se confirman desde hoy.`);
      return false;
    }
    if (fechaPago < hoy) {
      setAvisoFecha({ items, opts, fechaPago });
      return false;
    }
    return true;
  };

  // `opts` = { descuento } (monto fijo) o { descuento_pct } (porcentaje). Vacío = sin
  // descuento. El backend resuelve el % a pesos.
  // `fechaPago` = día en que se registra el pago: el visto por defecto; la sección
  // de próximos vencimientos pasa hoy. `validado` = ya pasó por validarFechaPago.
  const handleConfirmarGasto = async (m, opts = {}, { fechaPago = fecha, validado = false } = {}) => {
    // Bloqueo anti doble-clic: si ya hay una operación en curso para este gasto,
    // ignorar. Sin esto, dos clics rápidos entran ambos a la rama de confirmar
    // (m.confirmado sigue siendo false en el render viejo) y crean dos pagos.
    if (confirmingRef.current.has(m.id)) return;
    // El botón ya está deshabilitado; esto cubre la confirmación masiva y el pago parcial.
    if (m.confirmado !== true && bloqueoSync(m)) {
      toast(bloqueoSync(m), { icon: '⏳' });
      return;
    }
    if (m.confirmado !== true && m.metodo && !validado && !validarFechaPago([m], opts, fechaPago)) return;
    // Cobro de deuda (ingreso auto-sincronizado) vs gasto de proveedor: mismo
    // flujo — al confirmar se crea el pago/abono en el subrubro de origen.
    const esCobro = m.tipo === 'ingreso_extra';
    confirmingRef.current.add(m.id);
    setConfirmingId(m.id);
    try {
      if (m.confirmado === true) {
        // Revertir: el backend borra el pago Y la NC de descuento (si la hubo) y
        // devuelve el ítem a su monto bruto, en una sola operación auditada.
        await cajaApi.revertir(m.id);
        cargar();
        toast.success('Confirmación revertida');
      } else {
        // Bloqueo: no se puede confirmar sin método de pago definido.
        if (!m.metodo) {
          toast.error('Definí el método de pago antes de confirmar');
          return;
        }
        // El pago se registra hoy, o en el día pasado que el usuario aceptó en el
        // aviso; nunca en uno futuro (el backend también lo rechaza). NO se usa la
        // fecha de vencimiento del ítem: una factura que venció el 15/7 y se paga el
        // 17/7 queda registrada en Caja y en el Subrubro el 17/7.
        //
        // El backend hace el pago (por el neto) y la NC del descuento juntos: si algo
        // falla, no queda un pago huérfano sin su nota de crédito.
        if (m.metodo === 'transferencia') avisarSiNegativo(opts.banco_id ?? m.banco_id, Number(opts.monto ?? m.monto) || 0);
        const r = await cajaApi.confirmar(m.id, { ...opts, fecha: fechaPago });
        cargar();
        toast.success(
          r?.parcial
            ? `${esCobro ? 'Cobro' : 'Pago'} parcial de ${fmt(r.monto)} confirmado — quedan ${fmt(r.pendiente_restante)} pendientes`
            : r?.descuento
              ? `Pago confirmado con descuento de ${fmt(r.descuento)}${r.descuento_pct ? ` (${r.descuento_pct}%)` : ''} — NC generada`
              : esCobro
                ? 'Cobro confirmado — sumado a los ingresos del día'
                : 'Pago confirmado'
        );
      }
    } catch (err) {
      toast.error(err?.response?.data?.error || 'Error al confirmar');
    } finally {
      confirmingRef.current.delete(m.id);
      setConfirmingId(null);
    }
  };

  // Subrubro vinculado a un movimiento de caja (si tiene subrubro_id resoluble).
  const subrubroDe = m => (m.subrubro_id ? allSubrubros.find(s => s.id === m.subrubro_id) : null);

  // Clave de orden alfabético: el proveedor real (nombre del subrubro vinculado), con
  // fallback al concepto para los gastos manuales sin subrubro. Así el remito y la
  // factura de un mismo proveedor quedan pegados aunque sus conceptos difieran.
  const nombreProveedor = m => subrubroDe(m)?.nombre || conceptoLimpio(m);

  // Acceso directo: navega al Subrubro de origen del movimiento para ver/editar el
  // pago real. Requiere que App haya pasado onNavigate y que el subrubro exista.
  const handleGoToSubrubro = m => {
    const sub = subrubroDe(m);
    if (!sub) return;
    const rubro = rubros.find(r => r.id === sub.rubro_id);
    if (!rubro) return;
    onNavigate?.(rubro, sub);
  };

  // Click en el ícono de eliminar: abre el modal de confirmación (no borra todavía).
  const handleDelete = id => setDeleteId(id);

  // Borrado real: solo se ejecuta cuando el usuario confirma en el modal.
  const confirmDelete = async () => {
    const id = deleteId;
    const mov = movs.find(m => m.id === id);
    // Revertir antes de borrar: limpia el pago Y la NC de descuento en el subrubro.
    // Borrar el ítem sin revertir dejaría la nota de crédito huérfana, inflando el
    // saldo a favor de la factura.
    if (mov?.confirmado === true && (mov.pago_mov_id || mov.nc_mov_id)) {
      // Si no se pudo revertir, no se borra: el pago quedaría vivo en el subrubro
      // sin su ítem de Caja.
      try {
        await cajaApi.revertir(id);
      } catch (err) {
        toast.error(err?.response?.data?.error || 'No se pudo revertir el pago: no se eliminó');
        setDeleteId(null);
        return;
      }
    }
    await cajaApi.delete(id, fecha);
    setMovs(prev => prev.filter(m => m.id !== id));
    setProximos(prev => prev.filter(m => m.id !== id));
    setDeleteId(null);
    toast.success('Eliminado');
  };

  const handleEdit = m => {
    // Espejo de una carga de Sumatoria: se edita la carga (fuente de verdad), con su
    // formulario; la Caja se reescribe desde ahí.
    if (m.origen === 'sumatoria' && m.sumatoria) {
      setSumatoriaForm({
        initial: {
          id: m.sumatoria.id,
          subrubro_id: m.subrubro_id,
          concepto_id: m.sumatoria.concepto_id,
          fecha: m.fecha,
          monto: m.monto,
          metodo: m.metodo,
          banco_id: m.banco_id,
          descripcion: m.sumatoria.descripcion,
          origen: 'caja',
        },
      });
      return;
    }
    setEditingMov(m);
    setShowForm(true);
    setTipoForm(null);
  };
  const openForm = tipo => {
    setTipoForm(tipo);
    setEditingMov(null);
    setShowForm(true);
  };

  const handleSaldoInicial = async () => {
    const n = Number(saldoInput);
    if (!n) return;
    const existing = movs.find(m => m.tipo === 'saldo_inicial');
    if (existing) await cajaApi.update(existing.id, { monto: n, concepto: 'Saldo anterior', metodo: 'efectivo' });
    else await cajaApi.create({ fecha, tipo: 'saldo_inicial', concepto: 'Saldo anterior', monto: n, metodo: 'efectivo', es_especial: false });
    setSaldoInput('');
    setEditandoSaldo(false);
    cargar();
    toast.success('Saldo inicial guardado');
  };

  const handleSaldoCuenta = async () => {
    const n = Number(saldoCuentaInput);
    if (isNaN(n) || saldoCuentaInput === '') return;
    // Con un banco cargado, el saldo es el de ese banco (multi-banco con uno solo).
    // Sin bancos (antes de migrar), el saldo único de siempre.
    const unico = bancosCtx.predeterminado;
    if (unico) {
      try {
        await cajaApi.saveSaldosCuenta(fecha, [{ banco_id: unico.id, monto: n }]);
      } catch (err) {
        toast.error(err?.response?.data?.error || 'No se pudo guardar el saldo');
        return;
      }
    } else {
      const existing = movs.find(m => m.tipo === 'saldo_cuenta');
      if (existing) await cajaApi.update(existing.id, { monto: n, concepto: 'Saldo en cuenta', metodo: 'transferencia' });
      else await cajaApi.create({ fecha, tipo: 'saldo_cuenta', concepto: 'Saldo en cuenta', monto: n, metodo: 'transferencia', es_especial: false });
    }
    setSaldoCuentaInput('');
    setEditandoSaldoCuenta(false);
    cargar();
    toast.success('Saldo cargado con éxito ✓');
  };

  const handleSaveConfig = async data => {
    try {
      await cajaApi.saveConfig(data);
      await cargarConfig();
      toast.success('Configuración guardada');
    } catch (e) {
      toast.error('Error al guardar la configuración');
      throw e;
    }
  };

  const saldoMov = movs.find(m => m.tipo === 'saldo_inicial');
  const saldoInicial = saldoMov?.monto ?? saldoAutoCalculado ?? 0;
  // Multi-banco: un 'saldo_cuenta' por banco; el saldo en cuenta es la suma.
  const saldosCuentaHoy = movs.filter(m => m.tipo === 'saldo_cuenta');
  const saldoCuentaMov = saldosCuentaHoy[0] || null;
  const saldoCuentaHoy = saldosCuentaHoy.length ? saldosCuentaHoy.reduce((s, m) => s + (m.monto || 0), 0) : null;

  const ingresoTransDia = saldoCuentaHoy !== null && saldoCuentaAyer !== null ? saldoCuentaHoy - saldoCuentaAyer : null;
  // % de variación respecto al saldo del día anterior. null si ayer era 0 (no hay base).
  const pctTransDia = ingresoTransDia !== null && saldoCuentaAyer ? (ingresoTransDia / Math.abs(saldoCuentaAyer)) * 100 : null;

  const empleados = movs.filter(m => m.tipo === 'empleado');
  // Deudas por cobrar: ingresos auto-sincronizados desde un subrubro DEUDA
  // (apuntan a la deuda por movimiento_id). Pendientes hasta confirmar el cobro.
  const deudasCobro = movs.filter(m => m.tipo === 'ingreso_extra' && m.movimiento_id != null);
  const ingresosExtra = movs.filter(m => m.tipo === 'ingreso_extra' && m.movimiento_id == null);
  const gastos = movs.filter(m => m.tipo === 'gasto');
  // Filtro de presentación: aísla los pagos con descuento aplicado. Solo afecta la
  // LISTA — los totales, el resumen del día y la selección siguen operando sobre
  // `gastos` completo, para que filtrar la vista no altere ningún número.
  const gastosVisibles = soloDescuentos ? gastos.filter(m => Number(m.descuento) > 0) : gastos;
  const hayDescuentos = gastos.some(m => Number(m.descuento) > 0);
  const totalDescuentos = gastos.reduce((s, m) => s + (Number(m.descuento) || 0), 0);
  // Ingresos que cuentan para el saldo del día: manuales + abonos espejados +
  // cobros de deuda YA confirmados (confirmado === false = todavía no entró la plata).
  const ingresosDia = movs.filter(m => m.tipo === 'ingreso_extra' && m.confirmado !== false);

  // Selección múltiple de gastos
  // Seleccionables: gastos de proveedores y cobros de deuda (ambos confirmables).
  const selectedGastos = [...gastos, ...deudasCobro].filter(m => selectedIds.has(m.id));
  // Subrubros distintos involucrados en la selección (para el panel de resumen).
  const selSubNames = [...new Set(selectedGastos.map(m => subrubroDe(m)?.nombre).filter(Boolean))];
  // Solo lo pendiente es seleccionable: la selección sirve para confirmar, y
  // "Seleccionar todos" incluía los ya pagados, con un total que no era lo que
  // se iba a confirmar.
  const gastosPend = gastos.filter(m => m.confirmado === false);
  const deudasPend = deudasCobro.filter(m => m.confirmado === false);
  const allGastosSelected = gastosPend.length > 0 && gastosPend.every(m => selectedIds.has(m.id));
  const selectAllGastos = () => setSelectedIds(prev => new Set([...prev, ...gastosPend.map(m => m.id)]));
  const allDeudasSelected = deudasPend.length > 0 && deudasPend.every(m => selectedIds.has(m.id));
  const selectAllDeudas = () => setSelectedIds(prev => new Set([...prev, ...deudasPend.map(m => m.id)]));
  // Lo que realmente se confirma: pendientes con método definido.
  const selAConfirmar = selectedGastos.filter(m => m.confirmado === false && m.metodo);
  const selSinMetodo = selectedGastos.filter(m => m.confirmado === false && !m.metodo).length;
  const selTotalConf = selAConfirmar.reduce((s, m) => s + m.monto, 0);

  // Marca como pagados/cobrados (confirma) todos los ítems seleccionados que estén
  // sin confirmar y tengan método definido. Reusa la confirmación individual para
  // mantener la misma lógica (crea el pago/abono en el subrubro si corresponde).
  const bulkConfirmSeleccionados = async () => {
    const aConfirmar = selectedGastos.filter(m => m.confirmado === false && m.metodo);
    const sinMetodo = selectedGastos.filter(m => m.confirmado === false && !m.metodo).length;
    const enSync = aConfirmar.find(bloqueoSync);
    if (enSync) {
      toast(bloqueoSync(enSync), { icon: '⏳' });
      return;
    }
    if (aConfirmar.length === 0) {
      toast.error(sinMetodo ? 'Definí el método de pago en los ítems seleccionados' : 'No hay pendientes para confirmar');
      return;
    }
    // Confirmar varios de una vez registra varios pagos: se pide confirmación con el detalle
    // de lo que se va a registrar.
    if (aConfirmar.length > 1) {
      const efvo = aConfirmar.filter(m => m.metodo === 'efectivo');
      const trans = aConfirmar.filter(m => m.metodo === 'transferencia');
      const total = aConfirmar.reduce((a, m) => a + m.monto, 0);
      const partes = [
        efvo.length && `${efvo.length} en efectivo (${fmt(efvo.reduce((a, m) => a + m.monto, 0))})`,
        trans.length && `${trans.length} por transferencia (${fmt(trans.reduce((a, m) => a + m.monto, 0))})`,
      ]
        .filter(Boolean)
        .join(' · ');
      const ok = await confirmar({
        message: `¿Confirmar ${aConfirmar.length} pagos por ${fmt(total)}?`,
        detail: `${partes}.${sinMetodo ? ` Se saltean ${sinMetodo} sin método de pago.` : ''} Cada pago se registra en su subrubro.`,
        confirmLabel: 'Confirmar pagos',
        dangerous: false,
      });
      if (!ok) return;
    }
    // Un solo aviso de fecha para toda la selección, no uno por ítem.
    // Multi-banco: si se eligió un banco en el panel, va para todas las transferencias;
    // si no, cada una sale por el suyo (el del subrubro o el predeterminado).
    const optsLote = bancosCtx.multi && aConfirmar.some(m => m.metodo === 'transferencia') && bancoLote != null ? { banco_id: bancoLote } : {};
    if (!validarFechaPago(aConfirmar, optsLote, fecha)) return;
    await confirmarVarios(aConfirmar, optsLote, fecha);
    if (sinMetodo) toast('Se saltearon ' + sinMetodo + ' sin método definido', { icon: '⚠️' });
  };

  const confirmarVarios = async (items, opts, fechaPago) => {
    for (const m of items) await handleConfirmarGasto(m, opts, { fechaPago, validado: true });
    clearSelection();
  };

  // Aceptado el aviso de fecha pasada: confirma lo que quedó esperando.
  const aceptarAvisoFecha = async () => {
    const { items, opts, fechaPago } = avisoFecha;
    setAvisoFecha(null);
    await confirmarVarios(items, opts, fechaPago);
  };

  const disponibleEfvo =
    saldoInicial +
    empleados.filter(m => m.metodo === 'efectivo').reduce((s, m) => s + m.monto, 0) +
    ingresosDia.filter(m => m.metodo === 'efectivo').reduce((s, m) => s + m.monto, 0);

  // Transferencia, por banco. Cada banco (y "sin banco": datos anteriores a la migración o
  // pendientes que se asignan al confirmar) tiene el mismo cálculo: disponible = su saldo en
  // cuenta cargado hoy o, sin saldo, sus ingresos por transferencia; gastos / sin confirmar =
  // sus transferencias; neto = movimientos entre bancos (no son gasto ni ingreso: entre todos
  // suman cero). Los totales del panel son la suma de los bancos.
  const sumaDe = lista => lista.reduce((s, m) => s + (m.monto || 0), 0);
  const netoBancos = bancosDia.movimientos.reduce((acc, mb) => {
    acc[mb.banco_origen_id] = (acc[mb.banco_origen_id] || 0) - mb.monto;
    acc[mb.banco_destino_id] = (acc[mb.banco_destino_id] || 0) + mb.monto;
    return acc;
  }, {});
  const transDe = (lista, bid) => lista.filter(m => m.metodo === 'transferencia' && (m.banco_id ?? null) === bid);
  const clavesBanco = [
    ...new Set([
      ...bancosCtx.activos.map(b => b.id),
      ...saldosCuentaHoy.map(m => m.banco_id ?? null),
      ...[...empleados, ...ingresosDia, ...gastos].filter(m => m.metodo === 'transferencia').map(m => m.banco_id ?? null),
      ...Object.keys(netoBancos).map(Number),
    ]),
  ];
  const porBanco = clavesBanco
    .map(bid => {
      const saldos = saldosCuentaHoy.filter(m => (m.banco_id ?? null) === bid);
      const saldo = saldos.length ? sumaDe(saldos) : null;
      const ingresos = sumaDe(transDe(empleados, bid)) + sumaDe(transDe(ingresosDia, bid));
      const g = transDe(gastos, bid);
      const gastosB = sumaDe(g.filter(m => m.confirmado !== false));
      const sinConfB = sumaDe(g.filter(m => m.confirmado === false));
      const neto = netoBancos[bid] || 0;
      const disponible = saldo !== null ? saldo : ingresos;
      const resta = disponible - gastosB + neto;
      const ayer = bancosDia.saldos_ayer?.[bid ?? 'sin_banco'] ?? null;
      return {
        bid,
        banco: bancosCtx.bancoDe(bid),
        saldo,
        disponible,
        gastos: gastosB,
        sinConfirmar: sinConfB,
        neto,
        resta,
        siConfirma: resta - sinConfB,
        pctAyer: saldo !== null && ayer ? ((saldo - ayer) / Math.abs(ayer)) * 100 : null,
      };
      // "Sin banco" solo si tiene algo; un banco activo sin nada igual se lista.
    })
    .filter(b => b.bid !== null || b.saldo !== null || b.disponible || b.gastos || b.sinConfirmar);
  const restaDeBanco = bid => porBanco.find(b => b.bid === (bid ?? null))?.resta ?? null;
  // Desglose visible con 2+ bancos activos, o si el día ya tiene más de un banco en juego.
  const mostrarBancos = bancosCtx.multi || porBanco.filter(b => b.bid !== null).length > 1;

  const disponibleTrans = porBanco.reduce((s, b) => s + b.disponible, 0);

  // Solo los gastos confirmados (confirmado !== false) descuentan de la caja
  const gastosEfvo = gastos.filter(m => m.metodo === 'efectivo' && m.confirmado !== false).reduce((s, m) => s + m.monto, 0);
  const gastosTrans = gastos.filter(m => m.metodo === 'transferencia' && m.confirmado !== false).reduce((s, m) => s + m.monto, 0);
  const sinConfirmarEfvo = gastos.filter(m => m.metodo === 'efectivo' && m.confirmado === false).reduce((s, m) => s + m.monto, 0);
  const sinConfirmarTrans = gastos.filter(m => m.metodo === 'transferencia' && m.confirmado === false).reduce((s, m) => s + m.monto, 0);

  // Aviso (no bloquea) si una transferencia deja a su banco en negativo.
  const avisarSiNegativo = (bid, monto) => {
    if (!mostrarBancos) return;
    const r = restaDeBanco(bid ?? bancosCtx.predeterminado?.id ?? null);
    if (r !== null && r - monto < -0.005) {
      const nombre = bancosCtx.bancoDe(bid ?? bancosCtx.predeterminado?.id)?.nombre || 'el banco';
      toast(`Ojo: ${nombre} queda en negativo (${fmt(r - monto)})`, { icon: '⚠️' });
    }
  };
  // Misma cuenta que hace ResumenMetodo (`restante`). Se calcula acá porque el
  // atajo de arriba muestra el resultado sin montar la card.
  const restaEfvo = disponibleEfvo - gastosEfvo;
  const restaTrans = disponibleTrans - gastosTrans;

  // Mirando un día futuro los pendientes no se confirman (el backend también lo
  // rechaza): se pagan desde hoy, en "Próximos vencimientos".
  const fechaEsFutura = fecha > todayStr();
  const proximosFiltrados = filtroProximos === 'todos' ? proximos : proximos.filter(m => m.metodo === filtroProximos);
  // [{ fecha, items }] en orden de vencimiento (el backend ya los devuelve por fecha).
  const proximosPorFecha = proximosFiltrados.reduce((grupos, m) => {
    const ultimo = grupos[grupos.length - 1];
    if (ultimo?.fecha === m.fecha) ultimo.items.push(m);
    else grupos.push({ fecha: m.fecha, items: [m] });
    return grupos;
  }, []);
  const bloqueoFuturo = fechaEsFutura ? 'Estás viendo un día futuro: los pagos se confirman desde hoy' : null;
  const bloqueoSync = m => (sincronizando && m.auto_sync ? 'Sincronizando vencimientos, esperá un momento…' : null);
  const bloqueoDe = m => bloqueoFuturo || bloqueoSync(m);

  const formProps = {
    fecha,
    onSave: handleSave,
    onCancel: () => {
      setShowForm(false);
      setEditingMov(null);
    },
    empleadosList: config.empleados || [],
    proveedoresList: config.proveedores || [],
    rubros,
    allSubrubros,
    // Elegir un subrubro Sumatoria en "Registrar el pago en un subrubro" cambia al
    // formulario de la sumatoria, con lo que ya se había cargado.
    onElegirSumatoria: (sub, prefill) => {
      setShowForm(false);
      setEditingMov(null);
      setTipoForm(null);
      setSumatoriaForm({ subrubro: sub, prefill });
    },
  };

  return (
    // Hasta xl: una columna, con el atajo "Queda" arriba. Desde xl: lista a la izquierda y el
    // cierre del día fijo a la derecha, para que no quede detrás de 70+ ítems.
    <div className="max-w-2xl xl:max-w-5xl mx-auto xl:grid xl:grid-cols-[minmax(0,1fr)_20rem] xl:gap-6 xl:items-start">
      <div className="space-y-5 min-w-0">
        {/* Navegación de fecha. En mobile la fecha va sola en su fila y las acciones
          debajo: no entran los 6 botones más la fecha larga en 360px de ancho. */}
        <div data-date-nav className="flex flex-wrap items-center gap-1 sm:gap-2">
          <button
            onClick={() => setFecha(addDays(fecha, -1))}
            aria-label="Día anterior"
            className="w-11 h-11 flex items-center justify-center rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-500 shrink-0"
          >
            <ChevronLeft size={20} />
          </button>
          <div className="flex-1 min-w-0 text-center">
            <button
              onClick={() => {
                try {
                  dateInputRef.current?.showPicker();
                } catch {
                  dateInputRef.current?.click();
                }
              }}
              className="min-h-11 sm:min-h-0 font-semibold text-slate-800 dark:text-slate-100 hover:text-blue-500 dark:hover:text-blue-400 transition-colors max-w-full truncate"
            >
              <span className="sm:hidden">{formatFechaMobile(fecha)}</span>
              <span className="hidden sm:inline">{formatFecha(fecha)}</span>
            </button>
            {fecha !== todayStr() && (
              <button
                onClick={() => setFecha(todayStr())}
                className="text-xs text-blue-600 dark:text-blue-400 hover:underline block mx-auto -mt-1 sm:mt-0 pb-1"
              >
                Ir a hoy
              </button>
            )}
          </div>
          <button
            onClick={() => setFecha(addDays(fecha, 1))}
            aria-label="Día siguiente"
            className="w-11 h-11 flex items-center justify-center rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-500 shrink-0"
          >
            <ChevronRight size={20} />
          </button>
          <input ref={dateInputRef} type="date" value={fecha} onChange={e => setFecha(e.target.value)} className="sr-only" />
          {/* Cuatro íconos sueltos no se entienden: en mobile cada uno lleva su
            etiqueta debajo y se reparten el ancho. En `sm:` vuelven a ser íconos
            con `title`, que ahí sí hay hover. */}
          <div className="flex items-stretch justify-end gap-1 sm:gap-2 w-full sm:w-auto">
            <button
              onClick={() => setOcultarSaldos(v => !v)}
              className={toolbarBtn}
              aria-label={ocultarSaldos ? 'Mostrar saldos' : 'Ocultar saldos'}
              title={ocultarSaldos ? 'Mostrar saldos' : 'Ocultar saldos'}
            >
              {ocultarSaldos ? <EyeOff size={18} /> : <Eye size={18} />}
              <span className={toolbarLbl}>{ocultarSaldos ? 'Mostrar' : 'Ocultar'}</span>
            </button>
            <button
              onClick={() => refrescarTodo()}
              disabled={refreshing}
              className={`${toolbarBtn} disabled:opacity-50`}
              aria-label="Refrescar"
              title={sincronizando ? 'Sincronizando vencimientos…' : 'Refrescar ahora (sincroniza pagos y vencimientos)'}
            >
              <RefreshCw size={18} className={refreshing || sincronizando ? 'animate-spin' : ''} />
              <span className={toolbarLbl}>Refrescar</span>
            </button>
            <button
              onClick={() => setShowExport(true)}
              className={`${toolbarBtn} hover:text-emerald-600 dark:hover:text-emerald-400`}
              title="Exportar mes a Excel"
              aria-label="Exportar mes a Excel"
            >
              <FileSpreadsheet size={18} />
              <span className={toolbarLbl}>Excel</span>
            </button>
            <button onClick={() => setShowConfig(true)} className={toolbarBtn} title="Configurar empleados y proveedores" aria-label="Ajustes de la caja">
              <Settings size={18} />
              <span className={toolbarLbl}>Ajustes</span>
            </button>
          </div>
        </div>

        {/* Día futuro: se puede mirar, pero no confirmar pagos (quedarían registrados
          en una fecha que todavía no pasó). */}
        {fechaEsFutura && (
          <div
            role="status"
            className="flex items-center justify-between gap-3 px-4 py-2.5 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-sm text-amber-800 dark:text-amber-300"
          >
            <span className="flex items-center gap-2 min-w-0">
              <Clock size={15} className="shrink-0" />
              <span>
                Estás viendo un día futuro. Los pagos no se pueden confirmar acá: pagalos desde hoy, en <strong>Próximos vencimientos</strong>.
              </span>
            </span>
            <button
              onClick={() => setFecha(todayStr())}
              className="shrink-0 min-h-11 sm:min-h-0 text-xs font-semibold text-amber-700 dark:text-amber-300 hover:underline"
            >
              Ir a hoy
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 min-w-0">
                <Wallet size={15} className="text-slate-500 shrink-0" />
                <span className="text-sm font-semibold text-slate-700 dark:text-slate-300 truncate">Saldo del día anterior</span>
                <InfoTooltip text="Efectivo en caja al empezar el día. Se calcula automáticamente del cierre de ayer. Ajustalo si hay una diferencia." />
              </div>
              {!editandoSaldo && (
                <button
                  onClick={() => {
                    setSaldoInput(saldoInicial || '');
                    setEditandoSaldo(true);
                  }}
                  className="shrink-0 min-h-11 sm:min-h-0 -my-2 sm:my-0 px-1 text-xs text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1"
                >
                  <Pencil size={11} /> {saldoMov ? 'Editar' : 'Ajustar'}
                </button>
              )}
            </div>
            {editandoSaldo ? (
              <div ref={saldoEditRef} className="flex gap-2 mt-3">
                <input
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="any"
                  className={inputCls}
                  placeholder="Saldo del día anterior"
                  value={saldoInput}
                  onChange={e => setSaldoInput(e.target.value)}
                  autoFocus
                  onKeyDown={e => e.key === 'Enter' && handleSaldoInicial()}
                />
                <button
                  onClick={handleSaldoInicial}
                  className="shrink-0 min-w-11 min-h-11 sm:min-h-0 bg-blue-600 text-white px-3 rounded-lg text-sm font-medium hover:bg-blue-700"
                >
                  OK
                </button>
                <button
                  onClick={() => setEditandoSaldo(false)}
                  aria-label="Cancelar"
                  className="shrink-0 min-w-11 min-h-11 sm:min-h-0 text-slate-500 dark:text-slate-400 hover:text-slate-600 px-2"
                >
                  ✕
                </button>
              </div>
            ) : (
              <div className="mt-1">
                <p className={`text-2xl font-bold ${saldoInicial ? 'text-slate-800 dark:text-slate-100' : 'text-slate-500 dark:text-slate-400'}`}>
                  {ocultarSaldos ? '••••••' : saldoInicial ? fmt(saldoInicial) : '—'}
                </p>
                <div className="flex items-center gap-2 mt-0.5">
                  <span className="text-xs px-1.5 py-0.5 rounded bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400 font-medium">
                    💵 Efectivo
                  </span>
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    {saldoMov ? 'Ajustado manualmente' : saldoAutoCalculado !== null ? 'Efectivo del día anterior' : 'Sin datos del día anterior'}
                  </span>
                </div>
              </div>
            )}
          </div>

          <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 min-w-0">
                <ArrowLeftRight size={15} className="text-blue-600 dark:text-blue-400 shrink-0" />
                <span className="text-sm font-semibold text-slate-700 dark:text-slate-300 truncate">Saldo en cuenta</span>
                <InfoTooltip text="Total en la cuenta bancaria hoy. El sistema calcula el ingreso por transferencia restando el saldo de ayer al de hoy." />
              </div>
              {!editandoSaldoCuenta && (
                <div className="shrink-0 flex items-center gap-2 -my-2 sm:my-0">
                  <button
                    onClick={() => {
                      // Varios bancos: un campo por banco en un modal. Uno solo: como siempre.
                      if (mostrarBancos) {
                        setShowSaldosBancos(true);
                        return;
                      }
                      setSaldoCuentaInput(saldoCuentaHoy ?? '');
                      setEditandoSaldoCuenta(true);
                    }}
                    className="min-h-11 sm:min-h-0 px-1 text-xs text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1"
                  >
                    <Pencil size={11} /> {saldoCuentaMov ? 'Editar' : 'Ingresar'}
                  </button>
                </div>
              )}
            </div>
            {editandoSaldoCuenta ? (
              <div ref={saldoCuentaEditRef} className="flex gap-2 mt-3">
                <input
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="any"
                  className={inputCls}
                  placeholder="Saldo actual en cuenta"
                  value={saldoCuentaInput}
                  onChange={e => setSaldoCuentaInput(e.target.value)}
                  autoFocus
                  onKeyDown={e => e.key === 'Enter' && handleSaldoCuenta()}
                />
                <button
                  onClick={handleSaldoCuenta}
                  className="shrink-0 min-w-11 min-h-11 sm:min-h-0 bg-blue-600 text-white px-3 rounded-lg text-sm font-medium hover:bg-blue-700"
                >
                  OK
                </button>
                <button
                  onClick={() => setEditandoSaldoCuenta(false)}
                  aria-label="Cancelar"
                  className="shrink-0 min-w-11 min-h-11 sm:min-h-0 text-slate-500 dark:text-slate-400 hover:text-slate-600 px-2"
                >
                  ✕
                </button>
              </div>
            ) : (
              <div className="mt-1">
                <p className={`text-2xl font-bold ${saldoCuentaHoy !== null ? 'text-slate-800 dark:text-slate-100' : 'text-slate-500 dark:text-slate-400'}`}>
                  {ocultarSaldos ? '••••••' : saldoCuentaHoy !== null ? fmt(saldoCuentaHoy) : '—'}
                </p>
                <div className="flex items-center gap-2 mt-0.5 min-w-0">
                  <span className="shrink-0 text-xs px-1.5 py-0.5 rounded bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400 font-medium">
                    🏦 Transferencia
                  </span>
                  {ingresoTransDia !== null ? (
                    <span className={`text-xs font-medium ${ingresoTransDia >= 0 ? 'text-blue-600 dark:text-blue-400' : 'text-red-600 dark:text-red-400'}`}>
                      {ingresoTransDia >= 0 ? '↑' : '↓'}{' '}
                      {ocultarSaldos ? '••••' : pctTransDia !== null ? `${fmtPct(pctTransDia, { signo: false })}` : fmt(Math.abs(ingresoTransDia))} vs. día
                      anterior
                    </span>
                  ) : (
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      {saldoCuentaAyer !== null ? 'Ingresá el saldo de hoy.' : 'Sin datos de cuenta'}
                    </span>
                  )}
                  {/* Bancos plegados: la card queda del alto de la de efectivo. */}
                  {(mostrarBancos || bancosDia.movimientos.length > 0) && (
                    <button
                      type="button"
                      onClick={() => setBancosOpen(v => !v)}
                      aria-expanded={bancosOpen}
                      className="ml-auto shrink-0 min-h-11 sm:min-h-0 -my-2 sm:my-0 px-1 text-xs text-slate-500 dark:text-slate-400 hover:text-blue-600 flex items-center gap-0.5"
                    >
                      {porBanco.filter(b => b.bid !== null).length} bancos
                      {bancosDia.movimientos.length > 0 && <span className="hidden sm:inline"> · {bancosDia.movimientos.length} mov.</span>}
                      <ChevronDown size={12} className={`transition-transform ${bancosOpen ? 'rotate-180' : ''}`} />
                    </button>
                  )}
                </div>
                {/* Desglose por banco (2+ bancos) y movimientos entre bancos del día. */}
                {bancosOpen && mostrarBancos && (
                  <ul className="mt-3 pt-2 border-t border-slate-100 dark:border-slate-700 space-y-1.5">
                    {porBanco
                      .filter(b => b.bid !== null || b.saldo !== null)
                      .map(b => (
                        <li key={b.bid ?? 'sin'} className="flex items-center gap-2 text-xs">
                          <BancoBadge banco={b.banco} />
                          {b.pctAyer !== null && !ocultarSaldos && (
                            <span className={b.pctAyer >= 0 ? 'text-blue-600 dark:text-blue-400' : 'text-red-600 dark:text-red-400'}>
                              {b.pctAyer >= 0 ? '↑' : '↓'} {fmtPct(b.pctAyer, { signo: false })}
                            </span>
                          )}
                          <span className="ml-auto font-semibold tabular-nums text-slate-700 dark:text-slate-200">
                            {ocultarSaldos ? '••••' : b.saldo !== null ? fmt(b.saldo) : <span className="font-normal text-slate-400">sin cargar</span>}
                          </span>
                        </li>
                      ))}
                  </ul>
                )}
                {bancosOpen && bancosDia.movimientos.length > 0 && (
                  <ul
                    className="mt-2 pt-2 border-t border-dashed border-slate-200 dark:border-slate-700 space-y-1"
                    aria-label="Movimientos entre bancos del día"
                  >
                    {bancosDia.movimientos.map(mb => {
                      const o = bancosCtx.bancoDe(mb.banco_origen_id),
                        d = bancosCtx.bancoDe(mb.banco_destino_id);
                      return (
                        <li key={mb.id} className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                          <span className="truncate min-w-0" title={mb.descripcion || undefined}>
                            {o?.alias || o?.nombre || '?'} → {d?.alias || d?.nombre || '?'}
                          </span>
                          <span className="ml-auto font-semibold tabular-nums shrink-0">{ocultarSaldos ? '••••' : fmt(mb.monto)}</span>
                          <button
                            type="button"
                            onClick={() => setMovBancoForm({ initial: mb })}
                            aria-label="Editar movimiento entre bancos"
                            className="shrink-0 w-11 h-11 sm:w-7 sm:h-7 flex items-center justify-center rounded text-slate-500 hover:text-blue-600"
                          >
                            <Pencil size={12} />
                          </button>
                          <button
                            type="button"
                            aria-label="Eliminar movimiento entre bancos"
                            onClick={async () => {
                              if (
                                !(await confirmar({
                                  message: `¿Eliminar el movimiento de ${fmt(mb.monto)}?`,
                                  detail: 'Se revierte en los dos bancos.',
                                  confirmLabel: 'Eliminar',
                                }))
                              )
                                return;
                              try {
                                await bancosApi.deleteMovimiento(mb.id);
                                toast.success('Movimiento eliminado');
                                cargar();
                              } catch (err) {
                                toast.error(err?.response?.data?.error || 'No se pudo eliminar');
                              }
                            }}
                            className="shrink-0 w-11 h-11 sm:w-7 sm:h-7 flex items-center justify-center rounded text-slate-500 hover:text-red-600"
                          >
                            <Trash2 size={12} />
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
                {/* Movimiento entre bancos: acceso discreto, solo con 2+ bancos activos. */}
                {bancosOpen && bancosCtx.multi && (
                  <button
                    type="button"
                    onClick={() => setMovBancoForm({ initial: null })}
                    className="mt-2 min-h-11 sm:min-h-0 text-xs text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1"
                  >
                    <ArrowLeftRight size={11} /> Movimiento entre bancos
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Atajo al resumen: "¿cuánto me queda?" es la pregunta con la que se entra a
          la Caja. El detalle vive al final (es el total de lo que está más abajo);
          arriba va solo la línea de fondo. Tocarlo baja al detalle. Desde xl no
          hace falta: el cierre del día está fijo en la columna derecha. */}
        <button
          onClick={() => resumenRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
          className="xl:hidden w-full flex items-center gap-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-3 text-left hover:bg-slate-50 dark:hover:bg-slate-700/40 active:bg-slate-50 dark:active:bg-slate-700/40 transition-colors"
        >
          <span className="flex-1 min-w-0 grid grid-cols-2 gap-x-3 gap-y-1">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
              <Banknote size={13} className="text-green-700 dark:text-green-400 shrink-0" /> Queda en efectivo
            </span>
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
              <ArrowLeftRight size={13} className="text-blue-700 dark:text-blue-400 shrink-0" /> Queda en cuenta
            </span>
            <span
              className={`text-base sm:text-lg font-bold tabular-nums whitespace-nowrap ${restaEfvo >= 0 ? 'text-slate-800 dark:text-slate-100' : 'text-red-600 dark:text-red-400'}`}
            >
              {ocultarSaldos ? '••••••' : fmt(restaEfvo)}
            </span>
            <span
              className={`text-base sm:text-lg font-bold tabular-nums whitespace-nowrap ${restaTrans >= 0 ? 'text-slate-800 dark:text-slate-100' : 'text-red-600 dark:text-red-400'}`}
            >
              {ocultarSaldos ? '••••••' : fmt(restaTrans)}
            </span>
            {sinConfirmarEfvo + sinConfirmarTrans > 0 && (
              <span className="col-span-2 text-xs text-amber-700 dark:text-amber-400 flex items-center gap-1">
                <Clock size={12} /> {gastosPend.length} por confirmar · {fmt(sinConfirmarEfvo + sinConfirmarTrans)}
              </span>
            )}
          </span>
          <ChevronDown size={16} className="text-slate-500 dark:text-slate-400 shrink-0" />
        </button>

        <div>
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <Plus size={14} className="text-amber-600 dark:text-amber-400" />
              <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-300">Ingresos extra</h3>
              {ingresosExtra.length > 0 && (
                <span className="text-xs text-slate-500 dark:text-slate-400">{fmt(ingresosExtra.reduce((s, m) => s + m.monto, 0))}</span>
              )}
            </div>
            <button
              onClick={() => openForm('ingreso_extra')}
              className="min-h-11 sm:min-h-0 px-1.5 -mr-1.5 text-xs text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1 shrink-0"
            >
              <Plus size={13} /> Agregar
            </button>
          </div>
          {/* La edición de un cobro de deuda (ingreso con movimiento_id) se renderiza
            en la sección "Deudas por cobrar", no acá. */}
          {showForm && (tipoForm === 'ingreso_extra' || (editingMov?.tipo === 'ingreso_extra' && editingMov?.movimiento_id == null)) && (
            <div className="mb-2">
              <EntryForm {...formProps} initial={editingMov} tipoForzado={editingMov ? null : 'ingreso_extra'} />
            </div>
          )}
          {ingresosExtra.map(m => (
            <div key={m.id} className="mb-1.5 sm:mb-2">
              {/* Abono de deuda espejado desde un subrubro (origen 'subrubro'): verde y
                con acceso directo al subrubro de origen. Ingreso manual: ámbar. */}
              {editingMov?.id === m.id && showForm ? null : (
                <MovRow
                  m={m}
                  onEdit={handleEdit}
                  onDelete={handleDelete}
                  colorMonto={m.origen === 'subrubro' ? 'text-green-700 dark:text-green-400' : 'text-amber-700 dark:text-amber-400'}
                  subrubro={m.origen === 'subrubro' ? subrubroDe(m) : null}
                  onGoToSubrubro={onNavigate ? handleGoToSubrubro : undefined}
                />
              )}
            </div>
          ))}
        </div>

        <div>
          <div className="flex items-center justify-between mb-2">
            <button
              type="button"
              onClick={() => setEmpleadosOpen(v => !v)}
              className="flex items-center gap-2 min-h-11 sm:min-h-0 text-left flex-1 min-w-0 hover:opacity-80 transition-opacity"
            >
              <Users size={14} className="text-green-700 dark:text-green-400 shrink-0" />
              <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-300">Cajas empleados</h3>
              {empleados.length > 0 && <span className="text-xs text-slate-500 dark:text-slate-400">{fmt(empleados.reduce((s, m) => s + m.monto, 0))}</span>}
              {!empleadosOpen && empleados.length > 0 && <span className="text-xs text-slate-500 dark:text-slate-400">· {empleados.length}</span>}
              <ChevronDown size={14} className={`text-slate-500 dark:text-slate-400 shrink-0 transition-transform ${empleadosOpen ? 'rotate-180' : ''}`} />
            </button>
            <button
              onClick={() => {
                setEmpleadosOpen(true);
                openForm('empleado');
              }}
              className="min-h-11 sm:min-h-0 px-1.5 -mr-1.5 text-xs text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1 shrink-0 ml-2"
            >
              <Plus size={13} /> Agregar
            </button>
          </div>
          {empleadosOpen && (
            <>
              {showForm && (tipoForm === 'empleado' || editingMov?.tipo === 'empleado') && (
                <div className="mb-2">
                  <EntryForm
                    {...formProps}
                    initial={editingMov}
                    tipoForzado={editingMov ? null : 'empleado'}
                    cargadosHoy={[...new Set(empleados.map(m => m.concepto))]}
                  />
                </div>
              )}
              {empleados.length === 0 && !(showForm && tipoForm === 'empleado') && (
                <p className="text-xs text-slate-500 dark:text-slate-400 py-2 text-center">Sin empleados cargados</p>
              )}
              {empleados.map(m => (
                <div key={m.id} className="mb-1.5 sm:mb-2">
                  {editingMov?.id === m.id && showForm ? null : (
                    <MovRow m={m} onEdit={handleEdit} onDelete={handleDelete} colorMonto="text-green-700 dark:text-green-400" />
                  )}
                </div>
              ))}
            </>
          )}
        </div>

        <div>
          {/* Título en su propia fila a ancho completo; monto y acciones abajo: en una sola fila
            el que cede ancho es el título ("Gas..."). En `sm:` entra todo en una línea. */}
          <div className="mb-2 sm:flex sm:flex-wrap sm:items-center sm:justify-between sm:gap-y-1">
            <button
              type="button"
              onClick={() => setGastosOpen(v => !v)}
              className="w-full sm:w-auto flex items-center gap-2 min-h-11 sm:min-h-0 text-left sm:flex-1 sm:min-w-0 hover:opacity-80 transition-opacity"
            >
              <ShoppingCart size={14} className="text-slate-500 dark:text-slate-400 shrink-0" />
              <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-300 sm:truncate">Gastos y proveedores</h3>
              <span className="hidden sm:contents">
                {gastos.length > 0 && <span className="text-xs text-slate-500 dark:text-slate-400">{fmt(gastos.reduce((s, m) => s + m.monto, 0))}</span>}
                {!gastosOpen && gastos.length > 0 && <span className="text-xs text-slate-500 dark:text-slate-400">· {gastos.length}</span>}
              </span>
              <ChevronDown
                size={14}
                className={`text-slate-500 dark:text-slate-400 shrink-0 transition-transform ml-auto sm:ml-0 ${gastosOpen ? 'rotate-180' : ''}`}
              />
            </button>
            <div className="flex items-center gap-2 sm:contents">
              {/* El total solo en mobile: en `sm:` ya va pegado al título. */}
              {gastos.length > 0 && (
                <span className="sm:hidden text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  {fmt(gastos.reduce((s, m) => s + m.monto, 0))} · {gastos.length}
                </span>
              )}
              {hayDescuentos && (
                <button
                  onClick={() => setSoloDescuentos(v => !v)}
                  title={soloDescuentos ? 'Mostrar todos los pagos' : `Ver solo los pagos con descuento (${fmt(totalDescuentos)} descontados hoy)`}
                  className={`text-xs shrink-0 sm:ml-2 px-1.5 py-0.5 rounded-full flex items-center gap-1 transition-colors ${
                    soloDescuentos ? 'bg-purple-600 text-white' : 'text-purple-600 dark:text-purple-400 hover:bg-purple-100 dark:hover:bg-purple-900/40'
                  }`}
                >
                  <Percent size={10} /> {fmt(totalDescuentos)}
                </button>
              )}
              {gastosPend.length > 0 && (
                <button
                  onClick={allGastosSelected ? clearSelection : selectAllGastos}
                  className="min-h-11 sm:min-h-0 px-1.5 text-xs text-slate-500 dark:text-slate-400 hover:text-blue-500 hover:underline shrink-0 ml-auto sm:ml-2"
                >
                  {allGastosSelected ? 'Quitar selección' : 'Seleccionar pendientes'}
                </button>
              )}
              {/* Atajo a las sumatorias (retiros de socios, etc.): solo si hay alguna. */}
              {subsSumatoria.length > 0 && (
                <button
                  onClick={() => {
                    setGastosOpen(true);
                    setSumatoriaForm({});
                  }}
                  title="Cargar en un subrubro Sumatoria (descuenta de la caja)"
                  className="min-h-11 sm:min-h-0 px-1.5 text-xs text-violet-700 dark:text-violet-300 hover:underline flex items-center gap-1 shrink-0 sm:ml-2"
                >
                  <Sigma size={13} /> Sumatoria
                </button>
              )}
              <button
                onClick={() => {
                  setGastosOpen(true);
                  openForm('gasto');
                }}
                className="min-h-11 sm:min-h-0 px-1.5 -mr-1.5 text-xs text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1 shrink-0 sm:ml-2"
              >
                <Plus size={13} /> Agregar
              </button>
            </div>
          </div>
          {gastosOpen && (
            <>
              {showForm && (tipoForm === 'gasto' || editingMov?.tipo === 'gasto') && (
                <div className="mb-2">
                  <EntryForm {...formProps} initial={editingMov} tipoForzado={editingMov ? null : 'gasto'} />
                </div>
              )}
              {gastos.length === 0 && !(showForm && tipoForm === 'gasto') && (
                <p className="text-xs text-slate-500 dark:text-slate-400 py-2 text-center">Sin gastos cargados</p>
              )}
              {/* Agrupados por método (transferencias → efectivo → sin método) y dentro
                de cada grupo alfabéticamente por proveedor/concepto. */}
              {agruparPorMetodo(gastosVisibles, nombreProveedor).map(grupo => (
                <div key={grupo.key ?? 'sin-metodo'} className="mb-3">
                  <GrupoHeader grupo={grupo} />
                  {grupo.items.map(m => (
                    <div key={m.id} className="mb-1.5 sm:mb-2">
                      {editingMov?.id === m.id && showForm ? null : (
                        <MovRow
                          m={m}
                          onEdit={handleEdit}
                          onDelete={handleDelete}
                          onConfirmar={handleConfirmarGasto}
                          colorMonto="text-red-600 dark:text-red-400"
                          confirming={confirmingId === m.id}
                          subrubro={subrubroDe(m)}
                          onGoToSubrubro={onNavigate ? handleGoToSubrubro : undefined}
                          selectable={m.confirmado === false}
                          selected={selectedIds.has(m.id)}
                          onToggleSelect={toggleSelection}
                          hideMetodo
                          aplicaDescuento={!!subrubroDe(m)?.aplica_descuento}
                          bloqueoConfirmar={bloqueoDe(m)}
                          onPagoParcial={mov => setParcialDe({ item: mov, fechaPago: fecha })}
                          onEditarBoleta={setBoletaDe}
                        />
                      )}
                    </div>
                  ))}
                </div>
              ))}
            </>
          )}
        </div>

        {/* Deudas por cobrar — ingresos pendientes de cobro sincronizados desde los
          subrubros DEUDA. Mismo flujo que los gastos: seleccionar varias, confirmar
          con ✓ (registra el abono en el subrubro y suma a los ingresos del día). */}
        {(deudasCobro.length > 0 || (showForm && editingMov?.tipo === 'ingreso_extra' && editingMov?.movimiento_id != null)) && (
          <div>
            {/* Mismo criterio que "Gastos y proveedores": título a ancho completo
              en mobile, monto y acciones en la fila siguiente. */}
            <div className="mb-2 sm:flex sm:flex-wrap sm:items-center sm:justify-between sm:gap-y-1">
              <button
                type="button"
                onClick={() => setDeudasOpen(v => !v)}
                className="w-full sm:w-auto flex items-center gap-2 min-h-11 sm:min-h-0 text-left sm:flex-1 sm:min-w-0 hover:opacity-80 transition-opacity"
              >
                <HandCoins size={14} className="text-slate-500 dark:text-slate-400 shrink-0" />
                <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-300 sm:truncate">Deudas por cobrar</h3>
                <span className="hidden sm:contents">
                  {deudasCobro.length > 0 && (
                    <span className="text-xs text-slate-500 dark:text-slate-400">{fmt(deudasCobro.reduce((s, m) => s + m.monto, 0))}</span>
                  )}
                  {!deudasOpen && deudasCobro.length > 0 && <span className="text-xs text-slate-500 dark:text-slate-400">· {deudasCobro.length}</span>}
                </span>
                <InfoTooltip text="Plata que te deben, vencida o por vencer. Al confirmar el cobro con ✓ se registra el abono en el subrubro y el monto se suma a los ingresos del día bajo su método." />
                <ChevronDown
                  size={14}
                  className={`text-slate-500 dark:text-slate-400 shrink-0 transition-transform ml-auto sm:ml-0 ${deudasOpen ? 'rotate-180' : ''}`}
                />
              </button>
              <div className="flex items-center gap-2 sm:contents">
                {deudasCobro.length > 0 && (
                  <span className="sm:hidden text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {fmt(deudasCobro.reduce((s, m) => s + m.monto, 0))} · {deudasCobro.length}
                  </span>
                )}
                {deudasPend.length > 0 && (
                  <button
                    onClick={allDeudasSelected ? clearSelection : selectAllDeudas}
                    className="min-h-11 sm:min-h-0 px-1.5 text-xs text-slate-500 dark:text-slate-400 hover:text-blue-500 hover:underline shrink-0 ml-auto sm:ml-2"
                  >
                    {allDeudasSelected ? 'Quitar selección' : 'Seleccionar pendientes'}
                  </button>
                )}
              </div>
            </div>
            {deudasOpen && (
              <>
                {showForm && editingMov?.tipo === 'ingreso_extra' && editingMov?.movimiento_id != null && (
                  <div className="mb-2">
                    <EntryForm {...formProps} initial={editingMov} />
                  </div>
                )}
                {agruparPorMetodo(deudasCobro, nombreProveedor).map(grupo => (
                  <div key={grupo.key ?? 'sin-metodo'} className="mb-3">
                    <GrupoHeader grupo={grupo} />
                    {grupo.items.map(m => (
                      <div key={m.id} className="mb-1.5 sm:mb-2">
                        {editingMov?.id === m.id && showForm ? null : (
                          <MovRow
                            m={m}
                            onEdit={handleEdit}
                            onDelete={handleDelete}
                            onConfirmar={handleConfirmarGasto}
                            colorMonto="text-orange-700 dark:text-orange-400"
                            confirming={confirmingId === m.id}
                            subrubro={subrubroDe(m)}
                            onGoToSubrubro={onNavigate ? handleGoToSubrubro : undefined}
                            selectable={m.confirmado === false}
                            selected={selectedIds.has(m.id)}
                            onToggleSelect={toggleSelection}
                            hideMetodo
                            bloqueoConfirmar={bloqueoDe(m)}
                            onPagoParcial={mov => setParcialDe({ item: mov, fechaPago: fecha })}
                            onEditarBoleta={setBoletaDe}
                          />
                        )}
                      </div>
                    ))}
                  </div>
                ))}
              </>
            )}
          </div>
        )}

        {/* Próximos vencimientos — solo mirando hoy. Un botón compacto arriba de los
          totales que abre la lista en una ventana, para no alargar la Caja del día.
          En xl ya está en la columna "Cierre del día": acá se oculta para no repetirlo. */}
        {proximos.length > 0 && (
          <button
            type="button"
            onClick={() => setShowProximos(true)}
            className="xl:hidden w-full min-h-11 flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700/50 text-left transition-colors"
          >
            <Clock size={15} className="text-slate-500 dark:text-slate-400 shrink-0" />
            <span className="text-sm font-semibold text-slate-700 dark:text-slate-300">Próximos vencimientos</span>
            <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">· {proximos.length}</span>
            <span className="ml-auto text-sm font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
              {fmt(proximos.reduce((s, m) => s + m.monto, 0))}
            </span>
            <ChevronRight size={15} className="text-slate-500 dark:text-slate-400 shrink-0" />
          </button>
        )}

        {/* Resumen — al final, después de los gastos que suma. El acceso rápido
          está arriba (botón "Resta efectivo / Resta transferencia"). */}
        <div ref={resumenRef} className="xl:hidden grid grid-cols-1 sm:grid-cols-2 gap-3 scroll-mt-4">
          <ResumenMetodo
            label="Efectivo"
            icon={Banknote}
            color="text-green-700 dark:text-green-400"
            disponible={disponibleEfvo}
            gastos={gastosEfvo}
            sinConfirmar={sinConfirmarEfvo}
          />
          <ResumenMetodo
            label="Transferencia"
            icon={ArrowLeftRight}
            color="text-blue-700 dark:text-blue-400"
            disponible={disponibleTrans}
            gastos={gastosTrans}
            sinConfirmar={sinConfirmarTrans}
            labelDisponible={ingresoTransDia !== null ? 'Ingreso del día' : 'Disponible'}
          />
          {mostrarBancos && (
            <div className="sm:col-span-2">
              <DesgloseBancos porBanco={porBanco} ocultar={ocultarSaldos} />
            </div>
          )}
        </div>
      </div>

      {/* Cierre del día (xl): fijo arriba de la columna derecha mientras se
          recorre la lista. */}
      <aside aria-label="Cierre del día" className="hidden xl:block sticky top-0 space-y-3">
        <h2 className="text-sm font-semibold text-slate-700 dark:text-slate-300 px-1">Cierre del día</h2>
        <ResumenMetodo
          label="Efectivo"
          icon={Banknote}
          color="text-green-700 dark:text-green-400"
          disponible={disponibleEfvo}
          gastos={gastosEfvo}
          sinConfirmar={sinConfirmarEfvo}
        />
        <ResumenMetodo
          label="Transferencia"
          icon={ArrowLeftRight}
          color="text-blue-700 dark:text-blue-400"
          disponible={disponibleTrans}
          gastos={gastosTrans}
          sinConfirmar={sinConfirmarTrans}
          labelDisponible={ingresoTransDia !== null ? 'Ingreso del día' : 'Disponible'}
        />
        {mostrarBancos && <DesgloseBancos porBanco={porBanco} ocultar={ocultarSaldos} />}
        {proximos.length > 0 && (
          <button
            type="button"
            onClick={() => setShowProximos(true)}
            className="w-full min-h-11 flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700/50 text-left transition-colors"
          >
            <Clock size={15} className="text-slate-500 dark:text-slate-400 shrink-0" />
            <span className="text-sm font-medium text-slate-700 dark:text-slate-300">Próximos</span>
            <span className="text-xs text-slate-500 tabular-nums">· {proximos.length}</span>
            <span className="ml-auto text-sm font-semibold text-slate-700 dark:text-slate-300 tabular-nums">
              {fmt(proximos.reduce((a, m) => a + m.monto, 0))}
            </span>
          </button>
        )}
      </aside>

      {showProximos && proximos.length > 0 && (
        <Modal title={`Próximos vencimientos · ${fmt(proximosFiltrados.reduce((s, m) => s + m.monto, 0))}`} size="xl" onClose={() => setShowProximos(false)}>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">
            Vencen en los próximos días. Si los confirmás acá, el pago queda registrado hoy ({formatFechaCorta(todayStr())}).
          </p>
          {/* Filtro por método. "Todos" incluye los que todavía no tienen método. */}
          <div role="tablist" aria-label="Filtrar por método" className="flex gap-1 p-1 mb-3 rounded-xl bg-slate-100 dark:bg-slate-700/50">
            {[
              ['todos', 'Todos', proximos],
              ['efectivo', 'Efectivo', proximos.filter(m => m.metodo === 'efectivo')],
              ['transferencia', 'Transferencia', proximos.filter(m => m.metodo === 'transferencia')],
            ].map(([key, label, lista]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={filtroProximos === key}
                onClick={() => setFiltroProximos(key)}
                className={`flex-1 min-h-11 sm:min-h-0 px-2 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                  filtroProximos === key
                    ? 'bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 shadow-sm'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                }`}
              >
                {label} <span className="tabular-nums opacity-70">· {lista.length}</span>
              </button>
            ))}
          </div>
          {showForm && proximos.some(p => p.id === editingMov?.id) && (
            <div className="mb-2">
              <EntryForm {...formProps} initial={editingMov} />
            </div>
          )}
          {proximosFiltrados.length === 0 && (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center">
              No hay vencimientos próximos en {filtroProximos === 'efectivo' ? 'efectivo' : 'transferencia'}.
            </p>
          )}
          {/* Agrupados por fecha de vencimiento: un encabezado por día con su total, y
              las filas de ese día juntas, sin repetir la fecha en cada una. */}
          {proximosPorFecha.map(({ fecha: dia, items }) => (
            <div key={dia} className="mb-3 last:mb-0">
              <div className="flex items-baseline justify-between px-1 mb-1">
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Vence {formatFechaMobile(dia)}</span>
                <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  {fmt(items.reduce((s, m) => s + m.monto, 0))} · {items.length}
                </span>
              </div>
              <div className="space-y-1">
                {items.map(m =>
                  editingMov?.id === m.id && showForm ? null : (
                    <MovRow
                      key={m.id}
                      m={m}
                      onEdit={handleEdit}
                      onDelete={handleDelete}
                      onConfirmar={(mov, opts) => handleConfirmarGasto(mov, opts, { fechaPago: todayStr() })}
                      colorMonto="text-red-600 dark:text-red-400"
                      confirming={confirmingId === m.id}
                      subrubro={subrubroDe(m)}
                      onGoToSubrubro={onNavigate ? handleGoToSubrubro : undefined}
                      aplicaDescuento={!!subrubroDe(m)?.aplica_descuento}
                      bloqueoConfirmar={bloqueoSync(m)}
                      onPagoParcial={mov => setParcialDe({ item: mov, fechaPago: todayStr() })}
                      onEditarBoleta={setBoletaDe}
                      compacto
                    />
                  )
                )}
              </div>
            </div>
          ))}
        </Modal>
      )}

      {showExport && <CajaExportModal onClose={() => setShowExport(false)} />}

      {showSaldosBancos && (
        <SaldosCuentaModal
          fecha={fecha}
          // Activos + los desactivados que ya tengan saldo este día (para no perderlo).
          bancos={[...bancosCtx.activos, ...bancosCtx.bancos.filter(b => !b.activo && saldosCuentaHoy.some(m => m.banco_id === b.id))]}
          saldosHoy={Object.fromEntries(saldosCuentaHoy.filter(m => m.banco_id != null).map(m => [m.banco_id, m.monto]))}
          cierreAyer={bancosDia.cierre_ayer || {}}
          onClose={() => setShowSaldosBancos(false)}
          onSaved={() => {
            setShowSaldosBancos(false);
            cargar();
          }}
        />
      )}

      {movBancoForm && (
        <MovimientoBancoModal
          initial={movBancoForm.initial}
          fechaDefault={fecha}
          activos={bancosCtx.activos}
          bancoDe={bancosCtx.bancoDe}
          disponibleDe={bid => restaDeBanco(bid)}
          onClose={() => setMovBancoForm(null)}
          onSaved={() => {
            setMovBancoForm(null);
            cargar();
          }}
        />
      )}

      {sumatoriaForm && (
        <SumatoriaMovForm
          origen="caja"
          subrubro={sumatoriaForm.subrubro || null}
          subrubros={subsSumatoria}
          initial={sumatoriaForm.initial || null}
          prefill={sumatoriaForm.prefill || {}}
          fechaDefault={fecha}
          onClose={() => setSumatoriaForm(null)}
          onSaved={() => {
            setSumatoriaForm(null);
            cargar();
          }}
        />
      )}

      {showConfig && <ConfigPanel config={config} rubros={allSubrubros} allRubros={rubros} onSave={handleSaveConfig} onClose={() => setShowConfig(false)} />}

      {deleteId !== null && (
        <ConfirmModal
          message={(() => {
            const m = movs.find(x => x.id === deleteId) || proximos.find(x => x.id === deleteId);
            return m ? `¿Eliminar "${conceptoLimpio(m)}" por ${fmt(m.monto)}?` : '¿Eliminar este ítem de la caja?';
          })()}
          detail={
            movs.find(x => x.id === deleteId)?.origen === 'sumatoria'
              ? 'Es una carga de sumatoria: también se elimina del subrubro. No se puede deshacer.'
              : 'Si es un pago confirmado, también se borra el pago registrado en el subrubro. No se puede deshacer.'
          }
          confirmLabel="Eliminar"
          onConfirm={confirmDelete}
          onCancel={() => setDeleteId(null)}
        />
      )}

      {parcialDe && (
        <PagoParcialModal
          item={parcialDe.item}
          onClose={() => setParcialDe(null)}
          onConfirm={async (monto, bancoId) => {
            const { item, fechaPago } = parcialDe;
            setParcialDe(null);
            await handleConfirmarGasto(item, { monto, ...(bancoId != null ? { banco_id: bancoId } : {}) }, { fechaPago });
          }}
        />
      )}

      {boletaDe && (
        <EditarBoletaModal
          item={boletaDe}
          onClose={() => setBoletaDe(null)}
          onSaved={() => {
            setBoletaDe(null);
            cargar();
          }}
        />
      )}

      {avisoFecha && (
        <ConfirmModal
          dangerous={false}
          message={
            <>
              ¿Registrar {avisoFecha.items.length === 1 ? 'el pago' : `los ${avisoFecha.items.length} pagos`} con fecha {formatFechaCorta(avisoFecha.fechaPago)}
              ?
              <br />
              Hoy es {formatFechaCorta(todayStr())} y estás viendo movimientos del {formatFechaCorta(avisoFecha.fechaPago)}.
            </>
          }
          confirmLabel={`Registrar el ${formatFechaCorta(avisoFecha.fechaPago)}`}
          onConfirm={aceptarAvisoFecha}
          onCancel={() => setAvisoFecha(null)}
        />
      )}

      {selectedGastos.length > 0 && (
        <SeleccionPanel
          total={selTotalConf}
          count={selAConfirmar.length}
          sinMetodo={selSinMetodo}
          subNames={selSubNames}
          onClear={clearSelection}
          onConfirmar={bulkConfirmSeleccionados}
          bancos={bancosCtx.multi && selAConfirmar.some(m => m.metodo === 'transferencia') ? bancosCtx.activos : []}
          banco={bancoLote}
          onBanco={setBancoLote}
        />
      )}
    </div>
  );
}

// Pago parcial de un pendiente vinculado a una factura: se paga una parte y el resto
// queda como un pendiente nuevo que se sigue arrastrando (típico en sueldos que se
// pagan por semana). Reemplaza la costumbre de editar el monto del ítem.
function PagoParcialModal({ item, onConfirm, onClose }) {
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

// Corrige la factura/remito de un pendiente sin ir al subrubro (importe final y
// percepciones). El cambio se guarda en la factura y el ítem pasa a valer el saldo
// nuevo, así Caja y subrubro no se desincronizan.
function EditarBoletaModal({ item, onSaved, onClose }) {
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

// Panel flotante de resumen de la selección múltiple de gastos: total acumulado,
// cantidad y subrubro(s) involucrado(s). Acciones: marcar como pagados / limpiar.
function SeleccionPanel({ total, count, sinMetodo = 0, subNames, onClear, onConfirmar, bancos = [], banco = null, onBanco }) {
  const subLabel = subNames.length === 0 ? 'Sin subrubro' : subNames.length === 1 ? subNames[0] : `Múltiples (${subNames.length})`;
  return (
    // En mobile sube por encima de la bottom nav; en desktop conserva su posición
    // de siempre. El offset sale de `.bottom-above-nav` (index.css), que se apoya
    // en el mismo --bottomnav-h que usa la barra: si cambia el alto, se mueven las dos.
    <div
      role="region"
      aria-label="Selección"
      className="fixed bottom-above-nav left-1/2 -translate-x-1/2 z-40 w-[calc(100%-1.5rem)] sm:w-[calc(100%-2rem)] max-w-lg"
    >
      <div className="bg-slate-900 dark:bg-slate-800 text-white rounded-2xl shadow-2xl ring-1 ring-white/10 px-3 sm:px-4 py-2.5 sm:py-3 flex items-center gap-2 sm:gap-3">
        <div className="flex-1 min-w-0">
          <div className="flex items-baseline gap-2">
            <span className="text-xs text-slate-300 hidden sm:inline">A confirmar</span>
            <span className="text-lg font-bold text-green-400 tabular-nums">{fmt(total)}</span>
          </div>
          <div className="text-xs text-slate-300 mt-0.5 truncate">
            {count} {count === 1 ? 'pago' : 'pagos'} · <span className="text-slate-100">{subLabel}</span>
            {sinMetodo > 0 && (
              <>
                {' '}
                · <span className="text-amber-300">{sinMetodo} sin método</span>
              </>
            )}
          </div>
          {/* Multi-banco: banco para todas las transferencias seleccionadas. */}
          {bancos.length > 1 && (
            <label className="mt-1 flex items-center gap-1.5 text-xs text-slate-300">
              Transferencias desde
              <select
                value={banco ?? ''}
                onChange={e => onBanco(e.target.value === '' ? null : Number(e.target.value))}
                className="min-h-9 bg-slate-800 dark:bg-slate-700 border border-slate-600 rounded-md px-1.5 text-xs text-white"
              >
                <option value="">El de cada pago</option>
                {bancos.map(b => (
                  <option key={b.id} value={b.id}>
                    {b.alias || b.nombre}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
        <button
          onClick={onConfirmar}
          disabled={count === 0}
          className="text-sm font-semibold px-3 min-h-11 rounded-lg bg-green-600 hover:bg-green-500 disabled:opacity-40 transition-colors shrink-0 flex items-center gap-1.5"
        >
          <Check size={15} /> Confirmar
        </button>
        <button
          onClick={onClear}
          title="Limpiar selección"
          aria-label="Limpiar selección"
          className="w-11 h-11 flex items-center justify-center text-slate-300 hover:text-white transition-colors shrink-0"
        >
          <X size={18} />
        </button>
      </div>
    </div>
  );
}
