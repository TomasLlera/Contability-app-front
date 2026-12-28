import { useState, useRef, useId } from 'react';
import { cajaApi, newIdemKey } from '../../api';
import { Star, Check, Link2, ChevronDown, Loader2 } from 'lucide-react';
import { BancoSelect } from '../../components/BancoBadge';
import useBancos from '../../hooks/useBancos';
import Modal from '../../components/Modal';
import { useIsMobile } from '../../hooks/useMediaQuery';
import { fmtMoneda as fmt } from '../../utils/formato';
import { formatFechaCorta } from './ayudas';
import { inputCls, selectCls } from './estilos';

// Formulario de entrada, en un <Modal> con los botones fijos al pie: en línea, en mobile
// Guardar quedaría debajo de la bottom navigation.
// Orden: tipo → concepto → monto → método → (opcional) vincular a subrubro.
export default function EntryForm({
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
