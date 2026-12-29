import { ChevronDown, ChevronRight, Pencil, Trash2 } from 'lucide-react';

// Clases compartidas por todas las entradas del sidebar.
const NAV_ACTIVO = 'bg-linear-to-b from-blue-500 to-blue-600 text-white shadow-sm shadow-blue-500/30 ring-1 ring-blue-400/30';
const NAV_INACTIVO = 'text-slate-300 hover:bg-slate-700/60 hover:text-white';

export function NavItem({ icon, label, active, onClick, expanded }) {
  const Icon = icon;
  const esGrupo = expanded !== undefined;
  return (
    <button
      onClick={onClick}
      aria-current={active && !esGrupo ? 'page' : undefined}
      aria-expanded={esGrupo ? expanded : undefined}
      className={`press w-full flex items-center gap-2.5 px-3 py-2.5 min-h-11 rounded-lg text-sm font-medium ${active ? NAV_ACTIVO : NAV_INACTIVO}`}
    >
      <Icon size={15} />
      <span className="flex-1 text-left">{label}</span>
      {esGrupo && (expanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />)}
    </button>
  );
}

export function NavSubItem({ label, active, onClick }) {
  return (
    <button
      onClick={onClick}
      aria-current={active ? 'page' : undefined}
      className={`w-full flex items-center gap-2 px-2 py-1.5 min-h-11 lg:min-h-0 rounded-lg text-sm lg:text-xs transition-colors ${
        active ? 'bg-slate-700 text-white' : 'text-slate-400 hover:bg-slate-700/50 hover:text-slate-200'
      }`}
    >
      {label}
    </button>
  );
}

// Fila del árbol Locales/Rubros con editar y borrar. Las acciones son botones hermanos del
// botón principal: anidarlos sería HTML inválido y quedarían fuera del alcance del teclado.
// Con mouse aparecen al pasar por encima y ceden el lugar del contador; en touch están
// siempre, separadas 8px para que sus áreas de 44px no se pisen.
export function SidebarRow({ children, onClick, className, count, onEdit, onDelete, editLabel, deleteLabel, current, ariaExpanded }) {
  return (
    <div className="group relative flex items-center rounded-lg">
      <button
        onClick={onClick}
        aria-current={current ? 'page' : undefined}
        aria-expanded={ariaExpanded}
        className={`flex-1 min-w-0 flex items-center gap-2 rounded-lg transition-colors ${className}`}
      >
        {children}
        <span className="text-xs text-slate-500 [@media(hover:none)]:hidden group-hover:hidden group-focus-within:hidden">{count}</span>
      </button>
      <span className="absolute right-1 flex items-center gap-2 [@media(hover:hover)]:hidden [@media(hover:hover)]:group-hover:flex [@media(hover:hover)]:group-focus-within:flex">
        <button
          type="button"
          aria-label={editLabel}
          title={editLabel}
          onClick={e => {
            e.stopPropagation();
            onEdit();
          }}
          className="tap text-slate-400 hover:text-blue-400 transition-colors p-1 rounded"
        >
          <Pencil size={13} />
        </button>
        <button
          type="button"
          aria-label={deleteLabel}
          title={deleteLabel}
          onClick={e => {
            e.stopPropagation();
            onDelete(e);
          }}
          className="tap text-slate-400 hover:text-red-400 transition-colors p-1 rounded"
        >
          <Trash2 size={13} />
        </button>
      </span>
    </div>
  );
}
