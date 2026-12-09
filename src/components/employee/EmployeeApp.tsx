import React, { useState } from 'react';
import { format24hTo12h, useAppStore } from '../../store/appStore';
import { EmployeeBottomTab } from '../../types';
import { BrandLogo } from '../BrandLogo';
import { PWAInstallButton } from '../PWAInstallModal';
import { sortAttendanceEventsDesc } from '../../utils/attendanceState';
import { EmployeePunchView } from './EmployeePunchView';
import { EmployeeReportsView } from './EmployeeReportsView';

export function EmployeeApp() {
  const { session, employees, events, schedule, logout, switchToRoleView } = useAppStore();
  const [bottomTab, setBottomTab] = useState<EmployeeBottomTab>('marcacion');
  const [accountSheetOpen, setAccountSheetOpen] = useState(false);

  const employee =
    employees.find((e) => e.id === session?.employeeId) || employees[0];

  if (!employee) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-light-surface p-page-margin">
        <div className="w-full max-w-md rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg text-center flex flex-col gap-gutter-md">
          <h1 className="font-headline text-headline-md text-light-on-surface">
            Cargando tu expediente...
          </h1>
          <p className="font-body text-body-md text-light-on-surface-variant">
            Si no carga en unos segundos, confirma con el administrador que tu correo{' '}
            <span className="font-mono">{session?.email}</span> esté asignado a un expediente activo.
          </p>
          <button
            type="button"
            onClick={() => void logout()}
            className="w-full py-2.5 rounded-md bg-light-error-container text-light-on-error-container font-body text-label-md"
          >
            Cerrar sesión
          </button>
        </div>
      </div>
    );
  }

  const empEvents = sortAttendanceEventsDesc(
    events.filter((e) => e.employeeId === employee.id)
  );

  return (
    <div className="min-h-screen bg-light-surface-container-low">
      <div className="min-h-screen max-w-md mx-auto bg-light-surface md:border-x md:border-light-outline-variant flex flex-col pb-24">
        {/* Top App Header */}
        <header className="sticky top-0 z-20 bg-light-surface-container-lowest border-b border-light-outline-variant px-page-margin py-3 flex items-center justify-between gap-gutter-sm">
          <div className="flex items-center gap-gutter-sm min-w-0">
            <BrandLogo className="w-10 h-10 rounded" />
            <div className="min-w-0">
              <p className="font-headline text-title-md text-light-primary leading-tight">
                Maderacolor&apos;s
              </p>
              <p className="font-body text-body-sm text-light-on-surface-variant truncate">
                {employee.shortName} • {employee.roleTitle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <PWAInstallButton variant="compact" />
            <span
              role="status"
              className="hidden sm:inline-flex items-center gap-gutter-xs px-gutter-sm py-1 rounded-full bg-light-surface-variant text-light-on-surface-variant shrink-0"
            >
              <span className="inline-block w-2 h-2 rounded-full bg-success" aria-hidden="true" />
              <span className="font-body text-label-md">En línea</span>
            </span>
            <button
              type="button"
              onClick={() => setAccountSheetOpen(true)}
              aria-label="Opciones de cuenta"
              className="inline-flex items-center justify-center w-9 h-9 rounded-full border border-light-outline-variant text-light-on-surface-variant hover:bg-light-surface-container-low"
            >
              <span className="material-symbols-outlined text-title-md">account_circle</span>
            </button>
          </div>
        </header>

        {/* Main Content */}
        <main className="flex-1 px-page-margin py-gutter-md flex flex-col gap-gutter-md">
          {bottomTab === 'marcacion' && <EmployeePunchView employee={employee} />}

          {bottomTab === 'historial' && (
            <section className="flex flex-col gap-gutter-md" aria-label="Historial completo">
              <div className="flex items-baseline justify-between">
                <h1 className="font-headline text-headline-lg-mobile text-light-on-surface">
                  Historial de marcaciones
                </h1>
                <span className="font-body text-body-sm text-light-on-surface-variant">
                  {empEvents.length} hoy
                </span>
              </div>

              <article className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant divide-y divide-light-outline-variant">
                {empEvents.map((ev) => (
                  <div
                    key={ev.id}
                    className="p-gutter-md flex items-center justify-between gap-gutter-sm"
                  >
                    <div className="min-w-0">
                      <p className="font-body text-label-lg text-light-on-surface">{ev.title}</p>
                      <p className="font-body text-body-sm text-light-on-surface-variant">
                        {ev.dateLabel} • {ev.subtitle}
                      </p>
                    </div>
                    <span className="font-mono text-mono-sm text-light-primary tabular-nums shrink-0">
                      {ev.timeLabel}
                    </span>
                  </div>
                ))}
              </article>
            </section>
          )}

          {bottomTab === 'horario' && (
            <section className="flex flex-col gap-gutter-md" aria-label="Mi horario asignado">
              <h1 className="font-headline text-headline-lg-mobile text-light-on-surface">
                Mi horario vigente
              </h1>

              <article className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-md flex flex-col gap-gutter-sm">
                <div className="flex items-center justify-between">
                  <h2 className="font-body text-title-md text-light-on-surface">
                    Jornada ordinaria (Lun–Vie)
                  </h2>
                  <span className="px-2 py-0.5 rounded-full bg-success text-on-success font-body text-label-md">
                    Activa
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-gutter-sm pt-1">
                  <div className="rounded bg-light-surface-container-low p-gutter-sm">
                    <p className="font-body text-body-sm text-light-on-surface-variant">Mañana</p>
                    <p className="font-mono text-mono-sm text-light-on-surface tabular-nums mt-1">
                      {schedule.morningEnabled === false
                        ? 'No aplica'
                        : `${format24hTo12h(schedule.morningStart)} – ${format24hTo12h(schedule.morningEnd)}`}
                    </p>
                  </div>
                  <div className="rounded bg-light-surface-container-low p-gutter-sm">
                    <p className="font-body text-body-sm text-light-on-surface-variant">Tarde</p>
                    <p className="font-mono text-mono-sm text-light-on-surface tabular-nums mt-1">
                      {schedule.afternoonEnabled === false
                        ? 'No aplica'
                        : `${format24hTo12h(schedule.afternoonStart)} – ${format24hTo12h(schedule.afternoonEnd)}`}
                    </p>
                  </div>
                </div>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  Pausas activas: {schedule.breakMorningTime} y {schedule.breakAfternoonTime} (ventana de{' '}
                  {schedule.breakWindowMin || 10} min para activar • duran {schedule.breakDurationMin || 10} min y
                  reanudan la jornada automáticamente).
                </p>
              </article>

              <article className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-md flex flex-col gap-gutter-sm">
                <h2 className="font-body text-title-md text-light-on-surface">
                  Disponibilidad de fin de semana
                </h2>
                <div className="flex items-center justify-between py-1">
                  <span className="font-body text-body-md text-light-on-surface">Sábado</span>
                  <span
                    className={`px-gutter-sm py-1 rounded-full font-body text-label-md ${
                      schedule.saturdayEnabled
                        ? 'bg-success text-on-success'
                        : 'bg-light-surface-variant text-light-on-surface-variant'
                    }`}
                  >
                    {schedule.saturdayEnabled ? 'Habilitado' : 'Inactivo'}
                  </span>
                </div>
                <div className="flex items-center justify-between py-1 border-t border-light-outline-variant">
                  <span className="font-body text-body-md text-light-on-surface">
                    Domingo / Festivo
                  </span>
                  <span
                    className={`px-gutter-sm py-1 rounded-full font-body text-label-md ${
                      schedule.sundayEnabled
                        ? 'bg-success text-on-success'
                        : 'bg-light-surface-variant text-light-on-surface-variant'
                    }`}
                  >
                    {schedule.sundayEnabled ? 'Habilitado' : 'Inactivo'}
                  </span>
                </div>
              </article>
            </section>
          )}

          {bottomTab === 'informes' && (
            <EmployeeReportsView employee={employee} initialTab="semana" />
          )}

          {bottomTab === 'comprobantes' && (
            <EmployeeReportsView employee={employee} initialTab="pagos" />
          )}
        </main>

        {/* Bottom Navigation Bar */}
        <nav
          aria-label="Navegación del empleado"
          className="fixed bottom-0 left-0 right-0 z-20 max-w-md mx-auto bg-light-surface-container-lowest border-t border-light-outline-variant px-gutter-xs py-2 grid grid-cols-5 gap-gutter-xs"
        >
          {(
            [
              { id: 'marcacion', label: 'Marcar', icon: 'fingerprint' },
              { id: 'historial', label: 'Historial', icon: 'history' },
              { id: 'horario', label: 'Horario', icon: 'schedule' },
              { id: 'informes', label: 'Informes', icon: 'bar_chart' },
              { id: 'comprobantes', label: 'Pagos', icon: 'receipt_long' },
            ] as { id: EmployeeBottomTab; label: string; icon: string }[]
          ).map((nav) => {
            const active = bottomTab === nav.id;
            return (
              <button
                key={nav.id}
                type="button"
                onClick={() => setBottomTab(nav.id)}
                className={`flex flex-col items-center justify-center gap-0.5 py-1 rounded transition-colors ${
                  active
                    ? 'text-light-primary'
                    : 'text-light-on-surface-variant hover:text-light-on-surface'
                }`}
              >
                <span
                  className={`material-symbols-outlined text-title-lg ${
                    active ? 'material-symbols-filled' : ''
                  }`}
                  aria-hidden="true"
                >
                  {nav.icon}
                </span>
                <span className={`font-body ${active ? 'text-label-md' : 'text-body-sm'}`}>
                  {nav.label}
                </span>
              </button>
            );
          })}
        </nav>

        {/* Account Switch / Sign out Sheet */}
        {accountSheetOpen && (
          <div
            className="fixed inset-0 z-30 bg-light-scrim/50 flex items-end justify-center p-gutter-md"
            role="dialog"
            aria-modal="true"
          >
            <div className="w-full max-w-md rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
              <header className="flex items-center justify-between">
                <div>
                  <h2 className="font-headline text-headline-md text-light-on-surface">
                    {employee.shortName}
                  </h2>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    {employee.code} • {employee.email} • PIN exterior: {employee.pin}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setAccountSheetOpen(false)}
                  className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-light-surface-container-low border border-light-outline-variant"
                >
                  <span className="material-symbols-outlined text-title-md">close</span>
                </button>
              </header>

              {session?.isAdminPreview && (
                <button
                  type="button"
                  onClick={() => {
                    setAccountSheetOpen(false);
                    switchToRoleView('admin');
                  }}
                  className="w-full py-2.5 rounded-md border border-light-outline-variant text-light-on-surface font-body text-label-md hover:bg-light-surface-container-low"
                >
                  Volver al Portal Administrativo
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setAccountSheetOpen(false);
                  void logout();
                }}
                className="w-full py-2.5 rounded-md bg-light-error-container text-light-on-error-container font-body text-label-md"
              >
                Cerrar sesión
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
