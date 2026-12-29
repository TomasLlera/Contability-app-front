import { Banknote, ArrowLeftRight, HelpCircle } from 'lucide-react';

// Agrupación de la lista de pagos
// Orden fijo de secciones: primero transferencias, después efectivo y al final los
// que todavía no tienen método (auto-sync sin confirmar) para que queden a la vista
// como pendientes de definir.
const GRUPOS_METODO = [
  {
    key: 'transferencia',
    label: 'Transferencias',
    icon: ArrowLeftRight,
    color: 'text-blue-600 dark:text-blue-400',
    bg: 'bg-blue-50 dark:bg-blue-950/30',
    border: 'border-blue-200 dark:border-blue-900',
  },
  {
    key: 'efectivo',
    label: 'Efectivo',
    icon: Banknote,
    color: 'text-green-600 dark:text-green-400',
    bg: 'bg-green-50 dark:bg-green-950/30',
    border: 'border-green-200 dark:border-green-900',
  },
  {
    key: null,
    label: 'Sin método',
    icon: HelpCircle,
    color: 'text-amber-600 dark:text-amber-400',
    bg: 'bg-amber-50 dark:bg-amber-950/30',
    border: 'border-amber-200 dark:border-amber-900',
  },
];

// sensitivity 'base' para que acentos y mayúsculas no rompan el orden
// ("Álvarez" cae junto a "Alvarez").
const collator = new Intl.Collator('es', { sensitivity: 'base', numeric: true });

// Devuelve solo los grupos con ítems, en el orden de GRUPOS_METODO y con cada grupo
// ordenado A-Z por proveedor. No muta ni filtra datos: es puro reordenamiento de
// presentación.
//
// `nombreDe` resuelve el nombre del proveedor (el subrubro vinculado, con fallback al
// concepto). Ordenar por proveedor y NO por el concepto crudo es lo que mantiene
// juntos al remito y a la factura del mismo proveedor en el mismo día: sus conceptos
// difieren ("Remito — X" vs "X"), su proveedor no.
export function agruparPorMetodo(items, nombreDe) {
  const ordenar = (a, b) =>
    collator.compare(nombreDe(a), nombreDe(b)) ||
    // Mismo proveedor: factura primero, remito después. Desempate final por id para
    // que el orden sea estable entre renders.
    (a.documento === 'remito' ? 1 : 0) - (b.documento === 'remito' ? 1 : 0) ||
    a.id - b.id;

  return GRUPOS_METODO.map(g => ({ ...g, items: items.filter(m => (m.metodo || null) === g.key).sort(ordenar) })).filter(g => g.items.length > 0);
}
