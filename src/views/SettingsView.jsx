import { useState, useEffect } from 'react';
import { appConfigApi, usersApi, auditApi, rubrosApi, subrubrosApi, authApi, backupApi, cotizacionesApi, getErrorMsg } from '../api';
import { confirmar } from '../utils/confirmar';
import RowActions from '../components/RowActions';
import TableScroll from '../components/TableScroll';
import toast from 'react-hot-toast';
import {
  PauseCircle,
  PlayCircle,
  Mail,
  Bell,
  BellRing,
  Send,
  CheckCircle,
  Clock,
  Globe,
  DollarSign,
  Building2,
  Users,
  Plus,
  Trash2,
  KeyRound,
  Eye,
  EyeOff,
  ShieldCheck,
  ShieldAlert,
  History,
  LayoutDashboard,
  Crown,
  Database,
  Download,
  Upload,
  AlertTriangle,
  RefreshCw,
  ChevronRight,
  Landmark,
} from 'lucide-react';
import AuditDetailModal from '../components/AuditDetailModal';
import InfoTooltip from '../components/InfoTooltip';
import RecordatoriosManager from '../components/RecordatoriosManager';
import BancosManager from '../components/BancosManager';
import Skeleton from '../components/Skeleton';

// Metadatos visuales por rol (jerarquía: superadmin > admin > viewer).
const ROLE_META = {
  superadmin: {
    label: 'Super Admin',
    desc: 'Control total + gestión de usuarios',
    icon: Crown,
    box: 'bg-amber-100 dark:bg-amber-900/40',
    iconCls: 'text-amber-600 dark:text-amber-400',
  },
  admin: {
    label: 'Administrador',
    desc: 'Administra funcionalidades',
    icon: ShieldCheck,
    box: 'bg-blue-100 dark:bg-blue-900/40',
    iconCls: 'text-blue-600 dark:text-blue-400',
  },
  viewer: {
    label: 'Solo lectura',
    desc: 'Acceso limitado (lectura)',
    icon: ShieldAlert,
    box: 'bg-slate-200 dark:bg-slate-600',
    iconCls: 'text-slate-500 dark:text-slate-400',
  },
};

// `ancha`: la sección muestra tablas y necesita más ancho que un formulario.
const SECCIONES = [
  { key: 'alertas', label: 'Alertas', icon: Bell, ready: true },
  { key: 'recordatorios', label: 'Recordatorios', icon: BellRing, ready: true },
  { key: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, ready: true },
  { key: 'bancos', label: 'Bancos', icon: Landmark, ready: true },
  { key: 'usuarios', label: 'Usuarios', icon: Users, ready: true, ancha: true },
  { key: 'auditoria', label: 'Auditoría', icon: History, ready: true, ancha: true },
  { key: 'backup', label: 'Backup', icon: Database, ready: true },
  { key: 'moneda', label: 'Moneda', icon: DollarSign, ready: true },
  { key: 'idioma', label: 'Idioma', icon: Globe, ready: false },
  { key: 'negocio', label: 'Negocio', icon: Building2, ready: false },
];

