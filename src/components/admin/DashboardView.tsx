import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { formatMinutesAsHours, useAppStore } from '../../store/appStore';
import { AdminSection, Employee } from '../../types';
import {
  calculateLiveWorkedSeconds,
  findOpenShiftStartMs,
  formatElapsedClock,
  getColombiaDateKey,
  isEmployeeShiftOpen,
} from '../../utils/attendanceState';

interface DashboardViewProps {
  onNavigate: (section: AdminSection) => void;
  onSelectEmployee: (empId: string) => void;
}

type StatusFilter = 'all' | 'taller' | 'exterior' | 'ausente';

export function DashboardView({ onNavigate, onSelectEmployee }: DashboardViewProps) {
  const {
    employees,
    events,
    observations,
    projects,
    overtimeRequests,
    workshopQrToken,
    regenerateQrToken,
    seedDemoData,
  } = useAppStore();
  const [nowMs, setNowMs] = useState(() => Date.now());

  const [filter, setFilter] = useState<StatusFilter>('all');
  const [qrOpen, setQrOpen] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [qrCopied, setQrCopied] = useState(false);
  const [confirmRegenerateQr, setConfirmRegenerateQr] = useState(false);
  const [seeding, setSeeding] = useState(false);

  useEffect(() => {
    if (!qrOpen || !workshopQrToken) return;
    let active = true;
    QRCode.toDataURL(workshopQrToken, {
      width: 560,
      margin: 2,
      errorCorrectionLevel: 'H',
      color: {
        dark: '#111827',
        light: '#FFFFFF',
      },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [qrOpen, workshopQrToken]);

  const handlePrintQr = () => {
    if (!qrDataUrl) return;
    document.body.classList.add('printing-qr-poster');
    const cleanup = () => {
      document.body.classList.remove('printing-qr-poster');
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    window.print();
    setTimeout(cleanup, 1500);
  };

  useEffect(() => {
    const hasOpen = employees.some((e) => isEmployeeShiftOpen(e.attendanceStatus));
    if (!hasOpen) return;
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, [employees]);

  const todayDateKey = getColombiaDateKey(new Date(nowMs));
  const getEmpLive = (emp: Employee) =>
    calculateLiveWorkedSeconds(
      emp,
      nowMs,
      todayDateKey,
      findOpenShiftStartMs(events, emp.id)
    );

  const totalEmployees = employees.length;
  const activeTodayCount = employees.filter(
    (e) => e.attendanceStatus !== 'Ausente' && e.status === 'Activo'
  ).length;
  const absentCount = employees.length - activeTodayCount;

  const inWorkshop = employees.filter(
    (e) => e.attendanceStatus === 'En turno' || e.attendanceStatus === 'Pausa activa'
  ).length;
  const externalCount = employees.filter((e) => e.attendanceStatus === 'Exterior').length;
  const totalMinutesToday = employees.reduce(
    (acc, e) => acc + Math.floor(getEmpLive(e).totalSeconds / 60),
    0
  );
  const breaksDone = employees.reduce((acc, e) => acc + e.breaksTakenToday, 0);
  const activeBreaksNow = employees.filter((e) => e.inBreak).length;
  const pendingReportsCount = overtimeRequests.filter((o) => o.status === 'Pendiente').length;

  const matchesFilter = (emp: Employee) => {
    if (filter === 'all') return true;
    if (filter === 'taller') {
      return emp.attendanceStatus === 'En turno' || emp.attendanceStatus === 'Pausa activa';
    }
    if (filter === 'exterior') {
      return emp.attendanceStatus === 'Exterior';
    }
    return emp.attendanceStatus === 'Ausente' || emp.attendanceStatus === 'Fuera de turno';
  };

  const filteredEmployees = employees.filter(matchesFilter);

  const renderStatusBadge = (emp: Employee) => {
    if (emp.attendanceStatus === 'En turno') {
      return (
        <span className="inline-flex items-center gap-gutter-xs px-gutter-sm py-1 rounded-full bg-success text-on-success font-body text-label-md whitespace-nowrap">
          En turno
        </span>
      );
    }
    if (emp.attendanceStatus === 'Exterior') {
      return (
        <span className="inline-flex items-center gap-gutter-xs px-gutter-sm py-1 rounded-full bg-light-secondary-container text-light-on-secondary-container font-body text-label-md whitespace-nowrap">
          Exterior
        </span>
      );
    }
    if (emp.attendanceStatus === 'Pausa activa') {
      return (
        <span className="inline-flex items-center gap-gutter-xs px-gutter-sm py-1 rounded-full bg-light-secondary-container text-light-on-secondary-container font-body text-label-md whitespace-nowrap">
          Pausa activa
        </span>
      );
    }
    if (emp.attendanceStatus === 'Fuera de turno') {
      return (
        <span className="inline-flex items-center gap-gutter-xs px-gutter-sm py-1 rounded-full bg-light-surface-variant text-light-on-surface-variant font-body text-label-md whitespace-nowrap">
          Fuera de turno
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-gutter-xs px-gutter-sm py-1 rounded-full bg-light-error-container text-light-on-error-container font-body text-label-md whitespace-nowrap">
        Ausente
      </span>
    );
  };

  return (
    <>
      {/* Hidden trigger button exposed via portal or rendered inline? We'll provide a clean top action via prop, plus keep QR modal accessible */}
      {/* Note: AdminLayout topAction triggers setQrOpen(true) via custom event or prop; let's include a clean trigger bar or handle via callback! */}
      {/* Actually, let's expose a small floating or inline button? No, AdminLayout renders topAction from App! Let's listen to custom event 'open-qr-modal' OR pass props cleanly. Let's support custom event 'mc-open-qr' so top bar button works cleanly! */}
      <QrListener onOpen={() => setQrOpen(true)} />

      {employees.length === 0 && (
        <section className="rounded-md bg-light-surface-container-low border border-light-outline-variant p-gutter-md flex flex-wrap items-center justify-between gap-gutter-md">
          <div>
            <h2 className="font-headline text-title-md text-light-on-surface">
              Base de datos lista en Firebase Firestore
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant mt-0.5">
              Registra tus empleados reales para enviarles invitación por correo o carga registros de demostración para explorar los informes.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-gutter-sm">
            <button
              type="button"
              onClick={() => onNavigate('empleados')}
              className="px-gutter-md py-2 rounded-md bg-light-primary text-light-on-primary font-body text-label-md hover:bg-light-primary-container"
            >
              Registrar e invitar empleado
            </button>
            <button
              type="button"
              disabled={seeding}
              onClick={async () => {
                setSeeding(true);
                try {
                  await seedDemoData();
                } finally {
                  setSeeding(false);
                }
              }}
              className="px-gutter-md py-2 rounded-md border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface font-body text-label-md hover:bg-light-surface-container disabled:opacity-60"
            >
              {seeding ? 'Cargando...' : 'Cargar datos de demostración'}
            </button>
          </div>
        </section>
      )}

      {/* Primary KPI Cards */}
      <section
        aria-label="Indicadores principales de jornada"
        className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-gutter-md items-stretch"
      >
        <article className="h-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-md flex flex-col justify-between gap-gutter-sm">
          <header className="flex items-center justify-between gap-gutter-sm">
            <span className="font-body text-label-md text-light-on-surface-variant">
              Total empleados
            </span>
            <span className="material-symbols-outlined text-light-primary text-title-lg" aria-hidden="true">
              badge
            </span>
          </header>
          <div>
            <p className="font-mono text-mono-lg text-light-on-surface tabular-nums">
              {totalEmployees}
            </p>
            <p className="font-body text-body-sm text-light-on-surface-variant mt-gutter-xs">
              {activeTodayCount} activos hoy • {absentCount} ausentes
            </p>
          </div>
        </article>

        <article className="h-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-md flex flex-col justify-between gap-gutter-sm">
          <header className="flex items-center justify-between gap-gutter-sm">
            <span className="font-body text-label-md text-light-on-surface-variant">
              En taller (QR)
            </span>
            <span className="material-symbols-outlined text-success text-title-lg" aria-hidden="true">
              precision_manufacturing
            </span>
          </header>
          <div>
            <p className="font-mono text-mono-lg text-light-on-surface tabular-nums">
              {inWorkshop}
            </p>
            <p className="font-body text-body-sm text-light-on-surface-variant mt-gutter-xs">
              Marcación QR activa en sede
            </p>
          </div>
        </article>

        <article className="h-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-md flex flex-col justify-between gap-gutter-sm">
          <header className="flex items-center justify-between gap-gutter-sm">
            <span className="font-body text-label-md text-light-on-surface-variant">
              Fuera del taller (PIN)
            </span>
            <span className="material-symbols-outlined text-light-secondary text-title-lg" aria-hidden="true">
              location_on
            </span>
          </header>
          <div>
            <p className="font-mono text-mono-lg text-light-on-surface tabular-nums">
              {externalCount}
            </p>
            <p className="font-body text-body-sm text-light-on-surface-variant mt-gutter-xs">
              {projects.filter((p) => p.type === 'Exterior').length} proyectos externos activos
            </p>
          </div>
        </article>

        <article className="h-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-md flex flex-col justify-between gap-gutter-sm">
          <header className="flex items-center justify-between gap-gutter-sm">
            <span className="font-body text-label-md text-light-on-surface-variant">
              Horas acumuladas hoy
            </span>
            <span className="material-symbols-outlined text-light-primary text-title-lg" aria-hidden="true">
              schedule
            </span>
          </header>
          <div>
            <p className="font-mono text-mono-lg text-light-on-surface tabular-nums">
              {formatMinutesAsHours(totalMinutesToday)}
            </p>
            <p className="font-body text-body-sm text-light-on-surface-variant mt-gutter-xs">
              Total jornada registrada hoy
            </p>
          </div>
        </article>
      </section>

      {/* Secondary Operational Strip */}
      <section
        aria-label="Resumen operativo del día"
        className="grid grid-cols-1 md:grid-cols-3 gap-gutter-md items-stretch"
      >
        <div className="rounded-md bg-light-surface-container-low border border-light-outline-variant p-gutter-md flex items-center justify-between gap-gutter-sm">
          <div>
            <p className="font-body text-label-md text-light-on-surface-variant">
              Pausas activas realizadas
            </p>
            <p className="font-mono text-title-lg text-light-on-surface tabular-nums mt-gutter-xs">
              {breaksDone} de {Math.max(1, totalEmployees * 2)}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('pausas')}
            className="inline-flex items-center gap-gutter-xs px-gutter-sm py-1 rounded-full bg-light-secondary-container text-light-on-secondary-container shrink-0 hover:opacity-90"
          >
            <span className="material-symbols-outlined text-body-sm" aria-hidden="true">
              coffee
            </span>
            <span className="font-body text-label-md whitespace-nowrap">
              {activeBreaksNow} en curso
            </span>
          </button>
        </div>

        <div className="rounded-md bg-light-surface-container-low border border-light-outline-variant p-gutter-md flex items-center justify-between gap-gutter-sm">
          <div>
            <p className="font-body text-label-md text-light-on-surface-variant">
              Observaciones recientes
            </p>
            <p className="font-mono text-title-lg text-light-on-surface tabular-nums mt-gutter-xs">
              {observations.length} hoy
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('asistencia')}
            className="inline-flex items-center gap-gutter-xs px-gutter-sm py-1 rounded-full bg-light-surface-variant text-light-on-surface-variant shrink-0 hover:bg-light-surface-container-high"
          >
            <span className="font-body text-label-md whitespace-nowrap">
              {observations.filter((o) => o.isIssue).length} novedades
            </span>
          </button>
        </div>

        <div className="rounded-md bg-light-surface-container-low border border-light-outline-variant p-gutter-md flex items-center justify-between gap-gutter-sm">
          <div>
            <p className="font-body text-label-md text-light-on-surface-variant">
              Horas extras por revisar
            </p>
            <p className="font-mono text-title-lg text-light-on-surface tabular-nums mt-gutter-xs">
              {pendingReportsCount} pendientes
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('horas-extras')}
            className="font-body text-label-md text-light-primary hover:underline shrink-0 whitespace-nowrap"
          >
            Revisar informes
          </button>
        </div>
      </section>

      {/* Main 12-Column Split: Live Personnel Table + Side Panels */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-gutter-lg items-start">
        {/* Left 8 Columns: Live Attendance Table */}
        <section
          aria-label="Asistencia en tiempo real"
          className="xl:col-span-8 rounded-md bg-light-surface-container-lowest border border-light-outline-variant flex flex-col"
        >
          <header className="p-gutter-md border-b border-light-outline-variant flex flex-wrap items-center justify-between gap-gutter-sm">
            <div>
              <h2 className="font-headline text-headline-md text-light-on-surface">
                Asistencia en vivo
              </h2>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                Sesiones abiertas, marcaciones exteriores y pausas activas del día
              </p>
            </div>

            {/* Filter Chips */}
            <div className="flex flex-wrap items-center gap-gutter-xs" role="group" aria-label="Filtrar por estado">
              {(
                [
                  { id: 'all', label: `Todos (${employees.length})` },
                  { id: 'taller', label: 'En taller' },
                  { id: 'exterior', label: 'Exterior' },
                  { id: 'ausente', label: 'Ausentes' },
                ] as { id: StatusFilter; label: string }[]
              ).map((chip) => {
                const active = filter === chip.id;
                return (
                  <button
                    key={chip.id}
                    type="button"
                    onClick={() => setFilter(chip.id)}
                    className={`px-gutter-sm py-1.5 rounded-full font-body text-label-md whitespace-nowrap transition-colors ${
                      active
                        ? 'bg-light-primary text-light-on-primary'
                        : 'bg-light-surface-container-low border border-light-outline-variant text-light-on-surface-variant hover:bg-light-surface-container'
                    }`}
                  >
                    {chip.label}
                  </button>
                );
              })}
            </div>
          </header>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-light-outline-variant bg-light-surface-container-low">
                  <th className="px-3 py-3 font-body text-label-md text-light-on-surface-variant">
                    Empleado
                  </th>
                  <th className="px-3 py-3 font-body text-label-md text-light-on-surface-variant">
                    Estado
                  </th>
                  <th className="px-3 py-3 font-body text-label-md text-light-on-surface-variant">
                    Método / Proyecto
                  </th>
                  <th className="px-3 py-3 font-body text-label-md text-light-on-surface-variant text-right">
                    Último evento
                  </th>
                  <th className="px-3 py-3 font-body text-label-md text-light-on-surface-variant text-right">
                    Hoy
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant">
                {filteredEmployees.map((emp) => {
                  const empLive = getEmpLive(emp);
                  return (
                    <tr
                      key={emp.id}
                      onClick={() => {
                        onSelectEmployee(emp.id);
                        onNavigate('empleados');
                      }}
                      className="hover:bg-light-surface-container-low transition-colors duration-150 cursor-pointer"
                    >
                      <td className="px-3 py-3">
                        <p className="font-body text-label-lg text-light-on-surface">{emp.shortName}</p>
                        <p className="font-body text-body-sm text-light-on-surface-variant">
                          {emp.sessionLabel}
                        </p>
                      </td>
                      <td className="px-3 py-3">{renderStatusBadge(emp)}</td>
                      <td className="px-3 py-3">
                        <p className="font-body text-body-md text-light-on-surface">{emp.methodLabel}</p>
                        <p className="font-body text-body-sm text-light-on-surface-variant">
                          {emp.projectLabel}
                        </p>
                      </td>
                      <td className="px-3 py-3 text-right font-mono text-mono-sm text-light-on-surface tabular-nums">
                        {emp.lastEventTime}
                      </td>
                      <td className="px-3 py-3 text-right font-mono text-mono-sm tabular-nums">
                        {empLive.isRunning ? (
                          <span className="text-success font-semibold">
                            {formatElapsedClock(empLive.totalSeconds)}
                          </span>
                        ) : (
                          <span className="text-light-on-surface">
                            {formatMinutesAsHours(empLive.completedMinutes)}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
                {filteredEmployees.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center font-body text-body-md text-light-on-surface-variant">
                      No hay empleados en este estado actualmente.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* Right 4 Columns: Recent Observations & Active Projects */}
        <div className="xl:col-span-4 flex flex-col gap-gutter-md">
          {/* Recent Observations */}
          <section
            aria-label="Observaciones recientes"
            className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-md flex flex-col gap-gutter-md"
          >
            <header className="flex items-center justify-between gap-gutter-sm">
              <h2 className="font-headline text-headline-md text-light-on-surface">
                Observaciones recientes
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('asistencia')}
                className="font-body text-label-md text-light-primary hover:underline shrink-0"
              >
                Ver todas
              </button>
            </header>

            <div className="flex flex-col gap-gutter-sm">
              {observations.slice(0, 3).map((obs) => (
                <article
                  key={obs.id}
                  className="rounded bg-light-surface-container-low p-gutter-sm flex flex-col gap-gutter-xs"
                >
                  <div className="flex items-center justify-between gap-gutter-xs">
                    <span className="font-body text-label-md text-light-on-surface">
                      {obs.employeeName}
                    </span>
                    <span className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
                      {obs.timeLabel}
                    </span>
                  </div>
                  <p className="font-body text-body-sm text-light-on-surface-variant text-pretty">
                    {obs.text}
                  </p>
                </article>
              ))}
            </div>
          </section>

          {/* Active Projects */}
          <section
            aria-label="Proyectos atendidos hoy"
            className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-md flex flex-col gap-gutter-md"
          >
            <header className="flex items-center justify-between gap-gutter-sm">
              <h2 className="font-headline text-headline-md text-light-on-surface">
                Proyectos atendidos
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('proyectos')}
                className="font-body text-body-sm text-light-primary hover:underline"
              >
                {projects.length} activos
              </button>
            </header>

            <div className="divide-y divide-light-outline-variant">
              {projects.slice(0, 4).map((proj) => (
                <div key={proj.id} className="py-2.5 flex items-center justify-between gap-gutter-sm">
                  <div className="min-w-0">
                    <p className="font-body text-label-lg text-light-on-surface truncate">
                      {proj.name}
                    </p>
                    <p className="font-body text-body-sm text-light-on-surface-variant">
                      {proj.type === 'Taller' ? 'Taller Principal' : 'Obra externa'} • {proj.assignedCount}{' '}
                      {proj.type === 'Taller' ? 'operarios' : 'instaladores'}
                    </p>
                  </div>
                  <span
                    className={`px-gutter-sm py-1 rounded-full font-body text-label-md shrink-0 ${
                      proj.type === 'Taller'
                        ? 'bg-light-surface-variant text-light-on-surface-variant'
                        : 'bg-light-secondary-container text-light-on-secondary-container'
                    }`}
                  >
                    {proj.type}
                  </span>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>

      {/* Single Permanent Printable Workshop QR Modal */}
      {qrOpen && (
        <div
          className="fixed inset-0 z-30 bg-light-scrim/50 flex items-center justify-center p-gutter-md"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-qr-admin-title"
        >
          <div className="w-full max-w-md rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md text-center">
            <header className="flex items-center justify-between gap-gutter-sm">
              <div className="text-left">
                <h2 id="modal-qr-admin-title" className="font-headline text-headline-md text-light-on-surface">
                  QR único del taller
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  Código fijo permanente • Listo para imprimir
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setConfirmRegenerateQr(false);
                  setQrOpen(false);
                }}
                aria-label="Cerrar panel"
                className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-light-surface-container-low border border-light-outline-variant text-light-on-surface hover:bg-light-surface-container"
              >
                <span className="material-symbols-outlined text-title-md">close</span>
              </button>
            </header>

            <div className="rounded-md bg-light-surface-container-low border border-light-outline-variant p-gutter-lg flex flex-col items-center gap-gutter-sm">
              <div className="p-3 rounded-md bg-white border border-light-outline-variant shadow-xs flex items-center justify-center">
                {qrDataUrl ? (
                  <img
                    src={qrDataUrl}
                    alt={`Código QR del taller ${workshopQrToken}`}
                    className="w-56 h-56 object-contain"
                  />
                ) : (
                  <div className="w-56 h-56 flex items-center justify-center">
                    <span className="material-symbols-outlined text-[96px] text-light-primary" aria-hidden="true">
                      qr_code_2
                    </span>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2">
                <p className="font-mono text-mono-sm text-light-on-surface tabular-nums">
                  {workshopQrToken}
                </p>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(workshopQrToken);
                      setQrCopied(true);
                      setTimeout(() => setQrCopied(false), 1800);
                    } catch {
                      // Clipboard optional
                    }
                  }}
                  aria-label="Copiar código QR"
                  className="inline-flex items-center gap-1 px-2 py-1 rounded border border-light-outline-variant bg-light-surface-container-lowest text-label-sm text-light-on-surface-variant hover:text-light-on-surface"
                >
                  <span className="material-symbols-outlined text-body-sm" aria-hidden="true">
                    {qrCopied ? 'check' : 'content_copy'}
                  </span>
                  <span>{qrCopied ? 'Copiado' : 'Copiar'}</span>
                </button>
              </div>

              <p className="font-body text-body-sm text-light-on-surface-variant">
                Este QR no vence. Imprímelo y colócalo en un lugar visible para que los empleados registren su entrada y salida con la cámara.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
              <button
                type="button"
                disabled={!qrDataUrl}
                onClick={handlePrintQr}
                className="inline-flex items-center justify-center gap-gutter-sm px-gutter-md py-2.5 min-h-[44px] rounded-md bg-light-primary text-light-on-primary font-body text-label-lg hover:bg-light-primary-container disabled:opacity-50"
              >
                <span className="material-symbols-outlined text-title-md">print</span>
                <span>Imprimir QR</span>
              </button>

              <a
                href={qrDataUrl || '#'}
                download={`QR-Taller-${workshopQrToken}.png`}
                aria-disabled={!qrDataUrl}
                className={`inline-flex items-center justify-center gap-gutter-sm px-gutter-md py-2.5 min-h-[44px] rounded-md bg-light-surface-container-low border border-light-outline-variant text-light-on-surface font-body text-label-lg hover:bg-light-surface-container ${
                  !qrDataUrl ? 'pointer-events-none opacity-50' : ''
                }`}
              >
                <span className="material-symbols-outlined text-title-md text-light-primary">download</span>
                <span>Descargar PNG</span>
              </a>
            </div>

            {!confirmRegenerateQr ? (
              <button
                type="button"
                onClick={() => setConfirmRegenerateQr(true)}
                className="font-body text-label-sm text-light-on-surface-variant hover:text-light-on-surface underline self-center"
              >
                Cambiar código QR (solo si deseas invalidar el impreso actual)
              </button>
            ) : (
              <div className="rounded bg-light-error-container/40 border border-light-error/30 p-gutter-sm flex flex-col gap-2">
                <p className="font-body text-body-sm text-light-on-surface">
                  Si generas un nuevo código, el cartel QR impreso anterior dejará de funcionar.
                </p>
                <div className="flex items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmRegenerateQr(false)}
                    className="px-3 py-1.5 rounded border border-light-outline-variant bg-light-surface-container-lowest font-body text-label-sm"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      void regenerateQrToken();
                      setConfirmRegenerateQr(false);
                    }}
                    className="px-3 py-1.5 rounded bg-light-error text-light-on-error font-body text-label-sm"
                  >
                    Sí, generar nuevo QR
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Dedicated Printable Poster (only visible during window.print via body.printing-qr-poster) */}
          {qrDataUrl && (
            <div id="qr-print-poster" className="hidden">
              <div className="max-w-lg w-full border-4 border-[#004548] rounded-2xl p-8 flex flex-col items-center text-center gap-5 bg-white text-[#191C1C]">
                <div>
                  <p className="font-headline text-3xl font-bold text-[#004548]">
                    Maderacolor&apos;s Carpintería
                  </p>
                  <p className="font-body text-lg font-medium text-[#3F4949] mt-1">
                    Control de Asistencia — Taller Principal
                  </p>
                </div>

                <div className="p-4 rounded-xl border-2 border-[#BEC8C9] bg-white">
                  <img
                    src={qrDataUrl}
                    alt={`Código QR para imprimir ${workshopQrToken}`}
                    className="w-72 h-72 object-contain"
                  />
                </div>

                <p className="font-mono text-base font-semibold tracking-wider text-[#191C1C]">
                  {workshopQrToken}
                </p>

                <div className="w-full rounded-lg bg-[#F2F4F4] p-4 text-left font-body text-sm text-[#191C1C] flex flex-col gap-1">
                  <p className="font-semibold text-[#004548]">Instrucciones para empleados:</p>
                  <p>1. Ingresa a tu cuenta en la app de Maderacolor&apos;s.</p>
                  <p>2. Toca &ldquo;Registrar entrada QR&rdquo; o &ldquo;Registrar salida QR&rdquo;.</p>
                  <p>3. Apunta la cámara de tu celular a este código QR.</p>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </>
  );
}

function QrListener({ onOpen }: { onOpen: () => void }) {
  useEffect(() => {
    const handler = () => onOpen();
    window.addEventListener('mc-open-qr', handler);
    return () => window.removeEventListener('mc-open-qr', handler);
  }, [onOpen]);
  return null;
}
