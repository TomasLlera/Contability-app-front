import { useState } from 'react';
import { authApi } from '../api';
import TableScroll from '../components/TableScroll';
import { Bell, BellRing, Globe, DollarSign, Building2, Users, History, LayoutDashboard, Database, Landmark } from 'lucide-react';
import RecordatoriosManager from '../components/RecordatoriosManager';
import BancosManager from '../components/BancosManager';
import AuditoriaSection from './configuracion/AuditoriaSection';
import DashboardSection from './configuracion/DashboardSection';
import AlertasSection from './configuracion/AlertasSection';
import UsuariosSection from './configuracion/UsuariosSection';
import BackupSection from './configuracion/BackupSection';
import MonedaSection from './configuracion/MonedaSection';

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

function Proximamente({ label }) {
  return (
    <div className="flex flex-col items-center justify-center h-48 text-center">
      <p className="text-2xl mb-3">🚧</p>
      <p className="font-semibold text-slate-600 dark:text-slate-300">{label}</p>
      <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">Próximamente</p>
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
