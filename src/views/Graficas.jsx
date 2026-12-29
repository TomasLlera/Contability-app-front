import { useState, useEffect, useMemo } from 'react';
import { hoyAR, sumarDias } from '../utils/fecha';
import { dashboardApi, subrubrosApi, cajaApi, stockApi, sumatoriasApi } from '../api';
import SumatoriasResumenView from './SumatoriasResumenView';
import CajaBancosGraficos from '../components/CajaBancosGraficos';
import useBancos from '../hooks/useBancos';
import {
  TrendingUp,
  TrendingDown,
  Minus,
  ChevronRight,
  ChevronDown,
  RotateCcw,
  BarChart3,
  ClipboardList,
  CalendarRange,
  CalendarClock,
  Wallet,
  Boxes,
  Sigma,
} from 'lucide-react';
import { EntityIcon } from '../icons';
import ComparativaCard from '../components/ComparativaCard';
import { fmtMoneda, fmtNum, fmtPct } from '../utils/formato';

const fmt = fmtMoneda;

const MESES = {
  '01': 'Ene',
  '02': 'Feb',
  '03': 'Mar',
  '04': 'Abr',
  '05': 'May',
  '06': 'Jun',
  '07': 'Jul',
  '08': 'Ago',
  '09': 'Sep',
  '10': 'Oct',
  '11': 'Nov',
  '12': 'Dic',
};

const todayStr = () => hoyAR();
const addDays = sumarDias;

const CAJA_PRESETS = { dia: [15, 30, 60], mes: [3, 6, 12], anio: [2, 3, 5] };
const CAJA_CHARTS = [
  {
    key: 'ingresosEfvo',
    label: 'Ingreso efectivo',
    color: 'bg-green-500',
    colorLight: 'bg-green-200 dark:bg-green-900/50',
    text: 'text-green-700 dark:text-green-400',
  },
  { key: 'transDelta', label: 'Ingreso trans', color: 'bg-blue-500', colorLight: 'bg-blue-200 dark:bg-blue-900/50', text: 'text-blue-600 dark:text-blue-400' },
  {
    key: 'gastosEfvo',
    label: 'Gasto efectivo',
    color: 'bg-orange-500',
    colorLight: 'bg-orange-200 dark:bg-orange-900/50',
    text: 'text-orange-600 dark:text-orange-400',
  },
  {
    key: 'gastosTrans',
    label: 'Gasto trans',
    color: 'bg-purple-500',
    colorLight: 'bg-purple-200 dark:bg-purple-900/50',
    text: 'text-purple-600 dark:text-purple-400',
  },
  { key: 'totalGastos', label: 'Gastos totales', color: 'bg-red-500', colorLight: 'bg-red-200 dark:bg-red-900/50', text: 'text-red-600 dark:text-red-400' },
  {
    key: 'gastosEspeciales',
    label: 'Especiales',
    color: 'bg-amber-500',
    colorLight: 'bg-amber-200 dark:bg-amber-900/50',
    text: 'text-amber-600 dark:text-amber-400',
  },
];

function FinancialCard({ label, value, negative, sub }) {
  return (
    <div
      className={`rounded-2xl p-5 border ${negative && value > 0 ? 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-800' : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700'}`}
    >
      <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wide mb-2">{label}</p>
      <p className={`text-2xl font-bold ${negative && value > 0 ? 'text-red-600' : 'text-slate-800 dark:text-slate-100'}`}>{fmt(value)}</p>
      {sub && <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{sub}</p>}
    </div>
  );
}

function Delta({ current, previous, positiveIsGood = false }) {
  if (!previous || previous === 0) return null;
  const pct = ((current - previous) / previous) * 100;
  const abs = fmtPct(pct, { signo: false });
  if (Math.abs(pct) < 1)
    return (
      <span className="inline-flex items-center gap-0.5 text-xs text-slate-500 dark:text-slate-400">
        <Minus size={11} /> Sin cambio
      </span>
    );
  if (pct > 0) {
    const color = positiveIsGood ? 'text-green-700 dark:text-green-400' : 'text-red-600 dark:text-red-400';
    return (
      <span className={`inline-flex items-center gap-0.5 text-xs ${color} font-medium`}>
        <TrendingUp size={11} /> +{abs} vs ant.
      </span>
    );
  }
  const color = positiveIsGood ? 'text-red-600 dark:text-red-400' : 'text-green-700 dark:text-green-400';
  return (
    <span className={`inline-flex items-center gap-0.5 text-xs ${color} font-medium`}>
      <TrendingDown size={11} /> −{abs} vs ant.
    </span>
  );
}

const METRICAS = [
  { key: 'facturado', label: 'Facturas', color: 'bg-blue-500', colorLight: 'bg-blue-200 dark:bg-blue-900/60' },
  { key: 'pagado', label: 'Pagos', color: 'bg-emerald-500', colorLight: 'bg-emerald-200 dark:bg-emerald-900/60' },
  { key: 'diferencia', label: 'Deuda', color: 'bg-red-500', colorLight: 'bg-red-200 dark:bg-red-900/60' },
];

