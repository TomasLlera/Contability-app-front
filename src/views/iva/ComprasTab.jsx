import { useState, useEffect, useRef } from 'react';
import { mesAR, fmtFecha } from '../../utils/fecha';
import Modal from '../../components/Modal';
import InfoTooltip from '../../components/InfoTooltip';
import RowActions from '../../components/RowActions';
import { Upload, Plus, Trash2, Search, ChevronLeft, ChevronRight, ChevronDown, CalendarDays, X, ArrowUp, Columns3 } from 'lucide-react';
import { fmtMoneda as fmt, fmtNum2 as fmtNum } from '../../utils/formato';
import { labelMes, esNC, hoy, FILAS_POR_PAGINA } from './ayudas';
import { TH, TH_MUTED } from './estilos';
import { TextoTruncado, MontoUnificado } from './celdas';
import CompraCard from './CompraCard';
import PaginacionMes from './PaginacionMes';
import LotesCard from './LotesCard';
import CompraManualForm from './CompraManualForm';

// Dato secundario de la barra de totales del mes: chico y de peso normal, para que
// el Imp. Total (grande y ámbar) siga siendo lo primero que se lee.
const TotalMes = ({ label, valor, tono = 'text-slate-600 dark:text-slate-300' }) => (
  <span className="text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
    {label} <span className={`font-medium tabular-nums ${tono}`}>{fmt(valor)}</span>
  </span>
);

