import React, { useEffect, useState } from 'react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LoginScreen } from './components/LoginScreen';
import { AdminLayout } from './components/admin/AdminLayout';
import { DashboardView } from './components/admin/DashboardView';
import { EmployeesView } from './components/admin/EmployeesView';
import { PayrollView } from './components/admin/PayrollView';
import { SchedulesView } from './components/admin/SchedulesView';
import {
  ActiveBreaksView,
  AttendanceView,
  AuditView,
  OvertimeView,
  ProjectsView,
  ReportsView,
  SettingsView,
} from './components/admin/SecondaryAdminViews';
import { EmployeeApp } from './components/employee/EmployeeApp';
import { OfflineIndicator } from './components/PWAInstallModal';
import { AppProvider, useAppStore } from './store/appStore';
import { AdminSection } from './types';

const SECTION_TITLES: Record<AdminSection, string> = {
  dashboard: 'Control administrador',
  empleados: 'Empleados y expediente',
  asistencia: 'Control de asistencia y bitácora',
  horarios: 'Configuración de jornada y horarios',
  proyectos: 'Proyectos y obras externas',
  pausas: 'Control de pausas activas',
  'horas-extras': 'Horas extras y recargos',
  informes: 'Informes operativos',
  nomina: 'Nómina e informes económicos',
  auditoria: 'Auditoría del sistema',
  configuracion: 'Configuración general',
};

function MainRouter() {
  const { session, employees, periodStatus, authReady, resolvingSession } = useAppStore();
  const [adminSection, setAdminSection] = useState<AdminSection>('dashboard');
  const [selectedEmployeeId, setSelectedEmployeeId] = useState('');
  const [scheduleSavedNotice, setScheduleSavedNotice] = useState(false);

  useEffect(() => {
    const handler = () => {
      setScheduleSavedNotice(true);
      setTimeout(() => setScheduleSavedNotice(false), 2000);
    };
    window.addEventListener('mc-schedule-saved', handler);
    return () => window.removeEventListener('mc-schedule-saved', handler);
  }, []);

  useEffect(() => {
    if (employees.length > 0 && !employees.some((e) => e.id === selectedEmployeeId)) {
      setSelectedEmployeeId(employees[0].id);
    }
  }, [employees, selectedEmployeeId]);

  if (!authReady || resolvingSession) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-light-surface p-page-margin">
        <div className="flex flex-col items-center gap-gutter-sm text-center">
          <div className="w-10 h-10 rounded-full border-4 border-light-outline-variant border-t-light-primary animate-spin" />
          <p className="font-body text-body-md text-light-on-surface-variant">
            Verificando sesión y permisos en Maderacolor&apos;s...
          </p>
        </div>
      </div>
    );
  }

  if (!session) {
    return <LoginScreen />;
  }

  if (session.role === 'empleado') {
    return <EmployeeApp />;
  }

  const renderTopAction = () => {
    if (adminSection === 'dashboard') {
      return (
        <button
          type="button"
          onClick={() => window.dispatchEvent(new CustomEvent('mc-open-qr'))}
          className="shrink-0 inline-flex items-center justify-center gap-1.5 sm:gap-gutter-sm px-3 sm:px-gutter-md py-2 sm:py-2.5 min-h-[40px] sm:min-h-[44px] rounded-md bg-light-primary text-light-on-primary font-body text-label-md sm:text-label-lg transition-colors duration-150 hover:bg-light-primary-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary"
        >
          <span className="material-symbols-outlined text-title-md" aria-hidden="true">
            qr_code_2
          </span>
          <span className="whitespace-nowrap">QR del taller</span>
        </button>
      );
    }
    if (adminSection === 'empleados') {
      return (
        <button
          type="button"
          onClick={() => window.dispatchEvent(new CustomEvent('mc-open-new-employee'))}
          className="shrink-0 inline-flex items-center justify-center gap-1.5 sm:gap-gutter-sm px-3 sm:px-gutter-md py-2 sm:py-2.5 min-h-[40px] sm:min-h-[44px] rounded-md bg-light-primary text-light-on-primary font-body text-label-md sm:text-label-lg transition-colors duration-150 hover:bg-light-primary-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary"
        >
          <span className="material-symbols-outlined text-title-md" aria-hidden="true">
            person_add
          </span>
          <span className="whitespace-nowrap">Nuevo empleado</span>
        </button>
      );
    }
    if (adminSection === 'horarios') {
      return (
        <button
          type="button"
          onClick={() => window.dispatchEvent(new CustomEvent('mc-save-schedule'))}
          className="shrink-0 inline-flex items-center justify-center gap-1.5 sm:gap-gutter-sm px-3 sm:px-gutter-md py-2 sm:py-2.5 min-h-[40px] sm:min-h-[44px] rounded-md bg-light-primary text-light-on-primary font-body text-label-md sm:text-label-lg transition-colors duration-150 hover:bg-light-primary-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary"
        >
          <span className="material-symbols-outlined text-title-md" aria-hidden="true">
            save
          </span>
          <span className="whitespace-nowrap">
            {scheduleSavedNotice ? 'Configuración guardada' : 'Guardar cambios'}
          </span>
        </button>
      );
    }
    if (adminSection === 'nomina') {
      return (
        <button
          type="button"
          onClick={() => window.dispatchEvent(new CustomEvent('mc-advance-period'))}
          disabled={periodStatus === 'Cerrado'}
          className="shrink-0 inline-flex items-center justify-center gap-1.5 sm:gap-gutter-sm px-3 sm:px-gutter-md py-2 sm:py-2.5 min-h-[40px] sm:min-h-[44px] rounded-md bg-light-primary text-light-on-primary font-body text-label-md sm:text-label-lg transition-colors duration-150 hover:bg-light-primary-container disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary"
        >
          <span className="material-symbols-outlined text-title-md" aria-hidden="true">
            {periodStatus === 'Cerrado' ? 'lock' : 'check_circle'}
          </span>
          <span className="whitespace-nowrap">
            {periodStatus === 'En revisión'
              ? 'Aprobar período'
              : periodStatus === 'Aprobado'
              ? 'Cerrar período'
              : 'Período cerrado'}
          </span>
        </button>
      );
    }
    return null;
  };

  return (
    <AdminLayout
      activeSection={adminSection}
      onNavigate={setAdminSection}
      title={SECTION_TITLES[adminSection]}
      topAction={renderTopAction()}
    >
      {adminSection === 'dashboard' && (
        <DashboardView
          onNavigate={setAdminSection}
          onSelectEmployee={setSelectedEmployeeId}
        />
      )}
      {adminSection === 'empleados' && (
        <EmployeesView
          selectedEmployeeId={selectedEmployeeId}
          onSelectEmployee={setSelectedEmployeeId}
        />
      )}
      {adminSection === 'asistencia' && <AttendanceView />}
      {adminSection === 'horarios' && <SchedulesView />}
      {adminSection === 'proyectos' && <ProjectsView />}
      {adminSection === 'pausas' && <ActiveBreaksView />}
      {adminSection === 'horas-extras' && <OvertimeView />}
      {adminSection === 'informes' && <ReportsView />}
      {adminSection === 'nomina' && <PayrollView />}
      {adminSection === 'auditoria' && <AuditView />}
      {adminSection === 'configuracion' && <SettingsView />}
    </AdminLayout>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <MainRouter />
        <OfflineIndicator />
      </AppProvider>
    </ErrorBoundary>
  );
}
