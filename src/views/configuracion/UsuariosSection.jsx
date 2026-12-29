import { useState, useEffect } from 'react';
import { usersApi, authApi, getErrorMsg } from '../../api';
import { confirmar } from '../../utils/confirmar';
import RowActions from '../../components/RowActions';
import toast from 'react-hot-toast';
import { PauseCircle, PlayCircle, Plus, Trash2, KeyRound, Eye, EyeOff, ShieldCheck, ShieldAlert, Crown } from 'lucide-react';
import Skeleton from '../../components/Skeleton';
import MiContrasena from './MiContrasena';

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

export default function UsuariosSection() {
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
