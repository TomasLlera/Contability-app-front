import { useState } from 'react';
import { getErrorMsg } from '../../api';
import { Plus } from 'lucide-react';
import toast from 'react-hot-toast';
import { hoy } from './ayudas';

// Carga manual de un comprobante de compra. Percepción IVA e Ingresos Brutos se
// guardan aparte y NO se suman al Imp. Total ni a ningún otro total del comprobante.
export default function CompraManualForm({ onSubmit, onCancel }) {
  const [f, setF] = useState({
    fecha: hoy(),
    tipo: '',
    documento: '',
    nro_doc: '',
    razon_social: '',
    neto_gravado: '',
    iva_21: '',
    total_iva: '',
    imp_total: '',
    percepcion_iva: '',
    ingresos_brutos: '',
  });
  const [saving, setSaving] = useState(false);
  const set = (k, v) => setF(prev => ({ ...prev, [k]: v }));

  const handleSubmit = async e => {
    e.preventDefault();
    if (saving) return;
    if (!f.fecha) {
      toast.error('La fecha es obligatoria');
      return;
    }
    setSaving(true);
    try {
      await onSubmit({ ...f });
    } catch (err) {
      toast.error(getErrorMsg(err));
    } finally {
      setSaving(false);
    }
  };

  const inputCls =
    'w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-600 rounded-lg px-2.5 py-1.5 text-sm text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-blue-500';
  const labelCls = 'block text-xs text-slate-500 dark:text-slate-400 mb-0.5';
  const num = (k, label, extraCls = '') => (
    <div>
      <label className={labelCls}>{label}</label>
      <input
        type="number"
        inputMode="decimal"
        step="0.01"
        value={f[k]}
        onChange={e => set(k, e.target.value)}
        placeholder="0"
        className={`${inputCls} ${extraCls}`}
      />
    </div>
  );
  // Percepciones/IIBB: mismo input que el resto (simétrico), con label violeta que
  // aclara que no suman al Imp. Total. Van arriba del Imp. Total (que se carga último).
  const numV = (k, label) => (
    <div>
      <label className="block text-xs text-violet-500 dark:text-violet-400 mb-0.5">
        {label} <span className="text-violet-400/70">(no suma)</span>
      </label>
      <input
        type="number"
        inputMode="decimal"
        step="0.01"
        value={f[k]}
        onChange={e => set(k, e.target.value)}
        placeholder="0"
        className={`${inputCls} border-violet-200 dark:border-violet-800 focus:ring-violet-500`}
      />
    </div>
  );

  return (
    <form onSubmit={handleSubmit} className="space-y-2.5">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div>
          <label className={labelCls}>Fecha *</label>
          <input type="date" value={f.fecha} onChange={e => set('fecha', e.target.value)} className={inputCls} />
        </div>
        <div>
          <label className={labelCls}>Tipo</label>
          <input type="text" value={f.tipo} onChange={e => set('tipo', e.target.value)} placeholder="Factura A…" className={inputCls} />
        </div>
        <div>
          <label className={labelCls}>Documento</label>
          <input type="text" value={f.documento} onChange={e => set('documento', e.target.value)} placeholder="CUIT…" className={inputCls} />
        </div>
        <div>
          <label className={labelCls}>Nro Doc Emisor</label>
          <input type="text" value={f.nro_doc} onChange={e => set('nro_doc', e.target.value)} className={inputCls} />
        </div>
        <div className="col-span-2">
          <label className={labelCls}>Razón Social</label>
          <input type="text" value={f.razon_social} onChange={e => set('razon_social', e.target.value)} placeholder="Proveedor" className={inputCls} />
        </div>
        {num('neto_gravado', 'Neto Gravado')}
        {num('iva_21', 'IVA 21%')}
        {num('total_iva', 'Total IVA')}
        {/* Percepciones/IIBB simétricas con el resto y arriba del Imp. Total (que va último) */}
        {numV('percepcion_iva', 'Percepción IVA')}
        {numV('ingresos_brutos', 'Ingresos Brutos')}
        {num('imp_total', 'Imp. Total')}
      </div>

      <div className="flex justify-end gap-2">
        <button
          type="button"
          onClick={onCancel}
          className="px-3.5 py-1.5 rounded-lg text-sm border border-slate-300 dark:border-slate-600 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700"
        >
          Cancelar
        </button>
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-1.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium rounded-lg px-3.5 py-1.5 disabled:opacity-40"
        >
          <Plus size={15} /> {saving ? 'Guardando…' : 'Guardar comprobante'}
        </button>
      </div>
    </form>
  );
}
