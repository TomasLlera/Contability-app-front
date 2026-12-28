import { EntityIcon } from '../icons';
import { ICON_LIST } from '../iconos';

export default function IconPicker({ value, onPick }) {
  return (
    <div className="grid grid-cols-6 gap-0.5 bg-slate-800 rounded-lg p-1.5">
      {ICON_LIST.map(ic => (
        <button
          key={ic}
          type="button"
          aria-label={ic}
          onClick={() => onPick(ic)}
          className={`flex items-center justify-center p-1.5 rounded hover:bg-slate-600 transition-colors ${value === ic ? 'bg-slate-600 text-white' : 'text-slate-300'}`}
        >
          <EntityIcon value={ic} size={16} />
        </button>
      ))}
    </div>
  );
}
