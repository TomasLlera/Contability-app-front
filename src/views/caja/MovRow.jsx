import { useState } from 'react';
import { Trash2, Pencil, Star, Clock, Check, ChevronDown, Loader2, ExternalLink, Percent, Coins, Receipt, RotateCcw } from 'lucide-react';
import { BancoBadge } from '../../components/BancoBadge';
import useBancos from '../../hooks/useBancos';
import RowActions from '../../components/RowActions';
import { confirmar } from '../../utils/confirmar';
import { fmtMoneda as fmt } from '../../utils/formato';
import { conceptoLimpio } from './ayudas';
import { MetodoBadge, DocumentoBadge } from './insignias';

// `bloqueoConfirmar`: motivo por el que un pendiente no se puede confirmar desde la
// vista actual (p. ej. se está mirando un día futuro). Revertir sigue permitido.
// `onPagoParcial` / `onEditarBoleta`: acciones de un pendiente vinculado a una
// factura (pagar una parte; corregir la boleta sin ir al subrubro).
export default function MovRow({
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
            línea). gap-2 = los 8px mínimos entre dos targets táctiles adyacentes (docs/MOBILE.md):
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
