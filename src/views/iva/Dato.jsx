// Comprobante como card (solo mobile)
// La tabla de compras tiene 11 columnas (14 con el detalle completo): unos 990px
// contra los 351px útiles de un teléfono. Scrollear tres pantallas por fila no es
// leer una tabla, así que debajo de sm cada comprobante se muestra como card con
// los cuatro datos que se consultan siempre —proveedor, fecha, Imp. Total y
// Total IVA— y el resto detrás de un acordeón.
// Fuera de CompraCard: definido adentro, React lo trataría como un tipo nuevo en
// cada render y remontaría toda la lista del acordeón.
export default function Dato({ label, valor, tono = 'text-slate-700 dark:text-slate-200' }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-1">
      <span className="text-xs text-slate-500 dark:text-slate-400 shrink-0">{label}</span>
      <span className={`text-sm tabular-nums text-right ${tono}`}>{valor}</span>
    </div>
  );
}
