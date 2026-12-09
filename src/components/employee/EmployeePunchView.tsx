import React, { useEffect, useState } from 'react';
import {
  formatColombiaTime,
  formatCountdownSeconds,
  formatMinutesAsHours,
  getBreakWindowState,
  useAppStore,
} from '../../store/appStore';
import { Employee } from '../../types';

interface EmployeePunchViewProps {
  employee: Employee;
}

export function EmployeePunchView({ employee }: EmployeePunchViewProps) {
  const {
    events,
    observations,
    schedule,
    workshopQrToken,
    employeePunchQr,
    employeePunchExternal,
    employeeToggleBreak,
    employeeSaveObservation,
  } = useAppStore();

  const [now, setNow] = useState(() => new Date());
  const [qrModal, setQrModal] = useState<'ENTRADA' | 'SALIDA' | null>(null);
  const [extModal, setExtModal] = useState<'ENTRADA' | 'SALIDA' | null>(null);
  const [obsModalOpen, setObsModalOpen] = useState(false);

  const [extProject, setExtProject] = useState('');
  const [extLocation, setExtLocation] = useState('');
  const [extPin, setExtPin] = useState('');
  const [extObs, setExtObs] = useState('');
  const [extError, setExtError] = useState('');

  const [obsText, setObsText] = useState('');
  const [breakError, setBreakError] = useState('');
  const [togglingBreak, setTogglingBreak] = useState(false);

  useEffect(() => {
    const id = setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => clearInterval(id);
  }, []);

  const clockLabel = formatColombiaTime(now);
  const breakState = getBreakWindowState(now, schedule, employee);

  const isShiftOpen =
    employee.attendanceStatus === 'En turno' ||
    employee.attendanceStatus === 'Exterior' ||
    employee.attendanceStatus === 'Pausa activa';

  const empEvents = events.filter((e) => e.employeeId === employee.id);
  const latestObs = observations.find((o) => o.employeeId === employee.id);

  const [submittingExt, setSubmittingExt] = useState(false);

  const handleConfirmQr = async () => {
    if (!qrModal) return;
    await employeePunchQr(employee.id, qrModal);
    setQrModal(null);
  };

  const handleSubmitExternal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!extModal || submittingExt) return;
    setExtError('');
    setSubmittingExt(true);
    try {
      const res = await employeePunchExternal(employee.id, extModal, {
        project: extProject,
        location: extLocation,
        pin: extPin,
        observation: extObs,
      });
      if (!res.ok) {
        setExtError(res.error || 'Error validando PIN');
        return;
      }
      setExtProject('');
      setExtLocation('');
      setExtPin('');
      setExtObs('');
      setExtModal(null);
    } finally {
      setSubmittingExt(false);
    }
  };

  const handleSubmitObs = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!obsText.trim()) return;
    await employeeSaveObservation(employee.id, obsText.trim());
    setObsText('');
    setObsModalOpen(false);
  };

  return (
    <>
      {employee.status === 'Vacaciones' && (
        <section aria-label="Estado de vacaciones">
          <div className="rounded-md bg-light-secondary-container/45 border border-light-secondary/40 p-gutter-md flex items-start gap-gutter-sm">
            <span className="material-symbols-outlined text-light-primary text-title-lg mt-0.5" aria-hidden="true">
              beach_access
            </span>
            <div>
              <p className="font-body text-label-lg text-light-on-surface">
                Actualmente en vacaciones ({employee.vacationDays || 7} días)
              </p>
              <p className="font-body text-body-sm text-light-on-surface-variant mt-0.5">
                {employee.vacationStartDate && employee.vacationEndDate
                  ? `Del ${employee.vacationStartDate} al ${employee.vacationEndDate}. `
                  : ''}
                Tu pago semanal de los viernes se mantiene completo y sin descuentos.
              </p>
            </div>
          </div>
        </section>
      )}

      {/* Shift Status & Live Server Clock Card */}
      <section aria-label="Estado de la jornada actual">
        <article className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-md flex flex-col gap-gutter-md">
          <header className="flex items-start justify-between gap-gutter-sm">
            <div>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                Lun 7 dic 2026 • America/Bogota
              </p>
              <p className="font-mono text-mono-lg text-light-on-surface tabular-nums mt-gutter-xs">
                {clockLabel}
              </p>
            </div>
            <span
              role="status"
              className={`inline-flex items-center gap-gutter-xs px-gutter-sm py-1 rounded-full shrink-0 ${
                employee.attendanceStatus === 'En turno'
                  ? 'bg-success text-on-success'
                  : employee.attendanceStatus === 'Exterior' ||
                    employee.attendanceStatus === 'Pausa activa'
                  ? 'bg-light-secondary-container text-light-on-secondary-container'
                  : 'bg-light-surface-variant text-light-on-surface-variant'
              }`}
            >
              <span className="material-symbols-outlined text-body-sm" aria-hidden="true">
                {isShiftOpen ? 'check_circle' : 'schedule'}
              </span>
              <span className="font-body text-label-md">{employee.attendanceStatus}</span>
            </span>
          </header>

          <div className="grid grid-cols-2 gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant">
            <div className="rounded bg-light-surface-container-low p-gutter-sm">
              <p className="font-body text-body-sm text-light-on-surface-variant">Tiempo hoy</p>
              <p className="font-mono text-mono-md text-light-on-surface tabular-nums mt-gutter-xs">
                {formatMinutesAsHours(employee.hoursTodayMinutes)}
              </p>
            </div>
            <div className="rounded bg-light-surface-container-low p-gutter-sm">
              <p className="font-body text-body-sm text-light-on-surface-variant">Sesión actual</p>
              <p className="font-mono text-mono-md text-light-primary tabular-nums mt-gutter-xs truncate">
                {isShiftOpen
                  ? `#2 • ${employee.attendanceStatus === 'Exterior' ? 'PIN Ext.' : 'Taller QR'}`
                  : `Cerrada • ${employee.lastEventTime}`}
              </p>
            </div>
          </div>
        </article>
      </section>

      {/* Primary Attendance Actions */}
      <section aria-label="Marcación de asistencia" className="flex flex-col gap-gutter-sm">
        <div className="flex items-baseline justify-between">
          <h1 className="font-headline text-headline-lg-mobile text-light-on-surface">
            Marcación
          </h1>
          <span className="font-body text-body-sm text-light-on-surface-variant">
            Siguiente evento: {isShiftOpen ? 'Salida' : 'Entrada'}
          </span>
        </div>

        {/* Allowed Next Actions */}
        <div className="grid grid-cols-1 gap-gutter-sm">
          <button
            type="button"
            onClick={() => setQrModal(isShiftOpen ? 'SALIDA' : 'ENTRADA')}
            className="w-full inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-3 min-h-[52px] rounded-md bg-light-primary text-light-on-primary font-body text-label-lg transition-colors duration-150 hover:bg-light-primary-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary focus-visible:ring-offset-2"
          >
            <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
              qr_code_scanner
            </span>
            <span>{isShiftOpen ? 'Registrar salida QR' : 'Registrar entrada QR'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setExtError('');
              setExtModal(isShiftOpen ? 'SALIDA' : 'ENTRADA');
            }}
            className="w-full inline-flex items-center justify-center gap-gutter-sm px-gutter-md py-3 min-h-[48px] rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface font-body text-label-lg transition-colors duration-150 hover:bg-light-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary"
          >
            <span className="material-symbols-outlined text-title-lg text-light-primary" aria-hidden="true">
              pin
            </span>
            <span>
              {isShiftOpen
                ? 'Registrar salida exterior (PIN)'
                : 'Registrar entrada exterior (PIN)'}
            </span>
          </button>
        </div>

        {/* Disabled Opposite Actions (Sequence Guard) */}
        <div className="grid grid-cols-2 gap-gutter-sm">
          <button
            type="button"
            disabled
            className="inline-flex items-center justify-center gap-gutter-xs px-gutter-sm py-2.5 min-h-[44px] rounded-md bg-light-surface-container-high border border-light-outline-variant text-light-on-surface-variant font-body text-label-md cursor-not-allowed opacity-70"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              {isShiftOpen ? 'login' : 'logout'}
            </span>
            <span>{isShiftOpen ? 'Entrada QR' : 'Salida QR'}</span>
          </button>

          <button
            type="button"
            disabled
            className="inline-flex items-center justify-center gap-gutter-xs px-gutter-sm py-2.5 min-h-[44px] rounded-md bg-light-surface-container-high border border-light-outline-variant text-light-on-surface-variant font-body text-label-md cursor-not-allowed opacity-70"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              location_on
            </span>
            <span>{isShiftOpen ? 'Entrada exterior' : 'Salida exterior'}</span>
          </button>
        </div>
      </section>

      {/* Active Break & Daily Observation */}
      <section aria-label="Pausa activa y observación del día" className="grid grid-cols-1 gap-gutter-sm">
        {/* Active Break Card */}
        <article className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-md flex flex-col gap-gutter-sm">
          <header className="flex items-center justify-between gap-gutter-sm">
            <div>
              <h2 className="font-body text-title-md text-light-on-surface">Pausa activa</h2>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                {employee.breaksTakenToday} de 2 hoy • Ventana de {breakState.windowMin} min • Dura{' '}
                {breakState.durationMin} min
              </p>
            </div>
            <span
              role="status"
              className="inline-flex items-center justify-center min-w-[28px] h-6 px-gutter-sm rounded-full bg-light-secondary-container text-light-on-secondary-container font-mono text-label-md tabular-nums shrink-0"
            >
              {employee.breaksTakenToday}/2
            </span>
          </header>

          {employee.inBreak ? (
            <div className="rounded bg-light-secondary-container/40 border border-light-secondary/40 px-3 py-2 flex items-center justify-between gap-gutter-sm">
              <div className="min-w-0">
                <p className="font-body text-label-md text-light-on-surface">
                  Pausa #{employee.breaksTakenToday || 1} en curso
                </p>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  {employee.breakEndsAtMs
                    ? `Reanuda jornada automáticamente a las ${formatColombiaTime(
                        new Date(employee.breakEndsAtMs)
                      )}`
                    : 'Jornada se reanudará automáticamente'}
                </p>
              </div>
              <span className="font-mono text-mono-lg text-light-primary tabular-nums shrink-0">
                {formatCountdownSeconds(breakState.breakRemainingSec)}
              </span>
            </div>
          ) : breakState.isWindowOpen && breakState.canStartBreak ? (
            <div className="rounded bg-success/10 border border-success/30 px-3 py-2 flex items-center justify-between gap-gutter-sm">
              <p className="font-body text-body-sm text-light-on-surface">
                Ventana abierta ({breakState.activeWindowRangeLabel})
              </p>
              <span className="font-mono text-mono-sm text-success tabular-nums shrink-0">
                Cierra en {formatCountdownSeconds(breakState.windowEndsInSec)}
              </span>
            </div>
          ) : (
            <p className="rounded bg-light-surface-container-low px-3 py-2 font-body text-body-sm text-light-on-surface-variant">
              {breakState.blockedReason ||
                `Ventanas: ${breakState.morningRangeLabel} y ${breakState.afternoonRangeLabel}`}
            </p>
          )}

          {breakError && (
            <p className="font-body text-body-sm text-light-error">{breakError}</p>
          )}

          <footer className="flex items-center justify-between gap-gutter-sm pt-gutter-xs">
            <span className="font-body text-body-sm text-light-on-surface-variant">
              {employee.inBreak
                ? 'Al llegar a 00:00 continúa tu turno'
                : `Horarios: ${schedule.breakMorningTime} y ${schedule.breakAfternoonTime}`}
            </span>
            <button
              type="button"
              disabled={togglingBreak || (!employee.inBreak && !breakState.canStartBreak)}
              onClick={async () => {
                setBreakError('');
                setTogglingBreak(true);
                try {
                  const res = await employeeToggleBreak(employee.id);
                  if (!res.ok && res.error) {
                    setBreakError(res.error);
                  }
                } finally {
                  setTogglingBreak(false);
                }
              }}
              className="shrink-0 inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-2.5 min-h-[44px] rounded-md bg-light-secondary-container text-light-on-secondary-container font-body text-label-md transition-opacity duration-150 hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                coffee
              </span>
              <span>
                {togglingBreak
                  ? 'Procesando...'
                  : employee.inBreak
                  ? 'Finalizar pausa'
                  : `Iniciar pausa (${breakState.durationMin}m)`}
              </span>
            </button>
          </footer>
        </article>

        {/* Daily Observation Interactive Card */}
        <button
          type="button"
          onClick={() => setObsModalOpen(true)}
          className="text-left rounded-md bg-light-surface-container-low border border-light-outline-variant p-gutter-md flex items-center justify-between gap-gutter-sm cursor-pointer transition-colors duration-150 hover:bg-light-surface-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary"
        >
          <div className="min-w-0">
            <h2 className="font-body text-title-md text-light-on-surface">
              Observación del día
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant truncate">
              {latestObs
                ? latestObs.text
                : 'Registrar actividades, entregas o novedades de la jornada'}
            </p>
          </div>
          <span className="material-symbols-outlined text-light-primary text-title-lg shrink-0" aria-hidden="true">
            edit_note
          </span>
        </button>
      </section>

      {/* Today's Sessions Timeline */}
      <section aria-label="Registros de hoy" className="flex flex-col gap-gutter-sm">
        <div className="flex items-baseline justify-between">
          <h2 className="font-headline text-headline-md text-light-on-surface">
            Actividad de hoy
          </h2>
          <span className="font-body text-body-sm text-light-on-surface-variant">
            {empEvents.length} registros
          </span>
        </div>

        <article className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant divide-y divide-light-outline-variant">
          {empEvents.map((ev) => (
            <div key={ev.id} className="p-gutter-md flex items-center justify-between gap-gutter-sm">
              <div className="flex items-center gap-gutter-sm min-w-0">
                <span
                  className={`material-symbols-outlined text-title-lg shrink-0 ${
                    ev.type === 'PAUSA_INICIO' || ev.type === 'PAUSA_FIN'
                      ? 'text-light-secondary'
                      : ev.type === 'SALIDA_QR' || ev.type === 'SALIDA_EXTERIOR'
                      ? 'text-light-on-surface-variant'
                      : 'text-light-primary'
                  }`}
                  aria-hidden="true"
                >
                  {ev.type === 'ENTRADA_QR'
                    ? 'qr_code_2'
                    : ev.type === 'SALIDA_QR'
                    ? 'logout'
                    : ev.type === 'PAUSA_INICIO' || ev.type === 'PAUSA_FIN'
                    ? 'coffee'
                    : 'location_on'}
                </span>
                <div className="min-w-0">
                  <p className="font-body text-label-lg text-light-on-surface truncate">
                    {ev.title}
                  </p>
                  <p className="font-body text-body-sm text-light-on-surface-variant truncate">
                    {ev.subtitle}
                  </p>
                </div>
              </div>
              <span className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums shrink-0">
                {ev.timeLabel}
              </span>
            </div>
          ))}
        </article>
      </section>

      {/* External PIN Modal */}
      {extModal && (
        <div
          className="fixed inset-0 z-30 bg-light-scrim/50 flex items-end justify-center p-gutter-md"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-external-title"
        >
          <div className="w-full max-w-md rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
            <header className="flex items-center justify-between gap-gutter-sm">
              <h2 id="modal-external-title" className="font-headline text-headline-md text-light-on-surface">
                {extModal === 'SALIDA' ? 'Salida exterior (PIN)' : 'Entrada exterior (PIN)'}
              </h2>
              <button
                type="button"
                onClick={() => setExtModal(null)}
                aria-label="Cerrar panel"
                className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-light-surface-container-low border border-light-outline-variant text-light-on-surface"
              >
                <span className="material-symbols-outlined text-title-md">close</span>
              </button>
            </header>

            <form onSubmit={handleSubmitExternal} className="flex flex-col gap-gutter-md">
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-body text-label-md text-light-on-surface">
                  Proyecto o cliente
                </span>
                <input
                  type="text"
                  required
                  value={extProject}
                  onChange={(e) => setExtProject(e.target.value)}
                  placeholder="Ej. Cocina integral — Laureles"
                  className="w-full min-h-[44px] px-gutter-md py-2 rounded bg-light-surface-container-lowest border border-light-outline text-light-on-surface font-body text-body-md"
                />
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-body text-label-md text-light-on-surface">
                  Ubicación declarada
                </span>
                <input
                  type="text"
                  required
                  value={extLocation}
                  onChange={(e) => setExtLocation(e.target.value)}
                  placeholder="Ej. Cra 76 #34-18, Medellín"
                  className="w-full min-h-[44px] px-gutter-md py-2 rounded bg-light-surface-container-lowest border border-light-outline text-light-on-surface font-body text-body-md"
                />
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-body text-label-md text-light-on-surface">PIN personal</span>
                <div className="relative flex items-center">
                  <span
                    className="material-symbols-outlined absolute left-3 text-light-on-surface-variant text-title-md pointer-events-none"
                    aria-hidden="true"
                  >
                    pin
                  </span>
                  <input
                    type="password"
                    inputMode="numeric"
                    required
                    maxLength={6}
                    value={extPin}
                    onChange={(e) => setExtPin(e.target.value)}
                    placeholder="••••"
                    className="w-full min-h-[44px] pl-10 pr-gutter-md py-2 rounded bg-light-surface-container-lowest border border-light-outline text-light-on-surface font-mono text-mono-md"
                  />
                </div>
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-body text-label-md text-light-on-surface">
                  Observación de marcación
                </span>
                <textarea
                  rows={2}
                  required
                  value={extObs}
                  onChange={(e) => setExtObs(e.target.value)}
                  placeholder="Ej. Salida a obra para ajuste de puertas"
                  className="w-full px-gutter-md py-2 rounded bg-light-surface-container-lowest border border-light-outline text-light-on-surface font-body text-body-md"
                />
              </label>

              {extError && (
                <p className="font-body text-body-sm text-light-error">{extError}</p>
              )}

              <button
                type="submit"
                disabled={submittingExt}
                className="w-full inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-3 min-h-[48px] rounded-md bg-light-primary text-light-on-primary font-body text-label-lg hover:bg-light-primary-container disabled:opacity-60"
              >
                <span>{submittingExt ? 'Registrando...' : 'Confirmar marcación exterior'}</span>
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Daily Observation Modal */}
      {obsModalOpen && (
        <div
          className="fixed inset-0 z-30 bg-light-scrim/50 flex items-end justify-center p-gutter-md"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-obs-title"
        >
          <div className="w-full max-w-md rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
            <header className="flex items-center justify-between gap-gutter-sm">
              <h2 id="modal-obs-title" className="font-headline text-headline-md text-light-on-surface">
                Observación del día
              </h2>
              <button
                type="button"
                onClick={() => setObsModalOpen(false)}
                aria-label="Cerrar panel"
                className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-light-surface-container-low border border-light-outline-variant text-light-on-surface"
              >
                <span className="material-symbols-outlined text-title-md">close</span>
              </button>
            </header>

            <form onSubmit={handleSubmitObs} className="flex flex-col gap-gutter-md">
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-body text-label-md text-light-on-surface">
                  Novedades o actividades realizadas
                </span>
                <textarea
                  rows={4}
                  required
                  value={obsText}
                  onChange={(e) => setObsText(e.target.value)}
                  placeholder="Ej. Se finalizó armado de módulos para proyecto Nogal; pendiente entrega de herrajes."
                  className="w-full px-gutter-md py-2 rounded bg-light-surface-container-lowest border border-light-outline text-light-on-surface font-body text-body-md"
                />
              </label>
              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-3 min-h-[48px] rounded-md bg-light-primary text-light-on-primary font-body text-label-lg hover:bg-light-primary-container"
              >
                <span>Guardar observación</span>
              </button>
            </form>
          </div>
        </div>
      )}

      {/* QR Confirmation Modal */}
      {qrModal && (
        <div
          className="fixed inset-0 z-30 bg-light-scrim/50 flex items-end justify-center p-gutter-md"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-qr-title"
        >
          <div className="w-full max-w-md rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
            <header className="flex items-center justify-between gap-gutter-sm">
              <h2 id="modal-qr-title" className="font-headline text-headline-md text-light-on-surface">
                Validar código QR del taller
              </h2>
              <button
                type="button"
                onClick={() => setQrModal(null)}
                aria-label="Cerrar panel"
                className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-light-surface-container-low border border-light-outline-variant text-light-on-surface"
              >
                <span className="material-symbols-outlined text-title-md">close</span>
              </button>
            </header>
            <div className="rounded-md bg-light-surface-container-low border border-light-outline-variant p-gutter-lg flex flex-col items-center text-center gap-gutter-sm">
              <span
                className="material-symbols-outlined text-display-lg-mobile text-light-primary"
                aria-hidden="true"
              >
                qr_code_scanner
              </span>
              <p className="font-body text-title-md text-light-on-surface">
                Apunta al QR dinámico del taller
              </p>
              <p className="font-mono text-mono-sm text-light-primary tabular-nums">
                {workshopQrToken}
              </p>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                El servidor validará tu sesión y registrará la hora oficial de Colombia.
              </p>
            </div>
            <button
              type="button"
              onClick={handleConfirmQr}
              className="w-full inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-3 min-h-[48px] rounded-md bg-light-primary text-light-on-primary font-body text-label-lg hover:bg-light-primary-container"
            >
              <span>
                {qrModal === 'SALIDA' ? 'Confirmar salida QR' : 'Confirmar entrada QR'}
              </span>
            </button>
          </div>
        </div>
      )}
    </>
  );
}
