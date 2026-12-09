import React, { useEffect, useState } from 'react';
import { formatColombiaTime, useAppStore } from '../../store/appStore';
import { AdminSection } from '../../types';
import { BrandLogo } from '../BrandLogo';
import { PWAInstallButton } from '../PWAInstallModal';
import { resolveAdminRoleLabel } from '../../utils/adminManagement';

interface AdminLayoutProps {
  activeSection: AdminSection;
  onNavigate: (section: AdminSection) => void;
  title: string;
  topAction?: React.ReactNode;
  children: React.ReactNode;
}

const PRIMARY_NAV: { id: AdminSection; label: string; icon: string }[] = [
  { id: 'dashboard', label: 'Control', icon: 'dashboard' },
  { id: 'empleados', label: 'Empleados', icon: 'groups' },
  { id: 'asistencia', label: 'Asistencia', icon: 'qr_code_scanner' },
  { id: 'horarios', label: 'Horarios', icon: 'schedule' },
  { id: 'proyectos', label: 'Proyectos', icon: 'carpenter' },
  { id: 'pausas', label: 'Pausas activas', icon: 'coffee' },
  { id: 'horas-extras', label: 'Horas extras', icon: 'more_time' },
  { id: 'informes', label: 'Informes', icon: 'assessment' },
  { id: 'nomina', label: 'Nómina', icon: 'payments' },
];

const SECONDARY_NAV: { id: AdminSection; label: string; icon: string }[] = [
  { id: 'auditoria', label: 'Auditoría', icon: 'history_edu' },
  { id: 'configuracion', label: 'Configuración', icon: 'settings' },
];

