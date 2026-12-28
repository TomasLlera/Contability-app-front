import { useState, useEffect, useCallback, useRef } from 'react';
import { hoyAR, fmtFecha } from '../utils/fecha';
import { registroApi, cajaApi, reportesApi, getErrorMsg } from '../api';
import ConfirmModal from '../components/ConfirmModal';
import InfoTooltip from '../components/InfoTooltip';
import RowActions from '../components/RowActions';
import TableScroll from '../components/TableScroll';
import TarjetasGraficosModal from '../components/TarjetasGraficosModal';
import RegistroExportModal from '../components/RegistroExportModal';
import ComparativaVentasModal from '../components/ComparativaVentasModal';
import {
  QrCode,
  CreditCard,
  Landmark,
  Ticket,
  Plus,
  Pencil,
  Trash2,
  Check,
  X,
  Users,
  BarChart3,
  FileSpreadsheet,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Scale,
  Wallet,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { fmtMoneda } from '../utils/formato';
import Skeleton from '../components/Skeleton';

const fmt = fmtMoneda;
const hoy = () => hoyAR();
const shiftDia = (fecha, d) => {
  const dt = new Date(`${fecha}T12:00:00`);
  dt.setDate(dt.getDate() + d);
  return dt.toISOString().slice(0, 10);
};
const shiftMes = (mes, d) => {
  const [y, m] = mes.split('-').map(Number);
  const dt = new Date(y, m - 1 + d, 1);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
};

// Las 5 columnas fijas (también el orden de la rotación de carga). `color` se usa en el gráfico apilado y en los acentos de las cards.
const TIPOS = [
  {
    key: 'qr',
    label: 'Pagos QR',
    Icon: QrCode,
    color: '#8b5cf6',
    text: 'text-violet-600 dark:text-violet-400',
    bg: 'bg-violet-50 dark:bg-violet-900/20',
    border: 'border-violet-200 dark:border-violet-800',
  },
  {
    key: 'debito',
    label: 'Tarjeta Débito',
    Icon: CreditCard,
    color: '#3b82f6',
    text: 'text-blue-600 dark:text-blue-400',
    bg: 'bg-blue-50 dark:bg-blue-900/20',
    border: 'border-blue-200 dark:border-blue-800',
  },
  {
    key: 'credito',
    label: 'Tarjeta Crédito',
    Icon: Landmark,
    color: '#f59e0b',
    text: 'text-amber-600 dark:text-amber-400',
    bg: 'bg-amber-50 dark:bg-amber-900/20',
    border: 'border-amber-200 dark:border-amber-800',
  },
  {
    key: 'prepaga',
    label: 'Tarjeta Prepaga',
    Icon: Ticket,
    color: '#10b981',
    text: 'text-emerald-600 dark:text-emerald-400',
    bg: 'bg-emerald-50 dark:bg-emerald-900/20',
    border: 'border-emerald-200 dark:border-emerald-800',
  },
  {
    key: 'mercado_pago',
    label: 'Mercado Pago',
    Icon: Wallet,
    color: '#0ea5e9',
    text: 'text-sky-600 dark:text-sky-400',
    bg: 'bg-sky-50 dark:bg-sky-900/20',
    border: 'border-sky-200 dark:border-sky-800',
  },
];
const tipoDef = key => TIPOS.find(t => t.key === key) || TIPOS[0];

// Rotación de carga: la primera vuelta arranca en el ancla (el tipo elegido a mano)
// y sigue con el resto en orden. Al cerrar el ciclo vuelve al primero (orden natural),
// no al ancla. Ej: ancla 'debito' → debito, qr, credito, prepaga, mercado_pago; luego qr, debito, …
const rotarTipo = (anchor, current) => {
  const seq = [anchor, ...TIPOS.map(t => t.key).filter(k => k !== anchor)];
  const i = seq.indexOf(current);
  const cerroCiclo = i === seq.length - 1;
  return { next: cerroCiclo ? TIPOS[0].key : seq[i + 1], cerroCiclo };
};

const inputCls =
  'w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-600 rounded-lg px-3 py-2 text-sm text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-blue-500';
const cellInput =
  'w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-600 rounded px-2 py-1 text-sm text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-blue-500';

export default function TarjetasView({ role }) {
  const isViewer = role === 'viewer';
  const [fecha, setFechaState] = useState(hoy());
  const [mes, setMes] = useState(hoy().slice(0, 7));
  const [dia, setDia] = useState(null);
  const [mesData, setMesData] = useState(null);
  const [empleados, setEmpleados] = useState([]); // lista de la config de Caja
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const [expandido, setExpandido] = useState(null); // tipo con el detalle abierto
  const [showMensual, setShowMensual] = useState(false);
  const [showExport, setShowExport] = useState(false);
  const [showComparativa, setShowComparativa] = useState(false);

  // Alta: formulario y tipo donde arrancó la rotación de carga.
  const [form, setForm] = useState({ tipo: 'qr', monto: '', empleado: '' });
  const [anchorTipo, setAnchorTipo] = useState('qr');

  // Elegir un día lleva el resumen mensual a ese mes (evita tener dos navegadores desfasados).
  // Cambiar de día reinicia la rotación de carga (vuelve a QR) pero conserva el
  // empleado: así se cargan los días de un mismo empleado de corrido.
  const setFecha = f => {
    setFechaState(f);
    setMes(f.slice(0, 7));
    setForm(fm => ({ ...fm, tipo: TIPOS[0].key, monto: '' }));
    setAnchorTipo(TIPOS[0].key);
  };

  // La vista NO abre en hoy sino en el día donde quedó la carga: el siguiente al
  // último que ya tiene datos (tope hoy). Si hoy es 3 y lo último cargado es el 31,
  // abre el 1 — así se completan los días pendientes sin navegar hacia atrás a mano.
  // `iniciando` evita que la primera carga se dispare para hoy y se repita al llegar
  // la fecha sugerida.
  const [iniciando, setIniciando] = useState(true);
  useEffect(() => {
    let vivo = true;
    registroApi.tarjetas
      .getProximoDia()
      .then(({ fecha: sugerida }) => {
        if (vivo && sugerida) setFecha(sugerida);
      })
      .catch(() => {}) // si falla, se queda en hoy
      .finally(() => {
        if (vivo) setIniciando(false);
      });
    return () => {
      vivo = false;
    };
  }, []);

  const [empleadoOtro, setEmpleadoOtro] = useState(false); // true = escribir a mano
  const [saving, setSaving] = useState(false);
  const montoRef = useRef(null);

  // Otro empleado = otra vuelta de carga: la rotación arranca de nuevo en QR.
  const cambiarEmpleado = v => {
    setForm(f => (f.empleado === v ? f : { ...f, empleado: v, tipo: TIPOS[0].key }));
    if (form.empleado !== v) setAnchorTipo(TIPOS[0].key);
  };
  // Elegir el tipo a mano lo vuelve el ancla de la rotación.
  const elegirTipo = key => {
    setForm(f => ({ ...f, tipo: key }));
    setAnchorTipo(key);
    montoRef.current?.focus();
  };

  const [editId, setEditId] = useState(null);
  const [edit, setEdit] = useState({ tipo: 'qr', fecha: '', monto: '', empleado: '' });

  // Se incrementa después de cada alta/edición/baja: es la señal que usa la
  // comparativa para volver a pedir el cruce, que cambia con cada ingreso.
  const [recarga, setRecarga] = useState(0);

  // Cadena de promesas (no async/await): el estado solo se toca en los callbacks,
  // así el efecto que la llama no hace setState síncrono. Devuelve la promesa.
  const cargar = useCallback(
    () =>
      Promise.all([registroApi.tarjetas.getDia(fecha), registroApi.tarjetas.getMes(mes)])
        .then(([d, m]) => {
          setDia(d);
          setMesData(m);
          setError(null);
        })
        .catch(err => {
          // Sin esto un endpoint caído se veía idéntico a un día sin cargas (todo en
          // cero), y no había forma de distinguir "no vendimos nada" de "no cargó".
          setError(getErrorMsg(err));
          toast.error(getErrorMsg(err));
        })
        .finally(() => setLoading(false)),
    [fecha, mes]
  );

  // Recarga los datos del día/mes y avisa a la comparativa que quedó desactualizada.
  const recargarTodo = useCallback(async () => {
    await cargar();
    setRecarga(k => k + 1);
  }, [cargar]);

  useEffect(() => {
    if (!iniciando) cargar();
  }, [cargar, iniciando]);

  // Empleados: misma lista que la Caja del día (CajaConfig), no una lista propia.
  useEffect(() => {
    cajaApi
      .getConfig()
      .then(cfg => setEmpleados(cfg?.empleados || []))
      .catch(() => setEmpleados([]));
  }, []);

  const handleAdd = async e => {
    e.preventDefault();
    if (saving) return;
    if (!form.monto || Number(form.monto) <= 0) {
      toast.error('Ingresá un monto mayor a 0');
      return;
    }
    setSaving(true);
    try {
      await registroApi.tarjetas.create({ ...form, fecha });
      // Avanza al próximo tipo de la rotación; conserva empleado y limpia el monto.
      const { next, cerroCiclo } = rotarTipo(anchorTipo, form.tipo);
      setForm(f => ({ ...f, monto: '', tipo: next }));
      if (cerroCiclo) setAnchorTipo(TIPOS[0].key); // cerrado el ciclo → orden natural desde el primero
      // El foco vuelve al monto (en el celular el teclado queda abierto) para cargar
      // el siguiente tipo sin tocar nada más.
      montoRef.current?.focus();
      await recargarTodo();
      toast.success(`${tipoDef(form.tipo).label} registrado · sigue ${tipoDef(next).label}`);
    } catch (err) {
      toast.error(getErrorMsg(err));
    } finally {
      setSaving(false);
    }
  };

  const startEdit = t => {
    setEditId(t.id);
    setEdit({ tipo: t.tipo, fecha: t.fecha, monto: String(t.monto ?? ''), empleado: t.empleado || '' });
  };

  const saveEdit = async () => {
    if (!edit.monto || Number(edit.monto) <= 0) {
      toast.error('Ingresá un monto mayor a 0');
      return;
    }
    try {
      await registroApi.tarjetas.update(editId, edit);
      setEditId(null);
      await recargarTodo();
      toast.success('Ingreso actualizado');
    } catch (err) {
      toast.error(getErrorMsg(err));
    }
  };

  const handleDelete = t =>
    setConfirm({
      message: `¿Eliminar el ingreso de ${tipoDef(t.tipo).label} del ${fmtFecha(t.fecha)} por ${fmt(t.monto)}?`,
      onConfirm: async () => {
        try {
          await registroApi.tarjetas.delete(t.id);
          setConfirm(null);
          await recargarTodo();
          toast.success('Ingreso eliminado');
        } catch (err) {
          toast.error(getErrorMsg(err));
          setConfirm(null);
        }
      },
    });

  if (loading) return <Skeleton />;

  if (error && !dia)
    return (
      <div className="max-w-6xl mx-auto">
        <div className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/20 px-5 py-6 text-center">
          <p className="text-sm font-medium text-red-700 dark:text-red-400">No se pudieron cargar los datos de tarjetas</p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{error}</p>
          <button
            onClick={() => {
              setLoading(true);
              cargar();
            }}
            className="mt-3 text-xs font-medium px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white transition-colors"
          >
            Reintentar
          </button>
        </div>
      </div>
    );

  // Todos con fallback: el endpoint puede devolver un día sin cargas (por_tipo con los
  // 4 tipos en cero y arrays vacíos) y la vista tiene que renderizar igual.
  const porTipoDia = dia?.por_tipo || {};
  const totalDia = dia?.total || 0;
  const txsDia = dia?.transacciones || [];
  const porEmpleadoDia = dia?.por_empleado || [];

  return (
    <div className="max-w-6xl mx-auto space-y-5">
      {confirm && <ConfirmModal message={confirm.message} onConfirm={confirm.onConfirm} onCancel={() => setConfirm(null)} />}
      {showMensual && (
        <TarjetasGraficosModal data={mesData} tipos={TIPOS} mes={mes} onMesChange={d => setMes(m => shiftMes(m, d))} onClose={() => setShowMensual(false)} />
      )}
      {showExport && (
        <RegistroExportModal
          titulo="Exportar tarjetas"
          ayuda="Genera un Excel con el resumen mes a mes por tipo (QR, débito, crédito, prepaga, Mercado Pago), el acumulado por empleado y el detalle de cada ingreso."
          mesInicial={mes}
          onExport={reportesApi.tarjetas}
          onClose={() => setShowExport(false)}
        />
      )}
      {showComparativa && <ComparativaVentasModal mes={mes} reloadKey={recarga} onClose={() => setShowComparativa(false)} />}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex w-44 items-center h-9 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 overflow-hidden">
          <button
            onClick={() => setFecha(shiftDia(fecha, -1))}
            title="Día anterior"
            aria-label="Día anterior"
            className="h-full px-2 shrink-0 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
          >
            <ChevronLeft size={15} />
          </button>
          <div className="relative h-full flex-1 min-w-0 flex items-center justify-center border-x border-slate-300 dark:border-slate-600 px-3 cursor-pointer">
            <span className="text-sm font-medium text-slate-700 dark:text-slate-200">{fmtFecha(fecha)}</span>
            <input
              type="date"
              value={fecha}
              onChange={e => e.target.value && setFecha(e.target.value)}
              title="Elegir día"
              onClick={e => e.currentTarget.showPicker?.()}
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer text-sm"
            />
          </div>
          <button
            onClick={() => setFecha(shiftDia(fecha, 1))}
            title="Día siguiente"
            aria-label="Día siguiente"
            className="h-full px-2 shrink-0 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
          >
            <ChevronRight size={15} />
          </button>
        </div>
        <div className="flex items-center gap-2">
          {fecha !== hoy() && (
            <button
              onClick={() => setFecha(hoy())}
              className="text-xs font-medium px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700/40"
            >
              Ir a hoy
            </button>
          )}
          <button
            onClick={() => setShowExport(true)}
            className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700/40"
          >
            <FileSpreadsheet size={14} /> Exportar Excel
          </button>
          <button
            onClick={() => setShowComparativa(true)}
            className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700/40"
          >
            <Scale size={14} /> Comparativa
          </button>
          {/* Registro mensual — se abre en ventana, igual que los gráficos de Venta Sistema */}
          <button
            onClick={() => setShowMensual(true)}
            className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700/40"
          >
            <BarChart3 size={14} /> Registro mensual
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {TIPOS.map(def => {
          const { key, label, text, bg, border } = def;
          const g = porTipoDia[key] || { total: 0, transacciones: 0 };
          const abierto = expandido === key;
          const detalle = txsDia.filter(t => t.tipo === key);
          return (
            <div key={key} className={`rounded-xl border ${border} ${bg} overflow-hidden`}>
              <button onClick={() => setExpandido(abierto ? null : key)} className="w-full text-left px-4 py-3">
                <div className="flex items-center justify-between">
                  <span className={`flex items-center gap-1.5 text-xs font-medium ${text}`}>
                    <def.Icon size={14} /> {label}
                  </span>
                  <ChevronDown size={13} className={`text-slate-400 transition-transform ${abierto ? 'rotate-180' : ''}`} />
                </div>
                <p className={`mt-1 text-lg font-bold ${text}`}>{fmt(g.total)}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {g.transacciones} {g.transacciones === 1 ? 'ingreso' : 'ingresos'}
                </p>
              </button>
              {abierto && (
                <div className="border-t border-slate-200/70 dark:border-slate-700/70 bg-white/60 dark:bg-slate-800/40 px-3 py-2 space-y-1">
                  {detalle.length === 0 ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400 py-1">Sin cargas para este día.</p>
                  ) : (
                    detalle.map(t => (
                      <div key={t.id} className="flex items-center justify-between gap-2 text-xs group">
                        <span className="truncate text-slate-600 dark:text-slate-300">
                          {fmt(t.monto)} <span className="text-slate-500 dark:text-slate-400">· {t.empleado || 'Sin asignar'}</span>
                        </span>
                        {!isViewer && (
                          <span className="flex items-center gap-1 shrink-0 [@media(hover:hover)]:opacity-0 group-hover:opacity-100 transition">
                            <button onClick={() => startEdit(t)} title="Editar" aria-label="Editar" className="text-slate-300 hover:text-blue-500">
                              <Pencil size={12} />
                            </button>
                            <button onClick={() => handleDelete(t)} title="Eliminar" aria-label="Eliminar" className="text-slate-300 hover:text-red-500">
                              <Trash2 size={12} />
                            </button>
                          </span>
                        )}
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="flex items-center justify-between bg-slate-900 dark:bg-slate-800 border border-slate-700 rounded-xl px-5 py-4">
        <div className="text-sm font-medium text-slate-300 flex items-center gap-1.5">
          Total consolidado del día
          <InfoTooltip text="Suma bruta de QR, débito, crédito, prepaga y Mercado Pago. Todavía no descuenta retenciones bancarias." />
        </div>
        <span className="text-2xl font-bold text-white">{fmt(totalDia)}</span>
      </div>

      {!isViewer && (
        <form onSubmit={handleAdd} className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-4">
          <div className="flex justify-end -mt-1 -mr-1">
            <InfoTooltip text={`El ingreso se carga en el día seleccionado arriba (${fecha}). Cambiá el día con el navegador de fechas.`} />
          </div>
          {/* Tipo: botones a la vista (no un select) para ver siempre a qué tipo saltó la
              rotación después de cada carga, también en el celular. */}
          <div className="mb-3">
            <span id="tarjeta-tipo" className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
              Tipo
            </span>
            <div role="radiogroup" aria-labelledby="tarjeta-tipo" className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
              {TIPOS.map(t => {
                const activo = form.tipo === t.key;
                return (
                  <button
                    key={t.key}
                    type="button"
                    role="radio"
                    aria-checked={activo}
                    onClick={() => elegirTipo(t.key)}
                    className={`min-h-11 sm:min-h-9 px-2 rounded-lg border text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors ${
                      activo
                        ? `${t.bg} ${t.border} ${t.text} ring-2 ring-offset-1 ring-current dark:ring-offset-slate-800`
                        : 'border-slate-200 dark:border-slate-600 text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-700/40'
                    }`}
                  >
                    <t.Icon size={14} className="shrink-0" /> <span className="truncate">{t.label.replace('Tarjeta ', '')}</span>
                  </button>
                );
              })}
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-3 items-end">
            <div>
              <label htmlFor="tarjeta-monto" className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                Monto · {tipoDef(form.tipo).label}
              </label>
              <input
                id="tarjeta-monto"
                ref={montoRef}
                type="number"
                inputMode="decimal"
                min="0"
                step="0.01"
                value={form.monto}
                onChange={e => setForm(f => ({ ...f, monto: e.target.value }))}
                placeholder="0"
                className={`${inputCls} min-h-11 sm:min-h-0 text-base sm:text-sm`}
              />
            </div>
            <div>
              <label className="flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400 mb-1">
                Empleado
                <InfoTooltip text="La lista sale de los empleados cargados en Caja del día → Configuración. Si el nombre no está, elegí “Otro” y escribilo." />
              </label>
              <EmpleadoPicker
                empleados={empleados}
                value={form.empleado}
                otro={empleadoOtro}
                setOtro={setEmpleadoOtro}
                onChange={cambiarEmpleado}
                cls={`${inputCls} min-h-11 sm:min-h-0`}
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

      {porEmpleadoDia.length > 0 && (
        <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden">
          <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-900/40">
            <span className="font-semibold text-sm text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
              <Users size={14} className="text-green-700 dark:text-green-400" /> Ingresos por empleado — {fecha}
            </span>
          </div>
          {/* Se queda como tabla: es una matriz empleado × tipo de tarjeta, y el
              valor está justamente en comparar filas y columnas entre sí. */}
          <TableScroll hint="Deslizá para ver todos los tipos de tarjeta">
            <table className="w-full text-sm whitespace-nowrap">
              <thead className="text-slate-500 dark:text-slate-400 text-xs">
                <tr>
                  <th className="text-left px-4 py-1.5 font-medium sticky left-0 z-10 bg-white dark:bg-slate-800">Empleado</th>
                  {TIPOS.map(t => (
                    <th key={t.key} className={`text-right px-4 py-1.5 font-medium ${t.text}`}>
                      {t.label}
                    </th>
                  ))}
                  <th className="text-right px-4 py-1.5 font-medium">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-700/60">
                {porEmpleadoDia.map(e => (
                  <tr key={e.empleado} className="hover:bg-slate-50 dark:hover:bg-slate-700/30 group">
                    <td className="px-4 py-2 font-medium text-slate-700 dark:text-slate-200 sticky left-0 z-10 bg-white dark:bg-slate-800 group-hover:bg-slate-50 dark:group-hover:bg-slate-700/30">
                      {e.empleado}
                    </td>
                    {TIPOS.map(t => (
                      <td key={t.key} className="px-4 py-2 text-right text-slate-500 tabular-nums">
                        {e[t.key] ? fmt(e[t.key]) : '—'}
                      </td>
                    ))}
                    <td className="px-4 py-2 text-right font-semibold text-slate-700 dark:text-slate-200 tabular-nums">{fmt(e.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableScroll>
        </div>
      )}

      <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden">
        <div className="flex items-center justify-between px-4 py-2.5 bg-slate-50 dark:bg-slate-900/40">
          <span className="font-semibold text-sm text-slate-700 dark:text-slate-200">Ingresos del {fmtFecha(fecha)}</span>
          <span className="text-sm font-bold text-slate-700 dark:text-slate-200">
            {fmt(totalDia)} <span className="text-xs font-normal text-slate-500 dark:text-slate-400">({txsDia.length})</span>
          </span>
        </div>
        {txsDia.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400 text-center py-8">Sin ingresos cargados para este día.</p>
        ) : (
          <>
            {/* Mobile: cards. Editar apila los campos a ancho completo en vez de
              meterlos en celdas dentro de un scroll horizontal. */}
            <div className="sm:hidden divide-y divide-slate-100 dark:divide-slate-700/60">
              {txsDia.map(t => {
                const def = tipoDef(t.tipo);
                return editId === t.id ? (
                  <div key={t.id} className="px-3 py-3 bg-blue-50/50 dark:bg-blue-900/10 space-y-2">
                    <select value={edit.tipo} onChange={e => setEdit(p => ({ ...p, tipo: e.target.value }))} className={`${cellInput} min-h-11`}>
                      {TIPOS.map(x => (
                        <option key={x.key} value={x.key}>
                          {x.label}
                        </option>
                      ))}
                    </select>
                    <input type="date" value={edit.fecha} onChange={e => setEdit(p => ({ ...p, fecha: e.target.value }))} className={`${cellInput} min-h-11`} />
                    <select
                      value={empleados.some(x => x.nombre === edit.empleado) || !edit.empleado ? edit.empleado : '__otro__'}
                      onChange={e => setEdit(p => ({ ...p, empleado: e.target.value === '__otro__' ? '' : e.target.value }))}
                      className={`${cellInput} min-h-11`}
                    >
                      <option value="">— Sin asignar —</option>
                      {empleados.map((x, i) => (
                        <option key={i} value={x.nombre}>
                          {x.nombre}
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      inputMode="decimal"
                      min="0"
                      step="0.01"
                      value={edit.monto}
                      onChange={e => setEdit(p => ({ ...p, monto: e.target.value }))}
                      onKeyDown={e => {
                        if (e.key === 'Enter') saveEdit();
                        if (e.key === 'Escape') setEditId(null);
                      }}
                      className={`${cellInput} min-h-11 text-right`}
                      autoFocus
                    />
                    <div className="flex gap-2 pt-0.5">
                      <button
                        onClick={() => setEditId(null)}
                        className="flex-1 min-h-11 rounded-lg border border-slate-200 dark:border-slate-600 text-sm text-slate-600 dark:text-slate-300"
                      >
                        Cancelar
                      </button>
                      <button onClick={saveEdit} className="flex-1 min-h-11 rounded-lg bg-blue-600 text-white text-sm font-medium">
                        Guardar
                      </button>
                    </div>
                  </div>
                ) : (
                  <div key={t.id} className="flex items-center gap-2 px-3 py-2.5">
                    <div className="flex-1 min-w-0">
                      <span className={`inline-flex items-center gap-1.5 text-xs font-medium ${def.text}`}>
                        <def.Icon size={13} /> {def.label}
                      </span>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">{t.empleado || 'Sin asignar'}</p>
                    </div>
                    <span className="shrink-0 text-base font-bold text-slate-700 dark:text-slate-200 tabular-nums">{fmt(t.monto)}</span>
                    {!isViewer && (
                      <RowActions
                        title={`${def.label}${t.empleado ? ` — ${t.empleado}` : ''}`}
                        acciones={[
                          { key: 'editar', label: 'Editar', icon: <Pencil size={16} />, onClick: () => startEdit(t) },
                          { key: 'eliminar', label: 'Eliminar', icon: <Trash2 size={16} />, tone: 'danger', onClick: () => handleDelete(t) },
                        ]}
                      />
                    )}
                  </div>
                );
              })}
            </div>

            <div className="hidden sm:block overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-slate-500 dark:text-slate-400 text-xs">
                  <tr>
                    <th className="text-left px-4 py-1.5 font-medium w-44">Tipo</th>
                    <th className="text-left px-4 py-1.5 font-medium">Empleado</th>
                    <th className="text-right px-4 py-1.5 font-medium w-36">Monto</th>
                    <th className="w-20"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-700/60">
                  {txsDia.map(t => {
                    const def = tipoDef(t.tipo);
                    return editId === t.id ? (
                      <tr key={t.id} className="bg-blue-50/50 dark:bg-blue-900/10">
                        <td className="px-4 py-1.5">
                          <select value={edit.tipo} onChange={e => setEdit(p => ({ ...p, tipo: e.target.value }))} className={cellInput}>
                            {TIPOS.map(x => (
                              <option key={x.key} value={x.key}>
                                {x.label}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-4 py-1.5">
                          <div className="flex gap-1.5">
                            <input
                              type="date"
                              value={edit.fecha}
                              onChange={e => setEdit(p => ({ ...p, fecha: e.target.value }))}
                              onClick={e => e.currentTarget.showPicker?.()}
                              className={cellInput}
                            />
                            <select
                              value={empleados.some(x => x.nombre === edit.empleado) || !edit.empleado ? edit.empleado : '__otro__'}
                              onChange={e => setEdit(p => ({ ...p, empleado: e.target.value === '__otro__' ? '' : e.target.value }))}
                              className={cellInput}
                            >
                              <option value="">— Sin asignar —</option>
                              {empleados.map((x, i) => (
                                <option key={i} value={x.nombre}>
                                  {x.nombre}
                                </option>
                              ))}
                            </select>
                          </div>
                        </td>
                        <td className="px-4 py-1.5">
                          <input
                            type="number"
                            inputMode="decimal"
                            min="0"
                            step="0.01"
                            value={edit.monto}
                            onChange={e => setEdit(p => ({ ...p, monto: e.target.value }))}
                            onKeyDown={e => {
                              if (e.key === 'Enter') saveEdit();
                              if (e.key === 'Escape') setEditId(null);
                            }}
                            className={`${cellInput} text-right`}
                            autoFocus
                          />
                        </td>
                        <td className="px-2 py-1.5">
                          <div className="flex items-center justify-end gap-1">
                            <button onClick={saveEdit} title="Guardar" aria-label="Guardar" className="text-green-500 hover:text-green-600">
                              <Check size={15} />
                            </button>
                            <button
                              onClick={() => setEditId(null)}
                              title="Cancelar"
                              aria-label="Cancelar"
                              className="text-slate-500 dark:text-slate-400 hover:text-slate-600"
                            >
                              <X size={15} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ) : (
                      <tr key={t.id} className="hover:bg-slate-50 dark:hover:bg-slate-700/30 group">
                        <td className="px-4 py-2">
                          <span className={`inline-flex items-center gap-1.5 text-xs font-medium ${def.text}`}>
                            <def.Icon size={13} /> {def.label}
                          </span>
                        </td>
                        <td className="px-4 py-2 text-slate-700 dark:text-slate-200">
                          {t.empleado || <span className="text-slate-500 dark:text-slate-400">Sin asignar</span>}
                        </td>
                        <td className="px-4 py-2 text-right font-medium text-slate-700 dark:text-slate-200 whitespace-nowrap">{fmt(t.monto)}</td>
                        <td className="px-2 py-2">
                          {!isViewer && (
                            <div className="flex items-center justify-end gap-1 [@media(hover:hover)]:opacity-0 group-hover:opacity-100 transition">
                              <button onClick={() => startEdit(t)} title="Editar" aria-label="Editar" className="text-slate-300 hover:text-blue-500">
                                <Pencil size={13} />
                              </button>
                              <button onClick={() => handleDelete(t)} title="Eliminar" aria-label="Eliminar" className="text-slate-300 hover:text-red-500">
                                <Trash2 size={13} />
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

// Selector de empleado con la misma mecánica que la Caja del día: lista de la config
// + opción "Otro" para escribir un nombre que no está cargado.
function EmpleadoPicker({ empleados, value, otro, setOtro, onChange, cls }) {
  if (empleados.length === 0 || otro) {
    return (
      <div className="flex gap-1.5">
        <input type="text" value={value} onChange={e => onChange(e.target.value)} placeholder="Nombre del empleado" className={cls} />
        {empleados.length > 0 && (
          <button
            type="button"
            onClick={() => {
              setOtro(false);
              onChange('');
            }}
            title="Volver a la lista"
            aria-label="Volver a la lista"
            className="px-2 text-slate-500 dark:text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
          >
            <X size={15} />
          </button>
        )}
      </div>
    );
  }
  return (
    <select
      value={value}
      className={cls}
      onChange={e => {
        if (e.target.value === '__otro__') {
          setOtro(true);
          onChange('');
        } else onChange(e.target.value);
      }}
    >
      <option value="">— Sin asignar —</option>
      {empleados.map((e, i) => (
        <option key={i} value={e.nombre}>
          {e.nombre}
        </option>
      ))}
      <option value="__otro__">Otro (escribir)</option>
    </select>
  );
}
