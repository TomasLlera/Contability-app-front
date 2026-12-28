export function MetodoBadge({ metodo }) {
  if (metodo === 'efectivo')
    return <span className="text-xs px-2 py-0.5 rounded-full bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400">Efectivo</span>;
  if (metodo === 'transferencia')
    return <span className="text-xs px-2 py-0.5 rounded-full bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400">Transf.</span>;
  return (
    <span className="text-xs px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400 border border-dashed border-amber-300 dark:border-amber-700">
      Sin definir
    </span>
  );
}

// Tipo de comprobante de respaldo del movimiento de origen (campo derivado que el
// backend adjunta desde Movimiento.documento). Los gastos manuales no tienen
// comprobante enlazado y no muestran badge.
export function DocumentoBadge({ documento }) {
  // Los dos en gris: el tipo de comprobante es una etiqueta, no un estado. En
  // ámbar competía con "Sin confirmar", que sí pide acción.
  const cls = 'text-xs leading-[18px] px-1.5 rounded-full bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 font-medium';
  if (documento === 'factura') return <span className={cls}>Factura</span>;
  if (documento === 'remito') return <span className={cls}>Remito</span>;
  return null;
}