export function AdminLayout({
  activeSection,
  onNavigate,
  title,
  topAction,
  children,
}: AdminLayoutProps) {
  const { session, employees, logout, switchToRoleView } = useAppStore();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [clockLabel, setClockLabel] = useState(() => formatColombiaTime(new Date()));

  const adminRoleLabel = resolveAdminRoleLabel(session?.adminRole, session?.email);
  const adminName = session?.displayName || adminRoleLabel;
  const adminEmail = session?.email || '';
  const adminInitials =
    adminName
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() || '')
      .join('') || 'ST';

  useEffect(() => {
    const id = setInterval(() => {
      setClockLabel(formatColombiaTime(new Date()));
    }, 15000);
    return () => clearInterval(id);
  }, []);

  const handleNavClick = (section: AdminSection) => {
    onNavigate(section);
    setMobileMenuOpen(false);
  };

  const sidebarContent = (
    <>
      <div className="p-gutter-md flex flex-col gap-gutter-lg">
        {/* Brand Header */}
        <div className="flex items-center gap-gutter-sm px-gutter-xs">
          <BrandLogo className="w-10 h-10 rounded" />
          <div className="min-w-0">
            <p className="font-headline text-title-lg text-light-primary leading-tight">
              Maderacolor&apos;s
            </p>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Control Empresarial
            </p>
          </div>
        </div>

        {/* Primary Navigation */}
        <nav aria-label="Menú administrativo" className="flex flex-col gap-gutter-xs">
          {PRIMARY_NAV.map((item) => {
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                className={`w-full text-left flex items-center gap-gutter-sm px-gutter-sm py-2.5 rounded transition-colors duration-150 ${
                  active
                    ? 'bg-light-primary text-light-on-primary'
                    : 'text-light-on-surface-variant hover:bg-light-surface-container-low hover:text-light-on-surface'
                }`}
              >
                <span
                  className={`material-symbols-outlined text-title-md ${
                    active ? 'material-symbols-filled' : ''
                  }`}
                  aria-hidden="true"
                >
                  {item.icon}
                </span>
                <span className={`font-body whitespace-nowrap ${active ? 'text-label-lg' : 'text-body-md'}`}>
                  {item.label}
                </span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Secondary Admin Links */}
      <div className="p-gutter-md border-t border-light-outline-variant flex flex-col gap-gutter-xs">
        {SECONDARY_NAV.map((item) => {
          const active = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNavClick(item.id)}
              className={`w-full text-left flex items-center gap-gutter-sm px-gutter-sm py-2 rounded transition-colors duration-150 ${
                active
                  ? 'bg-light-primary text-light-on-primary'
                  : 'text-light-on-surface-variant hover:bg-light-surface-container-low hover:text-light-on-surface'
              }`}
            >
              <span
                className={`material-symbols-outlined text-title-md ${
                  active ? 'material-symbols-filled' : ''
                }`}
                aria-hidden="true"
              >
                {item.icon}
              </span>
              <span className="font-body text-body-md whitespace-nowrap">{item.label}</span>
            </button>
          );
        })}
        <div className="pt-gutter-xs">
          <PWAInstallButton variant="sidebar" label="Instalar aplicación" />
        </div>
      </div>
    </>
  );

  return (
    <div className="min-h-screen flex bg-light-surface">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex w-56 shrink-0 min-h-screen bg-light-surface-container-lowest border-r border-light-outline-variant flex-col justify-between sticky top-0 h-screen overflow-y-auto">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-light-scrim/50"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 w-64 max-w-[80vw] bg-light-surface-container-lowest border-r border-light-outline-variant flex flex-col justify-between overflow-y-auto">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Workspace */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-20 bg-light-surface-container-lowest border-b border-light-outline-variant px-gutter-md lg:px-gutter-lg py-gutter-sm lg:py-gutter-md flex flex-wrap items-center justify-between gap-2 sm:gap-gutter-md">
          <div className="flex items-center gap-gutter-sm min-w-[180px] flex-1">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Abrir menú administrativo"
              className="lg:hidden inline-flex items-center justify-center w-10 h-10 rounded-md border border-light-outline-variant text-light-on-surface hover:bg-light-surface-container-low shrink-0"
            >
              <span className="material-symbols-outlined text-title-lg">menu</span>
            </button>
            <div className="min-w-0 flex-1">
              <h1 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-light-on-surface truncate">
                {title}
              </h1>
              <p className="font-body text-body-sm text-light-on-surface-variant truncate">
                Lun 7 dic 2026 • {clockLabel} • America/Bogota
              </p>
            </div>
          </div>

          <div className="flex items-center gap-gutter-sm shrink-0 ml-auto relative max-w-full">
            {topAction}

            <button
              type="button"
              onClick={() => setProfileMenuOpen((v) => !v)}
              className="flex items-center gap-gutter-sm px-gutter-sm py-1.5 rounded-full bg-light-surface-container-low border border-light-outline-variant hover:bg-light-surface-container transition-colors"
            >
              <span className="w-7 h-7 rounded-full bg-light-primary-container text-light-on-primary flex items-center justify-center font-body text-label-md">
                {adminInitials}
              </span>
              <span className="hidden sm:inline font-body text-label-md text-light-on-surface whitespace-nowrap">
                {adminName}
              </span>
              <span
                className={`hidden md:inline-flex px-2 py-0.5 rounded-full font-body text-label-sm whitespace-nowrap ${
                  session?.adminRole === 'soporte_tecnico'
                    ? 'bg-light-secondary-container text-light-on-secondary-container'
                    : 'bg-light-surface-variant text-light-on-surface-variant'
                }`}
              >
                {adminRoleLabel}
              </span>
            </button>

            {profileMenuOpen && (
              <>
                <div
                  className="fixed inset-0 z-20"
                  onClick={() => setProfileMenuOpen(false)}
                />
                <div className="absolute right-0 top-full mt-2 w-64 rounded-md bg-light-surface-container-lowest border border-light-outline-variant shadow-lg z-30 py-1">
                  {adminEmail && (
                    <div className="px-4 py-2 border-b border-light-outline-variant">
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-body text-label-md text-light-on-surface truncate">
                          {adminName}
                        </p>
                        <span className="px-1.5 py-0.5 rounded bg-light-secondary-container text-light-on-secondary-container font-body text-label-sm shrink-0">
                          {adminRoleLabel}
                        </span>
                      </div>
                      <p className="font-mono text-mono-sm text-light-on-surface-variant truncate mt-0.5">
                        {adminEmail}
                      </p>
                    </div>
                  )}
                  {employees.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        switchToRoleView('empleado', employees[0].id);
                      }}
                      className="w-full text-left px-4 py-2.5 flex items-center gap-2 text-body-md text-light-on-surface hover:bg-light-surface-container-low"
                    >
                      <span className="material-symbols-outlined text-title-md text-light-primary">
                        smartphone
                      </span>
                      <span>Ver App del Empleado</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setProfileMenuOpen(false);
                      void logout();
                    }}
                    className="w-full text-left px-4 py-2.5 flex items-center gap-2 text-body-md text-light-error hover:bg-light-surface-container-low border-t border-light-outline-variant"
                  >
                    <span className="material-symbols-outlined text-title-md">logout</span>
                    <span>Cerrar sesión</span>
                  </button>
                </div>
              </>
            )}
          </div>
        </header>

        {/* Main Content */}
        <main className="flex-1 p-gutter-md lg:p-gutter-lg flex flex-col gap-gutter-lg max-w-[1440px] w-full">
          {children}
        </main>
      </div>
    </div>
  );
}
