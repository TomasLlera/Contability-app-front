import { useState, useRef, useId } from 'react';
import { hoyAR, fmtFecha } from '../utils/fecha';
import { FileText, CreditCard, FileMinus, Check, Banknote, ArrowLeftRight, Loader2, HandCoins, ChevronDown } from 'lucide-react';
import { newIdemKey } from '../api';
import { fmtMoneda } from '../utils/formato';
import useBancos from '../hooks/useBancos';
import { BancoSelect } from './BancoBadge';

const fmt = fmtMoneda;

const TIPOS = [
  { value: 'factura', label: 'Factura', Icon: FileText, hint: 'Boleta o importe a cobrar/pagar' },
  { value: 'pago', label: 'Pago', Icon: CreditCard, hint: 'Abono o pago realizado' },
  { value: 'nota_credito', label: 'Nota de Crédito', Icon: FileMinus, hint: 'Crédito emitido por el proveedor' },
];

// Subrubro DEUDA (dinero a cobrar): mismos tipos internos ('factura' = deuda,
// 'pago' = abono) pero presentados con su semántica real. Sin nota de crédito.
const TIPOS_DEUDA = [
  { value: 'factura', label: 'Deuda', Icon: HandCoins, hint: 'Dinero que te deben' },
  { value: 'pago', label: 'Abono', Icon: CreditCard, hint: 'Pago recibido de la deuda' },
];

