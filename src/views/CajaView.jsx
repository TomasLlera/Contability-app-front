import { useState, useEffect, useRef } from 'react';
import { cajaApi, subrubrosApi, bancosApi, getErrorMsg } from '../api';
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
  Clock,
  Wallet,
  Settings,
  ChevronDown,
  RefreshCw,
  Eye,
  EyeOff,
  FileSpreadsheet,
  HandCoins,
  Percent,
  Sigma,
} from 'lucide-react';
import toast from 'react-hot-toast';
import SumatoriaMovForm from '../components/SumatoriaMovForm';
import SaldosCuentaModal from '../components/SaldosCuentaModal';
import MovimientoBancoModal from '../components/MovimientoBancoModal';
import { BancoBadge } from '../components/BancoBadge';
import useBancos from '../hooks/useBancos';
import ConfirmModal from '../components/ConfirmModal';
import CajaExportModal from '../components/CajaExportModal';
import InfoTooltip from '../components/InfoTooltip';
import Modal from '../components/Modal';
import { confirmar } from '../utils/confirmar';
import { fmtMoneda as fmt, fmtPct } from '../utils/formato';
import { todayStr, addDays, formatFecha, formatFechaMobile, formatFechaCorta, conceptoLimpio } from './caja/ayudas';
import { inputCls, toolbarBtn, toolbarLbl } from './caja/estilos';
import { agruparPorMetodo } from './caja/agrupar';
import ConfigPanel from './caja/ConfigPanel';
import EntryForm from './caja/EntryForm';
import GrupoHeader from './caja/GrupoHeader';
import MovRow from './caja/MovRow';
import ResumenMetodo from './caja/ResumenMetodo';
import DesgloseBancos from './caja/DesgloseBancos';
import PagoParcialModal from './caja/PagoParcialModal';
import EditarBoletaModal from './caja/EditarBoletaModal';
import SeleccionPanel from './caja/SeleccionPanel';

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
  // El mismo bloqueo para borrar un ítem y para guardar un saldo.
  const borrandoRef = useRef(false);
  const guardandoSaldoRef = useRef(false);
  const [guardandoSaldo, setGuardandoSaldo] = useState(false);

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
      if (!guardandoSaldoRef.current && saldoEditRef.current && !saldoEditRef.current.contains(e.target)) {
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
      if (!guardandoSaldoRef.current && saldoCuentaEditRef.current && !saldoCuentaEditRef.current.contains(e.target)) {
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
    if (borrandoRef.current) return;
    borrandoRef.current = true;
    try {
      await borrarItem(deleteId);
    } finally {
      borrandoRef.current = false;
      setDeleteId(null);
    }
  };

  const borrarItem = async id => {
    const mov = movs.find(m => m.id === id);
    // Revertir antes de borrar: limpia el pago Y la NC de descuento en el subrubro.
    // Borrar el ítem sin revertir dejaría la nota de crédito huérfana, inflando el
    // saldo a favor de la factura.
    const deshacerPago = mov?.confirmado === true && (mov.pago_mov_id || mov.nc_mov_id);
    if (deshacerPago) {
      // Si no se pudo revertir, no se borra: el pago quedaría vivo en el subrubro
      // sin su ítem de Caja.
      try {
        await cajaApi.revertir(id);
      } catch (err) {
        toast.error(err?.response?.data?.error || 'No se pudo revertir el pago: no se eliminó');
        return;
      }
    }
    try {
      await cajaApi.delete(id, fecha);
    } catch (err) {
      if (!deshacerPago) {
        toast.error(getErrorMsg(err));
        return;
      }
      toast.error('El pago se deshizo, pero el ítem no se pudo borrar. Probá de nuevo.');
      // El pago ya no existe. Se marca acá además de recargar: si la recarga también falla,
      // el reintento volvería a deshacerlo y el backend lo rechazaría.
      setMovs(prev => prev.map(m => (m.id === id ? { ...m, confirmado: false, pago_mov_id: null, nc_mov_id: null } : m)));
      cargar();
      return;
    }
    setMovs(prev => prev.filter(m => m.id !== id));
    setProximos(prev => prev.filter(m => m.id !== id));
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

  // Guardado de los dos saldos del día. Si falla, el campo queda abierto con lo escrito.
  const guardarSaldo = async (texto, enviar, alGuardar) => {
    if (guardandoSaldoRef.current) return;
    const n = Number(texto);
    if (texto === '' || !Number.isFinite(n)) {
      toast.error('Escribí el saldo en números. No se guardó.');
      return;
    }
    guardandoSaldoRef.current = true;
    setGuardandoSaldo(true);
    try {
      await enviar(n);
      alGuardar();
      cargar();
    } catch (err) {
      toast.error(getErrorMsg(err));
    } finally {
      guardandoSaldoRef.current = false;
      setGuardandoSaldo(false);
    }
  };

  const handleSaldoInicial = () => {
    // La API todavía rechaza un saldo inicial en 0.
    if (saldoInput !== '' && Number(saldoInput) === 0) {
      toast.error('El saldo inicial todavía no se puede guardar en $0. No se guardó.');
      return;
    }
    return guardarSaldo(
      saldoInput,
      n => {
        const existing = movs.find(m => m.tipo === 'saldo_inicial');
        return existing
          ? cajaApi.update(existing.id, { monto: n, concepto: 'Saldo anterior', metodo: 'efectivo' })
          : cajaApi.create({ fecha, tipo: 'saldo_inicial', concepto: 'Saldo anterior', monto: n, metodo: 'efectivo', es_especial: false });
      },
      () => {
        setSaldoInput('');
        setEditandoSaldo(false);
        toast.success('Saldo inicial guardado');
      }
    );
  };

  const handleSaldoCuenta = () =>
    guardarSaldo(
      saldoCuentaInput,
      n => {
        // Con un banco cargado, el saldo es el de ese banco (multi-banco con uno solo).
        // Sin bancos (antes de migrar), el saldo único de siempre.
        const unico = bancosCtx.predeterminado;
        if (unico) return cajaApi.saveSaldosCuenta(fecha, [{ banco_id: unico.id, monto: n }]);
        const existing = movs.find(m => m.tipo === 'saldo_cuenta');
        return existing
          ? cajaApi.update(existing.id, { monto: n, concepto: 'Saldo en cuenta', metodo: 'transferencia' })
          : cajaApi.create({ fecha, tipo: 'saldo_cuenta', concepto: 'Saldo en cuenta', monto: n, metodo: 'transferencia', es_especial: false });
      },
      () => {
        setSaldoCuentaInput('');
        setEditandoSaldoCuenta(false);
        toast.success('Saldo cargado con éxito ✓');
      }
    );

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
  // Un saldo en 0 es un dato ("$ 0,00"); "—" es que no hay ninguno.
  const haySaldoInicial = saldoMov !== undefined || saldoAutoCalculado !== null;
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
                  disabled={guardandoSaldo}
                  className="shrink-0 min-w-11 min-h-11 sm:min-h-0 bg-blue-600 text-white px-3 rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-50"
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
                <p className={`text-2xl font-bold ${haySaldoInicial ? 'text-slate-800 dark:text-slate-100' : 'text-slate-500 dark:text-slate-400'}`}>
                  {ocultarSaldos ? '••••••' : haySaldoInicial ? fmt(saldoInicial) : '—'}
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
                  disabled={guardandoSaldo}
                  className="shrink-0 min-w-11 min-h-11 sm:min-h-0 bg-blue-600 text-white px-3 rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-50"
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
