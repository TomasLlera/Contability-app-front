import { useState, useEffect } from 'react';
import { auditApi, authApi, backupApi, getErrorMsg } from '../../api';
import { confirmar } from '../../utils/confirmar';
import toast from 'react-hot-toast';
import { Crown, Download, Upload, AlertTriangle } from 'lucide-react';
import InfoTooltip from '../../components/InfoTooltip';

export default function BackupSection() {
  const isSuper = authApi.getRole() === 'superadmin';
  const [exporting, setExporting] = useState(false);
  const [importing, setImporting] = useState(false);
  const [file, setFile] = useState(null);
  const [mode, setMode] = useState('merge');
  const [historial, setHistorial] = useState([]);

  const cargarHistorial = () => {
    auditApi
      .list({ recurso: 'backup_export', limit: 5 })
      .then(r => setHistorial(r.items || []))
      .catch(() => {});
  };
  useEffect(() => {
    if (isSuper) cargarHistorial();
  }, [isSuper]);

  const handleExport = async () => {
    setExporting(true);
    try {
      await backupApi.exportZip();
      toast.success('Backup descargado');
      cargarHistorial();
    } catch (err) {
      toast.error(err?.message || getErrorMsg(err));
    } finally {
      setExporting(false);
    }
  };

  const handleImport = async () => {
    if (!file) {
      toast.error('Elegí un archivo de backup');
      return;
    }
    // Los dos modos pisan datos y por eso los dos confirman: "combinar" sobrescribe los
    // registros con el mismo ID y "reemplazar" borra y carga.
    const ok = await confirmar(
      mode === 'replace'
        ? {
            message: `¿Reemplazar los datos actuales con "${file.name}"?`,
            detail:
              'Se BORRAN los datos actuales de cada módulo incluido en el backup y se cargan los del archivo. Descargá un backup actual antes si no lo hiciste.',
            requireText: 'RESTAURAR',
            confirmLabel: 'Reemplazar datos',
          }
        : {
            message: `¿Importar "${file.name}" combinando con los datos actuales?`,
            detail: 'Los registros con el mismo ID se sobrescriben con los del archivo; el resto se agrega. Descargá un backup actual antes si no lo hiciste.',
            requireText: 'IMPORTAR',
            confirmLabel: 'Importar',
          }
    );
    if (!ok) return;
    setImporting(true);
    try {
      const res = await backupApi.importFile(file, mode);
      const total = Object.keys(res.importado || {}).length;
      toast.success(`Backup importado (${total} módulos)`);
      setFile(null);
    } catch (err) {
      toast.error(err?.message || getErrorMsg(err));
    } finally {
      setImporting(false);
    }
  };

  if (!isSuper) {
    return (
      <div className="space-y-3">
        <h2 className="font-semibold text-slate-800 dark:text-slate-100">Backup y Recuperación</h2>
        <div className="flex items-center gap-2 text-xs text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-lg px-3 py-2">
          <Crown size={14} /> Solo un Super Administrador puede exportar o importar backups.
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div>
        <h2 className="font-semibold text-slate-800 dark:text-slate-100 mb-0.5">Backup y Recuperación</h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">Exportá todos los datos (sectorizados por módulo) o restaurá desde un backup anterior.</p>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-4">
        <div className="flex items-center gap-2 mb-3">
          <Download size={15} className="text-emerald-600 dark:text-emerald-400" />
          <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-200">Exportar backup completo</h3>
          <InfoTooltip
            text="Genera un ZIP con metadata, un JSON por módulo (rubros, movimientos, caja, stock, IVA, configuración, auditoría) y un volcado para reimportar. Los usuarios se exportan sin contraseñas."
            width="w-64"
          />
        </div>
        <button
          onClick={handleExport}
          disabled={exporting}
          className="bg-emerald-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-emerald-700 disabled:opacity-50 flex items-center gap-1.5"
        >
          <Download size={14} /> {exporting ? 'Generando...' : 'Descargar backup (.zip)'}
        </button>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-4">
        <div className="flex items-center gap-2 mb-3">
          <Upload size={15} className="text-blue-600 dark:text-blue-400" />
          <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-200">Importar backup</h3>
          <InfoTooltip text="Subí un .zip o .json generado por esta app. No modifica usuarios ni auditoría." width="w-64" />
        </div>
        {/* Selector de archivo propio: el nativo mostraba "Ningún arch...eleccionado". */}
        <label className="flex items-center gap-3 mb-3 px-3 py-3 rounded-lg border-2 border-dashed border-slate-300 dark:border-slate-600 hover:border-blue-400 dark:hover:border-blue-500 cursor-pointer transition-colors focus-within:ring-2 focus-within:ring-blue-500">
          <Upload size={18} className="text-slate-500 dark:text-slate-400 shrink-0" />
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-medium text-slate-700 dark:text-slate-200 truncate">{file ? file.name : 'Elegir archivo de backup'}</span>
            <span className="block text-xs text-slate-500 dark:text-slate-400">
              {file ? `${(file.size / 1024).toFixed(0)} KB` : '.zip o .json generado por esta app'}
            </span>
          </span>
          <input type="file" accept=".zip,.json,application/zip,application/json" onChange={e => setFile(e.target.files?.[0] || null)} className="sr-only" />
        </label>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={mode}
            onChange={e => setMode(e.target.value)}
            aria-label="Modo de importación"
            className="border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-800 dark:text-slate-100 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="merge">Combinar (sobrescribe por ID)</option>
            <option value="replace">Reemplazar (borra y carga)</option>
          </select>
          {/* Estilo de acción peligrosa: importar pisa datos. */}
          <button
            onClick={handleImport}
            disabled={importing || !file}
            className="min-h-11 sm:min-h-0 border border-red-300 dark:border-red-800 text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/30 px-4 py-2 rounded-lg text-sm font-semibold hover:bg-red-100 dark:hover:bg-red-900/40 disabled:opacity-50 flex items-center gap-1.5"
          >
            <Upload size={14} /> {importing ? 'Importando...' : 'Importar backup'}
          </button>
          <button
            onClick={handleExport}
            disabled={exporting}
            className="min-h-11 sm:min-h-0 text-sm text-emerald-700 dark:text-emerald-400 hover:underline px-2"
          >
            {exporting ? 'Generando…' : 'Descargar backup actual antes'}
          </button>
        </div>
        {mode === 'replace' && (
          <p className="flex items-center gap-1.5 text-xs text-red-600 dark:text-red-400 mt-2">
            <AlertTriangle size={13} /> Reemplazar borra los datos actuales de cada módulo del backup. Hacé un backup nuevo antes.
          </p>
        )}
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-4">
        <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-200 mb-2">Últimos backups exportados</h3>
        {historial.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">Todavía no se exportó ningún backup.</p>
        ) : (
          <ul className="space-y-1.5">
            {historial.map(h => (
              <li key={h._id} className="flex items-center justify-between text-xs">
                <span className="text-slate-600 dark:text-slate-300">
                  {new Date(h.fecha).toLocaleString('es-AR', { timeZone: 'America/Argentina/Buenos_Aires' })}
                </span>
                <span className="text-slate-500 dark:text-slate-400">{h.usuario}</span>
              </li>
            ))}
          </ul>
        )}
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-3 pt-3 border-t border-slate-100 dark:border-slate-700">
          Para backups automáticos de fin de mes, programá un Cron Job (Render) que descargue <code className="text-slate-500">/api/backup/export</code> el
          último día del mes.
        </p>
      </div>
    </div>
  );
}
