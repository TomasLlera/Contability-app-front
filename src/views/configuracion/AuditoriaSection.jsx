import { useState, useEffect } from 'react';
import { auditApi, rubrosApi, subrubrosApi, getErrorMsg } from '../../api';
import toast from 'react-hot-toast';
import { ChevronRight } from 'lucide-react';
import AuditDetailModal from '../../components/AuditDetailModal';
import InconsistenciasPanel from './InconsistenciasPanel';

export default function AuditoriaSection() {
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [filtroRecurso, setFiltroRecurso] = useState('');
  const [filtroUsuario, setFiltroUsuario] = useState('');
  // ID puntual del recurso: lo fija "Ver historial" desde una inconsistencia.
  const [filtroRecursoId, setFiltroRecursoId] = useState('');
  // 'historial' = registro de cambios · 'inconsistencias' = verificaciones Caja ↔ Subrubros.
  const [vista, setVista] = useState('historial');
  const [detalle, setDetalle] = useState(null);
  const [subrubros, setSubrubros] = useState({}); // id → { nombre, razon_social } para traducir el modal
  const limit = 25;

  // Carga (una vez) un mapa de subrubros para que el modal muestre nombres/proveedor
  // en lugar de IDs crudos. Tolerante a fallos: si falla, el modal cae a "#id".
  useEffect(() => {
    (async () => {
      try {
        const rubros = await rubrosApi.getAll();
        const listas = await Promise.all((rubros || []).map(r => subrubrosApi.getByRubro(r.id).catch(() => [])));
        const map = {};
        for (const lista of listas) for (const s of lista || []) map[s.id] = { nombre: s.nombre, razon_social: s.razon_social };
        setSubrubros(map);
      } catch {
        /* sin lookup: el modal usa #id */
      }
    })();
  }, []);

  // `filtros` permite cargar con valores recién elegidos (el estado todavía no se
  // actualizó en este render).
  const cargar = async (p = page, filtros = {}) => {
    const recurso = filtros.recurso ?? filtroRecurso;
    const recursoId = filtros.recursoId ?? filtroRecursoId;
    setLoading(true);
    try {
      const params = { page: p, limit };
      if (recurso) params.recurso = recurso;
      if (recursoId !== '' && recursoId != null) params.recurso_id = recursoId;
      if (filtroUsuario) params.usuario = filtroUsuario;
      const res = await auditApi.list(params);
      setItems(res.items || []);
      setTotal(res.total || 0);
      setPage(p);
    } catch (err) {
      toast.error(getErrorMsg(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    cargar(1);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const totalPages = Math.max(1, Math.ceil(total / limit));
  const accionColor = a =>
    ({
      create: 'text-green-600 dark:text-green-400',
      update: 'text-blue-600 dark:text-blue-400',
      delete: 'text-red-600 dark:text-red-400',
      login: 'text-slate-500 dark:text-slate-400',
      login_failed: 'text-orange-600 dark:text-orange-400',
    })[a] || 'text-slate-500';

  return (
    <div className="space-y-4">
      <div>
        <h2 className="font-semibold text-slate-800 dark:text-slate-100 mb-0.5">Auditoría</h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          {vista === 'historial' ? `Historial de cambios en el sistema (${total} registros)` : 'Verificaciones de integridad entre la Caja y los subrubros'}
        </p>
      </div>

      <div role="tablist" className="flex gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-700/50 w-full sm:w-auto sm:inline-flex">
        {[
          ['historial', 'Historial'],
          ['inconsistencias', 'Inconsistencias'],
        ].map(([k, l]) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={vista === k}
            onClick={() => setVista(k)}
            className={`flex-1 sm:flex-none min-h-11 sm:min-h-0 px-4 py-1.5 rounded-lg text-sm font-medium transition-colors ${
              vista === k
                ? 'bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 shadow-sm'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
            }`}
          >
            {l}
          </button>
        ))}
      </div>

      {vista === 'inconsistencias' ? (
        <InconsistenciasPanel
          onVerHistorial={(recurso, recursoId) => {
            setFiltroRecurso(recurso || '');
            setFiltroRecursoId(recursoId ?? '');
            setVista('historial');
            cargar(1, { recurso: recurso || '', recursoId: recursoId ?? '' });
          }}
        />
      ) : (
        <>
          {filtroRecursoId !== '' && (
            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span>
                Filtrando por registro <span className="font-mono">#{filtroRecursoId}</span>
              </span>
              <button
                onClick={() => {
                  setFiltroRecursoId('');
                  cargar(1, { recursoId: '' });
                }}
                className="text-blue-600 dark:text-blue-400 hover:underline"
              >
                Quitar
              </button>
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            <input
              type="text"
              placeholder="Filtrar por recurso (ej: movimiento)"
              value={filtroRecurso}
              onChange={e => setFiltroRecurso(e.target.value)}
              className="flex-1 min-w-40 border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-800 dark:text-slate-100 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <input
              type="text"
              placeholder="Usuario"
              value={filtroUsuario}
              onChange={e => setFiltroUsuario(e.target.value)}
              className="flex-1 sm:flex-none sm:w-40 min-w-24 border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-800 dark:text-slate-100 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <button onClick={() => cargar(1)} className="bg-blue-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-blue-700 shrink-0">
              Filtrar
            </button>
          </div>

          {/* Mobile: cards. La fecha completa de es-AR ("31/7/2026, 20:40:15") ya se
          come un tercio del ancho, y con cinco columnas la tabla no entra. */}
          <div className="sm:hidden border border-slate-200 dark:border-slate-700 rounded-lg divide-y divide-slate-100 dark:divide-slate-700 overflow-hidden">
            {loading ? (
              <p className="px-3 py-6 text-center text-slate-500 dark:text-slate-400">Cargando...</p>
            ) : items.length === 0 ? (
              <p className="px-3 py-6 text-center text-slate-500 dark:text-slate-400">Sin registros</p>
            ) : (
              items.map(it => (
                <button
                  key={it._id}
                  onClick={() => setDetalle(it)}
                  className="w-full text-left px-3 py-2.5 min-h-14 flex items-center gap-2 active:bg-slate-50 dark:active:bg-slate-700/40"
                >
                  <div className="flex-1 min-w-0">
                    <p className="text-sm text-slate-700 dark:text-slate-200 truncate">
                      <span className={`font-medium ${accionColor(it.accion)}`}>{it.accion}</span>{' '}
                      <span className="text-slate-500 dark:text-slate-400">{it.recurso}</span>
                      {it.recurso_id != null && <span className="text-blue-600 dark:text-blue-400 font-mono text-xs"> #{it.recurso_id}</span>}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {it.usuario} ·{' '}
                      {new Date(it.fecha).toLocaleString('es-AR', {
                        timeZone: 'America/Argentina/Buenos_Aires',
                        day: '2-digit',
                        month: '2-digit',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </p>
                  </div>
                  <ChevronRight size={16} className="shrink-0 text-slate-300 dark:text-slate-600" />
                </button>
              ))
            )}
          </div>

          <div className="hidden sm:block border border-slate-200 dark:border-slate-700 rounded-lg overflow-hidden">
            <div className="max-h-[65vh] min-h-80 overflow-y-auto overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 dark:bg-slate-700/50 sticky top-0">
                  <tr className="text-xs text-slate-500 dark:text-slate-400 uppercase">
                    <th className="text-left px-3 py-2 font-medium">Fecha</th>
                    <th className="text-left px-3 py-2 font-medium">Usuario</th>
                    <th className="text-left px-3 py-2 font-medium">Acción</th>
                    <th className="text-left px-3 py-2 font-medium">Recurso</th>
                    <th className="text-left px-3 py-2 font-medium">ID</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                  {loading ? (
                    <tr>
                      <td colSpan={5} className="px-3 py-6 text-center text-slate-500 dark:text-slate-400">
                        Cargando...
                      </td>
                    </tr>
                  ) : items.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-3 py-6 text-center text-slate-500 dark:text-slate-400">
                        Sin registros
                      </td>
                    </tr>
                  ) : (
                    items.map(it => (
                      <tr key={it._id} onClick={() => setDetalle(it)} className="cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-700/40">
                        <td className="px-3 py-1.5 text-slate-500 dark:text-slate-400 whitespace-nowrap">
                          {new Date(it.fecha).toLocaleString('es-AR', { timeZone: 'America/Argentina/Buenos_Aires' })}
                        </td>
                        <td className="px-3 py-1.5 text-slate-700 dark:text-slate-200">{it.usuario}</td>
                        <td className={`px-3 py-1.5 font-medium ${accionColor(it.accion)}`}>{it.accion}</td>
                        <td className="px-3 py-1.5 text-slate-600 dark:text-slate-300">{it.recurso}</td>
                        <td className="px-3 py-1.5">
                          <span className="text-blue-600 dark:text-blue-400 font-mono text-xs hover:underline">{it.recurso_id ?? '-'}</span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>
              Página {page} de {totalPages}
            </span>
            <div className="flex gap-1">
              <button
                disabled={page <= 1 || loading}
                onClick={() => cargar(page - 1)}
                className="px-3 py-1 border border-slate-200 dark:border-slate-600 rounded disabled:opacity-50 hover:bg-slate-100 dark:hover:bg-slate-700"
              >
                Anterior
              </button>
              <button
                disabled={page >= totalPages || loading}
                onClick={() => cargar(page + 1)}
                className="px-3 py-1 border border-slate-200 dark:border-slate-600 rounded disabled:opacity-50 hover:bg-slate-100 dark:hover:bg-slate-700"
              >
                Siguiente
              </button>
            </div>
          </div>
        </>
      )}

      {detalle && <AuditDetailModal item={detalle} onClose={() => setDetalle(null)} lookups={{ subrubros }} />}
    </div>
  );
}
