import { useState, useEffect, useMemo, Fragment } from 'react';
import { movimientosApi, camposApi, subrubrosApi, getErrorMsg } from '../api';
import Modal from '../components/Modal';
import MovimientoForm from '../components/MovimientoForm';
import CalendarioSubrubro from '../components/CalendarioSubrubro';
import ConfirmModal from '../components/ConfirmModal';
import toast from 'react-hot-toast';
import { ArrowLeft, Download, Trash2, CheckCircle2, Wallet, Link2 } from 'lucide-react';
import ExportModal from '../components/ExportModal';
import DescuentosPanel from '../components/DescuentosPanel';
import TableScroll from '../components/TableScroll';
import InfoTooltip from '../components/InfoTooltip';
import { fmtMoneda as fmt } from '../utils/formato';
import { fmtFecha } from '../utils/fecha';
import Skeleton from '../components/Skeleton';
import { DIAS_RANGO_DEFAULT, paramsDeRango, vencimientoLabel, parseMes, mesAnterior, mesSiguiente, mesActualKey } from './subrubro/periodo';
import { TipoBadge, SinAplicarBadge, FocoBtn, AplicadoChip } from './subrubro/insignias';
import DesgloseVinculos from './subrubro/DesgloseVinculos';
import MovimientoCard from './subrubro/MovimientoCard';