export default function ComprasTab({ isViewer, onOpenWizard, compras, lotes, onDeleteCompra, onDeleteLote, onAddCompra, importSeq = 0 }) {
  const [showManual, setShowManual] = useState(false);
  const [tipoSel, setTipoSel] = useState(''); // '' = todas las boletas
  const [busqueda, setBusqueda] = useState('');
  const [mesSel, setMesSel] = useState(mesAR()); // arranca en el mes actual; '' = todos
  const [desde, setDesde] = useState(''); // YYYY-MM-DD
  const [hasta, setHasta] = useState(''); // YYYY-MM-DD
  const [detalle, setDetalle] = useState(false); // columnas 21% + otros atributos
  const tipoDe = c => (c.tipo || '').trim() || 'Sin tipo';
  const tiposDisponibles = [...new Set(compras.map(tipoDe))].sort();
  const q = busqueda.trim().toLowerCase();
  const coincide = c => {
    if (!q) return true;
    const heno = `${c.razon_social || ''} ${c.documento || ''} ${c.nro_doc || ''} ${c.imp_total ?? ''}`.toLowerCase();
    return heno.includes(q);
  };
  const visibles = compras.filter(
    c =>
      (!tipoSel || tipoDe(c) === tipoSel) &&
      coincide(c) &&
      (!mesSel || c.mes === mesSel) &&
      (!desde || (c.fecha || '') >= desde) &&
      (!hasta || (c.fecha || '') <= hasta)
  );

  // Navegación por mes (incluye meses futuros o sin comprobantes).
  const mesesConDatos = [...new Set(compras.map(c => c.mes).filter(Boolean))].sort((a, b) => b.localeCompare(a));
  const mesActual = () => mesAR();
  const shiftMes = (mes, d) => {
    const [y, m] = (mes || mesesConDatos[0] || mesActual()).split('-').map(Number);
    const dt = new Date(y, m - 1 + d, 1);
    return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
  };
  const irMes = d => setMesSel(mesSel ? shiftMes(mesSel, d) : mesesConDatos[0] || mesActual());
  const hayFiltroFecha = mesSel || desde || hasta;
  const limpiarFechas = () => {
    setMesSel('');
    setDesde('');
    setHasta('');
  };

  // Acordeón del rango de fechas: arranca contraído porque el filtro habitual es el
  // mes. El estado vive en el componente, así que se conserva mientras se navega
  // dentro de la sección y se olvida al recargar (nada va a localStorage).
  const [fechasAbierto, setFechasAbierto] = useState(false);
  // `hayRango` es solo desde/hasta: el mes tiene su propio control siempre visible,
  // y contarlo como "filtro del acordeón" dejaría el chip encendido permanentemente.
  const hayRango = Boolean(desde || hasta);
  const ddmm = f => (f ? `${f.slice(8, 10)}/${f.slice(5, 7)}` : '');
  const resumenRango = !hayRango ? '' : desde && hasta ? `${ddmm(desde)} → ${ddmm(hasta)}` : desde ? `desde ${ddmm(desde)}` : `hasta ${ddmm(hasta)}`;

  // Agrupar filas por mes. Subtotales netos: las NC restan (factura suma).
  const porMes = visibles.reduce((acc, c) => {
    (acc[c.mes] ||= []).push(c);
    return acc;
  }, {});
  const meses = Object.keys(porMes).sort((a, b) => b.localeCompare(a));
  const subtotalF = (filas, fn) => filas.reduce((s, f) => s + (esNC(f.tipo) ? -1 : 1) * (fn(f) || 0), 0);
  const subtotal = (filas, campo) => subtotalF(filas, f => f[campo]);
  // Valor unificado de cada par de columnas: si el total no vino mapeado, cae al 21%.
  const netoDe = c => c.neto_gravado || 0 || c.neto_grav_21 || 0;
  const ivaDe = c => c.total_iva || 0 || c.iva_21 || 0;
  const impAcum = subtotal(visibles, 'imp_total');
  const ivaAcum = subtotalF(visibles, ivaDe);

  // Mes plegable. Qué viene abierto depende del contexto y se recalcula solo, sin
  // efectos que sincronicen: al importar quedan todos cerrados (lo recién cargado se
  // revisa por totales, no leyendo el volcado del Excel), buscando se abren los meses
  // con coincidencias, y de arranque solo el mes en curso: los anteriores ya se vieron.
  const mesEnCurso = hoy().slice(0, 7);
  const ctx = `${importSeq}|${q}`;
  const [abiertos, setAbiertos] = useState(() => ({ ctx: '0|', set: new Set([mesEnCurso]) }));
  const mesesAbiertos = abiertos.ctx === ctx ? abiertos.set : new Set(q ? meses : importSeq > 0 ? [] : [mesEnCurso]);
  const toggleMes = mes => {
    const next = new Set(mesesAbiertos);
    next.has(mes) ? next.delete(mes) : next.add(mes);
    setAbiertos({ ctx, set: next });
  };

  // La página de cada mes se guarda junto al filtro que la produjo: si el filtro
  // cambia, el conjunto es otro y todos vuelven a la primera página.
  const filtroKey = `${ctx}|${tipoSel}|${mesSel}|${desde}|${hasta}`;
  const [paginas, setPaginas] = useState({ key: '', mapa: {} });
  const paginaDe = mes => (paginas.key === filtroKey ? paginas.mapa[mes] : 0) || 0;
  const setPagina = (mes, p) =>
    setPaginas(prev => ({
      key: filtroKey,
      mapa: { ...(prev.key === filtroKey ? prev.mapa : {}), [mes]: Math.max(0, p) },
    }));

  const topRef = useRef(null);
  const [showScrollTop, setShowScrollTop] = useState(false);
  useEffect(() => {
    const el = topRef.current;
    if (!el) return;
    const obs = new IntersectionObserver(([e]) => setShowScrollTop(!e.isIntersecting));
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  return (
    <div className="space-y-5">
      <div ref={topRef} aria-hidden />
      {showScrollTop && (
        <button
          onClick={() => topRef.current?.scrollIntoView({ behavior: 'smooth' })}
          title="Volver arriba"
          aria-label="Volver arriba"
          // En mobile sube por encima de la bottom nav (56px + safe area): en
          // `bottom-6` quedaba justo debajo de la barra y era intocable.
          className="fixed bottom-[calc(4.5rem+env(safe-area-inset-bottom))] md:bottom-6 right-4 md:right-6 z-40 p-3 rounded-full bg-blue-600 hover:bg-blue-700 text-white shadow-lg shadow-blue-600/30 transition-colors animate-fade-in"
        >
          <ArrowUp size={18} strokeWidth={2.5} />
        </button>
      )}
      {showManual && !isViewer && (
        <Modal title="Cargar comprobante manual" onClose={() => setShowManual(false)} size="2xl">
          <CompraManualForm
            onSubmit={async payload => {
              await onAddCompra(payload);
              setShowManual(false);
            }}
            onCancel={() => setShowManual(false)}
          />
        </Modal>
      )}

      {/* Grupo 1 · Período
          El mes abre la zona de carga porque es el filtro de uso diario. Va
          etiquetado para no confundirse con el resumen de arriba, que muestra
          todos los meses: sin etiqueta parecían el mismo control desincronizado. */}
      <div className="text-xs">
        <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Mes del listado</p>
        <div className="flex flex-wrap items-center gap-2">
          {/* Navegador de mes (segmented) — siempre visible: es el filtro de uso
              diario, y por eso en mobile va a ancho completo. */}
          <div className="flex sm:inline-flex w-full sm:w-auto items-center h-11 sm:h-8 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 overflow-hidden">
            <button
              onClick={() => irMes(-1)}
              title="Mes anterior"
              aria-label="Mes anterior"
              className="h-full px-3 sm:px-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-600 transition-colors"
            >
              <ChevronLeft size={14} />
            </button>
            <div className="relative flex-1 sm:flex-none h-full flex items-center justify-center border-x border-slate-300 dark:border-slate-600 px-2 min-w-18 cursor-pointer">
              {/* El mes es el dato del control, no un label: en mobile no baja de 14px. */}
              <span className="text-sm sm:text-xs font-medium sm:font-normal text-slate-700 dark:text-slate-200 tabular-nums">
                {mesSel ? `${mesSel.slice(5, 7)}/${mesSel.slice(0, 4)}` : 'Todos'}
              </span>
              <input
                type="month"
                value={mesSel}
                onChange={e => setMesSel(e.target.value)}
                title="Elegir mes"
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
              />
            </div>
            <button
              onClick={() => irMes(1)}
              title="Mes siguiente"
              aria-label="Mes siguiente"
              className="h-full px-3 sm:px-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-600 transition-colors"
            >
              <ChevronRight size={14} />
            </button>
          </div>

          {/* Disparador del acordeón. El rango de fechas se usa a veces, no siempre:
              contraído es un chip; con rango activo se pinta de acento y muestra el
              resumen, para que un filtro aplicado nunca quede escondido. */}
          <button
            type="button"
            onClick={() => setFechasAbierto(v => !v)}
            aria-expanded={fechasAbierto}
            aria-controls="filtro-rango-fechas"
            title={hayRango ? `Rango activo: ${resumenRango}` : 'Filtrar por rango de fechas'}
            className={`inline-flex items-center gap-1.5 h-11 sm:h-8 px-2.5 rounded-lg border transition-colors ${
              hayRango
                ? 'bg-blue-50 border-blue-400 text-blue-700 dark:bg-blue-500/15 dark:border-blue-500 dark:text-blue-300'
                : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-600'
            }`}
          >
            <ChevronDown size={13} className={`shrink-0 transition-transform ${fechasAbierto ? 'rotate-180' : ''}`} />
            <CalendarDays size={13} className="shrink-0" />
            {/* Con `detalle` mudado al menú ⋮ hay lugar para la etiqueta también en
                mobile: dos íconos sueltos no decían qué abría este chip. */}
            <span>Rango de fechas</span>
            {hayRango && (
              <span className="inline-flex items-center gap-1 tabular-nums">
                <span className="opacity-50">•</span>
                {resumenRango}
              </span>
            )}
          </button>

          {/* Vista compacta ↔ todas las columnas. Desktop: botón con etiqueta + ⓘ. */}
          <div className="ml-auto hidden sm:flex items-center gap-1.5">
            <button
              onClick={() => setDetalle(v => !v)}
              aria-pressed={detalle}
              title="Ver detalle completo"
              className={`inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border transition-colors ${
                detalle
                  ? 'bg-slate-700 text-white border-slate-700 dark:bg-slate-600 dark:border-slate-500'
                  : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-600'
              }`}
            >
              <Columns3 size={13} /> Ver detalle completo
            </button>
            <InfoTooltip
              width="w-64"
              text="La vista compacta muestra un solo Neto Gravado y un solo Total IVA, que es lo que coincide en casi todos los comprobantes. El detalle completo agrega Neto Grav. 21%, IVA 21% y Otros Atributos, útil cuando hay alícuotas distintas del 21%. Los importes que no coinciden quedan subrayados con el detalle en el tooltip."
            />
          </div>

          {/* Mobile: ▥ y ⓘ sueltos entre los controles de carga no decían qué
              hacían. Se van al menú ⋮, donde la acción lleva etiqueta y la ayuda
              va como hint de la misma fila. */}
          <div className="ml-auto sm:hidden -mr-1.5">
            <RowActions
              title="Vista del listado"
              acciones={[
                {
                  key: 'detalle',
                  label: detalle ? 'Volver a la vista compacta' : 'Ver detalle completo',
                  icon: <Columns3 size={16} />,
                  hint: detalle ? 'Oculta Neto Grav. 21%, IVA 21% y Otros Atributos' : 'Agrega Neto Grav. 21%, IVA 21% y Otros Atributos',
                  onClick: () => setDetalle(v => !v),
                },
              ]}
            />
          </div>
        </div>

        {/* Panel expandible. grid-rows 1fr↔0fr: la misma técnica de colapso animado
            que usan los meses, sin medir alturas a mano. */}
        <div
          id="filtro-rango-fechas"
          className={`grid transition-[grid-template-rows] duration-200 ease-out ${fechasAbierto ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`}
        >
          <div className="overflow-hidden">
            <div className="flex flex-wrap items-center gap-2 pt-2">
              <div className="inline-flex items-center h-8 gap-1.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 px-2.5">
                <CalendarDays size={13} className="text-slate-500 dark:text-slate-400 shrink-0" />
                <input
                  type="date"
                  value={desde}
                  onChange={e => setDesde(e.target.value)}
                  title="Desde"
                  tabIndex={fechasAbierto ? 0 : -1}
                  className="bg-transparent text-slate-700 dark:text-slate-200 focus:outline-none"
                />
                <span className="text-slate-300 dark:text-slate-400">→</span>
                <input
                  type="date"
                  value={hasta}
                  onChange={e => setHasta(e.target.value)}
                  title="Hasta"
                  tabIndex={fechasAbierto ? 0 : -1}
                  className="bg-transparent text-slate-700 dark:text-slate-200 focus:outline-none"
                />
              </div>
              {/* Mostrar todos los meses */}
              <button
                onClick={() => {
                  setMesSel('');
                  setDesde('');
                  setHasta('');
                }}
                title="Ver todos los meses"
                tabIndex={fechasAbierto ? 0 : -1}
                className={`inline-flex items-center h-11 sm:h-8 px-2.5 rounded-lg border transition-colors ${
                  mesSel === '' && !desde && !hasta
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-600'
                }`}
              >
                Mostrar todos
              </button>
              {hayFiltroFecha && (
                <button
                  onClick={limpiarFechas}
                  title="Quitar filtros"
                  tabIndex={fechasAbierto ? 0 : -1}
                  className="inline-flex items-center gap-1 h-11 sm:h-8 px-2 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700/60 transition-colors"
                >
                  <X size={13} /> Limpiar
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Grupo 2 · Buscar y filtrar
          Apilado y a ancho completo en mobile: buscador y select mezclados con
          los botones de acción en la misma fila no se leían como un grupo. */}
      <div>
        <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Buscar y filtrar</p>
        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2">
          <div className="relative w-full sm:w-auto">
            <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            <input
              value={busqueda}
              onChange={e => setBusqueda(e.target.value)}
              placeholder="Buscar monto, razón social o factura…"
              className="w-full sm:w-56 border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-700 dark:text-slate-200 placeholder:text-slate-400 rounded-lg pl-7 pr-9 py-1.5 min-h-11 sm:min-h-0 text-sm sm:text-xs focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
            {busqueda && (
              <button
                onClick={() => setBusqueda('')}
                title="Limpiar"
                aria-label="Limpiar búsqueda"
                className="absolute right-1 top-1/2 -translate-y-1/2 w-9 h-9 sm:w-auto sm:h-auto sm:right-2 flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                ×
              </button>
            )}
          </div>
          {tiposDisponibles.length > 0 && (
            <select
              value={tipoSel}
              onChange={e => setTipoSel(e.target.value)}
              aria-label="Tipo de boleta"
              className="w-full sm:w-auto border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-lg px-2.5 py-1.5 min-h-11 sm:min-h-0 text-sm sm:text-xs"
            >
              <option value="">Todas las boletas</option>
              {tiposDisponibles.map(t => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {/* Grupo 3 · Acciones
          Con etiqueta también en mobile: + y ⬆ sueltos no decían qué hacían. */}
      {!isViewer && (
        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowManual(v => !v)}
            title="Cargar un comprobante a mano"
            className="flex-1 sm:flex-none border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-600 dark:text-slate-300 px-2.5 py-1.5 min-h-11 sm:min-h-0 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-600 transition-colors flex items-center justify-center gap-1.5 text-sm sm:text-xs"
          >
            <Plus size={14} /> Cargar manual
          </button>
          <button
            onClick={() => onOpenWizard([])}
            title="Importar Excel y mapear columnas"
            className="flex-1 sm:flex-none border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-600 dark:text-slate-300 px-2.5 py-1.5 min-h-11 sm:min-h-0 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-600 transition-colors flex items-center justify-center gap-1.5 text-sm sm:text-xs"
          >
            <Upload size={14} /> Importar Excel
          </button>
        </div>
      )}

      {/* Acumulado de lo que quedó visible con los filtros de arriba. */}
      <p className="text-sm text-slate-500">
        Imp. Total {tipoSel ? `(${tipoSel})` : 'acumulado'}: <strong className="text-amber-600 dark:text-amber-400">{fmt(impAcum)}</strong>
        {' · '}IVA total: <strong className="text-slate-600 dark:text-slate-300">{fmt(ivaAcum)}</strong>
      </p>

      <LotesCard lotes={lotes} isViewer={isViewer} onDeleteLote={onDeleteLote} />

      {meses.length === 0 ? (
        <p className="text-sm text-slate-500 dark:text-slate-400 text-center py-8">
          {mesSel
            ? `Sin comprobantes en ${labelMes(mesSel)}.`
            : q || tipoSel || desde || hasta
              ? 'No hay comprobantes que coincidan con el filtro.'
              : 'Todavía no hay compras importadas.'}
        </p>
      ) : (
        meses.map(mes => {
          const filas = porMes[mes];
          const abierto = mesesAbiertos.has(mes);
          const totalPaginas = Math.max(1, Math.ceil(filas.length / FILAS_POR_PAGINA));
          const pagina = Math.min(paginaDe(mes), totalPaginas - 1);
          const pagFilas = filas.slice(pagina * FILAS_POR_PAGINA, (pagina + 1) * FILAS_POR_PAGINA);
          const percep = subtotal(filas, 'percepcion_iva');
          const iibb = subtotal(filas, 'ingresos_brutos');

          return (
            <div key={mes} className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden">
              {/* Barra de totales = cabecera plegable del mes. Imp. Total es el acento:
                más grande, más peso y solo, a la derecha. */}
              <button
                type="button"
                onClick={() => toggleMes(mes)}
                className="w-full flex flex-wrap items-center gap-x-4 gap-y-1 px-3 sm:px-4 py-2.5 min-h-14 sm:min-h-0 bg-slate-50 dark:bg-slate-900/40 hover:bg-slate-100 dark:hover:bg-slate-900/70 transition-colors text-left"
              >
                <span className="flex items-center gap-1.5 sm:min-w-32 mr-1">
                  <ChevronDown size={16} className={`text-slate-500 dark:text-slate-400 shrink-0 transition-transform ${abierto ? '' : '-rotate-90'}`} />
                  <span className="font-semibold text-sm text-slate-700 dark:text-slate-200">{labelMes(mes)}</span>
                  <span className="text-xs font-normal text-slate-500 dark:text-slate-400">({filas.length})</span>
                </span>
                {/* Los subtotales intermedios se ocultan en mobile: con flex-wrap los
                  siete chips convertían cada cabecera de mes en un bloque de ~140px,
                  y una lista de 12 meses en puro scroll. Quedan el mes y el Imp. Total,
                  que es el número que se busca al plegar. */}
                <span className="hidden sm:contents">
                  <TotalMes label="Neto Grav." valor={subtotalF(filas, netoDe)} />
                  {detalle && <TotalMes label="Neto Grav. 21%" valor={subtotal(filas, 'neto_grav_21')} />}
                  {detalle && <TotalMes label="IVA 21%" valor={subtotal(filas, 'iva_21')} tono="text-sky-600 dark:text-sky-400" />}
                  <TotalMes label="Total IVA" valor={subtotalF(filas, ivaDe)} tono="text-sky-600 dark:text-sky-400" />
                  {/* Percepciones/IIBB: violeta porque no suman a ningún total del mes */}
                  {percep || iibb ? (
                    <span
                      className="flex items-center gap-3 pl-3 border-l border-slate-200 dark:border-slate-700"
                      title="Percepciones sufridas en las compras. Son pago a cuenta: se acumulan aparte y no suman al Imp. Total."
                    >
                      {percep ? <TotalMes label="Percep. IVA" valor={percep} tono="text-violet-600 dark:text-violet-400" /> : null}
                      {iibb ? <TotalMes label="Ing. Brutos" valor={iibb} tono="text-violet-600 dark:text-violet-400" /> : null}
                    </span>
                  ) : null}
                </span>
                <span className="ml-auto flex items-baseline gap-1.5 whitespace-nowrap">
                  <span className="text-xs uppercase tracking-wide text-slate-500 dark:text-slate-400">Imp. Total</span>
                  <span className="text-sm font-bold text-amber-700 dark:text-amber-400 tabular-nums">{fmt(subtotal(filas, 'imp_total'))}</span>
                </span>
              </button>

              {/* grid-rows 1fr↔0fr: colapso animado sin medir alturas a mano. */}
              <div className={`grid transition-[grid-template-rows] duration-200 ease-out ${abierto ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`}>
                <div className="overflow-hidden">
                  {/* Mobile: una card por comprobante (ver CompraCard). */}
                  <div className="sm:hidden divide-y divide-slate-100 dark:divide-slate-700/60 border-t border-slate-100 dark:border-slate-700/60">
                    {pagFilas.map(c => (
                      <CompraCard key={c.id} c={c} detalle={detalle} isViewer={isViewer} onDelete={onDeleteCompra} />
                    ))}
                  </div>

                  {/* Desktop: la tabla completa. El scroll vive en la card (no en la
                    página) para que el encabezado quede fijo arriba. */}
                  <div className="hidden sm:block overflow-auto max-h-[70vh] border-t border-slate-100 dark:border-slate-700/60">
                    <table className="w-full text-xs whitespace-nowrap">
                      <thead>
                        <tr className="[&>th]:sticky [&>th]:top-0 [&>th]:z-20 [&>th]:bg-slate-100 dark:[&>th]:bg-slate-900 [&>th]:border-b [&>th]:border-slate-200 dark:[&>th]:border-slate-700">
                          <th className={`text-left px-3 py-2 ${TH_MUTED}`}>Fecha</th>
                          <th className={`text-left px-3 py-2 ${TH_MUTED}`}>Tipo</th>
                          <th className={`text-left px-3 py-2 ${TH_MUTED}`}>Documento</th>
                          <th className={`text-left px-3 py-2 ${TH_MUTED}`}>Nro Doc Emisor</th>
                          {/* z-30! gana sobre el z-20 del selector [&>th]: la Razón Social
                            fija tiene que pasar por encima de las columnas que scrollean. */}
                          <th className={`left-0 z-30! text-left px-3 py-2 border-r border-slate-200 dark:border-slate-700 ${TH_MUTED}`}>Razón Social</th>
                          {detalle && <th className={`text-right px-3 py-2 ${TH_MUTED}`}>Neto Grav. 21%</th>}
                          <th className={`text-right px-3 py-2 ${TH_MUTED}`}>Neto Gravado</th>
                          {detalle && <th className={`text-right px-3 py-2 ${TH} text-sky-600 dark:text-sky-400`}>IVA 21%</th>}
                          <th className={`text-right px-3 py-2 ${TH} text-sky-600 dark:text-sky-400`}>Total IVA</th>
                          {detalle && <th className={`text-left px-3 py-2 ${TH_MUTED}`}>Otros Atrib.</th>}
                          <th className={`text-right px-3 py-2 ${TH} text-amber-700 dark:text-amber-400`}>Imp. Total</th>
                          <th className={`text-right px-3 py-2 ${TH} text-violet-600 dark:text-violet-400`}>Percep. IVA</th>
                          <th className={`text-right px-3 py-2 ${TH} text-violet-600 dark:text-violet-400`}>Ing. Brutos</th>
                          <th className="w-8"></th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-700/60 text-slate-700 dark:text-slate-200">
                        {pagFilas.map((c, i) => {
                          // La fecha repetida se atenúa: el ojo baja por los cambios de día
                          // en vez de releer la misma fecha veinte veces.
                          const repetida = i > 0 && pagFilas[i - 1].fecha === c.fecha;
                          return (
                            <tr key={c.id} className="hover:bg-slate-50 dark:hover:bg-slate-700/30 group">
                              <td
                                className={`px-3 py-1 tabular-nums ${repetida ? 'text-slate-300 dark:text-slate-600' : 'text-slate-500 dark:text-slate-400'}`}
                              >
                                {fmtFecha(c.fecha)}
                              </td>
                              <td className="px-3 py-1">{c.tipo || '—'}</td>
                              <td className="px-3 py-1">{c.documento || '—'}</td>
                              <td className="px-3 py-1">{c.nro_doc || '—'}</td>
                              <td className="sticky left-0 z-10 px-3 py-1 max-w-36 sm:max-w-56 bg-white dark:bg-slate-800 group-hover:bg-slate-50 dark:group-hover:bg-slate-700/30 border-r border-slate-100 dark:border-slate-700/60">
                                <TextoTruncado texto={c.razon_social} />
                              </td>
                              {detalle && <td className="px-3 py-1 text-right tabular-nums">{fmtNum(c.neto_grav_21)}</td>}
                              <td className="px-3 py-1 text-right tabular-nums">
                                <MontoUnificado total={c.neto_gravado} parcial={c.neto_grav_21} labelTotal="Neto Gravado" labelParcial="Neto Grav. 21%" />
                              </td>
                              {detalle && <td className="px-3 py-1 text-right tabular-nums text-sky-600 dark:text-sky-400">{fmtNum(c.iva_21)}</td>}
                              <td className="px-3 py-1 text-right tabular-nums text-sky-700 dark:text-sky-400">
                                <MontoUnificado total={c.total_iva} parcial={c.iva_21} labelTotal="Total IVA" labelParcial="IVA 21%" />
                              </td>
                              {detalle && (
                                <td className="px-3 py-1 max-w-30">
                                  <TextoTruncado texto={c.otros_atributos} />
                                </td>
                              )}
                              <td className="px-3 py-1 text-right font-medium tabular-nums text-amber-700 dark:text-amber-400">{fmtNum(c.imp_total)}</td>
                              <td className="px-3 py-1 text-right tabular-nums text-violet-600 dark:text-violet-400">
                                {c.percepcion_iva || 0 ? fmtNum(c.percepcion_iva) : <span className="text-slate-300 dark:text-slate-600">—</span>}
                              </td>
                              <td className="px-3 py-1 text-right tabular-nums text-violet-600 dark:text-violet-400">
                                {c.ingresos_brutos || 0 ? fmtNum(c.ingresos_brutos) : <span className="text-slate-300 dark:text-slate-600">—</span>}
                              </td>
                              <td className="px-2 py-1 text-right">
                                {!isViewer && (
                                  <button
                                    onClick={() => onDeleteCompra(c.id)}
                                    title="Eliminar comprobante"
                                    aria-label="Eliminar comprobante"
                                    className="text-slate-300 hover:text-red-500 [@media(hover:hover)]:opacity-0 group-hover:opacity-100 focus:opacity-100 transition"
                                  >
                                    <Trash2 size={12} />
                                  </button>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                  <PaginacionMes total={filas.length} pagina={pagina} onPagina={p => setPagina(mes, p)} />
                </div>
              </div>
            </div>
          );
        })
      )}
    </div>
  );
}