function GraficoRanking({ comparacion, metrica, selectedId, onSelect }) {
  if (comparacion.length === 0) return null;
  const m = METRICAS.find(x => x.key === metrica);
  const vals = comparacion.map(s => Math.max(s[metrica] ?? 0, 0));
  const maxVal = Math.max(...vals, 1);
  return (
    <div className="mt-4">
      <div className="flex items-center justify-between mb-3">
        <h4 className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wide">Ranking de subrubros</h4>
        {selectedId && (
          <button onClick={() => onSelect(null)} className="flex items-center gap-1 text-xs text-blue-600 dark:text-blue-400 hover:text-blue-700">
            <RotateCcw size={11} /> Ver todos
          </button>
        )}
      </div>
      <div className="space-y-1.5">
        {comparacion.map(s => {
          const val = Math.max(s[metrica] ?? 0, 0);
          const pct = maxVal > 0 ? (val / maxVal) * 100 : 0;
          const isSelected = selectedId === s.id;
          return (
            <button
              key={s.id}
              onClick={() => onSelect(isSelected ? null : s.id)}
              className={`w-full text-left flex items-center gap-2 rounded-lg px-2 py-1.5 transition-colors ${isSelected ? 'bg-blue-50 dark:bg-blue-900/20 ring-1 ring-blue-200 dark:ring-blue-800' : 'hover:bg-slate-50 dark:hover:bg-slate-700/50'}`}
            >
              <span className="shrink-0 w-6 flex justify-center text-slate-600 dark:text-slate-300">
                <EntityIcon value={s.icon} size={18} />
              </span>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between mb-1">
                  <span className={`text-xs font-medium truncate ${isSelected ? 'text-blue-600 dark:text-blue-400' : 'text-slate-700 dark:text-slate-300'}`}>
                    {s.nombre}
                  </span>
                  <span className="text-xs text-slate-500 dark:text-slate-400 ml-2 shrink-0">{fmt(val)}</span>
                </div>
                <div className="w-full h-1.5 bg-slate-100 dark:bg-slate-700 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${isSelected ? m.color : m.colorLight}`}
                    style={{ width: `${Math.max(pct, 1)}%` }}
                  />
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function GraficoTendencia({ tendencia, metrica }) {
  const m = METRICAS.find(x => x.key === metrica);
  const vals = tendencia.map(t => Math.max(t[metrica] ?? 0, 0));
  const maxVal = Math.max(...vals, 1);
  // El detalle se abre también al tocar la barra (`activo`), porque en un teléfono no hay
  // hover; se cierra al tocar otra o la misma de nuevo.
  const [activo, setActivo] = useState(null);
  if (tendencia.length === 0)
    return <div className="h-48 flex items-center justify-center text-slate-500 dark:text-slate-400 text-sm">Sin datos para este período</div>;
  return (
    <div>
      <div className="flex items-end gap-2 h-40 mb-2">
        {tendencia.map((t, i) => {
          const val = Math.max(t[metrica] ?? 0, 0);
          const pct = maxVal > 0 ? (val / maxVal) * 100 : 0;
          const isLast = i === tendencia.length - 1;
          const prev = tendencia[i - 1];
          const [anio, mes] = t.mes.split('-');
          const abierto = activo === t.mes;
          return (
            <button
              type="button"
              key={t.mes}
              onClick={() => setActivo(a => (a === t.mes ? null : t.mes))}
              aria-label={`${MESES[mes]} ${anio}: ${fmt(val)}`}
              className="flex-1 h-full flex flex-col items-center gap-1 group relative"
            >
              <div
                className={`absolute bottom-full mb-2 left-1/2 -translate-x-1/2 bg-slate-800 text-white text-xs rounded-lg px-2 py-1.5 whitespace-nowrap transition-opacity pointer-events-none z-10 group-hover:opacity-100 ${abierto ? 'opacity-100' : 'opacity-0'}`}
              >
                <p className="font-semibold">{fmt(val)}</p>
                {prev && <Delta current={val} previous={prev[metrica] ?? 0} positiveIsGood={metrica === 'pagado'} />}
              </div>
              <div className="w-full flex-1 flex items-end">
                <div
                  className={`w-full rounded-t-lg transition-all duration-500 ${isLast ? m.color : m.colorLight} ${abierto ? 'ring-2 ring-blue-400/60' : ''}`}
                  style={{ height: `${Math.max(pct, 2)}%` }}
                />
              </div>
              <p className={`text-xs ${isLast ? 'font-bold text-slate-700 dark:text-slate-200' : 'text-slate-500 dark:text-slate-400'}`}>{MESES[mes]}</p>
              {isLast && <p className="text-xs text-slate-500 dark:text-slate-400">{anio}</p>}
            </button>
          );
        })}
      </div>
      {tendencia.length >= 2 &&
        (() => {
          const last = tendencia[tendencia.length - 1];
          const prev = tendencia[tendencia.length - 2];
          return (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-3 border-t border-slate-100 dark:border-slate-700">
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">Mes actual</p>
                <p className="text-lg font-bold text-slate-800 dark:text-slate-100 tabular-nums whitespace-nowrap">{fmt(last[metrica] ?? 0)}</p>
              </div>
              <div>
                <Delta current={last[metrica] ?? 0} previous={prev[metrica] ?? 0} positiveIsGood={metrica === 'pagado'} />
              </div>
            </div>
          );
        })()}
    </div>
  );
}

function CajaBarChart({ datos, chartCfg }) {
  // Mismo motivo que en GraficoTendencia: sin tap el gráfico no dice ningún número
  // en mobile.
  const [activo, setActivo] = useState(null);
  const vals = datos.map(d => d[chartCfg.key] || 0);
  const maxVal = Math.max(...vals, 1);
  const total = vals.reduce((s, v) => s + v, 0);

  if (datos.length === 0)
    return <div className="h-40 flex items-center justify-center text-slate-500 dark:text-slate-400 text-sm">Sin datos para este período</div>;

  const minBarW = 22;
  const needsScroll = datos.length > 14;
  // Con 30 días, 30 etiquetas de 12px bajo barras de 22px son ilegibles: se muestra
  // una de cada N para que el eje se pueda leer. El paso sale de la cantidad de
  // barras, así que un mes corto o un rango de 7 días siguen mostrándolas todas.
  const pasoLabel = datos.length > 20 ? 5 : datos.length > 14 ? 3 : 1;

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <p className={`text-2xl font-bold ${chartCfg.text}`}>{fmt(total)}</p>
        <p className="text-xs text-slate-500 dark:text-slate-400">Total del período</p>
      </div>
      <div className={needsScroll ? 'overflow-x-auto -mx-1 px-1' : ''}>
        <div className="flex items-end gap-1.5 h-40 mb-2" style={needsScroll ? { minWidth: `${datos.length * (minBarW + 6)}px` } : {}}>
          {datos.map((d, i) => {
            const val = d[chartCfg.key] || 0;
            const pct = maxVal > 0 ? (val / maxVal) * 100 : 0;
            const isLast = i === datos.length - 1;
            const prev = datos[i - 1];
            const abierto = activo === d.key;
            // Se etiqueta 1 de cada `pasoLabel`, más siempre la última (el día actual).
            const mostrarLabel = isLast || i % pasoLabel === 0;
            return (
              <button
                type="button"
                key={d.key}
                onClick={() => setActivo(a => (a === d.key ? null : d.key))}
                aria-label={`${d.label}: ${fmt(val)}`}
                className="flex-1 h-full flex flex-col items-center gap-1 group relative"
                style={needsScroll ? { minWidth: `${minBarW}px` } : {}}
              >
                <div
                  className={`absolute bottom-full mb-2 left-1/2 -translate-x-1/2 bg-slate-800 text-white text-xs rounded-lg px-2 py-1.5 whitespace-nowrap transition-opacity pointer-events-none z-10 group-hover:opacity-100 ${abierto ? 'opacity-100' : 'opacity-0'}`}
                >
                  <p className="font-semibold">{d.label}</p>
                  <p>{fmt(val)}</p>
                  {prev && val > 0 && (
                    <Delta
                      current={val}
                      previous={prev[chartCfg.key] || 0}
                      positiveIsGood={chartCfg.key.startsWith('ingreso') || chartCfg.key === 'transDelta'}
                    />
                  )}
                </div>
                <div className="w-full flex-1 flex items-end">
                  <div
                    className={`w-full rounded-t-lg transition-all duration-500 ${isLast ? chartCfg.color : chartCfg.colorLight} ${abierto ? 'ring-2 ring-blue-400/60' : ''}`}
                    style={{ height: `${Math.max(pct, val > 0 ? 2 : 0)}%` }}
                  />
                </div>
                <p className={`text-xs h-4 ${isLast ? 'font-bold text-slate-700 dark:text-slate-200' : 'text-slate-500 dark:text-slate-400'}`}>
                  {mostrarLabel ? d.label : ''}
                </p>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

const METODO_LABEL = { efectivo: 'Efectivo', transferencia: 'Transferencia' };
const fmtFecha = f => {
  const [a, m, d] = (f || '').split('-');
  return d ? `${d}/${m}/${a}` : f;
};

function DetalleEspeciales({ movs, open, onToggle }) {
  const total = movs.reduce((s, m) => s + (m.monto || 0), 0);

  return (
    <div className="mt-5 border border-amber-200 dark:border-amber-900/60 rounded-xl overflow-hidden">
      <button
        onClick={onToggle}
        className="w-full flex items-center gap-2 px-3 py-2.5 bg-amber-50 dark:bg-amber-900/20 hover:bg-amber-100 dark:hover:bg-amber-900/30 transition-colors"
      >
        {open ? (
          <ChevronDown size={14} className="text-amber-600 dark:text-amber-400" />
        ) : (
          <ChevronRight size={14} className="text-amber-600 dark:text-amber-400" />
        )}
        <span className="text-xs font-semibold uppercase tracking-wide text-amber-700 dark:text-amber-400">Detalle de especiales</span>
        <span className="ml-auto text-xs text-amber-600/70 dark:text-amber-400/70 tabular-nums">
          {movs.length} {movs.length === 1 ? 'pago' : 'pagos'} · {fmt(total)}
        </span>
      </button>

      <div className={`grid transition-all duration-300 ease-out ${open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`}>
        <div className="overflow-hidden">
          {movs.length === 0 ? (
            <p className="px-3 py-6 text-center text-sm text-slate-500 dark:text-slate-400">Sin pagos especiales en este período</p>
          ) : (
            <>
              <div className="max-h-72 overflow-y-auto">
                <table className="w-full text-xs">
                  <thead className="sticky top-0 bg-slate-50 dark:bg-slate-700/60 text-slate-500 dark:text-slate-400">
                    <tr>
                      <th className="text-left font-semibold px-3 py-2">Fecha</th>
                      <th className="text-left font-semibold px-3 py-2">Concepto</th>
                      <th className="text-left font-semibold px-3 py-2 hidden sm:table-cell">Tipo</th>
                      <th className="text-right font-semibold px-3 py-2">Monto</th>
                    </tr>
                  </thead>
                  <tbody>
                    {movs.map(m => (
                      <tr key={m.id} className="border-t border-slate-100 dark:border-slate-700/60 hover:bg-slate-50 dark:hover:bg-slate-700/30">
                        <td className="px-3 py-2 text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">{fmtFecha(m.fecha)}</td>
                        <td className="px-3 py-2 text-slate-700 dark:text-slate-200">{m.concepto || '—'}</td>
                        <td className="px-3 py-2 hidden sm:table-cell">
                          <span className="inline-block px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-700 text-slate-500 dark:text-slate-400">
                            {METODO_LABEL[m.metodo] || m.metodo || '—'}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-right font-semibold text-red-600 dark:text-red-400 tabular-nums whitespace-nowrap">−{fmt(m.monto)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="flex items-center justify-between px-3 py-2.5 bg-slate-50 dark:bg-slate-700/40 border-t border-slate-200 dark:border-slate-700">
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  Total de especiales · {movs.length} {movs.length === 1 ? 'transacción' : 'transacciones'}
                </span>
                <span className="text-sm font-bold text-amber-700 dark:text-amber-400 tabular-nums">{fmt(total)}</span>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export default function Graficas({ rubros = [], initialRubroId = null, initialMetrica = null, onNavigate }) {
  const [tabGuardada, setTab] = useState(() => sessionStorage.getItem('graficas_tab') || 'rubros');
  // La pestaña Sumatorias aparece solo si existe algún subrubro de ese tipo.
  const [haySumatorias, setHaySumatorias] = useState(false);
  useEffect(() => {
    sumatoriasApi
      .getSubrubros()
      .then(s => setHaySumatorias(s.length > 0))
      .catch(() => {});
  }, []);
  // Recordada 'sumatorias' pero ya no hay ninguna (o todavía no cargó): Rubros.
  const tab = tabGuardada === 'sumatorias' && !haySumatorias ? 'rubros' : tabGuardada;
  const [showResumen, setShowResumen] = useState(false);
  const [showRanking, setShowRanking] = useState(false);
  const [resumen, setResumen] = useState(null);
  const [comparativa, setComparativa] = useState(null);
  const [comparativaCaja, setComparativaCaja] = useState(null);
  const [selectedRubroId, setSelectedRubroId] = useState(initialRubroId);
  const [subrubros, setSubrubros] = useState([]);
  const [selectedSubrubroId, setSelectedSubrubroId] = useState(null);
  const [metrica, setMetrica] = useState(initialMetrica || 'facturado');
  // Respuestas guardadas junto con la clave de lo que se pidió: "cargando" se deriva
  // de si la clave coincide con la actual (sin setState síncrono en los efectos).
  const [respTendencia, setRespTendencia] = useState({ clave: null, datos: [] });
  const [comparacion, setComparacion] = useState([]);

  const [cajaVista, setCajaVista] = useState('dia');
  const [cajaPreset, setCajaPreset] = useState(30);
  const [cajaMetrica, setCajaMetrica] = useState('ingresosEfvo');
  const [respCaja, setRespCaja] = useState({ clave: null, datos: [] });
  const [showEspeciales, setShowEspeciales] = useState(() => sessionStorage.getItem('graficas_especiales') !== '0');
  // Multi-banco: filtro de bancos (vacío = todos). Se ofrece con 2+ bancos con historial.
  const { bancos: listaBancos, bancoDe } = useBancos();
  const [bancosFiltro, setBancosFiltro] = useState([]);
  const toggleBancoFiltro = id => setBancosFiltro(f => (f.includes(id) ? f.filter(x => x !== id) : [...f, id]));

  const [stockVista, setStockVista] = useState('mes');
  const [stockAnio, setStockAnio] = useState(new Date().getFullYear());
  const [respStock, setRespStock] = useState({ clave: null, datos: null });

  useEffect(() => {
    dashboardApi.getResumen().then(setResumen);
  }, []);
  useEffect(() => {
    dashboardApi
      .getComparativa()
      .then(setComparativa)
      .catch(() => {});
  }, []);
  useEffect(() => {
    dashboardApi
      .getComparativaCaja()
      .then(setComparativaCaja)
      .catch(() => {});
  }, []);

  // Ajustes de estado durante el render (patrón recomendado por React en vez de
  // efectos que solo copian props a estado):
  //   • sin rubro elegido → el primero apenas llegan los rubros;
  if (!selectedRubroId && rubros.length > 0) setSelectedRubroId(rubros[0].id);
  //   • abrir Gráficas apuntando a un rubro o a una métrica (desde el dashboard);
  const [initialRubroPrevio, setInitialRubroPrevio] = useState(initialRubroId);
  if (initialRubroPrevio !== initialRubroId) {
    setInitialRubroPrevio(initialRubroId);
    if (initialRubroId) {
      setSelectedRubroId(initialRubroId);
      setTab('rubros');
    }
  }
  const [initialMetricaPrevia, setInitialMetricaPrevia] = useState(initialMetrica);
  if (initialMetricaPrevia !== initialMetrica) {
    setInitialMetricaPrevia(initialMetrica);
    if (initialMetrica) setMetrica(initialMetrica);
  }
  //   • otro rubro → se limpia el subrubro elegido y la comparación del anterior.
  const [rubroPrevio, setRubroPrevio] = useState(selectedRubroId);
  if (rubroPrevio !== selectedRubroId) {
    setRubroPrevio(selectedRubroId);
    setSelectedSubrubroId(null);
    setComparacion([]);
  }

  useEffect(() => {
    if (!selectedRubroId) return;
    subrubrosApi.getByRubro(selectedRubroId).then(setSubrubros);
    // Las sumatorias no tienen facturado/pagado/saldo: no entran al ranking.
    dashboardApi
      .getComparacion(selectedRubroId)
      .then(d => setComparacion((d.comparacion ?? []).filter(s => s.tipo_subrubro !== 'sumatoria')))
      .catch(() => {});
  }, [selectedRubroId]);

  const claveTendencia = selectedRubroId ? `${selectedRubroId}|${selectedSubrubroId ?? ''}` : null;
  const tendencia = respTendencia.datos;
  const loadingTendencia = !!claveTendencia && respTendencia.clave !== claveTendencia;
  useEffect(() => {
    if (!claveTendencia) return;
    const req = selectedSubrubroId ? dashboardApi.getTendenciaSubrubro(selectedSubrubroId, 6) : dashboardApi.getTendencia(selectedRubroId, 6);
    req
      .then(d => setRespTendencia({ clave: claveTendencia, datos: d.tendencia ?? [] }))
      .catch(() => setRespTendencia(r => ({ clave: claveTendencia, datos: r.datos })));
  }, [claveTendencia]); // eslint-disable-line react-hooks/exhaustive-deps

  // Rango del historial de caja según la vista y el preset elegidos.
  const rangoCaja = (() => {
    const hasta = todayStr();
    if (cajaVista === 'dia') {
      return { desde: cajaPreset === 'mes' ? hasta.slice(0, 7) + '-01' : addDays(hasta, -(Number(cajaPreset) - 1)), hasta };
    }
    const d = new Date(hasta + 'T00:00:00');
    if (cajaVista === 'mes') d.setMonth(d.getMonth() - cajaPreset);
    else d.setFullYear(d.getFullYear() - cajaPreset);
    return { desde: d.toISOString().split('T')[0], hasta };
  })();
  const claveCaja = tab === 'caja' ? `${rangoCaja.desde}|${rangoCaja.hasta}` : null;
  const cajaMovs = respCaja.datos;
  const cajaLoading = !!claveCaja && respCaja.clave !== claveCaja;
  useEffect(() => {
    if (!claveCaja) return;
    cajaApi
      .getRango(rangoCaja.desde, rangoCaja.hasta)
      .then(data => setRespCaja({ clave: claveCaja, datos: data }))
      .catch(() => setRespCaja(r => ({ clave: claveCaja, datos: r.datos })));
  }, [claveCaja]); // eslint-disable-line react-hooks/exhaustive-deps

  const claveStock = tab === 'stock' ? `${stockVista}|${stockVista === 'dia' ? '' : stockAnio}` : null;
  const stockData = respStock.datos;
  const stockLoading = !!claveStock && respStock.clave !== claveStock;
  useEffect(() => {
    if (!claveStock) return;
    stockApi
      .getGraficas(stockVista, stockVista === 'dia' ? undefined : stockAnio)
      .then(datos => setRespStock({ clave: claveStock, datos }))
      .catch(() => setRespStock(r => ({ clave: claveStock, datos: r.datos })));
  }, [claveStock]); // eslint-disable-line react-hooks/exhaustive-deps

  // Series de caja agregadas en Mongo (GET /caja/graficas), por período y banco. El filtro de
  // bancos afecta solo lo que es transferencia.
  const claveGraf = tab === 'caja' ? `${rangoCaja.desde}|${rangoCaja.hasta}|${cajaVista}|${bancosFiltro.join(',')}` : null;
  const [respGraf, setRespGraf] = useState({ clave: null, periodos: [] });
  const grafLoading = !!claveGraf && respGraf.clave !== claveGraf;
  useEffect(() => {
    if (!claveGraf) return;
    cajaApi
      .getGraficas({ desde: rangoCaja.desde, hasta: rangoCaja.hasta, vista: cajaVista, bancos: bancosFiltro })
      .then(d => setRespGraf({ clave: claveGraf, periodos: d.periodos || [] }))
      .catch(() => setRespGraf(r => ({ clave: claveGraf, periodos: r.periodos })));
  }, [claveGraf]); // eslint-disable-line react-hooks/exhaustive-deps

  const cajaAggregated = useMemo(() => {
    const getLabel = key => {
      if (cajaVista === 'dia') return key.split('-')[2];
      if (cajaVista === 'mes') {
        const [a, m] = key.split('-');
        return `${MESES[m]}'${a.slice(2)}`;
      }
      return key;
    };
    return respGraf.periodos.map(p => ({ ...p, label: getLabel(p.key) }));
  }, [respGraf, cajaVista]);

  const activeCajaCfg = CAJA_CHARTS.find(c => c.key === cajaMetrica) || CAJA_CHARTS[0];

  const movsEspeciales = useMemo(() => cajaMovs.filter(m => m.tipo === 'gasto' && m.es_especial).sort((a, b) => a.fecha.localeCompare(b.fecha)), [cajaMovs]);

  const toggleEspeciales = () =>
    setShowEspeciales(v => {
      sessionStorage.setItem('graficas_especiales', v ? '0' : '1');
      return !v;
    });

  return (
    <div className="max-w-5xl mx-auto space-y-5">
      <div className="flex bg-slate-100 dark:bg-slate-800 rounded-xl p-1 gap-1">
        {[
          ['rubros', 'Rubros', BarChart3],
          ['caja', 'Caja', Wallet],
          ['stock', 'Stock', Boxes],
          // Solo si existe algún subrubro Sumatoria.
          ...(haySumatorias ? [['sumatorias', 'Sumatorias', Sigma]] : []),
        ].map(([key, label, icono]) => {
          // Variable con mayúscula para usarla como componente: así ESLint no la
          // marca como "sin usar" (no cuenta el uso en JSX).
          const Icon = icono;
          return (
            <button
              key={key}
              onClick={() => {
                setTab(key);
                sessionStorage.setItem('graficas_tab', key);
              }}
              className={`flex-1 min-w-0 py-2 min-h-11 sm:min-h-0 rounded-lg text-xs sm:text-sm font-medium transition-colors flex items-center justify-center gap-1 sm:gap-1.5 ${
                tab === key
                  ? 'bg-white dark:bg-slate-700 text-slate-800 dark:text-slate-100 shadow-sm'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-300'
              }`}
            >
              <Icon size={15} />
              {label}
            </button>
          );
        })}
      </div>

      {/* Tab: Sumatorias — resumen de todos los subrubros sumatoria por concepto. */}
      {tab === 'sumatorias' && haySumatorias && <SumatoriasResumenView rubros={rubros} onNavigate={onNavigate} />}

      {tab === 'rubros' && (
        <>
          {comparativa &&
            (() => {
              const { meta, quincena, mes } = comparativa;
              const fmtMes = ym => {
                const [a, mm] = ym.split('-');
                return new Date(Number(a), Number(mm) - 1, 1).toLocaleDateString('es-AR', { month: 'long', year: 'numeric' });
              };
              const proy = mes.proyeccion;
              const antFull = mes.anterior;
              const pctProy = antFull.facturado ? ((proy.facturado - antFull.facturado) / antFull.facturado) * 100 : null;
              const footerCierre = (
                <div className="rounded-lg bg-slate-50 dark:bg-slate-700/40 px-3 py-2 text-xs">
                  <p className="font-semibold text-slate-500 dark:text-slate-400 mb-1">Proyección de cierre</p>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500 dark:text-slate-400">Facturado proyectado del mes</span>
                    <span className="font-bold text-slate-700 dark:text-slate-200 tabular-nums">{fmt(proy.facturado)}</span>
                  </div>
                  {pctProy !== null && (
                    <p className={`mt-1 font-medium ${pctProy >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-500 dark:text-red-400'}`}>
                      {pctProy >= 0 ? '↑ Vas a cerrar mejor' : '↓ Vas a cerrar peor'} que {fmtMes(meta.mesAnterior)} ({fmtPct(pctProy)})
                    </p>
                  )}
                </div>
              );
              return (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <ComparativaCard
                    titulo="Primera quincena"
                    subtitulo={`Días 1–15 · ${fmtMes(meta.mesActual)} vs ${fmtMes(meta.mesAnterior)}`}
                    icon={
                      <span className="w-8 h-8 rounded-xl bg-blue-50 dark:bg-blue-900/30 flex items-center justify-center text-blue-600 dark:text-blue-400 shrink-0">
                        <CalendarRange size={16} />
                      </span>
                    }
                    actual={quincena.actual}
                    anterior={quincena.anterior}
                  />
                  <ComparativaCard
                    titulo="Cierre de mes"
                    subtitulo={`${fmtMes(meta.mesActual)} a la fecha vs ${fmtMes(meta.mesAnterior)} completo`}
                    icon={
                      <span className="w-8 h-8 rounded-xl bg-amber-50 dark:bg-amber-900/30 flex items-center justify-center text-amber-600 dark:text-amber-400 shrink-0">
                        <CalendarClock size={16} />
                      </span>
                    }
                    actual={mes.actual}
                    anterior={mes.anterior}
                    footer={footerCierre}
                  />
                </div>
              );
            })()}

          <div>
            <button
              onClick={() => setShowResumen(v => !v)}
              className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 transition-colors mb-2"
            >
              {showResumen ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
              {showResumen ? 'Ocultar resumen del mes' : 'Ver resumen del mes'}
            </button>
            {showResumen && resumen && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-2">
                <FinancialCard label="Facturado este mes" value={resumen.facturadoMes} sub="Total de facturas ingresadas" />
                <FinancialCard label="Pagado este mes" value={resumen.pagadoMes} sub="Total de pagos registrados" />
                <FinancialCard label="Deuda total acumulada" value={resumen.deudaTotal} negative sub="Diferencia histórica facturado − pagado" />
              </div>
            )}
          </div>

          {rubros.length > 0 ? (
            <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl p-5">
              <div className="flex flex-wrap items-center gap-2 mb-4">
                <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-200 mr-auto">Tendencia mensual</h3>
                <div className="flex bg-slate-100 dark:bg-slate-700 rounded-lg p-0.5">
                  {METRICAS.map(m => (
                    <button
                      key={m.key}
                      onClick={() => setMetrica(m.key)}
                      className={`px-2.5 py-1 pointer-coarse:min-h-11 pointer-coarse:px-3.5 rounded-md text-xs font-medium transition-colors ${metrica === m.key ? 'bg-white dark:bg-slate-600 text-slate-800 dark:text-slate-100 shadow-sm' : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'}`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 mb-5">
                <select
                  value={selectedRubroId ?? ''}
                  onChange={e => setSelectedRubroId(Number(e.target.value))}
                  className="min-w-0 flex-1 text-xs border border-slate-200 dark:border-slate-600 rounded-lg px-2.5 py-1.5 bg-white dark:bg-slate-700 text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-400"
                >
                  {rubros.map(r => (
                    <option key={r.id} value={r.id}>
                      {r.nombre}
                    </option>
                  ))}
                </select>
                {subrubros.length > 0 && (
                  <>
                    <ChevronRight size={14} className="text-slate-300 dark:text-slate-600 shrink-0" />
                    <select
                      value={selectedSubrubroId ?? ''}
                      onChange={e => setSelectedSubrubroId(e.target.value ? Number(e.target.value) : null)}
                      className="min-w-0 flex-1 text-xs border border-slate-200 dark:border-slate-600 rounded-lg px-2.5 py-1.5 bg-white dark:bg-slate-700 text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-400"
                    >
                      <option value="">Todos los subrubros</option>
                      {subrubros
                        .filter(s => s.tipo_subrubro !== 'sumatoria')
                        .map(s => (
                          <option key={s.id} value={s.id}>
                            {s.nombre}
                          </option>
                        ))}
                    </select>
                  </>
                )}
                <span className="hidden sm:block text-xs text-slate-500 dark:text-slate-400 shrink-0">últimos 6 meses</span>
              </div>
              {loadingTendencia ? (
                <div className="h-48 flex items-center justify-center text-slate-500 dark:text-slate-400 text-sm">Cargando...</div>
              ) : (
                <GraficoTendencia tendencia={tendencia} metrica={metrica} />
              )}
              {comparacion.length > 0 && (
                <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-700">
                  <button
                    onClick={() => setShowRanking(v => !v)}
                    className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 transition-colors"
                  >
                    {showRanking ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                    {showRanking ? 'Ocultar ranking de subrubros' : 'Ver ranking de subrubros'}
                  </button>
                  {showRanking && (
                    <GraficoRanking comparacion={comparacion} metrica={metrica} selectedId={selectedSubrubroId} onSelect={setSelectedSubrubroId} />
                  )}
                </div>
              )}
            </div>
          ) : (
            <div className="bg-white dark:bg-slate-800 border border-dashed border-slate-300 dark:border-slate-600 rounded-2xl p-12 text-center">
              <BarChart3 size={48} className="mx-auto mb-4 text-slate-300 dark:text-slate-600" />
              <p className="font-semibold text-slate-600 dark:text-slate-300">Sin rubros para graficar</p>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">Creá rubros y cargá movimientos para ver las tendencias</p>
            </div>
          )}
        </>
      )}

      {tab === 'caja' && (
        <div className="space-y-5">
          {comparativaCaja &&
            (() => {
              const CAJA_METRICAS = [
                { key: 'ingresos', label: 'Ingresos', good: true, bar: 'bg-emerald-500' },
                { key: 'egresos', label: 'Egresos', good: false, bar: 'bg-red-500' },
                { key: 'neto', label: 'Saldo neto', good: true, bar: 'bg-blue-500' },
              ];
              const { meta, quincena, mes } = comparativaCaja;
              const fmtMes = ym => {
                const [a, mm] = ym.split('-');
                return new Date(Number(a), Number(mm) - 1, 1).toLocaleDateString('es-AR', { month: 'long', year: 'numeric' });
              };
              const proy = mes.proyeccion;
              const antFull = mes.anterior;
              const pctProy = antFull.neto ? ((proy.neto - antFull.neto) / Math.abs(antFull.neto)) * 100 : null;
              const footerCierre = (
                <div className="rounded-lg bg-slate-50 dark:bg-slate-700/40 px-3 py-2 text-xs">
                  <p className="font-semibold text-slate-500 dark:text-slate-400 mb-1">Proyección de cierre</p>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500 dark:text-slate-400">Saldo neto proyectado del mes</span>
                    <span className="font-bold text-slate-700 dark:text-slate-200 tabular-nums">{fmt(proy.neto)}</span>
                  </div>
                  {pctProy !== null && (
                    <p className={`mt-1 font-medium ${pctProy >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-500 dark:text-red-400'}`}>
                      {pctProy >= 0 ? '↑ Vas a cerrar mejor' : '↓ Vas a cerrar peor'} que {fmtMes(meta.mesAnterior)} ({fmtPct(pctProy)})
                    </p>
                  )}
                </div>
              );
              return (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <ComparativaCard
                    titulo="Primera quincena"
                    subtitulo={`Días 1–15 · ${fmtMes(meta.mesActual)} vs ${fmtMes(meta.mesAnterior)}`}
                    icon={
                      <span className="w-8 h-8 rounded-xl bg-blue-50 dark:bg-blue-900/30 flex items-center justify-center text-blue-600 dark:text-blue-400 shrink-0">
                        <CalendarRange size={16} />
                      </span>
                    }
                    actual={quincena.actual}
                    anterior={quincena.anterior}
                    metricas={CAJA_METRICAS}
                  />
                  <ComparativaCard
                    titulo="Cierre de mes"
                    subtitulo={`${fmtMes(meta.mesActual)} a la fecha vs ${fmtMes(meta.mesAnterior)} completo`}
                    icon={
                      <span className="w-8 h-8 rounded-xl bg-amber-50 dark:bg-amber-900/30 flex items-center justify-center text-amber-600 dark:text-amber-400 shrink-0">
                        <CalendarClock size={16} />
                      </span>
                    }
                    actual={mes.actual}
                    anterior={mes.anterior}
                    footer={footerCierre}
                    metricas={CAJA_METRICAS}
                  />
                </div>
              );
            })()}

          <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl p-5">
            <div className="flex flex-wrap items-center gap-2 mb-4">
              <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-2 mr-auto">
                <ClipboardList size={14} className="text-blue-600 dark:text-blue-400" /> Historial de caja
              </h3>
              <div className="flex bg-slate-100 dark:bg-slate-700 rounded-lg p-0.5">
                {[
                  ['dia', 'Día'],
                  ['mes', 'Mes'],
                  ['anio', 'Año'],
                ].map(([v, l]) => (
                  <button
                    key={v}
                    onClick={() => {
                      setCajaVista(v);
                      setCajaPreset(CAJA_PRESETS[v][1]);
                    }}
                    className={`px-2.5 py-1 pointer-coarse:min-h-11 pointer-coarse:px-3.5 rounded-md text-xs font-medium transition-colors ${cajaVista === v ? 'bg-white dark:bg-slate-600 text-slate-800 dark:text-slate-100 shadow-sm' : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'}`}
                  >
                    {l}
                  </button>
                ))}
              </div>
              <div className="flex bg-slate-100 dark:bg-slate-700 rounded-lg p-0.5">
                {CAJA_PRESETS[cajaVista].map(n => (
                  <button
                    key={n}
                    onClick={() => setCajaPreset(n)}
                    className={`px-2.5 py-1 pointer-coarse:min-h-11 pointer-coarse:px-3.5 rounded-md text-xs font-medium transition-colors ${cajaPreset === n ? 'bg-white dark:bg-slate-600 text-slate-800 dark:text-slate-100 shadow-sm' : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'}`}
                  >
                    {n}
                    {cajaVista === 'dia' ? 'd' : cajaVista === 'mes' ? 'm' : 'a'}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5 mb-5">
              {CAJA_CHARTS.map(c => (
                <button
                  key={c.key}
                  onClick={() => setCajaMetrica(c.key)}
                  className={`px-2 py-2 rounded-lg text-xs font-medium transition-colors text-center leading-tight ${
                    cajaMetrica === c.key
                      ? `${c.color} text-white shadow-sm`
                      : 'bg-slate-100 dark:bg-slate-700 text-slate-500 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-600'
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>

            {/* Filtro de bancos: solo con 2+ bancos (incluidos los desactivados con historial). */}
            {listaBancos.length > 1 && (
              <div className="flex flex-wrap items-center gap-1 mb-4" role="group" aria-label="Bancos">
                <span className="text-xs text-slate-500 dark:text-slate-400 mr-1">Transferencias de:</span>
                <button
                  type="button"
                  aria-pressed={bancosFiltro.length === 0}
                  onClick={() => setBancosFiltro([])}
                  className={`min-h-11 sm:min-h-0 px-2.5 py-1 rounded-full text-xs font-medium border transition-colors ${bancosFiltro.length === 0 ? 'bg-blue-600 border-blue-600 text-white' : 'border-slate-300 dark:border-slate-600 text-slate-600 dark:text-slate-300'}`}
                >
                  Todos los bancos
                </button>
                {listaBancos.map(b => {
                  const activo = bancosFiltro.includes(b.id);
                  return (
                    <button
                      key={b.id}
                      type="button"
                      aria-pressed={activo}
                      onClick={() => toggleBancoFiltro(b.id)}
                      className={`min-h-11 sm:min-h-0 px-2.5 py-1 rounded-full text-xs font-medium border transition-colors inline-flex items-center gap-1 ${activo ? 'bg-blue-600 border-blue-600 text-white' : 'border-slate-300 dark:border-slate-600 text-slate-600 dark:text-slate-300'} ${b.activo ? '' : 'opacity-70'}`}
                    >
                      <span aria-hidden className="w-2 h-2 rounded-full" style={{ background: b.color }} /> {b.alias || b.nombre}
                    </button>
                  );
                })}
              </div>
            )}

            {cajaLoading || grafLoading ? (
              <div className="h-48 flex items-center justify-center text-slate-500 dark:text-slate-400 text-sm">Cargando...</div>
            ) : cajaAggregated.length === 0 ? (
              <div className="h-48 flex items-center justify-center text-slate-500 dark:text-slate-400 text-sm">Sin datos de caja para este período</div>
            ) : (
              <CajaBarChart datos={cajaAggregated} chartCfg={activeCajaCfg} />
            )}

            {!cajaLoading && cajaMetrica === 'gastosEspeciales' && (
              <DetalleEspeciales movs={movsEspeciales} open={showEspeciales} onToggle={toggleEspeciales} />
            )}
          </div>

          {/* Por banco: solo con 2+ bancos. */}
          {listaBancos.length > 1 && !grafLoading && cajaAggregated.length > 0 && <CajaBancosGraficos periodos={cajaAggregated} bancoDe={bancoDe} />}
        </div>
      )}

      {tab === 'stock' && (
        <div className="space-y-5">
          <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl p-5">
            <div className="flex flex-wrap items-center gap-2 mb-5">
              <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-200 mr-auto">Ventas y ganancia de stock</h3>
              <div className="flex bg-slate-100 dark:bg-slate-700 rounded-lg p-0.5">
                {[
                  ['dia', 'Días'],
                  ['mes', 'Meses'],
                  ['anio', 'Años'],
                ].map(([v, l]) => (
                  <button
                    key={v}
                    onClick={() => setStockVista(v)}
                    className={`px-2.5 py-1 pointer-coarse:min-h-11 pointer-coarse:px-3.5 rounded-md text-xs font-medium transition-colors ${stockVista === v ? 'bg-white dark:bg-slate-600 text-slate-800 dark:text-slate-100 shadow-sm' : 'text-slate-500 dark:text-slate-400'}`}
                  >
                    {l}
                  </button>
                ))}
              </div>
              {stockVista !== 'dia' && (
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => setStockAnio(a => a - 1)}
                    className="w-6 h-6 rounded flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs"
                  >
                    ‹
                  </button>
                  <span className="text-sm font-medium text-slate-700 dark:text-slate-200 w-10 text-center">{stockAnio}</span>
                  <button
                    onClick={() => setStockAnio(a => a + 1)}
                    className="w-6 h-6 rounded flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs"
                  >
                    ›
                  </button>
                </div>
              )}
            </div>

            {stockLoading ? (
              <div className="h-48 flex items-center justify-center text-slate-500 dark:text-slate-400 text-sm">Cargando...</div>
            ) : !stockData || stockData.datos.every(d => d.ganancia === 0 && d.ingresos === 0) ? (
              <div className="h-48 flex flex-col items-center justify-center text-slate-500 dark:text-slate-400 gap-2">
                <span className="text-3xl">📦</span>
                <p className="text-sm">Sin ventas registradas en este período</p>
                <p className="text-xs text-slate-300 dark:text-slate-600">Los datos aparecen al registrar salidas de stock con precio de venta cargado</p>
              </div>
            ) : (
              (() => {
                const datos = stockData.datos;
                const maxGanancia = Math.max(...datos.map(d => d.ganancia), 1);
                const maxIngresos = Math.max(...datos.map(d => d.ingresos), 1);
                return (
                  <div className="space-y-6">
                    <div className="grid grid-cols-3 gap-3">
                      {[
                        { label: 'Ganancia total', value: fmt(stockData.totales.ganancia), color: 'text-emerald-600 dark:text-emerald-400' },
                        { label: 'Ingresos totales', value: fmt(stockData.totales.ingresos), color: 'text-blue-600 dark:text-blue-400' },
                        { label: 'Unidades vendidas', value: fmtNum(stockData.totales.unidades), color: 'text-slate-700 dark:text-slate-200' },
                      ].map(k => (
                        <div key={k.label} className="bg-slate-50 dark:bg-slate-700/40 rounded-xl p-3 text-center">
                          <p className="text-xs text-slate-500 dark:text-slate-400 mb-1">{k.label}</p>
                          <p className={`text-lg font-bold ${k.color}`}>{k.value}</p>
                        </div>
                      ))}
                    </div>
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                      <div>
                        <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wide mb-3">Ganancia por período</p>
                        <div className="flex items-end gap-1" style={{ height: '140px' }}>
                          {datos.map(d => {
                            const pct = (d.ganancia / maxGanancia) * 100;
                            return (
                              <div
                                key={d.periodo}
                                className="flex-1 flex flex-col items-center gap-1 group"
                                style={{ height: '140px', justifyContent: 'flex-end' }}
                              >
                                <div
                                  className="w-full bg-emerald-500 dark:bg-emerald-600 rounded-t transition-all group-hover:bg-emerald-400"
                                  style={{ height: `${Math.max(pct, d.ganancia > 0 ? 3 : 0)}%` }}
                                  title={`${d.label}: ${fmt(d.ganancia)}`}
                                />
                                <span className="text-xs text-slate-500 dark:text-slate-400 truncate w-full text-center leading-none pb-0.5">{d.label}</span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                      <div>
                        <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wide mb-3">Ingresos por período</p>
                        <div className="flex items-end gap-1" style={{ height: '120px' }}>
                          {datos.map(d => {
                            const pct = (d.ingresos / maxIngresos) * 100;
                            return (
                              <div
                                key={d.periodo}
                                className="flex-1 flex flex-col items-center gap-1 group"
                                style={{ height: '120px', justifyContent: 'flex-end' }}
                              >
                                <div
                                  className="w-full bg-blue-400 dark:bg-blue-600 rounded-t transition-all group-hover:bg-blue-300"
                                  style={{ height: `${Math.max(pct, d.ingresos > 0 ? 3 : 0)}%` }}
                                  title={`${d.label}: ${fmt(d.ingresos)}`}
                                />
                                <span className="text-xs text-slate-500 dark:text-slate-400 truncate w-full text-center leading-none pb-0.5">{d.label}</span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })()
            )}
          </div>
        </div>
      )}
    </div>
  );
}