export default function SubrubroView({ rubro, subrubro, onBack, role }) {
  const isAdmin = role !== 'viewer';
  // Subrubro DEUDA (dinero a cobrar): mismos datos, otra semántica visual —
  // 'factura' se muestra como Deuda (rojo/naranja) y 'pago' como Abono (verde).
  const esDeudaSub = subrubro.tipo_subrubro === 'deuda';
  const [data, setData] = useState({ movimientos: [], monto_base: 0, saldo_total: null, saldo_anterior: null });
  const [campos, setCampos] = useState([]);
  const [mesActual, setMesActual] = useState(mesActualKey);
  // Al entrar se muestran los últimos 30 días; el usuario amplía si necesita.
  const [rango, setRango] = useState('30d'); // '30d' | 'mes' | 'todo' | 'custom'
  const [custom, setCustom] = useState({ desde: '', hasta: '' });
  // ID del movimiento cuyo vínculo factura ↔ pagos/NC se está resaltando.
  const [foco, setFoco] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [editingMov, setEditingMov] = useState(null);
  const [loading, setLoading] = useState(true); // primera carga: pantalla completa
  // Clave (subrubro + período) de los datos cargados; ver `recargando` más abajo.
  const [claveCargada, setClaveCargada] = useState(null);
  const [viewMode, setViewMode] = useState('tabla');
  const [estadoFiltro, setEstadoFiltro] = useState('todos'); // 'todos' | 'pagadas' | 'pendientes'
  const [todosMovs, setTodosMovs] = useState([]);
  const [todasFacturasPendientes, setTodasFacturasPendientes] = useState([]);
  const [confirmModal, setConfirmModal] = useState(null);
  const [showExportModal, setShowExportModal] = useState(false);

  const mostrarTodo = rango === 'todo';

  // Solo recarga la lista de movimientos: los campos del rubro se piden aparte y
  // una sola vez, así cambiar de rango no repinta la vista entera.
  // Período pedido vs período ya cargado: mientras no coinciden, la lista se muestra
  // atenuada ("recargando"). Derivado en vez de guardado, para no hacer setState
  // síncrono dentro del efecto que dispara la carga.
  const params = paramsDeRango(rango, mesActual, custom);
  const claveDatos = `${subrubro.id}|${JSON.stringify(params)}`;
  const recargando = claveCargada !== claveDatos;

  // Cadenas de promesas (no async/await): el estado solo se toca en los callbacks.
  const cargar = () => {
    const clave = claveDatos;
    return movimientosApi
      .getBySubrubro(subrubro.id, params)
      .then(setData)
      .catch(err => {
        toast.error(getErrorMsg(err));
      })
      .finally(() => {
        setClaveCargada(clave);
        setLoading(false);
      });
  };

  const cargarTodos = () =>
    movimientosApi.getBySubrubro(subrubro.id).then(d => {
      setTodosMovs(d.movimientos);
      const pendientes = d.movimientos.filter(m => (m.tipo === 'factura' || (!m.tipo && (m.monto || 0) > 0)) && !m.pagado);
      setTodasFacturasPendientes(pendientes);
    });

  useEffect(() => {
    camposApi
      .getByRubro(rubro.id)
      .then(setCampos)
      .catch(() => {});
  }, [rubro.id]);
  useEffect(() => {
    cargar();
    // `cargar` se recrea en cada render; lo que usa sale todo de estas dependencias.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subrubro.id, rango, mesActual, custom.desde, custom.hasta]);
  useEffect(() => {
    cargarTodos();
    // `cargarTodos` se recrea en cada render y solo usa el subrubro.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subrubro.id]);

  const handleSave = async formData => {
    const { tipo, facturas_vinculadas_ids, concepto_diferencia, ...rest } = formData;
    const tieneVinculacion = facturas_vinculadas_ids?.length > 0;
    const esPagoONC = tipo === 'pago' || tipo === 'nota_credito';
    // Si el movimiento editado TENÍA vinculación, siempre va por pago-vinculado:
    // el PUT normal ignora facturas_vinculadas_ids y dejaría la vinculación vieja
    // en la DB aunque el usuario la haya destildado (lista vacía = queda libre).
    const teniaVinculacion = editingMov?.facturas_vinculadas_ids?.length > 0;

    try {
      if (esPagoONC && (tieneVinculacion || (editingMov && teniaVinculacion))) {
        const payload = {
          tipo,
          fecha: rest.fecha,
          monto_pago: rest.pago,
          facturas_vinculadas_ids,
          concepto_diferencia,
          campos_extra: rest.campos_extra,
          metodo_pago: rest.metodo_pago,
          banco_id: rest.banco_id,
          // Percepciones de la NC (el backend las ignora si el tipo es 'pago').
          percepcion_iva: rest.percepcion_iva,
          ingresos_brutos: rest.ingresos_brutos,
          idempotency_key: rest.idempotency_key,
        };
        if (editingMov) {
          await movimientosApi.actualizarPagoVinculado(editingMov.id, payload);
        } else {
          await movimientosApi.pagoVinculado(subrubro.id, payload);
        }
      } else {
        const payload = { ...rest, tipo };
        if (editingMov) await movimientosApi.update(editingMov.id, payload);
        else await movimientosApi.create(subrubro.id, payload);
      }

      setShowForm(false);
      setEditingMov(null);
      cargar();
      cargarTodos();
      toast.success(editingMov ? 'Movimiento actualizado' : 'Movimiento guardado');
    } catch (err) {
      toast.error(getErrorMsg(err));
      throw err; // que el form vuelva a habilitar el botón para reintentar
    }
  };

  const handleDelete = mov => {
    const nombreTipo = mov._ajuste_pago_id
      ? 'el ajuste automático'
      : mov.tipo === 'pago'
        ? esDeudaSub
          ? 'el abono'
          : 'el pago'
        : mov.tipo === 'nota_credito'
          ? 'la nota de crédito'
          : mov.tipo === 'factura'
            ? esDeudaSub
              ? 'la deuda'
              : mov.documento === 'remito'
                ? 'el remito'
                : 'la factura'
            : 'el movimiento';
    const importe = (mov.monto || 0) > 0 ? mov.monto : mov.pago;
    const message = `¿Borrar ${nombreTipo} del ${fmtFecha(mov.fecha) || 'sin fecha'} por ${fmt(importe)}?`;
    const detail =
      (mov.tipo === 'pago' || mov.tipo === 'nota_credito') && !mov._ajuste_pago_id
        ? 'También se borra su ajuste automático, si tiene uno. No se puede deshacer.'
        : 'No se puede deshacer.';
    setConfirmModal({
      message,
      detail,
      onConfirm: async () => {
        await movimientosApi.delete(mov.id);
        setConfirmModal(null);
        cargar();
        cargarTodos();
        toast.success('Movimiento eliminado');
      },
    });
  };

  const handleEdit = m => {
    if (m.tipo === 'ajuste' && m._ajuste_pago_id) {
      toast.error('Este ajuste fue generado automáticamente. Editá el pago vinculado para modificarlo.');
      return;
    }
    setEditingMov(m);
    setShowForm(true);
  };

  const camposSumaSet = new Set(campos.filter(c => c.tipo === 'suma').map(c => c.nombre));
  const camposRestaSet = new Set(campos.filter(c => c.tipo === 'resta').map(c => c.nombre));

  const movsConTotal = () => {
    let total = data.saldo_anterior ?? data.monto_base ?? 0;
    return data.movimientos.map(m => {
      const extra = m.campos_extra || {};
      let extraEfecto = 0;
      for (const [k, v] of Object.entries(extra)) {
        const n = Number(v);
        if (!isNaN(n) && n !== 0) {
          if (camposSumaSet.has(k)) extraEfecto += n;
          if (camposRestaSet.has(k)) extraEfecto -= n;
        }
      }
      total += (m.monto || 0) - (m.pago || 0) + extraEfecto;
      return { ...m, _total: total };
    });
  };

  const saldoFinal = data.saldo_total ?? (data.monto_base || 0);
  const saldoPositivo = saldoFinal >= 0;

  // Factura pendiente cuyo vencimiento es el más próximo. Se muestra su saldo
  // ACTUAL (monto original − pagos − NC aplicadas), no el monto original.
  const proximaAVencer =
    todasFacturasPendientes.filter(m => m.fecha_vencimiento).sort((a, b) => a.fecha_vencimiento.localeCompare(b.fecha_vencimiento))[0] || null;
  const saldoAVencer = proximaAVencer ? (proximaAVencer.saldo ?? proximaAVencer.monto ?? 0) : 0;
  const vencProxima = vencimientoLabel(proximaAVencer?.fecha_vencimiento);

  const camposTexto = campos.filter(c => c.tipo === 'texto');
  const camposNumericos = campos.filter(c => c.tipo === 'suma' || c.tipo === 'resta');
  const hayVencimientos = data.movimientos.some(m => m.fecha_vencimiento);
  // Fecha, Doc, Monto, Pago, Saldo, Método + numéricos + Total, Estado + textos
  // + Vencimiento? + acciones. Lo usa el colSpan de la fila de desglose.
  const totalCols = 7 + camposNumericos.length + camposTexto.length + (hayVencimientos ? 1 : 0);

  // Vinculación visual factura ↔ pagos/NC
  // Resuelve el foco en los dos sentidos: enfocar una factura resalta los pagos
  // que la cubrieron (`pagos_aplicados`), y enfocar un pago resalta las facturas
  // a las que se imputó (`facturas_aplicadas`). `montoPorId` alimenta el chip.
  const vinculo = useMemo(() => {
    const movFoco = foco != null ? data.movimientos.find(m => m.id === foco) : null;
    // El foco puede quedar fuera del rango tras cambiar el filtro: se desactiva solo.
    if (!movFoco) return null;
    const enlaces = [...(movFoco.pagos_aplicados || []), ...(movFoco.facturas_aplicadas || [])];
    const montoPorId = new Map();
    for (const a of enlaces) {
      const prev = montoPorId.get(a.mov_id);
      // Un mismo pago puede imputarse en más de un tramo a la misma factura.
      montoPorId.set(a.mov_id, { monto: (prev?.monto || 0) + a.monto, explicito: prev?.explicito || a.explicito });
    }
    const visibles = new Set(data.movimientos.map(m => m.id));
    return {
      id: movFoco.id,
      montoPorId,
      visibles,
      // Contrapartes que existen pero cayeron fuera del período mostrado. El
      // desglose las lista igual; el resaltado no puede (no hay fila que pintar).
      fueraDeRango: enlaces.filter(a => !visibles.has(a.mov_id)).length,
    };
  }, [foco, data.movimientos]);

  const SIN_FOCO = { activo: false, esFoco: false, vinculado: false, aplicado: null, visibles: new Set() };
  const focoDe = m =>
    vinculo
      ? {
          activo: true,
          esFoco: m.id === vinculo.id,
          vinculado: vinculo.montoPorId.has(m.id),
          aplicado: vinculo.montoPorId.get(m.id) || null,
          visibles: vinculo.visibles,
        }
      : SIN_FOCO;

  if (loading) return <Skeleton />;

  const esFacturaPendiente = m => (m.tipo === 'factura' || (!m.tipo && (m.monto || 0) > 0)) && (m.saldo ?? m.monto ?? 0) > 0.005;

  const movsDetallados = movsConTotal().filter(m => {
    if (estadoFiltro === 'todos') return true;
    const esFact = m.tipo === 'factura' || (!m.tipo && (m.monto || 0) > 0);
    if (!esFact) return false; // pagos/NC/ajustes no tienen estado pagada/pendiente
    return estadoFiltro === 'pendientes' ? esFacturaPendiente(m) : !esFacturaPendiente(m);
  });

  // Movimientos del subrubro que el rango activo está dejando afuera.
  const ocultosPorRango = Math.max(0, todosMovs.length - data.movimientos.length);
  const etiquetaRango =
    rango === '30d'
      ? `últimos ${DIAS_RANGO_DEFAULT} días`
      : rango === 'mes'
        ? parseMes(mesActual)
        : rango === 'custom'
          ? [custom.desde && `desde ${fmtFecha(custom.desde)}`, custom.hasta && `hasta ${fmtFecha(custom.hasta)}`].filter(Boolean).join(' ') ||
            'todo el historial'
          : 'todo el historial';

  return (
    <div>
      <div className="flex items-center gap-3 mb-5">
        <div className="min-w-0">
          <button
            onClick={onBack}
            className="-ml-1 px-1 min-h-11 sm:min-h-8 text-slate-500 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 text-sm flex items-center gap-1 max-w-full"
          >
            <ArrowLeft size={15} className="shrink-0" /> <span className="truncate">{rubro.nombre}</span>
          </button>
          <div className="flex items-center gap-2 min-w-0">
            <h1 className="text-xl sm:text-2xl font-bold text-slate-800 dark:text-slate-100 truncate">{subrubro.nombre}</h1>
            {esDeudaSub && (
              <span className="shrink-0 text-xs font-semibold uppercase tracking-wide px-2 py-0.5 rounded-full bg-orange-100 dark:bg-orange-900/40 text-orange-700 dark:text-orange-400 border border-orange-200 dark:border-orange-800">
                Deuda a cobrar
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Resumen. En mobile los importes bajan a text-base: un monto largo en ARS
          no entra en media pantalla con text-xl y desborda la tarjeta. */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-2 sm:gap-3 mb-6">
        <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-3 sm:p-4 min-w-0">
          <p className="text-xs text-slate-500 dark:text-slate-400 uppercase tracking-wide">{esDeudaSub ? 'Total adeudado' : 'Total facturado'}</p>
          <p
            className={`text-base sm:text-xl font-bold mt-1 tabular-nums whitespace-nowrap ${esDeudaSub ? 'text-orange-700 dark:text-orange-400' : 'text-slate-800 dark:text-slate-100'}`}
          >
            {fmt(data.movimientos.reduce((s, m) => s + (m.monto || 0), 0))}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{etiquetaRango}</p>
        </div>
        <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-3 sm:p-4 min-w-0">
          <p className="text-xs text-slate-500 dark:text-slate-400 uppercase tracking-wide">{esDeudaSub ? 'Total abonado' : 'Total pagado'}</p>
          <p className="text-base sm:text-xl font-bold text-green-700 dark:text-green-400 mt-1 tabular-nums whitespace-nowrap">
            {fmt(data.movimientos.reduce((s, m) => s + (m.pago || 0), 0))}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{etiquetaRango}</p>
        </div>
        <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-3 sm:p-4 min-w-0">
          <p className="text-xs text-slate-500 dark:text-slate-400 uppercase tracking-wide">
            {esDeudaSub ? 'Deuda' : 'Saldo'} {vencProxima?.vencida ? (esDeudaSub ? 'vencida' : 'vencido') : 'a vencer'}
          </p>
          <p
            className={`text-base sm:text-xl font-bold mt-1 tabular-nums whitespace-nowrap ${vencProxima?.vencida ? 'text-red-600 dark:text-red-400' : 'text-amber-700 dark:text-amber-400'}`}
          >
            {fmt(saldoAVencer)}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{vencProxima ? vencProxima.label : 'Sin vencimientos'}</p>
        </div>
        <div
          className={`rounded-xl p-3 sm:p-4 border min-w-0 ${saldoPositivo ? 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700' : 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-800'}`}
        >
          <p className="text-xs text-slate-500 dark:text-slate-400 uppercase tracking-wide">{esDeudaSub ? 'Saldo a cobrar' : 'Saldo pendiente'}</p>
          <p
            className={`text-base sm:text-xl font-bold mt-1 tabular-nums whitespace-nowrap ${!saldoPositivo ? 'text-red-600 dark:text-red-400' : esDeudaSub && saldoFinal > 0.005 ? 'text-orange-700 dark:text-orange-400' : 'text-slate-800 dark:text-slate-100'}`}
          >
            {fmt(saldoFinal)}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {todasFacturasPendientes.length} {esDeudaSub ? 'deuda' : 'factura'}
            {todasFacturasPendientes.length !== 1 ? 's' : ''}
          </p>
        </div>
      </div>

      <div className="flex bg-slate-100 dark:bg-slate-700 rounded-lg p-0.5 text-xs font-medium mb-4 w-fit">
        {[
          ['tabla', 'Tabla'],
          ['calendario', 'Calendario'],
        ].map(([v, l]) => (
          <button
            key={v}
            onClick={() => {
              setViewMode(v);
              if (v === 'calendario') cargarTodos();
            }}
            className={`px-4 py-1.5 pointer-coarse:min-h-11 rounded-md transition-colors ${viewMode === v ? 'bg-white dark:bg-slate-600 text-slate-800 dark:text-slate-100 shadow-sm' : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'}`}
          >
            {l}
          </button>
        ))}
      </div>

      <div className={`flex flex-wrap gap-2 items-center justify-between mb-4 ${viewMode === 'calendario' ? 'hidden' : ''}`}>
        <div className="flex items-center gap-2 flex-wrap">
          {/* Rango de fechas. Por defecto '30d'. */}
          <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-700 rounded-lg p-0.5">
            {[
              { val: '30d', label: '30d' },
              { val: 'mes', label: 'Este mes' },
              { val: 'todo', label: 'Todo' },
              { val: 'custom', label: 'Personalizado' },
            ].map(f => (
              <button
                key={f.val}
                onClick={() => {
                  setRango(f.val);
                  if (f.val === 'mes') setMesActual(mesActualKey());
                }}
                className={`px-2.5 py-1 min-h-10 sm:min-h-0 pointer-coarse:min-h-11 pointer-coarse:min-w-11 rounded-md text-xs font-medium transition-colors ${rango === f.val ? 'bg-white dark:bg-slate-600 text-slate-800 dark:text-slate-100 shadow-sm' : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'}`}
              >
                {f.label}
              </button>
            ))}
          </div>
          <InfoTooltip
            width="w-64"
            text={
              <>
                Al entrar se muestran los <b>últimos {DIAS_RANGO_DEFAULT} días</b> para que la vista cargue rápido. Los importes del resumen y el total corrido
                se calculan sobre el período elegido; el <b>saldo pendiente</b> siempre es el del subrubro completo.
                <br />
                <br />“{DIAS_RANGO_DEFAULT}d” no corta hacia adelante: los pagos programados en la Caja se fechan en el vencimiento y pueden ser futuros.
              </>
            }
          />
          {rango === 'custom' && (
            <div className="flex items-center gap-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1">
              <input
                type="date"
                value={custom.desde}
                max={custom.hasta || undefined}
                onChange={e => setCustom(c => ({ ...c, desde: e.target.value }))}
                aria-label="Desde"
                className="bg-transparent text-xs text-slate-700 dark:text-slate-200 outline-none"
              />
              <span className="text-slate-300 dark:text-slate-600 text-xs">→</span>
              <input
                type="date"
                value={custom.hasta}
                min={custom.desde || undefined}
                onChange={e => setCustom(c => ({ ...c, hasta: e.target.value }))}
                aria-label="Hasta"
                className="bg-transparent text-xs text-slate-700 dark:text-slate-200 outline-none"
              />
            </div>
          )}
          <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-700 rounded-lg p-0.5">
            {[
              { val: 'todos', label: 'Todas' },
              { val: 'pagadas', label: 'Pagadas' },
              { val: 'pendientes', label: 'Pendientes' },
            ].map(f => (
              <button
                key={f.val}
                onClick={() => setEstadoFiltro(f.val)}
                className={`px-2.5 py-1 min-h-10 sm:min-h-0 pointer-coarse:min-h-11 pointer-coarse:min-w-11 rounded-md text-xs font-medium transition-colors ${estadoFiltro === f.val ? 'bg-white dark:bg-slate-600 text-slate-800 dark:text-slate-100 shadow-sm' : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'}`}
              >
                {f.label}
              </button>
            ))}
          </div>
          {/* Navegación por mes (solo en el rango "Este mes") */}
          {rango === 'mes' && (
            <div className="flex items-center gap-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg p-1">
              <button
                onClick={() => setMesActual(mesAnterior(mesActual))}
                aria-label="Mes anterior"
                className="px-3 py-1 min-h-10 sm:min-h-0 pointer-coarse:min-h-11 rounded text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700 text-base sm:text-sm font-medium"
              >
                ‹
              </button>
              <span className="px-3 py-1 text-sm font-semibold text-slate-700 dark:text-slate-200 min-w-20 text-center">{parseMes(mesActual)}</span>
              <button
                onClick={() => setMesActual(mesSiguiente(mesActual))}
                disabled={mesActual >= mesActualKey()}
                aria-label="Mes siguiente"
                className="px-3 py-1 min-h-10 sm:min-h-0 pointer-coarse:min-h-11 rounded text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700 text-sm font-medium disabled:opacity-30"
              >
                ›
              </button>
            </div>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => setShowExportModal(true)}
            className="bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800 px-3 py-1.5 min-h-11 sm:min-h-0 pointer-coarse:min-h-11 rounded-lg text-sm hover:bg-emerald-100 dark:hover:bg-emerald-900/50 flex items-center gap-1.5"
          >
            <Download size={14} /> Excel
          </button>
          {isAdmin && (
            <button
              onClick={() =>
                setConfirmModal({
                  message: `¿Borrar TODOS los movimientos de "${subrubro.nombre}"?`,
                  detail: `Se eliminan ${todosMovs.length} movimientos (facturas, pagos y notas de crédito). No se puede deshacer.`,
                  requireText: 'BORRAR',
                  confirmLabel: 'Borrar todo',
                  onConfirm: async () => {
                    await subrubrosApi.clearMovimientos(subrubro.id);
                    setConfirmModal(null);
                    cargar();
                    cargarTodos();
                    toast.success('Movimientos eliminados');
                  },
                })
              }
              className="order-last sm:order-first text-red-600 dark:text-red-400 px-3 py-1.5 min-h-11 sm:min-h-0 pointer-coarse:min-h-11 rounded-lg text-sm hover:bg-red-50 dark:hover:bg-red-900/30 flex items-center gap-1.5 sm:mr-2"
            >
              <Trash2 size={14} /> Vaciar
            </button>
          )}
          {isAdmin && (
            <button
              onClick={() => {
                setEditingMov(null);
                setShowForm(true);
              }}
              className="bg-blue-600 text-white px-4 py-1.5 min-h-11 sm:min-h-0 pointer-coarse:min-h-11 rounded-lg text-sm font-medium hover:bg-blue-700 shadow-sm"
            >
              + Movimiento
            </button>
          )}
        </div>
      </div>

      {/* Historial de descuentos por pago del proveedor (solo si aplica y hubo alguno).
          Sin rango: muestra el histórico completo del subrubro. */}
      {subrubro.aplica_descuento && <DescuentosPanel subrubroId={subrubro.id} titulo="Descuentos obtenidos" compact />}

      {viewMode === 'calendario' && <CalendarioSubrubro movimientos={todosMovs} />}

      {/* Aviso de filtro activo: sin esto la lista parece incompleta sin motivo. */}
      {viewMode === 'tabla' && !mostrarTodo && (
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 mb-3 px-3 py-2 rounded-lg bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800/60 text-xs text-amber-800 dark:text-amber-300">
          <span>
            Mostrando <b>{etiquetaRango}</b>
            {ocultosPorRango > 0 && (
              <>
                {' '}
                · {ocultosPorRango} movimiento{ocultosPorRango !== 1 ? 's' : ''} fuera del período
              </>
            )}
          </span>
          <button onClick={() => setRango('todo')} className="font-semibold underline hover:no-underline">
            Ver todo
          </button>
        </div>
      )}

      {/* Modo foco activo: qué se está resaltando y cómo salir. */}
      {viewMode === 'tabla' && vinculo && (
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 mb-3 px-3 py-2 rounded-lg bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 text-xs text-indigo-800 dark:text-indigo-300">
          <Link2 size={13} />
          <span>
            Resaltando <b>{vinculo.montoPorId.size}</b> movimiento{vinculo.montoPorId.size !== 1 ? 's' : ''} vinculado{vinculo.montoPorId.size !== 1 ? 's' : ''}
            {vinculo.fueraDeRango > 0 && <> · {vinculo.fueraDeRango} fuera del período mostrado</>}
          </span>
          {vinculo.fueraDeRango > 0 && (
            <button onClick={() => setRango('todo')} className="font-semibold underline hover:no-underline">
              Ver todo
            </button>
          )}
          <button onClick={() => setFoco(null)} className="font-semibold underline hover:no-underline">
            Quitar resaltado
          </button>
        </div>
      )}

      {/* Tabla. Al cambiar de filtro solo se atenúa la lista: la vista no se
          desmonta ni vuelve al estado "Cargando..." de pantalla completa. */}
      {viewMode === 'tabla' && (
        <div className={recargando ? 'opacity-50 pointer-events-none transition-opacity' : 'transition-opacity'}>
          {movsDetallados.length === 0 ? (
            <div className="text-center py-16 text-slate-500 dark:text-slate-400 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl">
              <Wallet size={40} className="mx-auto mb-3 text-slate-300 dark:text-slate-600" />
              <p className="font-medium">
                {estadoFiltro !== 'todos' ? `Sin facturas ${estadoFiltro} en ${etiquetaRango}` : `Sin movimientos en ${etiquetaRango}`}
              </p>
              {ocultosPorRango > 0 && (
                <button onClick={() => setRango('todo')} className="mt-2 text-blue-600 hover:underline text-sm block mx-auto">
                  Ver los {ocultosPorRango} movimientos del historial
                </button>
              )}
              {isAdmin && (
                <button onClick={() => setShowForm(true)} className="mt-3 text-blue-600 hover:underline text-sm">
                  Agregar el primero
                </button>
              )}
            </div>
          ) : (
            <div>
              {/* Mobile: una card por movimiento (ver MovimientoCard). */}
              <div className="lg:hidden rounded-xl border border-slate-200 dark:border-slate-700 shadow-sm bg-white dark:bg-slate-800 divide-y divide-slate-100 dark:divide-slate-700 overflow-hidden">
                {movsDetallados.map(m => {
                  const esFact = m.tipo === 'factura';
                  const saldada = esFact && ((m.saldo ?? m.monto) <= 0.005 || m.pagado === true);
                  return (
                    <MovimientoCard
                      key={m.id}
                      m={m}
                      esDeudaSub={esDeudaSub}
                      camposNumericos={camposNumericos}
                      camposTexto={camposTexto}
                      venc={saldada ? null : vencimientoLabel(m.fecha_vencimiento)}
                      isAdmin={isAdmin}
                      onEdit={handleEdit}
                      onDelete={handleDelete}
                      foco={focoDe(m)}
                      onFoco={setFoco}
                    />
                  );
                })}
              </div>

              <TableScroll className="hidden lg:block rounded-xl border border-slate-200 dark:border-slate-700 shadow-sm bg-white dark:bg-slate-800 overflow-hidden">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-700/60 border-b border-slate-200 dark:border-slate-700">
                      <th className="px-3 min-[1360px]:px-4 py-3 text-left text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wide sticky left-0 z-10 bg-slate-50 dark:bg-slate-700/60">
                        Fecha
                      </th>
                      <th className="px-3 min-[1360px]:px-4 py-3 text-right text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wide">
                        {esDeudaSub ? 'Deuda' : 'Monto'}
                      </th>
                      <th className="px-3 min-[1360px]:px-4 py-3 text-right text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wide">
                        {esDeudaSub ? 'Abono' : 'Pago'}
                      </th>
                      <th className="px-3 min-[1360px]:px-4 py-3 text-right text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wide">
                        Saldo
                      </th>
                      {camposNumericos.map(c => (
                        <th
                          key={c.id}
                          className="px-3 min-[1360px]:px-4 py-3 text-right text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wide"
                        >
                          {c.nombre}
                        </th>
                      ))}
                      <th
                        className="px-3 min-[1360px]:px-4 py-3 text-right text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wide"
                        title="Saldo corrido del período: facturas menos pagos y notas de crédito"
                      >
                        Saldo acum.
                      </th>
                      <th className="px-3 min-[1360px]:px-4 py-3 text-left text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wide">
                        Estado
                      </th>
                      {camposTexto.map(c => (
                        <th
                          key={c.id}
                          className="px-3 min-[1360px]:px-4 py-3 text-left text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wide"
                        >
                          {c.nombre}
                        </th>
                      ))}
                      {hayVencimientos && (
                        <th className="px-3 min-[1360px]:px-4 py-3 text-left text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wide">
                          Vencimiento
                        </th>
                      )}
                      <th className="px-3 min-[1360px]:px-4 py-3 sticky right-0 z-10 bg-slate-50 dark:bg-slate-700">
                        <span className="sr-only">Acciones</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                    {movsDetallados.map(m => {
                      const esFactura = m.tipo === 'factura';
                      const esPago = m.tipo === 'pago';
                      const esNC = m.tipo === 'nota_credito';
                      const esAjuste = m.tipo === 'ajuste';
                      const esAutoAjuste = esAjuste && m._ajuste_pago_id;
                      // Una factura saldada (sin saldo pendiente o marcada como pagada) ya no
                      // tiene vencimiento que mostrar, aunque conserve su fecha_vencimiento.
                      const saldada = esFactura && ((m.saldo ?? m.monto) <= 0.005 || m.pagado === true);
                      const venc = saldada ? null : vencimientoLabel(m.fecha_vencimiento);

                      const f = focoDe(m);
                      const destacado = f.esFoco || f.vinculado;

                      const rowCls =
                        esFactura && m.pagado
                          ? 'bg-green-50/50 dark:bg-green-900/10'
                          : esPago || esNC
                            ? esDeudaSub
                              ? 'bg-green-50/40 dark:bg-green-900/10'
                              : 'bg-blue-50/30 dark:bg-blue-900/10'
                            : esAjuste
                              ? 'bg-orange-50/30 dark:bg-orange-900/10'
                              : esDeudaSub && esFactura
                                ? 'bg-orange-50/30 dark:bg-orange-900/10'
                                : '';

                      // En modo foco el fondo por tipo cede al del resaltado, y el resto
                      // de las filas se atenúa para que el vínculo salte a la vista.
                      const focoBg = f.esFoco ? 'bg-indigo-100/70 dark:bg-indigo-900/40' : f.vinculado ? 'bg-indigo-50 dark:bg-indigo-950/40' : '';
                      const rowFinal = f.activo ? (destacado ? focoBg : `${rowCls} opacity-40`) : rowCls;
                      // La celda sticky tapa el fondo de la fila, así que lleva el suyo.
                      const stickyBg =
                        f.activo && destacado
                          ? f.esFoco
                            ? 'bg-indigo-100 dark:bg-indigo-900/70'
                            : 'bg-indigo-50 dark:bg-indigo-950/70'
                          : 'bg-white dark:bg-slate-800 group-hover:bg-slate-50 dark:group-hover:bg-slate-700/50';
                      const acento = f.esFoco ? 'border-l-4 border-indigo-500' : f.vinculado ? 'border-l-4 border-indigo-300 dark:border-indigo-700' : '';

                      return (
                        <Fragment key={m.id}>
                          <tr className={`group hover:bg-slate-50 dark:hover:bg-slate-700/50 transition-colors ${rowFinal}`}>
                            {/* El 👁 vive en la columna sticky: queda a mano aunque la tabla
                        esté scrolleada a la derecha. */}
                            <td className={`px-3 min-[1360px]:px-4 py-3 whitespace-nowrap font-medium sticky left-0 z-10 ${stickyBg} ${acento}`}>
                              <span className="flex items-center gap-1.5">
                                <FocoBtn mov={m} activo={f.esFoco} onToggle={setFoco} />
                                {m.fecha ? (
                                  <span className="text-slate-600 dark:text-slate-300">{fmtFecha(m.fecha)}</span>
                                ) : (
                                  <span className="text-amber-600 dark:text-amber-400 text-xs italic">Sin fecha</span>
                                )}
                              </span>
                            </td>

                            <td className="px-3 min-[1360px]:px-4 py-3 text-right font-semibold whitespace-nowrap">
                              {(m.monto || 0) > 0 ? (
                                <span className={esDeudaSub ? 'text-orange-700 dark:text-orange-400' : 'text-slate-800 dark:text-slate-100'}>
                                  {fmt(m.monto)}
                                </span>
                              ) : (
                                <span className="text-slate-300 dark:text-slate-600">—</span>
                              )}
                            </td>

                            <td className="px-3 min-[1360px]:px-4 py-3 text-right font-semibold whitespace-nowrap">
                              {(m.pago || 0) > 0 ? (
                                <span
                                  className={
                                    esNC
                                      ? 'text-purple-700 dark:text-purple-400'
                                      : esAjuste
                                        ? 'text-orange-700 dark:text-orange-400'
                                        : esDeudaSub
                                          ? 'text-green-700 dark:text-green-400'
                                          : 'text-blue-700 dark:text-blue-400'
                                  }
                                >
                                  −{fmt(m.pago)}
                                </span>
                              ) : (
                                <span className="text-slate-300">—</span>
                              )}
                              {esPago && m.metodo_pago && (
                                <span className="block text-xs font-normal text-slate-500 dark:text-slate-400">
                                  {m.metodo_pago === 'efectivo' ? 'Efectivo' : 'Transferencia'}
                                </span>
                              )}
                            </td>

                            {/* Saldo pendiente por factura (monto − NC/pagos vinculados) */}
                            <td className="px-3 min-[1360px]:px-4 py-3 text-right font-semibold whitespace-nowrap">
                              {esFactura ? (
                                (m.saldo ?? m.monto) <= 0.005 ? (
                                  <span className="inline-flex items-center gap-1 text-green-700 dark:text-green-400 text-xs">
                                    <CheckCircle2 size={12} /> Saldada
                                  </span>
                                ) : (
                                  <span
                                    className={
                                      m.saldo != null && m.saldo < m.monto - 0.005 ? 'text-amber-600 dark:text-amber-400' : 'text-slate-700 dark:text-slate-200'
                                    }
                                  >
                                    {fmt(m.saldo ?? m.monto)}
                                  </span>
                                )
                              ) : (
                                <span className="text-slate-300">—</span>
                              )}
                            </td>

                            {camposNumericos.map(c => {
                              const val = m.campos_extra?.[c.nombre];
                              const n = Number(val);
                              return (
                                <td key={c.id} className="px-3 min-[1360px]:px-4 py-3 text-right whitespace-nowrap">
                                  {val !== undefined && val !== '' && !isNaN(n) ? (
                                    <span
                                      className={
                                        c.tipo === 'suma' ? 'text-green-700 dark:text-green-400 font-medium' : 'text-red-600 dark:text-red-400 font-medium'
                                      }
                                    >
                                      {c.tipo === 'suma' ? '+' : '−'}
                                      {fmt(n)}
                                    </span>
                                  ) : (
                                    <span className="text-slate-300">—</span>
                                  )}
                                </td>
                              );
                            })}

                            <td
                              className={`px-3 min-[1360px]:px-4 py-3 text-right font-bold whitespace-nowrap ${m._total >= 0 ? 'text-slate-800 dark:text-slate-100' : 'text-red-600'}`}
                            >
                              {fmt(m._total)}
                            </td>

                            <td className="px-3 min-[1360px]:px-4 py-3">
                              <span className="flex flex-wrap items-center gap-1">
                                <TipoBadge mov={m} deuda={esDeudaSub} />
                                {esFactura && (esDeudaSub || m.documento) && (
                                  <span
                                    className={`inline-flex items-center text-xs font-medium px-1.5 py-0.5 rounded ${
                                      esDeudaSub
                                        ? 'bg-orange-100 dark:bg-orange-900/40 text-orange-700 dark:text-orange-400'
                                        : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                                    }`}
                                  >
                                    {esDeudaSub ? 'Deuda' : m.documento === 'remito' ? 'Remito' : 'Factura'}
                                  </span>
                                )}
                                {f.aplicado && <AplicadoChip monto={f.aplicado.monto} explicito={f.aplicado.explicito} />}
                                <SinAplicarBadge mov={m} />
                              </span>
                            </td>

                            {camposTexto.map(c => {
                              const val = m.campos_extra?.[c.nombre];
                              return (
                                // title: el texto se trunca a 9rem, así el valor completo queda accesible al hover.
                                <td
                                  key={c.id}
                                  title={val || undefined}
                                  className="px-3 min-[1360px]:px-4 py-3 text-sm font-medium text-slate-700 dark:text-slate-200 max-w-36 truncate"
                                >
                                  {val || <span className="text-slate-300 dark:text-slate-600 font-normal">—</span>}
                                </td>
                              );
                            })}

                            {hayVencimientos && (
                              <td className="px-3 min-[1360px]:px-4 py-3">
                                {venc ? (
                                  <span className={`text-xs px-2 py-0.5 rounded-full border font-medium whitespace-nowrap ${venc.cls}`}>{venc.label}</span>
                                ) : (
                                  <span className="text-slate-300">—</span>
                                )}
                              </td>
                            )}

                            <td className={`px-3 min-[1360px]:px-4 py-3 text-right whitespace-nowrap sticky right-0 z-10 ${stickyBg}`}>
                              {isAdmin && (
                                <>
                                  {!esAutoAjuste && (
                                    <button onClick={() => handleEdit(m)} className="text-blue-600 dark:text-blue-400 hover:underline text-xs px-1.5 py-1 mr-2">
                                      Editar
                                    </button>
                                  )}
                                  <button onClick={() => handleDelete(m)} className="text-red-600 dark:text-red-400 hover:underline text-xs px-1.5 py-1">
                                    Borrar
                                  </button>
                                </>
                              )}
                            </td>
                          </tr>

                          {/* Desglose del movimiento enfocado, justo debajo de su fila. */}
                          {f.esFoco && (
                            <tr className="bg-indigo-50/60 dark:bg-indigo-950/30">
                              <td colSpan={totalCols} className="px-4 sm:px-6 py-3 border-l-4 border-indigo-500">
                                <DesgloseVinculos mov={m} esDeudaSub={esDeudaSub} visibles={vinculo.visibles} />
                              </td>
                            </tr>
                          )}
                        </Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </TableScroll>
            </div>
          )}
        </div>
      )}

      {confirmModal && (
        <ConfirmModal {...confirmModal} message={confirmModal.message} onConfirm={confirmModal.onConfirm} onCancel={() => setConfirmModal(null)} />
      )}

      {showExportModal && <ExportModal subrubro={subrubro} onClose={() => setShowExportModal(false)} />}

      {showForm && (
        <Modal
          title={editingMov ? 'Editar movimiento' : `Nuevo movimiento — ${subrubro.nombre}`}
          onClose={() => {
            setShowForm(false);
            setEditingMov(null);
          }}
          closeOnBackdrop={false}
        >
          <MovimientoForm
            campos={campos}
            movimiento={editingMov}
            metodoDefault={subrubro.metodo_pago_default || 'ambas'}
            bancoDefault={subrubro.banco_default_id ?? null}
            tipoSubrubro={subrubro.tipo_subrubro || 'factura'}
            todasFacturasPendientes={(() => {
              // Al editar un pago vinculado, incluir también las facturas ya pagadas
              // por ese pago (que no aparecerían en la lista de pendientes)
              if (!editingMov?.facturas_vinculadas_ids?.length) return todasFacturasPendientes;
              const linkedIds = new Set(editingMov.facturas_vinculadas_ids);
              const yaIncluidas = new Set(todasFacturasPendientes.map(f => f.id));
              const extra = todosMovs.filter(m => linkedIds.has(m.id) && m.tipo === 'factura' && !yaIncluidas.has(m.id));
              return [...todasFacturasPendientes, ...extra].sort((a, b) => {
                if (!a.fecha && !b.fecha) return a.id - b.id;
                if (!a.fecha) return 1;
                if (!b.fecha) return -1;
                return a.fecha.localeCompare(b.fecha) || a.id - b.id;
              });
            })()}
            onSave={handleSave}
            onCancel={() => {
              setShowForm(false);
              setEditingMov(null);
            }}
          />
        </Modal>
      )}
    </div>
  );
}