function AuditoriaSection() {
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

// Verificaciones de integridad Caja ↔ Subrubros (GET /audit/inconsistencias). Solo
// lista: no corrige nada. Cada caso enlaza a su historial de auditoría.
function InconsistenciasPanel({ onVerHistorial }) {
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

function Proximamente({ label }) {
  return (
    <div className="flex flex-col items-center justify-center h-48 text-center">
      <p className="text-2xl mb-3">🚧</p>
      <p className="font-semibold text-slate-600 dark:text-slate-300">{label}</p>
      <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">Próximamente</p>
    </div>
  );
}

function DashboardSection() {
  const [rubros, setRubros] = useState(null);
  const [seleccion, setSeleccion] = useState([]); // rubro_ids elegidos
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    Promise.all([rubrosApi.getAll(), appConfigApi.get()])
      .then(([rs, cfg]) => {
        setRubros(rs);
        setSeleccion(cfg.dashboard_tablas || []);
      })
      .catch(err => toast.error(getErrorMsg(err)));
  }, []);

  const toggle = id => {
    setSeleccion(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]));
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await appConfigApi.update({ dashboard_tablas: seleccion });
      toast.success('Dashboard actualizado');
    } catch (err) {
      toast.error(getErrorMsg(err));
    } finally {
      setSaving(false);
    }
  };

  if (rubros === null) return <Skeleton variante="lista" filas={3} />;

  return (
    <div className="space-y-5">
      <div>
        <h2 className="font-semibold text-slate-800 dark:text-slate-100 mb-0.5">Tablas del dashboard</h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Elegí qué rubros mostrar como tablas de "Saldos mensuales". Cada uno incluye su gráfico. Si no elegís ninguno, se muestra Proveedores por defecto.
        </p>
      </div>

      {rubros.length === 0 ? (
        <p className="text-sm text-slate-500 dark:text-slate-400">No hay rubros creados todavía.</p>
      ) : (
        <div className="space-y-1.5">
          {rubros.map(r => {
            const checked = seleccion.includes(r.id);
            return (
              <label
                key={r.id}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-xl border cursor-pointer transition-colors ${
                  checked
                    ? 'border-blue-300 dark:border-blue-700 bg-blue-50 dark:bg-blue-900/20'
                    : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700/40'
                }`}
              >
                <input type="checkbox" checked={checked} onChange={() => toggle(r.id)} className="w-4 h-4 rounded accent-blue-600" />
                <span className="text-sm font-medium text-slate-700 dark:text-slate-200 flex-1">{r.nombre}</span>
              </label>
            );
          })}
        </div>
      )}

      <button
        onClick={handleSave}
        disabled={saving}
        className="inline-flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium px-4 py-2 rounded-lg transition-colors disabled:opacity-60"
      >
        <CheckCircle size={15} />
        {saving ? 'Guardando...' : 'Guardar'}
      </button>
    </div>
  );
}

function AlertasSection() {
  const [config, setConfig] = useState(null);
  const [email, setEmail] = useState('');
  const [activas, setActivas] = useState(false);
  const [dias, setDias] = useState(7);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);

  useEffect(() => {
    appConfigApi.get().then(cfg => {
      setConfig(cfg);
      setEmail(cfg.email_alertas || '');
      setActivas(cfg.alertas_activas || false);
      setDias(cfg.dias_anticipacion || 7);
    });
  }, []);

  const handleSave = async () => {
    setSaving(true);
    try {
      await appConfigApi.update({ email_alertas: email.trim(), alertas_activas: activas, dias_anticipacion: Number(dias) });
      toast.success('Configuración guardada');
    } catch (err) {
      toast.error(getErrorMsg(err));
    } finally {
      setSaving(false);
    }
  };

  const handleTestEmail = async () => {
    if (!email.trim()) {
      toast.error('Ingresá un email primero');
      return;
    }
    setTesting(true);
    try {
      await appConfigApi.update({ email_alertas: email.trim(), alertas_activas: activas, dias_anticipacion: Number(dias) });
      const res = await appConfigApi.testEmail();
      toast.success(res.message);
    } catch (err) {
      toast.error(getErrorMsg(err));
    } finally {
      setTesting(false);
    }
  };

  if (!config) return <Skeleton variante="lista" filas={3} />;

  return (
    <div className="space-y-5">
      <div>
        <h2 className="font-semibold text-slate-800 dark:text-slate-100 mb-0.5">Alertas por email</h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">Recibí un email cuando haya facturas por vencer</p>
      </div>

      <div className="space-y-4">
        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">Email de destino</label>
          <input
            type="email"
            value={email}
            onChange={e => setEmail(e.target.value)}
            placeholder="ejemplo@mail.com"
            className="w-full border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-800 dark:text-slate-100 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 placeholder-slate-400"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
            <Clock size={12} className="inline mr-1" />
            Días de anticipación
          </label>
          <select
            value={dias}
            onChange={e => setDias(e.target.value)}
            className="w-full border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-800 dark:text-slate-100 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            {[3, 5, 7, 10, 14, 30].map(d => (
              <option key={d} value={d}>
                {d} días antes del vencimiento
              </option>
            ))}
          </select>
        </div>

        <label className="flex items-center gap-3 cursor-pointer select-none">
          <div
            onClick={() => setActivas(v => !v)}
            className={`relative w-10 h-5 rounded-full transition-colors ${activas ? 'bg-blue-600' : 'bg-slate-300 dark:bg-slate-600'}`}
          >
            <div className={`absolute top-0.5 w-4 h-4 bg-white rounded-full shadow transition-transform ${activas ? 'translate-x-5' : 'translate-x-0.5'}`} />
          </div>
          <div className="flex items-center gap-1.5">
            <Bell size={13} className={activas ? 'text-blue-600' : 'text-slate-500 dark:text-slate-400'} />
            <span className="text-sm text-slate-700 dark:text-slate-300">{activas ? 'Alertas activadas' : 'Alertas desactivadas'}</span>
          </div>
        </label>
      </div>

      <div className="flex gap-2 pt-4 border-t border-slate-100 dark:border-slate-700">
        <button
          onClick={handleSave}
          disabled={saving}
          className="flex-1 bg-blue-600 text-white py-2 rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-50 flex items-center justify-center gap-1.5"
        >
          <CheckCircle size={14} />
          {saving ? 'Guardando...' : 'Guardar'}
        </button>
        <button
          onClick={handleTestEmail}
          disabled={testing || !email.trim()}
          className="flex-1 bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 py-2 rounded-lg text-sm font-medium hover:bg-slate-200 dark:hover:bg-slate-600 disabled:opacity-50 flex items-center justify-center gap-1.5"
        >
          <Send size={14} />
          {testing ? 'Enviando...' : 'Enviar prueba'}
        </button>
      </div>
      <p className="text-xs text-slate-500 dark:text-slate-400">"Enviar prueba" manda un email ahora con los vencimientos actuales.</p>
    </div>
  );
}

// Cambio de la PROPIA contraseña (admin y superadmin). Pide la actual. El backend
// cierra las demás sesiones y devuelve un token nuevo: este dispositivo sigue adentro.
function MiContrasena() {
  const [actual, setActual] = useState('');
  const [nueva, setNueva] = useState('');
  const [repetir, setRepetir] = useState('');
  const [ver, setVer] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const cls =
    'w-full border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-800 dark:text-slate-100 rounded-lg px-3 py-2 min-h-11 sm:min-h-0 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500';

  const guardar = async e => {
    e.preventDefault();
    if (!actual) {
      toast.error('Ingresá tu contraseña actual');
      return;
    }
    if (nueva.length < 6) {
      toast.error('La nueva debe tener al menos 6 caracteres');
      return;
    }
    if (nueva !== repetir) {
      toast.error('Las contraseñas nuevas no coinciden');
      return;
    }
    setGuardando(true);
    try {
      const r = await usersApi.changeOwnPassword(actual, nueva);
      if (r?.token) localStorage.setItem('token', r.token);
      setActual('');
      setNueva('');
      setRepetir('');
      toast.success('Contraseña actualizada. Se cerraron tus sesiones en otros dispositivos.');
    } catch (err) {
      toast.error(getErrorMsg(err));
    } finally {
      setGuardando(false);
    }
  };

  return (
    <form onSubmit={guardar} className="rounded-xl border border-slate-200 dark:border-slate-700 p-4 space-y-3">
      <div className="flex items-center gap-2">
        <KeyRound size={15} className="text-blue-600 dark:text-blue-400" />
        <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100">Mi contraseña</h3>
        <span className="text-xs text-slate-500 dark:text-slate-400">· {authApi.getUsuario()}</span>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        <input
          type={ver ? 'text' : 'password'}
          className={cls}
          placeholder="Contraseña actual"
          autoComplete="current-password"
          aria-label="Contraseña actual"
          value={actual}
          onChange={e => setActual(e.target.value)}
        />
        <input
          type={ver ? 'text' : 'password'}
          className={cls}
          placeholder="Nueva (mín. 6)"
          autoComplete="new-password"
          aria-label="Contraseña nueva"
          value={nueva}
          onChange={e => setNueva(e.target.value)}
        />
        <input
          type={ver ? 'text' : 'password'}
          className={cls}
          placeholder="Repetir la nueva"
          autoComplete="new-password"
          aria-label="Repetir la contraseña nueva"
          value={repetir}
          onChange={e => setRepetir(e.target.value)}
        />
      </div>
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setVer(v => !v)}
          className="min-h-11 sm:min-h-0 text-xs text-slate-500 dark:text-slate-400 hover:underline inline-flex items-center gap-1"
        >
          {ver ? <EyeOff size={12} /> : <Eye size={12} />} {ver ? 'Ocultar' : 'Mostrar'}
        </button>
        <button
          type="submit"
          disabled={guardando}
          className="min-h-11 sm:min-h-9 px-4 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 disabled:opacity-50"
        >
          {guardando ? 'Guardando…' : 'Cambiar contraseña'}
        </button>
      </div>
    </form>
  );
}

function UsuariosSection() {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [nuevoUser, setNuevoUser] = useState('');
  const [nuevoPass, setNuevoPass] = useState('');
  const [nuevoRole, setNuevoRole] = useState('viewer');
  const [showPass, setShowPass] = useState(false);
  const [saving, setSaving] = useState(false);
  const [changingPassId, setChangingPassId] = useState(null);
  const [newPassValue, setNewPassValue] = useState('');

  const isSuper = authApi.getRole() === 'superadmin';

  const cargar = () =>
    usersApi
      .getAll()
      .then(setUsers)
      .finally(() => setLoading(false));
  useEffect(() => {
    cargar();
  }, []);

  const handleCreate = async () => {
    if (!nuevoUser.trim() || !nuevoPass.trim()) {
      toast.error('Completá usuario y contraseña');
      return;
    }
    if (nuevoPass.length < 6) {
      toast.error('La contraseña debe tener al menos 6 caracteres');
      return;
    }
    setSaving(true);
    try {
      await usersApi.create(nuevoUser.trim(), nuevoPass, nuevoRole);
      toast.success('Usuario creado');
      setNuevoUser('');
      setNuevoPass('');
      cargar();
    } catch (err) {
      toast.error(getErrorMsg(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async u => {
    const ok = await confirmar({
      message: `¿Eliminar el usuario "${u.usuario}"?`,
      detail: 'Pierde el acceso de inmediato. Si solo querés suspenderlo, usá "Pausar". No se puede deshacer.',
      confirmLabel: 'Eliminar usuario',
    });
    if (!ok) return;
    const id = u.id;
    try {
      await usersApi.delete(id);
      toast.success('Usuario eliminado');
      cargar();
    } catch (err) {
      toast.error(getErrorMsg(err));
    }
  };

  // Cambiar el rol cambia qué puede hacer esa persona: se confirma primero.
  const handleChangeRole = async (u, role) => {
    if (role === u.role) return;
    const de = (ROLE_META[u.role] || ROLE_META.viewer).label;
    const a = (ROLE_META[role] || ROLE_META.viewer).label;
    const ok = await confirmar({
      message: `¿Cambiar el rol de "${u.usuario}" de ${de} a ${a}?`,
      detail: (ROLE_META[role] || ROLE_META.viewer).desc,
      confirmLabel: 'Cambiar rol',
      dangerous: false,
    });
    if (!ok) return;
    const id = u.id;
    try {
      await usersApi.update(id, { role });
      toast.success('Rol actualizado');
      cargar();
    } catch (err) {
      toast.error(getErrorMsg(err));
    }
  };

  const handleToggleActivo = async u => {
    if (u.activo !== false) {
      const ok = await confirmar({
        message: `¿Pausar el acceso de "${u.usuario}"?`,
        detail: 'No va a poder iniciar sesión hasta que lo actives de nuevo.',
        confirmLabel: 'Pausar',
        dangerous: false,
      });
      if (!ok) return;
    }
    try {
      await usersApi.update(u.id, { activo: !u.activo });
      toast.success(u.activo ? 'Usuario desactivado' : 'Usuario activado');
      cargar();
    } catch (err) {
      toast.error(getErrorMsg(err));
    }
  };

  const handleChangePass = async id => {
    if (!newPassValue || newPassValue.length < 6) {
      toast.error('Mínimo 6 caracteres');
      return;
    }
    try {
      await usersApi.changePassword(id, newPassValue);
      setChangingPassId(null);
      setNewPassValue('');
      // Cambiar la contraseña cierra las sesiones abiertas de ese usuario (el backend
      // invalida sus tokens). Si es la propia, se vuelve al login con aviso en vez
      // de que la próxima acción falle sin explicación.
      if (Number(id) === Number(authApi.getUserId())) {
        toast.success('Contraseña actualizada. Volvé a iniciar sesión con la nueva.');
        setTimeout(() => {
          authApi.logout();
          window.location.href = '/';
        }, 1500);
      } else {
        toast.success('Contraseña actualizada. Se cerraron las sesiones abiertas de ese usuario.');
      }
    } catch (err) {
      toast.error(getErrorMsg(err));
    }
  };

  if (loading) return <Skeleton variante="lista" filas={3} />;

  return (
    <div className="space-y-5">
      <div>
        <h2 className="font-semibold text-slate-800 dark:text-slate-100 mb-0.5">Usuarios</h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          {isSuper ? 'Gestioná quién puede acceder y con qué permisos' : 'Listado de usuarios del sistema'}
        </p>
      </div>

      {/* Admin y superadmin cambian su propia contraseña; la de los demás, solo el superadmin. */}
      {['admin', 'superadmin'].includes(authApi.getRole()) && <MiContrasena />}

      {!isSuper && (
        <div className="flex items-center gap-2 text-xs text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-lg px-3 py-2">
          <Crown size={14} /> Solo un Super Administrador puede crear usuarios, editarlos y cambiar contraseñas ajenas.
        </div>
      )}

      <div className="space-y-2">
        {users.map(u => {
          const meta = ROLE_META[u.role] || ROLE_META.viewer;
          const Icon = meta.icon;
          return (
            <div
              key={u.id}
              className={`flex flex-wrap items-center gap-x-3 gap-y-2 p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-700/40 ${u.activo === false ? 'opacity-60' : ''}`}
            >
              <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${meta.box}`}>
                <Icon size={14} className={meta.iconCls} />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-slate-800 dark:text-slate-100 truncate flex items-center gap-1.5">
                  {u.usuario}
                  {u.activo === false && (
                    <span className="text-xs uppercase tracking-wide bg-slate-200 dark:bg-slate-600 text-slate-500 dark:text-slate-300 px-1.5 py-0.5 rounded">
                      Inactivo
                    </span>
                  )}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">{meta.label}</p>
              </div>

              {isSuper && changingPassId === u.id ? (
                <div className="flex items-center gap-1.5 w-full sm:w-auto">
                  <input
                    type="password"
                    value={newPassValue}
                    onChange={e => setNewPassValue(e.target.value)}
                    placeholder="Nueva contraseña"
                    aria-label={`Nueva contraseña para ${u.usuario}`}
                    autoComplete="new-password"
                    autoFocus
                    className="flex-1 sm:flex-none sm:w-44 min-w-0 border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-800 dark:text-slate-100 rounded-lg px-2.5 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  <button
                    onClick={() => handleChangePass(u.id)}
                    className="min-h-11 sm:min-h-9 text-sm bg-blue-600 text-white px-3 rounded-lg hover:bg-blue-700"
                  >
                    Guardar
                  </button>
                  <button
                    onClick={() => {
                      setChangingPassId(null);
                      setNewPassValue('');
                    }}
                    aria-label="Cancelar"
                    className="min-w-11 min-h-11 sm:min-h-9 text-slate-500 hover:text-slate-700"
                  >
                    ✕
                  </button>
                </div>
              ) : isSuper ? (
                <div className="flex items-center gap-2 shrink-0 w-full sm:w-auto justify-end">
                  <select
                    value={u.role}
                    onChange={e => handleChangeRole(u, e.target.value)}
                    aria-label={`Rol de ${u.usuario}`}
                    title="Cambiar rol"
                    className="text-sm border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-lg px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="superadmin">Super Admin</option>
                    <option value="admin">Administrador</option>
                    <option value="viewer">Solo lectura</option>
                  </select>
                  {/* Mobile/touch: menú ⋮ con etiquetas. Desktop: acciones en línea. */}
                  <RowActions
                    title={u.usuario}
                    iconGap="gap-1"
                    acciones={[
                      {
                        key: 'activo',
                        label: u.activo === false ? 'Activar acceso' : 'Pausar acceso',
                        icon: u.activo === false ? <PlayCircle size={16} /> : <PauseCircle size={16} />,
                        onClick: () => handleToggleActivo(u),
                      },
                      {
                        key: 'pass',
                        label: 'Cambiar contraseña',
                        icon: <KeyRound size={16} />,
                        onClick: () => {
                          setChangingPassId(u.id);
                          setNewPassValue('');
                        },
                      },
                      {
                        key: 'borrar',
                        label: 'Eliminar usuario',
                        icon: <Trash2 size={16} />,
                        tone: 'danger',
                        onClick: () => handleDelete(u),
                        className:
                          'p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/30 transition-colors shrink-0 ml-2',
                      },
                    ]}
                  />
                </div>
              ) : null}
            </div>
          );
        })}
      </div>

      {isSuper && (
        <div className="pt-4 border-t border-slate-100 dark:border-slate-700 space-y-3">
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wide">Nuevo usuario</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input
              value={nuevoUser}
              onChange={e => setNuevoUser(e.target.value)}
              placeholder="Usuario"
              aria-label="Usuario"
              autoComplete="off"
              className="border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-800 dark:text-slate-100 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 placeholder-slate-400"
            />
            <div className="relative">
              <input
                type={showPass ? 'text' : 'password'}
                value={nuevoPass}
                onChange={e => setNuevoPass(e.target.value)}
                placeholder="Contraseña (mín. 6)"
                aria-label="Contraseña (mínimo 6 caracteres)"
                autoComplete="new-password"
                className="w-full border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-800 dark:text-slate-100 rounded-lg px-3 py-2 pr-8 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 placeholder-slate-400"
              />
              <button
                type="button"
                onClick={() => setShowPass(v => !v)}
                aria-label={showPass ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                className="absolute right-0 top-1/2 -translate-y-1/2 w-10 h-10 flex items-center justify-center text-slate-500"
              >
                {showPass ? <EyeOff size={14} /> : <Eye size={14} />}
              </button>
            </div>
          </div>
          <div className="flex gap-2">
            <select
              value={nuevoRole}
              onChange={e => setNuevoRole(e.target.value)}
              aria-label="Rol del nuevo usuario"
              className="flex-1 border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-800 dark:text-slate-100 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="viewer">Solo lectura</option>
              <option value="admin">Administrador</option>
              <option value="superadmin">Super Admin</option>
            </select>
            <button
              onClick={handleCreate}
              disabled={saving}
              className="bg-blue-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-50 flex items-center gap-1.5"
            >
              <Plus size={14} /> {saving ? 'Creando...' : 'Crear'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function BackupSection() {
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

// Formato de cotización: 2 decimales, sin símbolo (la moneda va en el encabezado de la columna).
const fmtCotiz = n => (n == null ? '—' : new Intl.NumberFormat('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n));

const fmtFecha = iso => {
  if (!iso) return null;
  const d = new Date(iso);
  if (isNaN(d)) return null;
  return d.toLocaleString('es-AR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
};

// Un color por cotización: la barra lateral las hace distinguibles de un vistazo sin leer el nombre.
const COTIZ_COLOR = {
  oficial: { barra: 'bg-blue-500', fondo: 'bg-blue-50/70 dark:bg-blue-900/20', texto: 'text-blue-700 dark:text-blue-300' },
  blue: { barra: 'bg-indigo-500', fondo: 'bg-indigo-50/60 dark:bg-indigo-900/15', texto: 'text-indigo-700 dark:text-indigo-300' },
  bolsa: { barra: 'bg-violet-500', fondo: 'bg-violet-50/60 dark:bg-violet-900/15', texto: 'text-violet-700 dark:text-violet-300' },
  contadoconliqui: { barra: 'bg-fuchsia-500', fondo: 'bg-fuchsia-50/60 dark:bg-fuchsia-900/15', texto: 'text-fuchsia-700 dark:text-fuchsia-300' },
  tarjeta: { barra: 'bg-amber-500', fondo: 'bg-amber-50/60 dark:bg-amber-900/15', texto: 'text-amber-700 dark:text-amber-300' },
  mayorista: { barra: 'bg-cyan-500', fondo: 'bg-cyan-50/60 dark:bg-cyan-900/15', texto: 'text-cyan-700 dark:text-cyan-300' },
  euro: { barra: 'bg-emerald-500', fondo: 'bg-emerald-50/60 dark:bg-emerald-900/15', texto: 'text-emerald-700 dark:text-emerald-300' },
};

function FilaCotizacion({ clave, nombre, compra, venta, actualizado }) {
  const c = COTIZ_COLOR[clave] ?? COTIZ_COLOR.oficial;
  return (
    <div className={`relative grid grid-cols-[1fr_auto_auto] items-center gap-2 pl-4 pr-3 py-1.5 rounded-lg overflow-hidden ${c.fondo}`}>
      <span className={`absolute left-0 inset-y-0 w-1 ${c.barra}`} />
      <div className="flex items-baseline gap-2 min-w-0">
        <span className={`text-sm font-semibold truncate ${c.texto}`}>{nombre}</span>
        {actualizado && <span className="text-xs text-slate-500 dark:text-slate-400 shrink-0">{fmtFecha(actualizado)}</span>}
      </div>
      <span className="text-sm font-semibold text-rose-600 dark:text-rose-400 tabular-nums w-20 text-right">{fmtCotiz(compra)}</span>
      <span className="text-sm font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums w-20 text-right">{fmtCotiz(venta)}</span>
    </div>
  );
}

function MonedaSection() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [cargando, setCargando] = useState(true);

  const cargar = async (refresh = false) => {
    setCargando(true);
    setError('');
    try {
      setData(await cotizacionesApi.get(refresh));
      setError('');
    } catch (err) {
      setError(getErrorMsg(err));
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    (async () => {
      try {
        setData(await cotizacionesApi.get());
      } catch (err) {
        setError(getErrorMsg(err));
      } finally {
        setCargando(false);
      }
    })();
  }, []);

  return (
    <div className="space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
            Cotizaciones
            <InfoTooltip
              text="Valores de referencia del mercado argentino tomados de dolarapi.com. Se actualizan solos cada 5 minutos; el botón fuerza una consulta nueva. No afectan los montos cargados en la app."
              width="w-72"
            />
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">Dólar y euro, compra y venta.</p>
        </div>
        <button
          onClick={() => cargar(true)}
          disabled={cargando}
          className="shrink-0 flex items-center gap-1.5 text-xs font-medium px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-600 disabled:opacity-50 transition-colors"
        >
          <RefreshCw size={13} className={cargando ? 'animate-spin' : ''} />
          Actualizar
        </button>
      </div>

      {error && !data ? (
        <div className="flex items-center gap-2 text-sm text-red-600 dark:text-red-400 px-3 py-2.5 rounded-lg border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-950/30">
          <AlertTriangle size={14} className="shrink-0" /> {error}
        </div>
      ) : !data ? (
        <div className="flex items-center justify-center h-40 text-slate-500 dark:text-slate-400 text-sm">Cargando cotizaciones...</div>
      ) : (
        <>
          {data.desactualizado && (
            <p className="flex items-center gap-1.5 text-xs text-amber-700 dark:text-amber-400">
              <AlertTriangle size={13} /> No se pudo contactar la fuente. Mostrando la última cotización obtenida.
            </p>
          )}

          <div className="grid grid-cols-[1fr_auto_auto] gap-2 pl-4 pr-3 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            <span>Moneda</span>
            <span className="w-20 text-right text-rose-400 dark:text-rose-500">Compra</span>
            <span className="w-20 text-right text-emerald-500 dark:text-emerald-600">Venta</span>
          </div>

          <div className="space-y-1">
            {data.dolar?.map(d => (
              <FilaCotizacion key={d.clave} {...d} />
            ))}
            {data.euro && <FilaCotizacion {...data.euro} clave="euro" nombre="Euro oficial" />}
          </div>

          <p className="text-xs text-slate-500 dark:text-slate-400 pt-2 border-t border-slate-100 dark:border-slate-700">
            Fuente: dolarapi.com{data.consultado ? ` · consultado ${fmtFecha(data.consultado)}` : ''}
          </p>
        </>
      )}
    </div>
  );
}

export default function SettingsView() {
  const [seccion, setSeccion] = useState('alertas');
  const activa = SECCIONES.find(s => s.key === seccion);

  return (
    <div className={`mx-auto transition-[max-width] duration-200 ${activa?.ancha ? 'max-w-6xl' : 'max-w-3xl'}`}>
      <div className="flex flex-col sm:flex-row bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl overflow-hidden">
        {/* Secciones: tabs horizontales con scroll en mobile, barra lateral en desktop.
            Fija, la barra de 11rem no deja ancho usable al contenido en un celular. */}
        {/* TableScroll aporta el degradé en el borde cuando quedan tabs a la derecha:
            sin él, "Dashboard" cortado no parecía scrolleable. */}
        <TableScroll hint={null} className="shrink-0 sm:w-44 border-b sm:border-b-0 sm:border-r border-slate-100 dark:border-slate-700">
          <nav aria-label="Secciones de configuración" className="flex sm:flex-col sm:py-2">
            {SECCIONES.map(s => {
              const Icon = s.icon;
              const isActive = seccion === s.key;
              return (
                <button
                  key={s.key}
                  onClick={() => setSeccion(s.key)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`shrink-0 sm:w-full flex items-center gap-2.5 px-4 py-2.5 min-h-11 text-sm whitespace-nowrap transition-colors text-left ${
                    isActive
                      ? 'bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400 font-medium border-b-2 sm:border-b-0 sm:border-r-2 border-blue-600 dark:border-blue-400 sm:-mr-px'
                      : 'text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-700/50 hover:text-slate-700 dark:hover:text-slate-200'
                  }`}
                >
                  <Icon size={15} className="shrink-0" />
                  <span className="sm:flex-1">{s.label}</span>
                  {!s.ready && <span className="text-xs bg-slate-100 dark:bg-slate-700 text-slate-500 dark:text-slate-400 px-1 rounded">pronto</span>}
                </button>
              );
            })}
          </nav>
        </TableScroll>

        <div className="flex-1 min-w-0 p-4 sm:p-6">
          {activa?.key === 'alertas' ? (
            <AlertasSection />
          ) : activa?.key === 'recordatorios' ? (
            <RecordatoriosManager />
          ) : activa?.key === 'dashboard' ? (
            <DashboardSection />
          ) : activa?.key === 'usuarios' ? (
            <UsuariosSection />
          ) : activa?.key === 'auditoria' ? (
            <AuditoriaSection />
          ) : activa?.key === 'backup' ? (
            <BackupSection />
          ) : activa?.key === 'moneda' ? (
            <MonedaSection />
          ) : activa?.key === 'bancos' ? (
            <BancosManager isAdmin={authApi.getRole() !== 'viewer'} />
          ) : (
            <Proximamente label={activa?.label} />
          )}
        </div>
      </div>
    </div>
  );
}