export default function MovimientoForm({
  campos = [],
  movimiento,
  todasFacturasPendientes = [],
  onSave,
  onCancel,
  metodoDefault = 'ambas',
  bancoDefault = null,
  tipoSubrubro = 'factura',
}) {
  // Modo DEUDA: cambia etiquetas, colores y oculta remito/percepciones/NC.
  const esDeudaSub = tipoSubrubro === 'deuda';
  const palabraDoc = esDeudaSub ? 'deuda' : 'factura';
  const today = hoyAR();
  const uid = useId();
  const montoRef = useRef(null);
  const [errorMonto, setErrorMonto] = useState(null);

  const tipoInicial = movimiento?.tipo || 'factura';
  const [tipo, setTipo] = useState(tipoInicial);
  const [monto, setMonto] = useState(movimiento?.monto > 0 ? movimiento.monto : '');
  const [pago, setPago] = useState(movimiento?.pago > 0 ? movimiento.pago : '');
  const [fecha, setFecha] = useState(movimiento?.fecha ?? today);
  const [fechaVenc, setFechaVenc] = useState(movimiento?.fecha_vencimiento ?? '');
  const [camposExtra, setCamposExtra] = useState(movimiento?.campos_extra ?? {});

  const [facturasSeleccionadas, setFacturasSeleccionadas] = useState(new Set(movimiento?.facturas_vinculadas_ids || []));
  // El modelo de saldo no genera ajuste por diferencia: el valor se manda por compatibilidad
  // del payload y el backend lo ignora.
  const conceptoDiferencia = 'Diferencia';
  // Método de pago: solo aplica a pagos / notas de crédito.
  // Si el subrubro tiene un método fijo ('efectivo'/'transferencia'), se preselecciona
  // y se bloquea el selector. Con 'ambas' el usuario elige libremente.
  const metodoFijo = metodoDefault === 'efectivo' || metodoDefault === 'transferencia';
  const [metodoPago, setMetodoPago] = useState(movimiento?.metodo_pago ?? (metodoFijo ? metodoDefault : null));
  // Multi-banco: banco de un pago por transferencia (el suyo o el predeterminado).
  const { activos: bancosActivos, multi: multiBanco, bancoDe, bancoPara } = useBancos();
  const [bancoElegido, setBancoElegido] = useState(movimiento?.banco_id ?? null);
  const bancoId = bancoElegido ?? bancoPara(bancoDefault);
  // Tipo de documento: solo aplica a facturas. Default 'factura'.
  const [documento, setDocumento] = useState(movimiento?.documento || 'factura');

  // Percepción IVA / Ingresos Brutos: aplican a facturas y notas de crédito. NO suman
  // al total del comprobante; se acumulan aparte por mes en la sección IVA.
  const [percepcionIva, setPercepcionIva] = useState(movimiento?.percepcion_iva > 0 ? movimiento.percepcion_iva : '');
  const [ingresosBrutos, setIngresosBrutos] = useState(movimiento?.ingresos_brutos > 0 ? movimiento.ingresos_brutos : '');
  // "Más datos" abierto de entrada si al editar ya hay algo cargado ahí.
  const [masDatos, setMasDatos] = useState(
    () => movimiento?.percepcion_iva > 0 || movimiento?.ingresos_brutos > 0 || Object.values(movimiento?.campos_extra || {}).some(v => v !== '' && v != null)
  );

  // Estado de guardado: deshabilita el botón y bloquea reenvíos mientras la alta
  // está en vuelo (defensa contra el doble clic). El ref bloquea de forma síncrona
  // incluso antes de que React re-renderice el botón deshabilitado.
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  // Clave de idempotencia estable por cada apertura del formulario (una alta lógica).
  // Si el alta se reintenta con la misma clave, el backend no la duplica.
  const idemKeyRef = useRef(null);
  if (idemKeyRef.current === null) idemKeyRef.current = newIdemKey();

  const setExtra = (nombre, val) => setCamposExtra(prev => ({ ...prev, [nombre]: val }));

  const esPagoONC = tipo === 'pago' || tipo === 'nota_credito';
  // Remito: no lleva percepciones y se paga siempre en efectivo (automático).
  const esRemito = tipo === 'factura' && documento === 'remito';
  // Método de pago de la factura: viaja a la Caja del Día cuando vence. El remito
  // queda fijo en efectivo; si el subrubro tiene método fijo, tampoco es editable.
  const metodoBloqueado = esRemito || metodoFijo;
  const metodoFacturaActivo = esRemito ? 'efectivo' : metodoPago;

  // Saldo restante de la factura (monto original − NC/pagos ya aplicados). Si el
  // backend no lo manda, cae al monto. Es lo que se debe vincular/mostrar para no
  // pisar créditos previos: una 2da NC ve el saldo, no el monto original.
  const saldoBase = f => (f.saldo != null ? f.saldo : f.monto || 0);

  // Al EDITAR un pago/NC vinculado, el saldo del backend ya descuenta ESTE
  // movimiento. Como la edición reemplaza su aplicación (no la suma), hay que
  // devolvérsela para mostrar/validar el saldo real disponible: se reparte
  // mov.pago entre sus facturas vinculadas (en orden por fecha), sin exceder lo
  // que a cada una le falta hasta su monto original.
  const saldosSinEsteMov = (() => {
    if (!movimiento?.id || !movimiento.facturas_vinculadas_ids?.length) return null;
    if (movimiento.tipo !== 'pago' && movimiento.tipo !== 'nota_credito') return null;
    const linked = new Set(movimiento.facturas_vinculadas_ids);
    let restante = movimiento.pago || 0;
    const map = new Map();
    for (const f of todasFacturasPendientes) {
      if (!linked.has(f.id) || restante <= 0.005) continue;
      const s = saldoBase(f);
      const devolver = Math.min(restante, Math.max(0, (f.monto || 0) - s));
      map.set(f.id, Math.round((s + devolver) * 100) / 100);
      restante = Math.round((restante - devolver) * 100) / 100;
    }
    return map;
  })();

  const saldoFactura = f => saldosSinEsteMov?.get(f.id) ?? saldoBase(f);
  const tieneCreditoPrevio = f => saldoFactura(f) < (f.monto || 0) - 0.005;

  const totalSeleccionado = todasFacturasPendientes.filter(f => facturasSeleccionadas.has(f.id)).reduce((s, f) => s + saldoFactura(f), 0);

  // El monto se autocompleta con el saldo seleccionado solo mientras el usuario no lo haya
  // tocado a mano (o esté editando un pago/NC que ya trae monto). Así se puede aplicar un
  // monto distinto al total seleccionado y seguir moviendo las boletas vinculadas.
  const pagoManualRef = useRef(movimiento?.pago > 0);
  const toggleFactura = id => {
    const next = new Set(facturasSeleccionadas);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setFacturasSeleccionadas(next);
    if (!pagoManualRef.current && next.size > 0) {
      const total = todasFacturasPendientes.filter(f => next.has(f.id)).reduce((s, f) => s + saldoFactura(f), 0);
      setPago(String(total));
    }
  };

  const montoPago = Number(pago) || 0;
  const diferencia = Math.round((totalSeleccionado - montoPago) * 100) / 100;
  const hayVinculacion = facturasSeleccionadas.size > 0;
  // Una NC nunca puede superar el saldo de las facturas a las que se aplica
  // (un pago sí: el excedente queda como crédito libre). Bloquea el guardado.
  const excedeNC = tipo === 'nota_credito' && hayVinculacion && diferencia < -0.005;
  // Una NC se aplica a UNA sola boleta: vincular 2+ no está permitido. Bloquea el
  // guardado. Un pago sí puede aplicarse a varias.
  const ncMultiple = tipo === 'nota_credito' && facturasSeleccionadas.size > 1;

  const r2 = n => Math.round(n * 100) / 100;

  // Preview de la aplicación automática (FIFO): igual que el backend, aplica
  // contra el SALDO restante de cada factura (no el monto original) y admite
  // aplicación parcial sobre la última.
  const previewFIFO = () => {
    if (!montoPago || montoPago <= 0 || hayVinculacion) return null;
    let restante = montoPago;
    const aplicadas = [];
    for (const b of todasFacturasPendientes) {
      if (restante <= 0.005) break;
      const s = saldoFactura(b);
      if (s <= 0.005) continue;
      const aplicado = Math.min(restante, s);
      aplicadas.push({ id: b.id, fecha: b.fecha, saldo: s, aplicado, saldoNuevo: r2(s - aplicado) });
      restante = r2(restante - aplicado);
    }
    return { aplicadas, restante };
  };
  const preview = !esPagoONC ? null : previewFIFO();

  // Aplicación sobre las facturas seleccionadas, en el mismo orden (por fecha)
  // que usa el backend: contra el saldo, con parcial sobre la última.
  const previewVinculadas = () => {
    let restante = montoPago;
    return todasFacturasPendientes
      .filter(f => facturasSeleccionadas.has(f.id))
      .map(f => {
        const s = saldoFactura(f);
        const aplicado = Math.min(restante, s);
        restante = r2(restante - aplicado);
        return { f, saldo: s, aplicado, saldoNuevo: r2(s - aplicado) };
      });
  };

  const handleChangeTipo = t => {
    setTipo(t);
    if (t === 'factura') {
      // El monto (pago) se vacía: se reactiva el autocompletado para el próximo
      // pago/NC (queda automático hasta que el usuario vuelva a escribir).
      pagoManualRef.current = false;
      setPago('');
      setFacturasSeleccionadas(new Set());
    } else {
      // Pago ↔ NC comparten el campo del monto: se preserva su valor Y la marca
      // manual, para no pisar el monto al elegir otra boleta tras el cambio.
      setMonto('');
    }
  };

  const handleSubmit = async e => {
    e.preventDefault();
    // Guarda síncrona anti doble-clic: si ya hay un alta en vuelo, ignorar.
    if (savingRef.current) return;

    let payload;
    if (esPagoONC) {
      const p = Number(pago) || 0;
      if (!p) {
        setErrorMonto('Ingresá un monto mayor a 0');
        montoRef.current?.focus();
        return;
      }
      // NC mayor al saldo de las facturas vinculadas: bloqueada (el backend
      // también la rechaza con 400).
      if (excedeNC) return;
      // NC vinculada a más de una boleta: no permitido.
      if (ncMultiple) return;
      payload = {
        tipo,
        pago: p,
        monto: 0,
        fecha,
        fecha_vencimiento: null,
        campos_extra: camposExtra,
        facturas_vinculadas_ids: [...facturasSeleccionadas],
        concepto_diferencia: conceptoDiferencia,
        metodo_pago: tipo === 'pago' ? metodoPago : null,
        ...(tipo === 'pago' && metodoPago === 'transferencia' && multiBanco && bancoId != null ? { banco_id: bancoId } : {}),
        // Percepciones: solo aplican a la NC (no al pago). No suman al monto.
        percepcion_iva: tipo === 'nota_credito' ? Number(percepcionIva) || 0 : 0,
        ingresos_brutos: tipo === 'nota_credito' ? Number(ingresosBrutos) || 0 : 0,
        idempotency_key: idemKeyRef.current,
      };
    } else {
      const m = Number(monto) || 0;
      if (!m) {
        setErrorMonto('Ingresá un monto mayor a 0');
        montoRef.current?.focus();
        return;
      }
      payload = {
        tipo: 'factura',
        monto: m,
        pago: 0,
        fecha,
        fecha_vencimiento: fechaVenc || null,
        campos_extra: camposExtra,
        facturas_vinculadas_ids: [],
        // Una DEUDA a cobrar nunca es remito (el backend también lo fuerza).
        documento: esDeudaSub ? 'factura' : documento,
        // Método de pago de la factura: viaja a la Caja del Día al vencer. Remito = efectivo.
        // La deuda no genera gasto en Caja: el método se define recién en el abono.
        metodo_pago: esDeudaSub ? null : esRemito ? 'efectivo' : metodoPago || null,
        // Un remito o una deuda nunca llevan percepciones.
        percepcion_iva: esRemito || esDeudaSub ? 0 : Number(percepcionIva) || 0,
        ingresos_brutos: esRemito || esDeudaSub ? 0 : Number(ingresosBrutos) || 0,
        idempotency_key: idemKeyRef.current,
      };
    }

    savingRef.current = true;
    setSaving(true);
    try {
      await onSave(payload);
      // Éxito: el padre cierra el formulario (se desmonta), no hace falta resetear.
    } catch {
      // Error: rehabilitar para permitir reintento (con la MISMA clave → sin duplicar).
      savingRef.current = false;
      setSaving(false);
    }
  };

  const camposSuma = campos.filter(c => c.tipo === 'suma');
  const camposResta = campos.filter(c => c.tipo === 'resta');
  const camposTexto = campos.filter(c => c.tipo === 'texto');

  const inputCls =
    'w-full border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-800 dark:text-slate-100 placeholder-slate-400 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500';
  const inputNumCls =
    'w-full border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-800 dark:text-slate-100 rounded-lg pl-7 pr-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 tabular-nums';
  const labelCls = 'block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1';
  const hintCls = 'font-normal text-slate-500 dark:text-slate-400';
  const errCls = 'mt-1 text-xs text-red-600 dark:text-red-400';
  // Control segmentado único, con el mismo estilo en toda la app.
  const segCls = activo =>
    `flex-1 min-h-11 sm:min-h-9 px-1 flex items-center justify-center gap-1.5 rounded-md transition-colors ${
      activo
        ? 'bg-white dark:bg-slate-600 text-slate-800 dark:text-slate-100 shadow-sm'
        : 'text-slate-500 dark:text-slate-300 hover:text-slate-700 dark:hover:text-slate-100'
    }`;
  const segWrap = 'flex rounded-lg bg-slate-100 dark:bg-slate-700/60 p-0.5 text-sm font-medium';

  // Percepción IVA / Ingresos Brutos — aplican a facturas y notas de crédito.
  // No suman al total; el backend las acumula por mes en la sección IVA.
  const percepcionesBlock = (
    <div className="grid grid-cols-2 gap-3">
      <div>
        <label htmlFor={`${uid}-perc`} className={labelCls}>
          Percepción IVA <span className={hintCls}>(no suma)</span>
        </label>
        <input
          id={`${uid}-perc`}
          type="number"
          inputMode="decimal"
          min="0"
          step="any"
          className={inputCls}
          placeholder="0,00"
          value={percepcionIva}
          onChange={e => setPercepcionIva(e.target.value)}
        />
      </div>
      <div>
        <label htmlFor={`${uid}-iibb`} className={labelCls}>
          Ingresos Brutos <span className={hintCls}>(no suma)</span>
        </label>
        <input
          id={`${uid}-iibb`}
          type="number"
          inputMode="decimal"
          min="0"
          step="any"
          className={inputCls}
          placeholder="0,00"
          value={ingresosBrutos}
          onChange={e => setIngresosBrutos(e.target.value)}
        />
      </div>
    </div>
  );

  const metodoSelector = (bloqueado, activoDe, onElegir) => (
    <div role="radiogroup" aria-labelledby={`${uid}-metodo`} className={`${segWrap} ${bloqueado ? 'opacity-90' : ''}`}>
      {[
        { value: 'efectivo', label: 'Efectivo', Icon: Banknote },
        { value: 'transferencia', label: 'Transferencia', Icon: ArrowLeftRight },
      ].map(m => {
        const active = activoDe === m.value;
        return (
          <button
            key={m.value}
            type="button"
            role="radio"
            aria-checked={active}
            disabled={bloqueado}
            onClick={() => {
              if (!bloqueado) onElegir(active ? null : m.value);
            }}
            className={`${segCls(active)} ${bloqueado ? 'cursor-not-allowed' : ''}`}
          >
            <m.Icon size={14} /> {m.label}
          </button>
        );
      })}
    </div>
  );

  const camposExtraFactura = (
    <>
      {camposSuma.map(c => (
        <div key={c.id}>
          <label htmlFor={`${uid}-c${c.id}`} className={labelCls}>
            {c.nombre} <span className="font-normal text-green-700 dark:text-green-400">(suma al total)</span>
          </label>
          <div className="relative">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-green-700 dark:text-green-400 text-sm font-semibold">+</span>
            <input
              id={`${uid}-c${c.id}`}
              type="number"
              inputMode="decimal"
              min="0"
              step="any"
              className={inputNumCls}
              placeholder="0,00"
              value={camposExtra[c.nombre] ?? ''}
              onChange={e => setExtra(c.nombre, e.target.value)}
            />
          </div>
        </div>
      ))}
      {camposResta.map(c => (
        <div key={c.id}>
          <label htmlFor={`${uid}-c${c.id}`} className={labelCls}>
            {c.nombre} <span className="font-normal text-red-600 dark:text-red-400">(resta del total)</span>
          </label>
          <div className="relative">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-red-600 dark:text-red-400 text-sm font-semibold">−</span>
            <input
              id={`${uid}-c${c.id}`}
              type="number"
              inputMode="decimal"
              min="0"
              step="any"
              className={inputNumCls}
              placeholder="0,00"
              value={camposExtra[c.nombre] ?? ''}
              onChange={e => setExtra(c.nombre, e.target.value)}
            />
          </div>
        </div>
      ))}
    </>
  );
  const camposTextoBlock = camposTexto.map(c => (
    <div key={c.id}>
      <label htmlFor={`${uid}-c${c.id}`} className={labelCls}>
        {c.nombre}
      </label>
      <input id={`${uid}-c${c.id}`} type="text" className={inputCls} value={camposExtra[c.nombre] ?? ''} onChange={e => setExtra(c.nombre, e.target.value)} />
    </div>
  ));

  // "Más datos": lo opcional y menos frecuente, plegado para que el monto quede
  // a mano. Arranca abierto si alguno ya tiene valor (edición).
  const hayMasDatos =
    tipo === 'factura' ? (!esRemito && !esDeudaSub) || camposSuma.length + camposResta.length + camposTexto.length > 0 : tipo === 'nota_credito';

  const montoLabel =
    tipo === 'factura'
      ? esDeudaSub
        ? 'Monto de la deuda'
        : 'Monto'
      : tipo === 'nota_credito'
        ? 'Monto de la nota de crédito'
        : esDeudaSub
          ? 'Monto del abono'
          : 'Monto del pago';
  const montoValor = tipo === 'factura' ? monto : pago;

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      <div role="radiogroup" aria-label="Tipo de movimiento" className={segWrap}>
        {(esDeudaSub ? TIPOS_DEUDA : TIPOS).map(t => (
          <button
            key={t.value}
            type="button"
            role="radio"
            aria-checked={tipo === t.value}
            onClick={() => handleChangeTipo(t.value)}
            title={t.hint}
            className={segCls(tipo === t.value)}
          >
            <t.Icon size={14} className="shrink-0" />
            <span className="truncate">
              {t.value === 'nota_credito' ? (
                <>
                  <span className="sm:hidden">NC</span>
                  <span className="hidden sm:inline">{t.label}</span>
                </>
              ) : (
                t.label
              )}
            </span>
          </button>
        ))}
      </div>

      {/* Monto: el dato principal, primero y grande. */}
      <div>
        <label htmlFor={`${uid}-monto`} className={labelCls}>
          {montoLabel}
          {tipo === 'factura' && esDeudaSub && <span className={hintCls}> (suma a lo que te deben)</span>}
          {tipo === 'pago' && esDeudaSub && <span className={hintCls}> (reduce la deuda)</span>}
        </label>
        <div className="relative">
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-semibold text-slate-500 dark:text-slate-400">$</span>
          <input
            id={`${uid}-monto`}
            ref={montoRef}
            type="number"
            inputMode="decimal"
            min="0"
            step="any"
            className={`${inputNumCls} text-base font-semibold ${errorMonto ? 'border-red-400 dark:border-red-500 focus:ring-red-500' : ''}`}
            placeholder="0,00"
            value={montoValor}
            aria-invalid={!!errorMonto}
            aria-describedby={errorMonto ? `${uid}-monto-err` : undefined}
            onChange={e => {
              setErrorMonto(null);
              if (tipo === 'factura') setMonto(e.target.value);
              else {
                pagoManualRef.current = true;
                setPago(e.target.value);
              }
            }}
          />
        </div>
        {errorMonto && (
          <p id={`${uid}-monto-err`} className={errCls}>
            {errorMonto}
          </p>
        )}
      </div>

      <div className={tipo === 'factura' ? 'grid grid-cols-2 gap-3' : ''}>
        <div>
          <label htmlFor={`${uid}-fecha`} className={labelCls}>
            Fecha
          </label>
          <input id={`${uid}-fecha`} type="date" className={inputCls} value={fecha} max={today} onChange={e => setFecha(e.target.value)} required />
        </div>
        {tipo === 'factura' && (
          <div>
            <label htmlFor={`${uid}-venc`} className={labelCls}>
              Vencimiento <span className={hintCls}>(opcional)</span>
            </label>
            <input id={`${uid}-venc`} type="date" className={inputCls} value={fechaVenc} min={fecha} onChange={e => setFechaVenc(e.target.value)} />
          </div>
        )}
      </div>

      {tipo === 'factura' && !esDeudaSub && (
        <>
          <div>
            <span id={`${uid}-doc`} className={labelCls}>
              Documento
            </span>
            <div role="radiogroup" aria-labelledby={`${uid}-doc`} className={segWrap}>
              {[
                { value: 'factura', label: 'Factura' },
                { value: 'remito', label: 'Remito' },
              ].map(d => (
                <button
                  key={d.value}
                  type="button"
                  role="radio"
                  aria-checked={documento === d.value}
                  onClick={() => setDocumento(d.value)}
                  className={segCls(documento === d.value)}
                >
                  {d.label}
                </button>
              ))}
            </div>
          </div>

          {/* Método de pago de la factura — viaja a la Caja del Día cuando vence.
              Remito: fijo en efectivo. Si el subrubro tiene método fijo, tampoco es editable. */}
          <div>
            <span id={`${uid}-metodo`} className={labelCls}>
              Método de pago <span className={hintCls}>(así aparece en la Caja del Día al vencer)</span>
            </span>
            {metodoSelector(metodoBloqueado, metodoFacturaActivo, setMetodoPago)}
            {esRemito ? (
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Remito: siempre en efectivo. Aparece en la Caja del Día pendiente de confirmar.</p>
            ) : metodoFijo ? (
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Predeterminado del subrubro, no editable.</p>
            ) : (
              !metodoPago && <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Sin definir: al vencer aparece en la Caja sin método asignado.</p>
            )}
          </div>
        </>
      )}

      {tipo === 'pago' && (
        <div>
          <span id={`${uid}-metodo`} className={labelCls}>
            {esDeudaSub ? (
              <>
                Método del abono <span className={hintCls}>(entra como ingreso en la Caja del Día)</span>
              </>
            ) : (
              'Método de pago'
            )}
          </span>
          {metodoSelector(metodoFijo, metodoPago, setMetodoPago)}
          {metodoFijo ? (
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Predeterminado del subrubro, no editable.</p>
          ) : (
            !metodoPago && <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Sin definir: el pago queda registrado sin método.</p>
          )}
          {metodoPago === 'transferencia' && multiBanco && (
            <div className="mt-3">
              <BancoSelect
                id={`${uid}-banco`}
                opciones={bancosActivos}
                value={bancoId}
                onChange={setBancoElegido}
                bancoActual={movimiento?.banco_id != null ? bancoDe(movimiento.banco_id) : null}
              />
            </div>
          )}
        </div>
      )}

      {hayMasDatos && (
        <div className="rounded-lg border border-slate-200 dark:border-slate-700">
          <button
            type="button"
            onClick={() => setMasDatos(v => !v)}
            aria-expanded={masDatos}
            className="w-full min-h-11 flex items-center gap-2 px-3 text-left text-sm font-medium text-slate-600 dark:text-slate-300"
          >
            <span className="flex-1">
              Más datos{' '}
              <span className={hintCls}>
                (
                {[
                  (tipo === 'nota_credito' || (!esRemito && !esDeudaSub)) && 'percepciones',
                  tipo === 'factura' && camposTexto.length > 0 && camposTexto.map(c => c.nombre.toLowerCase()).join(', '),
                  tipo === 'factura' && camposSuma.length + camposResta.length > 0 && 'ajustes',
                ]
                  .filter(Boolean)
                  .join(', ')}
                )
              </span>
            </span>
            <ChevronDown size={15} className={`shrink-0 transition-transform ${masDatos ? 'rotate-180' : ''}`} />
          </button>
          {masDatos && (
            <div className="px-3 pb-3 space-y-3">
              {(tipo === 'nota_credito' || (tipo === 'factura' && !esRemito && !esDeudaSub)) && percepcionesBlock}
              {tipo === 'factura' && camposExtraFactura}
              {tipo === 'factura' && camposTextoBlock}
            </div>
          )}
        </div>
      )}

      {esPagoONC && (
        <>
          {todasFacturasPendientes.length > 0 && (
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className={labelCls + ' mb-0'}>
                  Vincular a {esDeudaSub ? 'deudas' : 'facturas'} específicas
                  <span className={`ml-1 ${hintCls}`}>(opcional)</span>
                </span>
                {facturasSeleccionadas.size > 0 && (
                  <button
                    type="button"
                    onClick={() => setFacturasSeleccionadas(new Set())}
                    className="text-xs px-2 min-h-9 text-slate-500 hover:text-slate-700 dark:hover:text-slate-200"
                  >
                    Quitar selección
                  </button>
                )}
              </div>
              {/* Sin scroll anidado en mobile (docs/MOBILE.md): la lista crece y scrollea el modal. */}
              <div className="border border-slate-200 dark:border-slate-600 rounded-lg overflow-hidden sm:max-h-52 sm:overflow-y-auto">
                {todasFacturasPendientes.map(f => {
                  const sel = facturasSeleccionadas.has(f.id);
                  return (
                    <label
                      key={f.id}
                      className={`flex items-center gap-3 px-3 py-2 min-h-11 cursor-pointer border-b border-slate-100 dark:border-slate-700 last:border-0 transition-colors ${
                        sel ? 'bg-blue-50 dark:bg-blue-900/30' : 'hover:bg-slate-50 dark:hover:bg-slate-700/50'
                      }`}
                    >
                      <input type="checkbox" checked={sel} onChange={() => toggleFactura(f.id)} className="shrink-0 w-4 h-4 accent-blue-600" />
                      <span className="text-xs text-slate-500 dark:text-slate-400 w-20 shrink-0 tabular-nums">{fmtFecha(f.fecha)}</span>
                      <span className="text-sm font-semibold text-slate-800 dark:text-slate-100 flex-1 flex flex-wrap items-center gap-x-1.5 tabular-nums">
                        {fmt(saldoFactura(f))}
                        {tieneCreditoPrevio(f) && (
                          <>
                            <span className="text-xs font-normal text-slate-500 line-through">{fmt(f.monto)}</span>
                            <span className="text-xs font-normal text-amber-700 dark:text-amber-400">NC/pago aplicado</span>
                          </>
                        )}
                      </span>
                      {f.campos_extra?.nro_factura && <span className="text-xs text-slate-500 truncate max-w-24">#{f.campos_extra.nro_factura}</span>}
                    </label>
                  );
                })}
              </div>

              {ncMultiple && (
                <p role="alert" className="mt-2 text-xs text-red-600 dark:text-red-400 font-medium">
                  Una nota de crédito solo puede aplicarse a una boleta: dejá una sola seleccionada.
                </p>
              )}

              {hayVinculacion && (
                <div className="mt-2 space-y-1 text-xs">
                  {todasFacturasPendientes.some(f => facturasSeleccionadas.has(f.id) && tieneCreditoPrevio(f)) && (
                    <p className="text-amber-700 dark:text-amber-400">Esta factura ya tiene una NC/pago vinculado: se muestra el saldo restante.</p>
                  )}
                  <div className="flex justify-between text-slate-600 dark:text-slate-300">
                    <span>Saldo de {esDeudaSub ? 'deudas' : 'facturas'} seleccionadas:</span>
                    <span className="font-semibold tabular-nums">{fmt(totalSeleccionado)}</span>
                  </div>
                  <div className="flex justify-between text-slate-600 dark:text-slate-300">
                    <span>Monto del {tipo === 'nota_credito' ? 'crédito' : esDeudaSub ? 'abono' : 'pago'}:</span>
                    <span className="font-semibold tabular-nums">{fmt(montoPago)}</span>
                  </div>
                  {diferencia > 0.005 && (
                    <div className="flex justify-between text-amber-700 dark:text-amber-400 font-medium">
                      <span>Saldo que queda pendiente en la {palabraDoc}:</span>
                      <span className="tabular-nums">{fmt(diferencia)}</span>
                    </div>
                  )}
                  {diferencia < -0.005 &&
                    (tipo === 'nota_credito' ? (
                      <div role="alert" className="flex justify-between gap-2 text-red-600 dark:text-red-400 font-medium">
                        <span>La NC supera el saldo de las facturas seleccionadas. Bajá el monto:</span>
                        <span className="tabular-nums whitespace-nowrap">{fmt(Math.abs(diferencia))} de más</span>
                      </div>
                    ) : (
                      <div className="flex justify-between text-blue-700 dark:text-blue-400 font-medium">
                        <span>Excedente (queda como crédito libre):</span>
                        <span className="tabular-nums">{fmt(Math.abs(diferencia))}</span>
                      </div>
                    ))}
                </div>
              )}
            </div>
          )}

          {!hayVinculacion && preview && (
            <div
              className={`rounded-lg border p-3 text-sm ${
                preview.aplicadas.length > 0
                  ? 'bg-green-50 dark:bg-green-900/20 border-green-200 dark:border-green-800'
                  : 'bg-amber-50 dark:bg-amber-900/20 border-amber-200 dark:border-amber-800'
              }`}
            >
              <p className="font-semibold text-slate-700 dark:text-slate-200 mb-1.5 text-xs">Se aplicará automáticamente al saldo (más antiguas primero):</p>
              {preview.aplicadas.length > 0 && (
                <ul className="space-y-0.5 mb-1">
                  {preview.aplicadas.map(a => (
                    <li key={a.id} className="flex items-center gap-1.5 text-green-800 dark:text-green-400 text-xs">
                      <Check size={11} className="shrink-0" />
                      <span>
                        {fmtFecha(a.fecha)} — saldo {fmt(a.saldo)} − {fmt(a.aplicado)} →{' '}
                        {a.saldoNuevo <= 0.005 ? <strong>SALDADA</strong> : <>queda {fmt(a.saldoNuevo)}</>}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              {preview.restante > 0 && <p className="text-slate-600 dark:text-slate-400 text-xs">Quedan {fmt(preview.restante)} sin asignar.</p>}
              {preview.aplicadas.length === 0 && (
                <p className="text-amber-700 dark:text-amber-400 text-xs">No hay {esDeudaSub ? 'deudas' : 'facturas'} con saldo pendiente.</p>
              )}
            </div>
          )}

          {hayVinculacion && !excedeNC && !ncMultiple && (
            <div className="rounded-lg border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-900/20 p-3 text-xs">
              <p className="font-semibold text-blue-800 dark:text-blue-300 mb-1">Cómo se aplica sobre el saldo de cada {palabraDoc}:</p>
              <ul className="space-y-0.5">
                {previewVinculadas().map(({ f, saldo, aplicado, saldoNuevo }) => (
                  <li key={f.id} className="flex items-center gap-1.5 text-blue-800 dark:text-blue-400">
                    <Check size={11} className="shrink-0" />
                    <span>
                      {fmtFecha(f.fecha)} — saldo {fmt(saldo)} − {fmt(aplicado)} →{' '}
                      {saldoNuevo <= 0.005 ? <strong>SALDADA</strong> : <>queda {fmt(saldoNuevo)} pendiente</>}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}

      {/* Barra de acciones pegada al pie del formulario. `sticky bottom-0` la
          mantiene visible sin scrollear hasta el final: este formulario llega a
          diez campos y en un teléfono el botón de guardar quedaba fuera de vista. */}
      <div
        className="sticky bottom-0 -mx-4 sm:mx-0 -mb-4 sm:mb-0 px-4 sm:px-0 pt-2 pb-3 sm:pb-0
                      flex gap-2 bg-white dark:bg-slate-800
                      border-t sm:border-t-0 border-slate-200 dark:border-slate-700"
      >
        <button
          type="button"
          onClick={onCancel}
          disabled={saving}
          className="flex-1 min-h-11 bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 py-2 rounded-lg text-sm font-medium hover:bg-slate-200 dark:hover:bg-slate-600 disabled:opacity-40"
        >
          Cancelar
        </button>
        {/* Habilitado aunque falten datos: al tocarlo se marca qué falta. */}
        <button
          type="submit"
          disabled={saving}
          className="flex-1 min-h-11 bg-blue-600 text-white py-2 rounded-lg text-sm font-semibold hover:bg-blue-700 disabled:opacity-60 flex items-center justify-center gap-1.5"
        >
          {saving && <Loader2 size={14} className="animate-spin" />}
          {saving ? 'Guardando...' : 'Guardar'}
        </button>
      </div>
    </form>
  );
}
