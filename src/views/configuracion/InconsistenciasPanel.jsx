import { useState, useEffect } from 'react';
import { auditApi, getErrorMsg } from '../../api';
import toast from 'react-hot-toast';
import { CheckCircle, AlertTriangle, RefreshCw, ChevronRight } from 'lucide-react';

// Verificaciones de integridad Caja ↔ Subrubros (GET /audit/inconsistencias). Solo
// lista: no corrige nada. Cada caso enlaza a su historial de auditoría.
export default function InconsistenciasPanel({ onVerHistorial }) {
  const [data, setData] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [abiertos, setAbiertos] = useState(() => new Set());

  const aplicar = r => {
    setData(r);
    // Se abren solas las que tienen errores.
    setAbiertos(new Set(r.checks.filter(c => c.severidad === 'error' && c.cantidad > 0).map(c => c.key)));
  };

  const revisar = async () => {
    setCargando(true);
    try {
      aplicar(await auditApi.inconsistencias());
    } catch (err) {
      toast.error(getErrorMsg(err));
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    let vivo = true;
    auditApi
      .inconsistencias()
      .then(r => {
        if (vivo) aplicar(r);
      })
      .catch(err => {
        if (vivo) toast.error(getErrorMsg(err));
      })
      .finally(() => {
        if (vivo) setCargando(false);
      });
    return () => {
      vivo = false;
    };
  }, []);

  const toggle = k =>
    setAbiertos(prev => {
      const n = new Set(prev);
      n.has(k) ? n.delete(k) : n.add(k);
      return n;
    });
  const verHistorial = it => {
    if (it.caja_id != null) onVerHistorial('caja', it.caja_id);
    else if (it.pago_id != null) onVerHistorial('', it.pago_id);
    else if (it.factura_id != null) onVerHistorial('', it.factura_id);
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-slate-600 dark:text-slate-300">
          {!data ? (
            'Revisando…'
          ) : data.total_errores === 0 ? (
            <span className="inline-flex items-center gap-1.5 text-green-700 dark:text-green-400">
              <CheckCircle size={15} /> Sin errores de sincronización
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-red-600 dark:text-red-400">
              <AlertTriangle size={15} /> {data.total_errores} error{data.total_errores !== 1 ? 'es' : ''} para revisar
            </span>
          )}
          {data && data.total_avisos > 0 && (
            <span className="text-slate-500 dark:text-slate-400">
              {' '}
              · {data.total_avisos} aviso{data.total_avisos !== 1 ? 's' : ''}
            </span>
          )}
        </p>
        <button
          onClick={revisar}
          disabled={cargando}
          className="min-h-11 sm:min-h-0 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 text-sm text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50 inline-flex items-center gap-1.5"
        >
          <RefreshCw size={14} className={cargando ? 'animate-spin' : ''} /> Revisar ahora
        </button>
      </div>

      {data?.checks.map(c => {
        const abierto = abiertos.has(c.key);
        const tono =
          c.cantidad === 0
            ? 'text-slate-500 dark:text-slate-400'
            : c.severidad === 'error'
              ? 'text-red-600 dark:text-red-400'
              : 'text-amber-600 dark:text-amber-400';
        return (
          <div key={c.key} className="border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden">
            <button
              type="button"
              onClick={() => c.cantidad > 0 && toggle(c.key)}
              disabled={c.cantidad === 0}
              className="w-full min-h-11 flex items-center gap-2 px-3 py-2 text-left hover:bg-slate-50 dark:hover:bg-slate-700/40 disabled:hover:bg-transparent disabled:cursor-default"
            >
              {c.cantidad === 0 ? <CheckCircle size={15} className="text-green-500 shrink-0" /> : <AlertTriangle size={15} className={`${tono} shrink-0`} />}
              <span className="flex-1 min-w-0">
                <span className="block text-sm font-medium text-slate-700 dark:text-slate-200">{c.titulo}</span>
                <span className="block text-xs text-slate-500 dark:text-slate-400">{c.descripcion}</span>
              </span>
              <span className={`text-sm font-semibold tabular-nums ${tono}`}>{c.cantidad}</span>
              {c.cantidad > 0 && (
                <ChevronRight size={15} className={`text-slate-500 dark:text-slate-400 shrink-0 transition-transform ${abierto ? 'rotate-90' : ''}`} />
              )}
            </button>
            {abierto && (
              <ul className="border-t border-slate-100 dark:border-slate-700 divide-y divide-slate-100 dark:divide-slate-700 max-h-80 overflow-y-auto">
                {c.items.map((it, i) => (
                  <li key={i} className="px-3 py-2 flex items-center gap-2 text-xs">
                    <span className="flex-1 min-w-0">
                      <span className="block text-slate-700 dark:text-slate-200 truncate">{it.subrubro || it.concepto || it.usuario || '—'}</span>
                      <span className="block text-slate-500 dark:text-slate-400">{it.detalle}</span>
                    </span>
                    {(it.caja_id != null || it.pago_id != null || it.factura_id != null) && (
                      <button onClick={() => verHistorial(it)} className="shrink-0 min-h-11 sm:min-h-0 px-2 text-blue-600 dark:text-blue-400 hover:underline">
                        Ver historial
                      </button>
                    )}
                  </li>
                ))}
                {c.cantidad > c.items.length && <li className="px-3 py-2 text-xs text-slate-500 dark:text-slate-400">… y {c.cantidad - c.items.length} más</li>}
              </ul>
            )}
          </div>
        );
      })}
    </div>
  );
}
