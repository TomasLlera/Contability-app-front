import { useState } from 'react';
import { ivaApi, getErrorMsg } from '../../api';
import InfoTooltip from '../../components/InfoTooltip';
import RowActions from '../../components/RowActions';
import FiltroSheet from '../../components/FiltroSheet';
import TableScroll from '../../components/TableScroll';
import { FileSpreadsheet, FileText, ChevronDown, Pencil, ListFilter } from 'lucide-react';
import toast from 'react-hot-toast';
import { fmtMoneda as fmt } from '../../utils/formato';
import { round2, labelMes, hoy, tituloAjuste } from './ayudas';
import { TH, TH_MUTED } from './estilos';
import { Resultado } from './Resultado';
import AjusteSaldoModal from './AjusteSaldoModal';
import MesCard from './MesCard';

export default function CrucePanel({ resumen, isViewer, onSaveAjuste, onRestaurarAjuste }) {
  const { meses = [], tipos = [] } = resumen;
  const sinDatos = meses.length === 0;
  const [tiposSel, setTiposSel] = useState([]); // [] = todos
  const [ajustando, setAjustando] = useState(null); // mes en edición | null
  const [sheetTipos, setSheetTipos] = useState(false); // hoja de filtro (mobile)

  const incluido = tipo => tiposSel.length === 0 || tiposSel.includes(tipo);
  const toggleTipo = tipo => setTiposSel(prev => (prev.includes(tipo) ? prev.filter(t => t !== tipo) : [...prev, tipo]));
  const filtrando = tiposSel.length > 0;

  // Recalcula compras neteadas (facturas suman, NC restan) según el filtro de tipos.
  const netoMes = m => {
    const pt = m.compras?.por_tipo || {};
    let imp = 0,
      iva = 0;
    for (const k of Object.keys(pt)) {
      if (!incluido(k)) continue;
      const r = pt[k],
        s = r.es_nc ? -1 : 1;
      imp += s * r.imp_total;
      iva += s * r.total_iva;
    }
    return { imp, iva };
  };

  const vista = meses.map(m => {
    const { imp, iva } = netoMes(m);
    // Percepciones y créditos fiscales no dependen del filtro por tipo de comprobante:
    // son acumulados del mes que el backend ya neteó por NC. Ausencia = 0, nunca null.
    const percepcion_iva = m.compras?.percepcion_iva || 0;
    const ingresos_brutos = m.compras?.ingresos_brutos || 0;
    const creditos_fiscales = m.creditos_fiscales || 0;
    const ventas = m.ventas || 0;
    // (Ventas − IVA compras) − Percep. IVA − Créditos fiscales. Se recalcula en el
    // front porque el filtro por tipo cambia el IVA de compras.
    // Ingresos Brutos NO entra: es un impuesto provincial, se muestra pero no opera.
    const calculada = round2(ventas - iva - percepcion_iva - creditos_fiscales);
    // El ajuste manual vale para el mes completo: con un filtro de tipos activo la
    // tabla muestra un subconjunto, así que ahí se ve el recalculado y no el ajuste.
    const ajustado = !filtrando && m.diferencia_ajustada !== null && m.diferencia_ajustada !== undefined;
    return {
      mes: m.mes,
      ventas,
      imp,
      iva,
      percepcion_iva,
      ingresos_brutos,
      creditos_fiscales,
      calculada,
      ajustado,
      diferencia: ajustado ? m.diferencia_ajustada : calculada,
      // Base contra la que se hizo el ajuste (lo que el modal muestra como "original").
      ajuste_base: m.ajuste_base ?? null,
      ajustada_por: m.ajustada_por || '',
      ajustada_at: m.ajustada_at || null,
    };
  });
  const mesActual = hoy().slice(0, 7);
  // Con un filtro de tipos activo el saldo mostrado es parcial: ajustarlo a mano ahí
  // guardaría un número que no corresponde al mes completo.
  const puedeAjustar = !isViewer && !filtrando;
  const hayAjustes = meses.some(m => m.diferencia_ajustada !== null && m.diferencia_ajustada !== undefined);

  // Comprobantes por tipo, para que cada chip diga cuántos hay detrás. Un chip en 0
  // no está "deshabilitado": simplemente no tiene comprobantes de ese tipo cargados.
  const itemsPorTipo = {};
  for (const m of meses) {
    for (const [k, r] of Object.entries(m.compras?.por_tipo || {})) {
      itemsPorTipo[k] = (itemsPorTipo[k] || 0) + (r.items || 0);
    }
  }

  const exportExcel = async () => {
    try {
      await ivaApi.exportResumenExcel();
    } catch (err) {
      toast.error(getErrorMsg(err));
    }
  };
  const exportPdf = async () => {
    try {
      await ivaApi.exportResumenPdf();
    } catch (err) {
      toast.error(getErrorMsg(err));
    }
  };

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-slate-700 dark:text-slate-200">Diferencia mensual IVA</h2>
          {/* Este bloque muestra SIEMPRE todos los meses cargados: decirlo evita
              leerlo como desincronizado con el selector de mes de más abajo, que
              filtra el listado de comprobantes y no este resumen. */}
          <p className="text-xs text-slate-500 dark:text-slate-400">Todos los meses cargados</p>
        </div>

        {/* Desktop: los dos exports a la vista. */}
        <div className="hidden sm:flex items-center gap-2">
          <button
            onClick={exportExcel}
            disabled={sinDatos}
            className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700/40 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <FileSpreadsheet size={14} /> Exportar Excel
          </button>
          <button
            onClick={exportPdf}
            disabled={sinDatos}
            className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700/40 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <FileText size={14} /> Exportar PDF
          </button>
        </div>

        {/* Mobile: al menú ⋮ del header. Exportar es una acción ocasional y esa
            fila entera es espacio vertical que en 375px hace falta para los datos. */}
        <div className="sm:hidden -mr-1.5">
          <RowActions
            title="Diferencia mensual IVA"
            acciones={[
              { key: 'excel', label: 'Exportar Excel', icon: <FileSpreadsheet size={16} />, disabled: sinDatos, onClick: exportExcel },
              { key: 'pdf', label: 'Exportar PDF', icon: <FileText size={16} />, disabled: sinDatos, onClick: exportPdf },
            ]}
          />
        </div>
      </div>

      {/* Filtro por tipo de comprobante. Cada opción lleva su contador: un 0 dice
          "no hay comprobantes de este tipo", que es distinto de estar deshabilitado. */}
      {tipos.length > 0 && (
        <>
          {/* Desktop: los chips en línea, que se leen de un vistazo. */}
          <div className="hidden sm:flex flex-wrap items-center gap-1 mb-2">
            <button
              onClick={() => setTiposSel([])}
              className={`text-xs px-2.5 py-1 min-h-9 pointer-coarse:min-h-11 rounded-full border transition-colors ${
                !filtrando
                  ? 'bg-blue-600 text-white border-blue-600'
                  : 'border-slate-300 dark:border-slate-600 text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-700/40'
              }`}
            >
              Todas
            </button>
            {tipos.map(({ tipo, es_nc }) => {
              const n = itemsPorTipo[tipo] || 0;
              const activo = incluido(tipo) && filtrando;
              return (
                <button
                  key={tipo}
                  onClick={() => toggleTipo(tipo)}
                  title={
                    n === 0
                      ? 'Sin comprobantes de este tipo en los meses cargados'
                      : `${n} comprobante${n === 1 ? '' : 's'}${es_nc ? ' · resta del total' : ''}`
                  }
                  className={`text-xs px-2.5 py-1 min-h-9 pointer-coarse:min-h-11 rounded-full border transition-colors ${
                    activo
                      ? 'bg-blue-600 text-white border-blue-600'
                      : 'border-slate-300 dark:border-slate-600 text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-700/40'
                  }`}
                >
                  {tipo}
                  {es_nc && <span className="ml-1 opacity-60">−</span>}
                  <span className={`ml-1 ${activo ? 'opacity-70' : 'text-slate-500 dark:text-slate-400'}`}>{n}</span>
                </button>
              );
            })}
          </div>

          {/* Mobile: un disparador de una línea. Los mismos chips se iban a tres
              líneas en 375px antes de mostrar un solo número. */}
          <button
            type="button"
            onClick={() => setSheetTipos(true)}
            aria-haspopup="dialog"
            className={`sm:hidden w-full flex items-center gap-2 h-11 px-3 mb-2 rounded-lg border transition-colors ${
              filtrando
                ? 'bg-blue-50 border-blue-400 text-blue-700 dark:bg-blue-500/15 dark:border-blue-500 dark:text-blue-300'
                : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-600 dark:text-slate-300'
            }`}
          >
            <ListFilter size={15} className="shrink-0" />
            <span className="flex-1 text-left text-sm truncate">Filtrar por comprobante</span>
            {filtrando && (
              <span className="shrink-0 min-w-5 px-1.5 h-5 flex items-center justify-center rounded-full bg-blue-600 text-white text-xs font-semibold tabular-nums">
                {tiposSel.length}
              </span>
            )}
            <ChevronDown size={15} className="shrink-0 opacity-60" />
          </button>

          {sheetTipos && (
            <FiltroSheet
              title="Filtrar por comprobante"
              todasLabel="Todas"
              seleccion={tiposSel}
              opciones={tipos.map(({ tipo, es_nc }) => ({
                key: tipo,
                label: tipo,
                count: itemsPorTipo[tipo] || 0,
                hint: es_nc ? 'Nota de crédito · resta del total' : undefined,
              }))}
              onToggle={toggleTipo}
              onTodas={() => setTiposSel([])}
              onClose={() => setSheetTipos(false)}
            />
          )}
        </>
      )}

      {/* Filtrando por tipo la Diferencia se recalcula sobre el subconjunto, así que
          los ajustes manuales (que valen para el mes entero) quedan fuera. Decirlo
          evita que un saldo distinto al de siempre se lea como un error. */}
      {filtrando && hayAjustes && (
        <p className="text-xs text-amber-700 dark:text-amber-400 mb-2">
          Con el filtro por tipo activo se muestra el saldo recalculado del subconjunto: los ajustes manuales no se aplican.
        </p>
      )}

      {meses.length === 0 ? (
        <p className="text-sm text-slate-500 dark:text-slate-400 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-4">
          Cargá compras, ventas o créditos fiscales para ver el saldo mensual.
        </p>
      ) : (
        <>
          {/* Mobile: una card por mes (ver MesCard). La tabla tiene 8 columnas y en
            375px entraban tres: Ventas y Diferencia —los dos datos que se vienen
            a buscar— quedaban fuera de pantalla detrás de un scroll horizontal. */}
          <div className="sm:hidden space-y-2">
            {vista.map(m => (
              <MesCard key={m.mes} m={m} esActual={m.mes === mesActual} puedeAjustar={puedeAjustar} onAjustar={() => setAjustando(m.mes)} />
            ))}
          </div>

          {/* Desktop: la tabla completa, que es donde comparar meses entre sí
            funciona. TableScroll aporta el degradé de borde si llega a faltar ancho. */}
          <div className="hidden sm:block">
            <TableScroll className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl">
              <table className="w-full text-sm whitespace-nowrap">
                {/* Cada bloque de columnas tiene su color: compras ámbar, IVA celeste,
                percepciones violeta (no suman), resultado verde/rojo. */}
                <thead className="bg-slate-100 dark:bg-slate-900/60">
                  <tr>
                    <th className={`sticky left-0 z-10 bg-slate-100 dark:bg-slate-900 text-left px-3 py-2 ${TH_MUTED}`}>Mes</th>
                    <th className={`text-right px-3 py-2 ${TH} text-amber-700 dark:text-amber-400`}>Compras (Imp.Total)</th>
                    <th className={`text-right px-3 py-2 ${TH} text-sky-600 dark:text-sky-400`}>IVA compras</th>
                    <th className={`text-right px-3 py-2 border-l border-slate-200 dark:border-slate-700 ${TH} text-violet-600 dark:text-violet-400`}>
                      <span className="inline-flex items-center gap-1">
                        Percep. IVA
                        <InfoTooltip text="Percepciones de IVA sufridas en las compras. Son un pago a cuenta del impuesto: se acumulan aparte y no modifican la diferencia mensual." />
                      </span>
                    </th>
                    <th className={`text-right px-3 py-2 ${TH} text-violet-600 dark:text-violet-400`}>
                      <span className="inline-flex items-center gap-1">
                        Ing. Brutos
                        <InfoTooltip text="Percepciones de Ingresos Brutos sufridas en las compras. Es un impuesto provincial distinto del IVA: se informa acá como referencia, pero no suma ni resta en la Diferencia." />
                      </span>
                    </th>
                    <th className={`text-right px-3 py-2 ${TH} text-indigo-600 dark:text-indigo-400`}>
                      <span className="inline-flex items-center gap-1">
                        Créditos Fiscales
                        <InfoTooltip text="Créditos fiscales cargados a mano en la pestaña “Créditos fiscales” (saldos a favor, retenciones sufridas, saldo técnico del período anterior). Se acumulan por mes y se restan del saldo. Un mes sin créditos cargados resta $0." />
                      </span>
                    </th>
                    <th className={`text-right px-3 py-2 border-l border-slate-200 dark:border-slate-700 ${TH_MUTED}`}>Ventas</th>
                    <th className={`text-right px-3 py-2 ${TH_MUTED}`}>
                      <span className="inline-flex items-center gap-1">
                        Diferencia
                        <InfoTooltip
                          width="w-72"
                          text={
                            <span className="block space-y-1.5">
                              <span className="block font-semibold">Cómo se calcula</span>
                              <span className="block font-mono text-xs leading-relaxed">
                                (IVA Ventas − IVA Compras)
                                <br />
                                − Percep. IVA
                                <br />− Créditos Fiscales
                              </span>
                              <span className="block pt-1">
                                <span className="text-red-300">Positivo (+)</span> = saldo a pagar.
                                <br />
                                <span className="text-emerald-300">Negativo (−)</span> = saldo libre disponible.
                              </span>
                              <span className="block pt-1 text-slate-300">Ing. Brutos se informa aparte: no entra en el cálculo.</span>
                              <span className="block pt-1 text-slate-300">
                                Clickeá el monto para ajustarlo a mano. El valor calculado se conserva y se puede restaurar.
                              </span>
                            </span>
                          }
                        />
                      </span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-700/60">
                  {vista.map(m => {
                    const esActual = m.mes === mesActual;
                    // Fondo propio para la celda sticky: al quedar fija sobre el resto de
                    // la fila necesita ser opaca, no puede heredar el fondo del <tr>.
                    const bgMes = esActual ? 'bg-blue-50 dark:bg-slate-800' : 'bg-white dark:bg-slate-800';
                    return (
                      <tr key={m.mes} className={`hover:bg-slate-50 dark:hover:bg-slate-700/30 ${esActual ? 'bg-blue-50/50 dark:bg-blue-900/10' : ''}`}>
                        <td
                          className={`sticky left-0 z-10 px-3 py-1.5 font-medium text-slate-700 dark:text-slate-200 border-l-2 ${bgMes} ${esActual ? 'border-blue-500' : 'border-transparent'}`}
                        >
                          {labelMes(m.mes)}
                        </td>
                        <td className="px-3 py-1.5 text-right text-amber-700 dark:text-amber-400 tabular-nums">{fmt(m.imp)}</td>
                        <td className="px-3 py-1.5 text-right text-sky-600 dark:text-sky-400 tabular-nums">{fmt(m.iva)}</td>
                        <td className="px-3 py-1.5 text-right text-violet-600 dark:text-violet-400 tabular-nums border-l border-slate-100 dark:border-slate-700/60">
                          {m.percepcion_iva ? fmt(m.percepcion_iva) : <span className="text-slate-300 dark:text-slate-600">·</span>}
                        </td>
                        <td className="px-3 py-1.5 text-right text-violet-600 dark:text-violet-400 tabular-nums">
                          {m.ingresos_brutos ? fmt(m.ingresos_brutos) : <span className="text-slate-300 dark:text-slate-600">·</span>}
                        </td>
                        <td className="px-3 py-1.5 text-right text-indigo-600 dark:text-indigo-400 tabular-nums">
                          {m.creditos_fiscales ? fmt(m.creditos_fiscales) : <span className="text-slate-300 dark:text-slate-600">·</span>}
                        </td>
                        <td className="px-3 py-1.5 text-right text-slate-700 dark:text-slate-200 tabular-nums border-l border-slate-100 dark:border-slate-700/60">
                          {fmt(m.ventas)}
                        </td>
                        <td className="px-3 py-1.5 text-right font-semibold">
                          {/* El monto es el disparador del ajuste manual: clickeable para
                          quien puede editar, texto plano para un viewer o mientras
                          hay un filtro por tipo (ahí el número es parcial). */}
                          {puedeAjustar ? (
                            <button
                              type="button"
                              onClick={() => setAjustando(m.mes)}
                              title={m.ajustado ? 'Saldo ajustado a mano — click para editar o restaurar' : 'Click para ajustar el saldo a mano'}
                              className="inline-flex items-center gap-1.5 rounded-md px-1.5 py-0.5 -mr-1.5 hover:bg-slate-100 dark:hover:bg-slate-700/60 focus:outline-none focus:ring-1 focus:ring-blue-500 transition-colors"
                            >
                              {m.ajustado && (
                                <span
                                  title={tituloAjuste(m)}
                                  className="inline-flex items-center gap-0.5 text-xs font-medium px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-400"
                                >
                                  <Pencil size={9} /> Ajustado
                                </span>
                              )}
                              <Resultado valor={m.diferencia} />
                            </button>
                          ) : (
                            <Resultado valor={m.diferencia} />
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </TableScroll>
          </div>
        </>
      )}

      {ajustando &&
        (() => {
          const m = vista.find(x => x.mes === ajustando);
          if (!m) return null;
          return (
            <AjusteSaldoModal
              mes={m.mes}
              // El "original" es el calculado de hoy; si el mes ya estaba ajustado se
              // muestra igual el calculado actual, que es al que se restaura.
              calculado={m.calculada}
              actual={m.diferencia}
              ajustado={m.ajustado}
              onClose={() => setAjustando(null)}
              onGuardar={monto => onSaveAjuste(m.mes, monto)}
              onRestaurar={() => onRestaurarAjuste(m.mes)}
            />
          );
        })()}
    </div>
  );
}
