import React, { useEffect, useState } from 'react';
import {
  addMinutesTo24hAs12h,
  calculateOvertimeHourPriceCop,
  calculateOvertimeTotalCop,
  format24hTo12h,
  formatCop,
  formatCountdownSeconds,
  formatMinutesAsHours,
  formatOvertimeRuleLabel,
  useAppStore,
} from '../../store/appStore';
import { OvertimeCategory } from '../../types';
import { BOOTSTRAP_ADMIN_EMAIL } from '../../firebase';
import {
  buildAdminInviteUrl,
  resolveAdminRoleLabel,
} from '../../utils/adminManagement';
import {
  buildAdminWeeklyReport,
  CURRENT_WEEK_ISO,
  RECENT_WEEK_PRESETS,
  shiftIsoWeek,
} from '../../utils/weekReports';
import {
  calculateLiveWorkedSeconds,
  findOpenShiftStartMs,
  formatElapsedClock,
  getColombiaDateKey,
  isEmployeeShiftOpen,
} from '../../utils/attendanceState';

export function AttendanceView() {
  const { events, observations, employees } = useAppStore();
  const [tab, setTab] = useState<'eventos' | 'observaciones'>('eventos');

  return (
    <div className="flex flex-col gap-gutter-lg">
      <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
        <div className="inline-flex p-1 rounded-md bg-light-surface-container-low border border-light-outline-variant gap-1">
          <button
            type="button"
            onClick={() => setTab('eventos')}
            className={`px-4 py-2 rounded font-body text-label-md transition-colors ${
              tab === 'eventos'
                ? 'bg-light-primary text-light-on-primary'
                : 'text-light-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            Bitácora de marcaciones ({events.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('observaciones')}
            className={`px-4 py-2 rounded font-body text-label-md transition-colors ${
              tab === 'observaciones'
                ? 'bg-light-primary text-light-on-primary'
                : 'text-light-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            Observaciones del personal ({observations.length})
          </button>
        </div>

        <span className="font-body text-body-sm text-light-on-surface-variant">
          {employees.filter((e) => e.attendanceStatus === 'En turno').length} en taller •{' '}
          {employees.filter((e) => e.attendanceStatus === 'Exterior').length} en exterior
        </span>
      </div>

      {tab === 'eventos' ? (
        <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-light-outline-variant bg-light-surface-container-low">
                  <th className="px-4 py-3 font-body text-label-md text-light-on-surface-variant">
                    Empleado
                  </th>
                  <th className="px-4 py-3 font-body text-label-md text-light-on-surface-variant">
                    Evento
                  </th>
                  <th className="px-4 py-3 font-body text-label-md text-light-on-surface-variant">
                    Detalle / Proyecto
                  </th>
                  <th className="px-4 py-3 font-body text-label-md text-light-on-surface-variant text-right">
                    Hora oficial
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant">
                {events.map((ev) => (
                  <tr key={ev.id} className="hover:bg-light-surface-container-low">
                    <td className="px-4 py-3 font-body text-label-lg text-light-on-surface">
                      {ev.employeeName}
                    </td>
                    <td className="px-4 py-3 font-body text-body-md text-light-on-surface">
                      {ev.title}
                    </td>
                    <td className="px-4 py-3 font-body text-body-sm text-light-on-surface-variant">
                      {ev.subtitle}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-mono-sm text-light-on-surface tabular-nums">
                      {ev.timeLabel}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : (
        <section className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
          {observations.map((obs) => (
            <article
              key={obs.id}
              className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-md flex flex-col gap-gutter-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-body text-label-lg text-light-on-surface">
                  {obs.employeeName}
                </span>
                <span className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
                  {obs.dateLabel} • {obs.timeLabel}
                </span>
              </div>
              {obs.project && (
                <p className="font-body text-body-sm text-light-primary">{obs.project}</p>
              )}
              <p className="font-body text-body-md text-light-on-surface-variant">{obs.text}</p>
            </article>
          ))}
        </section>
      )}
    </div>
  );
}

export function ProjectsView() {
  const { projects, addProject } = useAppStore();
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    name: '',
    type: 'Taller' as 'Taller' | 'Exterior',
    location: '',
    assignedCount: 2,
    supervisor: 'Carlos Andrés Mejía',
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    addProject({
      ...form,
      status: 'En progreso',
    });
    setModalOpen(false);
    setForm({
      name: '',
      type: 'Taller',
      location: '',
      assignedCount: 2,
      supervisor: 'Carlos Andrés Mejía',
    });
  };

  return (
    <>
      <div className="flex items-center justify-between gap-gutter-md">
        <p className="font-body text-body-md text-light-on-surface-variant">
          Control de proyectos en taller principal y obras de instalación externa.
        </p>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-gutter-xs px-gutter-md py-2.5 rounded-md bg-light-primary text-light-on-primary font-body text-label-lg hover:bg-light-primary-container shrink-0"
        >
          <span className="material-symbols-outlined text-title-md">add</span>
          <span>Nuevo proyecto</span>
        </button>
      </div>

      <section className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-gutter-md">
        {projects.map((p) => (
          <article
            key={p.id}
            className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-md flex flex-col justify-between gap-gutter-md"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="font-headline text-title-lg text-light-on-surface">{p.name}</h2>
                <p className="font-body text-body-sm text-light-on-surface-variant mt-1">
                  {p.location}
                </p>
              </div>
              <span
                className={`px-gutter-sm py-1 rounded-full font-body text-label-md shrink-0 ${
                  p.type === 'Taller'
                    ? 'bg-light-surface-variant text-light-on-surface-variant'
                    : 'bg-light-secondary-container text-light-on-secondary-container'
                }`}
              >
                {p.type}
              </span>
            </div>

            <div className="pt-gutter-sm border-t border-light-outline-variant flex items-center justify-between text-body-sm text-light-on-surface-variant">
              <span>Responsable: {p.supervisor}</span>
              <span className="font-mono text-mono-sm text-light-primary tabular-nums">
                {p.assignedCount} operarios
              </span>
            </div>
          </article>
        ))}
      </section>

      {modalOpen && (
        <div
          className="fixed inset-0 z-30 bg-light-scrim/50 flex items-center justify-center p-gutter-md"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
            <header className="flex items-center justify-between">
              <h2 className="font-headline text-headline-md text-light-on-surface">
                Registrar proyecto
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-light-surface-container-low border border-light-outline-variant"
              >
                <span className="material-symbols-outlined text-title-md">close</span>
              </button>
            </header>

            <form onSubmit={handleSubmit} className="flex flex-col gap-gutter-md">
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-body text-label-md">Nombre del proyecto</span>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Ej. Recepción Torre Norte"
                  className="min-h-[42px] px-3 py-2 rounded border border-light-outline text-body-md"
                />
              </label>
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-body text-label-md">Modalidad</span>
                <select
                  value={form.type}
                  onChange={(e) =>
                    setForm({ ...form, type: e.target.value as 'Taller' | 'Exterior' })
                  }
                  className="min-h-[42px] px-3 py-2 rounded border border-light-outline text-body-md bg-light-surface-container-lowest"
                >
                  <option value="Taller">Taller</option>
                  <option value="Exterior">Exterior</option>
                </select>
              </label>
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-body text-label-md">Ubicación</span>
                <input
                  type="text"
                  required
                  value={form.location}
                  onChange={(e) => setForm({ ...form, location: e.target.value })}
                  placeholder="Ej. Cra 48 #12-30, Medellín"
                  className="min-h-[42px] px-3 py-2 rounded border border-light-outline text-body-md"
                />
              </label>
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-body text-label-md">Operarios asignados</span>
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={form.assignedCount}
                  onChange={(e) => setForm({ ...form, assignedCount: Number(e.target.value) })}
                  className="min-h-[42px] px-3 py-2 rounded border border-light-outline font-mono text-mono-sm"
                />
              </label>
              <button
                type="submit"
                className="w-full py-3 rounded-md bg-light-primary text-light-on-primary text-label-lg hover:bg-light-primary-container"
              >
                Guardar proyecto
              </button>
            </form>
          </div>
        </div>
      )}
    </>
  );
}

export function ActiveBreaksView() {
  const { employees, events, schedule } = useAppStore();
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const hasActive = employees.some(
      (e) =>
        (e.inBreak && typeof e.breakEndsAtMs === 'number') ||
        isEmployeeShiftOpen(e.attendanceStatus)
    );
    if (!hasActive) return;
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, [employees]);

  const todayDateKey = getColombiaDateKey(new Date(nowMs));

  const winMin = schedule.breakWindowMin || 10;
  const durMin = schedule.breakDurationMin || 10;
  const morningStart = schedule.breakMorningStart || '10:00';
  const afternoonStart = schedule.breakAfternoonStart || '15:30';

  return (
    <div className="flex flex-col gap-gutter-lg">
      <div className="rounded-md bg-light-surface-container-low border border-light-outline-variant p-gutter-md flex flex-wrap items-center justify-between gap-gutter-sm">
        <div>
          <p className="font-body text-title-md text-light-on-surface">
            Política de pausas activas (ventana {winMin} min • duración {durMin} min)
          </p>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            Mañana {format24hTo12h(morningStart)} – {addMinutesTo24hAs12h(morningStart, winMin)} • Tarde{' '}
            {format24hTo12h(afternoonStart)} – {addMinutesTo24hAs12h(afternoonStart, winMin)} • Reanudación automática al finalizar
          </p>
        </div>
        <span className="px-gutter-sm py-1 rounded-full bg-success text-on-success font-body text-label-md">
          2 diarias permitidas
        </span>
      </div>

      <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-light-outline-variant bg-light-surface-container-low">
                <th className="px-4 py-3 font-body text-label-md text-light-on-surface-variant">
                  Empleado
                </th>
                <th className="px-4 py-3 font-body text-label-md text-light-on-surface-variant">
                  Estado actual
                </th>
                <th className="px-4 py-3 font-body text-label-md text-light-on-surface-variant text-right">
                  Pausas hoy
                </th>
                <th className="px-4 py-3 font-body text-label-md text-light-on-surface-variant text-right">
                  Tiempo laborado
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant">
              {employees.map((emp) => {
                const remainingSec =
                  emp.inBreak && typeof emp.breakEndsAtMs === 'number'
                    ? Math.max(0, Math.ceil((emp.breakEndsAtMs - nowMs) / 1000))
                    : 0;
                return (
                  <tr key={emp.id} className="hover:bg-light-surface-container-low">
                    <td className="px-4 py-3">
                      <p className="font-body text-label-lg text-light-on-surface">{emp.shortName}</p>
                      <p className="font-body text-body-sm text-light-on-surface-variant">
                        {emp.code} • {emp.roleTitle}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`px-gutter-sm py-1 rounded-full font-body text-label-md ${
                          emp.inBreak
                            ? 'bg-light-secondary-container text-light-on-secondary-container'
                            : 'bg-light-surface-variant text-light-on-surface-variant'
                        }`}
                      >
                        {emp.inBreak
                          ? `En pausa (${formatCountdownSeconds(remainingSec)})`
                          : emp.attendanceStatus}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-mono-md text-light-primary tabular-nums">
                      {emp.breaksTakenToday} / 2
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-mono-sm text-light-on-surface tabular-nums">
                      {(() => {
                        const live = calculateLiveWorkedSeconds(
                          emp,
                          nowMs,
                          todayDateKey,
                          findOpenShiftStartMs(events, emp.id)
                        );
                        return live.isRunning
                          ? formatElapsedClock(live.totalSeconds)
                          : formatMinutesAsHours(live.completedMinutes);
                      })()}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

export function OvertimeView() {
  const {
    employees,
    projects,
    schedule,
    overtimeRequests,
    addOvertimeRequest,
    updateOvertimeStatus,
  } = useAppStore();
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<{
    employeeId: string;
    dateLabel: string;
    category: OvertimeCategory;
    hours: number;
    project: string;
    reason: string;
    status: 'Pendiente' | 'Aprobada';
  }>({
    employeeId: employees[0]?.id || '',
    dateLabel: 'Lun 7 dic 2026',
    category: 'Extra diurna',
    hours: 2,
    project: projects[0]?.name || 'Taller Principal',
    reason: '',
    status: 'Aprobada',
  });

  const resolvedEmpId = form.employeeId || employees[0]?.id || '';
  const selectedEmp = employees.find((e) => e.id === resolvedEmpId) || employees[0];
  const previewCop = selectedEmp
    ? calculateOvertimeTotalCop(selectedEmp.salaryCop, form.category, form.hours, schedule)
    : 0;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!resolvedEmpId) return;
    void addOvertimeRequest({ ...form, employeeId: resolvedEmpId });
    setModalOpen(false);
    setForm((prev) => ({ ...prev, hours: 2, reason: '' }));
  };

  return (
    <>
      <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant overflow-hidden">
        <header className="p-gutter-md border-b border-light-outline-variant flex flex-wrap items-center justify-between gap-gutter-sm">
          <div>
            <h2 className="font-headline text-headline-md text-light-on-surface">
              Solicitudes y validación de horas extras
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Tarifa global aplicada: Diurna {formatOvertimeRuleLabel(schedule.overtimeRates.overtimeDay)} • Nocturna {formatOvertimeRuleLabel(schedule.overtimeRates.overtimeNight)} • Recargo {formatOvertimeRuleLabel(schedule.overtimeRates.nightSurcharge)} • Dom/Fest {formatOvertimeRuleLabel(schedule.overtimeRates.sundayHoliday)}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center gap-gutter-xs px-gutter-md py-2 rounded-md bg-light-primary text-light-on-primary font-body text-label-md hover:bg-light-primary-container shrink-0"
          >
            <span className="material-symbols-outlined text-title-md">add</span>
            <span>Registrar hora extra</span>
          </button>
        </header>

        <div className="divide-y divide-light-outline-variant">
          {overtimeRequests.map((ot) => {
            const emp = employees.find((e) => e.id === ot.employeeId);
            const salary = emp?.salaryCop ?? 500000;
            const hourPrice = calculateOvertimeHourPriceCop(salary, ot.category, schedule);
            const totalCop = calculateOvertimeTotalCop(salary, ot.category, ot.hours, schedule);
            return (
              <div
                key={ot.id}
                className="p-gutter-md flex flex-wrap items-center justify-between gap-gutter-md hover:bg-light-surface-container-low"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-gutter-sm">
                    <p className="font-body text-label-lg text-light-on-surface">{ot.employeeName}</p>
                    <span className="px-2 py-0.5 rounded-full bg-light-surface-variant text-light-on-surface-variant font-mono text-mono-sm tabular-nums">
                      +{ot.hours}h
                    </span>
                    <span className="font-body text-body-sm text-light-primary">{ot.category}</span>
                    <span className="font-mono text-mono-sm text-light-on-surface tabular-nums">
                      {formatCop(totalCop)} ({formatCop(hourPrice)}/h)
                    </span>
                  </div>
                  <p className="font-body text-body-sm text-light-on-surface-variant mt-1">
                    {ot.dateLabel} • {ot.project} — {ot.reason}
                  </p>
                </div>

                <div className="flex items-center gap-gutter-xs shrink-0">
                  {ot.status === 'Pendiente' ? (
                    <>
                      <button
                        type="button"
                        onClick={() => updateOvertimeStatus(ot.id, 'Aprobada')}
                        className="px-3 py-1.5 rounded bg-success text-on-success font-body text-label-md hover:opacity-90"
                      >
                        Aprobar
                      </button>
                      <button
                        type="button"
                        onClick={() => updateOvertimeStatus(ot.id, 'Rechazada')}
                        className="px-3 py-1.5 rounded bg-light-error-container text-light-on-error-container font-body text-label-md hover:opacity-90"
                      >
                        Rechazar
                      </button>
                    </>
                  ) : (
                    <span
                      className={`px-gutter-sm py-1 rounded-full font-body text-label-md ${
                        ot.status === 'Aprobada'
                          ? 'bg-success text-on-success'
                          : 'bg-light-error-container text-light-on-error-container'
                      }`}
                    >
                      {ot.status}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {modalOpen && (
        <div
          className="fixed inset-0 z-30 bg-light-scrim/50 flex items-center justify-center p-gutter-md"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
            <header className="flex items-center justify-between">
              <h2 className="font-headline text-headline-md text-light-on-surface">
                Registrar hora extra
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-light-surface-container-low border border-light-outline-variant"
              >
                <span className="material-symbols-outlined text-title-md">close</span>
              </button>
            </header>

            <form onSubmit={handleSubmit} className="flex flex-col gap-gutter-md">
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-body text-label-md">Empleado</span>
                <select
                  value={form.employeeId}
                  onChange={(e) => setForm({ ...form, employeeId: e.target.value })}
                  className="min-h-[42px] px-3 py-2 rounded border border-light-outline bg-light-surface-container-lowest text-body-md"
                >
                  {employees.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.shortName} ({emp.code})
                    </option>
                  ))}
                </select>
              </label>

              <div className="grid grid-cols-2 gap-gutter-sm">
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-body text-label-md">Categoría</span>
                  <select
                    value={form.category}
                    onChange={(e) =>
                      setForm({ ...form, category: e.target.value as OvertimeCategory })
                    }
                    className="min-h-[42px] px-3 py-2 rounded border border-light-outline bg-light-surface-container-lowest text-body-md"
                  >
                    <option value="Extra diurna">Extra diurna</option>
                    <option value="Extra nocturna">Extra nocturna</option>
                    <option value="Recargo nocturno">Recargo nocturno</option>
                    <option value="Fin de semana">Fin de semana</option>
                  </select>
                </label>

                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-body text-label-md">Cantidad de horas</span>
                  <input
                    type="number"
                    min={0.5}
                    step={0.5}
                    value={form.hours}
                    onChange={(e) => setForm({ ...form, hours: Number(e.target.value) })}
                    className="min-h-[42px] px-3 py-2 rounded border border-light-outline font-mono text-mono-sm tabular-nums"
                  />
                </label>
              </div>

              <div className="grid grid-cols-2 gap-gutter-sm">
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-body text-label-md">Fecha</span>
                  <input
                    type="text"
                    required
                    value={form.dateLabel}
                    onChange={(e) => setForm({ ...form, dateLabel: e.target.value })}
                    className="min-h-[42px] px-3 py-2 rounded border border-light-outline text-body-md"
                  />
                </label>

                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-body text-label-md">Estado inicial</span>
                  <select
                    value={form.status}
                    onChange={(e) =>
                      setForm({ ...form, status: e.target.value as 'Pendiente' | 'Aprobada' })
                    }
                    className="min-h-[42px] px-3 py-2 rounded border border-light-outline bg-light-surface-container-lowest text-body-md"
                  >
                    <option value="Aprobada">Aprobada (sumar a nómina)</option>
                    <option value="Pendiente">Pendiente de revisión</option>
                  </select>
                </label>
              </div>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-body text-label-md">Proyecto / Motivo</span>
                <input
                  type="text"
                  required
                  value={form.reason}
                  onChange={(e) => setForm({ ...form, reason: e.target.value })}
                  placeholder="Ej. Acabado urgente de tablero en taller"
                  className="min-h-[42px] px-3 py-2 rounded border border-light-outline text-body-md"
                />
              </label>

              <div className="rounded bg-light-surface-container-low p-gutter-sm flex items-center justify-between">
                <span className="font-body text-body-sm text-light-on-surface-variant">
                  Valor calculado según tarifa global:
                </span>
                <span className="font-mono text-mono-md text-light-primary tabular-nums">
                  {formatCop(previewCop)} COP
                </span>
              </div>

              <button
                type="submit"
                className="w-full py-3 rounded-md bg-light-primary text-light-on-primary text-label-lg hover:bg-light-primary-container"
              >
                Guardar hora extra
              </button>
            </form>
          </div>
        </div>
      )}
    </>
  );
}

export function ReportsView() {
  const { employees, overtimeRequests, schedule } = useAppStore();
  const [selectedWeek, setSelectedWeek] = useState<string>(CURRENT_WEEK_ISO);

  const report = buildAdminWeeklyReport(selectedWeek, employees, overtimeRequests, schedule);
  const hasPresetMatch = RECENT_WEEK_PRESETS.some((p) => p.iso === selectedWeek);

  const exportWeeklyCsv = () => {
    const header = [
      'Semana',
      'Pago_Viernes',
      'Corte_Sab_Vie',
      'Codigo',
      'Empleado',
      'Ordinarias',
      'Extras_LV',
      'Fin_Semana_Anterior_Sumado',
      'Fin_Semana_Pasa_Prox_Viernes',
      'Valor_Extras_Y_FinSem_COP',
    ].join(',');
    const lines = report.rows.map((r) =>
      [
        selectedWeek,
        `"${report.payPeriod.paydayLabel}"`,
        `"${report.rangeLabel}"`,
        r.employee.code,
        `"${r.employee.shortName}"`,
        `"${formatMinutesAsHours(r.ordinaryMinutes)}"`,
        `"${formatMinutesAsHours(r.overtimeMinutes)}"`,
        `"${formatMinutesAsHours(r.weekendMinutes)}"`,
        `"${formatMinutesAsHours(r.deferredWeekendMinutes)}"`,
        r.overtimeCostCop,
      ].join(',')
    );
    const blob = new Blob([[header, ...lines].join('\n')], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `informe_viernes_${selectedWeek}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex flex-col gap-gutter-lg">
      {/* Week Picker Bar */}
      <section
        aria-label="Selector de semana para informe"
        className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-md flex flex-wrap items-center justify-between gap-gutter-md"
      >
        <div className="flex flex-col gap-0.5">
          <p className="font-body text-label-md text-light-on-surface">
            Corte semanal (Pago {report.payPeriod.paydayLabel})
          </p>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            {report.rangeLabel} • Fin de semana sumado: {report.payPeriod.prevWeekendRangeLabel}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-gutter-xs">
          <button
            type="button"
            onClick={() => setSelectedWeek((w) => shiftIsoWeek(w, -1))}
            aria-label="Semana anterior"
            className="inline-flex items-center justify-center w-10 h-10 rounded-md border border-light-outline-variant bg-light-surface-container-low text-light-on-surface hover:bg-light-surface-container"
          >
            <span className="material-symbols-outlined text-title-md">chevron_left</span>
          </button>

          <select
            aria-label="Seleccionar semana reciente"
            value={hasPresetMatch ? selectedWeek : 'custom'}
            onChange={(e) => {
              if (e.target.value !== 'custom') setSelectedWeek(e.target.value);
            }}
            className="min-h-[40px] px-3 py-2 rounded-md border border-light-outline bg-light-surface-container-lowest font-body text-body-md text-light-on-surface"
          >
            {RECENT_WEEK_PRESETS.map((preset) => (
              <option key={preset.iso} value={preset.iso}>
                {preset.label}
              </option>
            ))}
            {!hasPresetMatch && (
              <option value="custom">Personalizada ({report.rangeLabel})</option>
            )}
          </select>

          <input
            type="week"
            aria-label="Elegir semana en calendario"
            value={selectedWeek}
            onChange={(e) => {
              if (e.target.value) setSelectedWeek(e.target.value);
            }}
            className="min-h-[40px] px-3 py-1.5 rounded-md border border-light-outline bg-light-surface-container-lowest font-mono text-mono-sm text-light-on-surface"
          />

          <button
            type="button"
            onClick={() => setSelectedWeek((w) => shiftIsoWeek(w, 1))}
            aria-label="Semana siguiente"
            className="inline-flex items-center justify-center w-10 h-10 rounded-md border border-light-outline-variant bg-light-surface-container-low text-light-on-surface hover:bg-light-surface-container"
          >
            <span className="material-symbols-outlined text-title-md">chevron_right</span>
          </button>

          <button
            type="button"
            onClick={exportWeeklyCsv}
            className="inline-flex items-center gap-gutter-xs px-3 py-2 min-h-[40px] rounded-md bg-light-primary text-light-on-primary font-body text-label-md hover:bg-light-primary-container whitespace-nowrap"
          >
            <span className="material-symbols-outlined text-title-md">download</span>
            <span>Exportar CSV</span>
          </button>
        </div>
      </section>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-md">
        <article className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-md">
          <p className="font-body text-label-md text-light-on-surface-variant">
            Cumplimiento de jornada semanal
          </p>
          <p className="font-mono text-mono-lg text-light-primary tabular-nums mt-2">
            {report.isFuture ? '—' : `${report.compliancePct}%`}
          </p>
          <p className="font-body text-body-sm text-light-on-surface-variant mt-1">
            Corte {report.rangeLabel}
          </p>
        </article>

        <article className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-md">
          <p className="font-body text-label-md text-light-on-surface-variant">
            Extras L–V + Fin de sem. sumado
          </p>
          <p className="font-mono text-mono-lg text-light-secondary tabular-nums mt-2">
            {formatMinutesAsHours(report.totalOvertimeMinutes + report.totalWeekendMinutes)}
          </p>
          <p className="font-body text-body-sm text-light-on-surface-variant mt-1">
            {report.totalDeferredWeekendMinutes > 0
              ? `${formatMinutesAsHours(report.totalDeferredWeekendMinutes)} de este fin de sem. pasan al ${report.payPeriod.nextPaydayLabel}`
              : `${overtimeRequests.filter((o) => o.status === 'Pendiente').length} solicitudes pendientes hoy`}
          </p>
        </article>

        <article className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-md">
          <p className="font-body text-label-md text-light-on-surface-variant">
            Distribución Taller vs Exterior
          </p>
          <p className="font-mono text-mono-lg text-light-on-surface tabular-nums mt-2">
            {report.isFuture ? '—' : `${report.tallerSharePct}% / ${report.exteriorSharePct}%`}
          </p>
          <p className="font-body text-body-sm text-light-on-surface-variant mt-1">
            Basado en marcaciones QR vs PIN
          </p>
        </article>
      </div>

      <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant overflow-hidden">
        <header className="p-gutter-md border-b border-light-outline-variant flex flex-wrap items-center justify-between gap-gutter-sm">
          <div>
            <h2 className="font-headline text-headline-md text-light-on-surface">
              Consolidado semanal para pago {report.payPeriod.paydayLabel}
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              {report.rangeLabel} • Fin de semana sumado al viernes siguiente
            </p>
          </div>
          <span className="font-mono text-mono-sm text-light-primary tabular-nums">
            Total ordinarias: {formatMinutesAsHours(report.totalOrdinaryMinutes)}
          </span>
        </header>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-light-outline-variant bg-light-surface-container-low">
                <th className="px-4 py-3 font-body text-label-md text-light-on-surface-variant">
                  Empleado
                </th>
                <th className="px-4 py-3 font-body text-label-md text-light-on-surface-variant text-right">
                  Ordinarias L–V
                </th>
                <th className="px-4 py-3 font-body text-label-md text-light-on-surface-variant text-right">
                  Extras L–V
                </th>
                <th className="px-4 py-3 font-body text-label-md text-light-on-surface-variant text-right">
                  Fin sem. sumado
                </th>
                <th className="px-4 py-3 font-body text-label-md text-light-on-surface-variant text-right">
                  Pasa próx. Vie
                </th>
                <th className="px-4 py-3 font-body text-label-md text-light-on-surface-variant text-right">
                  Valor recargos (COP)
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant">
              {report.rows.map((row) => (
                <tr key={row.employee.id} className="hover:bg-light-surface-container-low">
                  <td className="px-4 py-3">
                    <p className="font-body text-label-lg text-light-on-surface">
                      {row.employee.shortName}
                    </p>
                    <p className="font-body text-body-sm text-light-on-surface-variant">
                      {row.employee.code} • {row.employee.roleTitle}
                    </p>
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-mono-sm tabular-nums">
                    {formatMinutesAsHours(row.ordinaryMinutes)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-mono-sm tabular-nums">
                    {formatMinutesAsHours(row.overtimeMinutes)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-mono-sm tabular-nums text-light-primary">
                    {formatMinutesAsHours(row.weekendMinutes)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-mono-sm tabular-nums text-light-on-surface-variant">
                    {row.deferredWeekendMinutes > 0
                      ? formatMinutesAsHours(row.deferredWeekendMinutes)
                      : '—'}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-mono-sm text-light-primary tabular-nums">
                    {formatCop(row.overtimeCostCop)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

export function AuditView() {
  const { auditLog } = useAppStore();

  return (
    <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant overflow-hidden">
      <header className="p-gutter-md border-b border-light-outline-variant">
        <h2 className="font-headline text-headline-md text-light-on-surface">
          Registro de auditoría inmutable
        </h2>
        <p className="font-body text-body-sm text-light-on-surface-variant">
          Trazabilidad de marcaciones, cambios de expediente, horarios y aprobaciones de nómina
        </p>
      </header>
      <div className="divide-y divide-light-outline-variant">
        {auditLog.map((item) => (
          <div key={item.id} className="p-gutter-md flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="font-body text-label-lg text-light-on-surface">{item.action}</p>
              <p className="font-body text-body-sm text-light-on-surface-variant mt-0.5">
                {item.actor} • {item.detail}
              </p>
            </div>
            <div className="text-right shrink-0">
              <span className="px-2 py-0.5 rounded bg-light-surface-variant text-light-on-surface-variant font-body text-label-sm">
                {item.module}
              </span>
              <p className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums mt-1">
                {item.timestamp}
              </p>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

export function SettingsView() {
  const {
    session,
    employees,
    invitations,
    admins,
    adminInvites,
    seedDemoData,
    revokeEmployeeInvitation,
    addAdminInvitation,
    revokeAdminInvitation,
    reactivateAdminInvitation,
    switchToRoleView,
    logout,
  } = useAppStore();
  const [seeding, setSeeding] = useState(false);
  const [seedDone, setSeedDone] = useState(false);

  const [newAdminName, setNewAdminName] = useState('');
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [addingAdmin, setAddingAdmin] = useState(false);
  const [adminError, setAdminError] = useState('');
  const [lastCreatedLink, setLastCreatedLink] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const currentRoleLabel = resolveAdminRoleLabel(session?.adminRole, session?.email);
  const supportAdminRecord = admins.find(
    (a) =>
      a.adminRole === 'soporte_tecnico' ||
      a.email.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase()
  );
  const supportEmail = supportAdminRecord?.email || BOOTSTRAP_ADMIN_EMAIL;
  const supportName =
    supportAdminRecord?.displayName ||
    (session?.email.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase()
      ? session.displayName
      : 'Soporte Técnico Principal');

  const handleCopyText = async (text: string, id: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId((curr) => (curr === id ? null : curr)), 2200);
    } catch {
      // Ignore clipboard fallback error
    }
  };

  const handleAddAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (addingAdmin) return;
    setAdminError('');
    setLastCreatedLink('');
    setAddingAdmin(true);
    try {
      const res = await addAdminInvitation({
        displayName: newAdminName,
        email: newAdminEmail,
      });
      if (!res.ok) {
        setAdminError(res.error || 'No se pudo autorizar al nuevo administrador.');
        return;
      }
      setNewAdminName('');
      setNewAdminEmail('');
      if (res.inviteUrl) {
        setLastCreatedLink(res.inviteUrl);
      }
    } catch (err) {
      setAdminError(
        err instanceof Error ? err.message : 'No se pudo guardar la autorización.'
      );
    } finally {
      setAddingAdmin(false);
    }
  };

  return (
    <div className="flex flex-col gap-gutter-lg">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-lg">
        <article className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
          <h2 className="font-headline text-headline-md text-light-on-surface">
            Sede, sesión y Firebase
          </h2>
          <dl className="flex flex-col gap-gutter-sm">
            <div className="rounded bg-light-surface-container-low p-gutter-sm">
              <dt className="font-body text-body-sm text-light-on-surface-variant">Razón social</dt>
              <dd className="font-body text-label-lg text-light-on-surface mt-1">
                Maderacolor&apos;s Carpintería S.A.S.
              </dd>
            </div>
            <div className="rounded bg-light-surface-container-low p-gutter-sm">
              <dt className="font-body text-body-sm text-light-on-surface-variant">
                Cuenta conectada y rol
              </dt>
              <dd className="mt-1 flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-mono-sm text-light-on-surface">
                  {session?.email || 'No identificado'}
                </span>
                <span
                  className={`px-2.5 py-0.5 rounded-full font-body text-label-md ${
                    session?.adminRole === 'soporte_tecnico'
                      ? 'bg-light-secondary-container text-light-on-secondary-container'
                      : 'bg-light-primary text-light-on-primary'
                  }`}
                >
                  {currentRoleLabel}
                </span>
              </dd>
            </div>
            <div className="rounded bg-light-surface-container-low p-gutter-sm">
              <dt className="font-body text-body-sm text-light-on-surface-variant">
                Zona horaria oficial
              </dt>
              <dd className="font-mono text-mono-md text-light-on-surface mt-1">
                America/Bogota (UTC-5)
              </dd>
            </div>
          </dl>
        </article>

        <article className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
          <h2 className="font-headline text-headline-md text-light-on-surface">
            Accesos y datos iniciales
          </h2>
          <div className="flex flex-col gap-gutter-sm">
            {employees.length > 0 && (
              <button
                type="button"
                onClick={() => switchToRoleView('empleado', employees[0].id)}
                className="w-full px-gutter-md py-2.5 rounded-md bg-light-primary text-light-on-primary font-body text-label-lg hover:bg-light-primary-container"
              >
                Previsualizar App del Empleado ({employees[0].shortName})
              </button>
            )}
            <button
              type="button"
              disabled={seeding}
              onClick={async () => {
                setSeeding(true);
                try {
                  await seedDemoData();
                  setSeedDone(true);
                  setTimeout(() => setSeedDone(false), 3000);
                } finally {
                  setSeeding(false);
                }
              }}
              className="w-full px-gutter-md py-2.5 rounded-md border border-light-outline-variant text-light-on-surface font-body text-label-md hover:bg-light-surface-container-low disabled:opacity-60"
            >
              {seeding
                ? 'Cargando registros...'
                : seedDone
                ? 'Datos de demostración guardados en Firestore'
                : 'Cargar datos de demostración en Firestore'}
            </button>
            <button
              type="button"
              onClick={() => void logout()}
              className="w-full px-gutter-md py-2.5 rounded-md bg-light-error-container text-light-on-error-container font-body text-label-md hover:opacity-90"
            >
              Cerrar sesión
            </button>
          </div>
        </article>
      </div>

      {/* Administradores y Soporte Técnico */}
      <section
        aria-label="Administradores y Soporte Técnico"
        className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant overflow-hidden"
      >
        <header className="p-gutter-md border-b border-light-outline-variant flex flex-wrap items-center justify-between gap-gutter-sm">
          <div>
            <h2 className="font-headline text-headline-md text-light-on-surface">
              Administradores y Soporte Técnico
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              El administrador principal opera como Soporte Técnico. Desde aquí puedes autorizar nuevos administradores por correo.
            </p>
          </div>
          <span className="px-gutter-sm py-1 rounded-full bg-light-secondary-container text-light-on-secondary-container font-body text-label-md">
            {1 + adminInvites.filter((i) => i.status !== 'Revocado').length} con acceso
          </span>
        </header>

        <div className="p-gutter-md border-b border-light-outline-variant bg-light-surface-container-low/60">
          <form onSubmit={handleAddAdmin} className="grid grid-cols-1 md:grid-cols-12 gap-gutter-sm items-end">
            <label className="md:col-span-4 flex flex-col gap-gutter-xs">
              <span className="font-body text-label-md text-light-on-surface">
                Nombre del administrador
              </span>
              <input
                type="text"
                required
                value={newAdminName}
                onChange={(e) => setNewAdminName(e.target.value)}
                placeholder="Ej. Laura Restrepo"
                className="min-h-[42px] px-3 py-2 rounded border border-light-outline bg-light-surface-container-lowest text-body-md"
              />
            </label>

            <label className="md:col-span-5 flex flex-col gap-gutter-xs">
              <span className="font-body text-label-md text-light-on-surface">
                Correo electrónico (Google / Acceso)
              </span>
              <input
                type="email"
                required
                value={newAdminEmail}
                onChange={(e) => setNewAdminEmail(e.target.value)}
                placeholder="nuevo.admin@gmail.com"
                className="min-h-[42px] px-3 py-2 rounded border border-light-outline bg-light-surface-container-lowest font-mono text-mono-sm"
              />
            </label>

            <div className="md:col-span-3">
              <button
                type="submit"
                disabled={addingAdmin}
                className="w-full min-h-[42px] inline-flex items-center justify-center gap-gutter-xs px-4 py-2 rounded-md bg-light-primary text-light-on-primary font-body text-label-lg hover:bg-light-primary-container disabled:opacity-60"
              >
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  person_add
                </span>
                <span>{addingAdmin ? 'Autorizando...' : 'Agregar administrador'}</span>
              </button>
            </div>
          </form>

          {adminError && (
            <p className="mt-2 font-body text-body-sm text-light-error">{adminError}</p>
          )}

          {lastCreatedLink && (
            <div className="mt-3 rounded bg-success/10 border border-success/30 p-3 flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0 flex-1">
                <p className="font-body text-label-md text-light-on-surface">
                  Administrador autorizado. Ya puede ingresar en la pestaña &ldquo;Administrador&rdquo; con Google o abriendo este enlace:
                </p>
                <p className="font-mono text-mono-sm text-light-on-surface-variant truncate mt-0.5">
                  {lastCreatedLink}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handleCopyText(lastCreatedLink, 'new-admin-link')}
                className="px-3 py-1.5 rounded bg-light-primary text-light-on-primary font-body text-label-md hover:bg-light-primary-container shrink-0"
              >
                {copiedId === 'new-admin-link' ? 'Enlace copiado' : 'Copiar enlace'}
              </button>
            </div>
          )}
        </div>

        <div className="divide-y divide-light-outline-variant">
          {/* Primary Soporte Técnico */}
          <div className="p-gutter-md flex flex-wrap items-center justify-between gap-gutter-sm">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-body text-label-lg text-light-on-surface">{supportName}</p>
                <span className="px-2.5 py-0.5 rounded-full bg-light-secondary-container text-light-on-secondary-container font-body text-label-sm">
                  Soporte Técnico
                </span>
              </div>
              <p className="font-mono text-mono-sm text-light-on-surface-variant mt-0.5">
                {supportEmail} • Cuenta principal protegida
              </p>
            </div>
            <span className="px-gutter-sm py-1 rounded-full bg-success text-on-success font-body text-label-md">
              Activo
            </span>
          </div>

          {/* Added Administrators */}
          {adminInvites.map((adm) => {
            const inviteUrl = buildAdminInviteUrl(window.location.origin, adm.id, adm.email);
            return (
              <div
                key={adm.id}
                className="p-gutter-md flex flex-wrap items-center justify-between gap-gutter-sm"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-body text-label-lg text-light-on-surface">{adm.displayName}</p>
                    <span className="px-2 py-0.5 rounded-full bg-light-surface-variant text-light-on-surface-variant font-body text-label-sm">
                      Administrador
                    </span>
                  </div>
                  <p className="font-mono text-mono-sm text-light-on-surface-variant mt-0.5 truncate">
                    {adm.email} • Autorizado {adm.createdAtLabel}
                    {adm.acceptedAtLabel ? ` • Primer ingreso ${adm.acceptedAtLabel}` : ''}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-gutter-xs shrink-0">
                  <span
                    className={`px-gutter-sm py-1 rounded-full font-body text-label-md ${
                      adm.status === 'Activo'
                        ? 'bg-success text-on-success'
                        : adm.status === 'Pendiente'
                        ? 'bg-light-secondary-container text-light-on-secondary-container'
                        : 'bg-light-error-container text-light-on-error-container'
                    }`}
                  >
                    {adm.status}
                  </span>

                  {adm.status !== 'Revocado' ? (
                    <>
                      <button
                        type="button"
                        onClick={() => void handleCopyText(inviteUrl, adm.id)}
                        className="px-3 py-1.5 rounded border border-light-outline-variant text-light-on-surface font-body text-label-md hover:bg-light-surface-container-low"
                      >
                        {copiedId === adm.id ? 'Copiado' : 'Copiar enlace'}
                      </button>
                      <button
                        type="button"
                        onClick={() => void revokeAdminInvitation(adm.id)}
                        className="px-3 py-1.5 rounded border border-light-outline-variant text-light-error font-body text-label-md hover:bg-light-error-container"
                      >
                        Revocar
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void reactivateAdminInvitation(adm.id)}
                      className="px-3 py-1.5 rounded border border-light-outline-variant text-light-primary font-body text-label-md hover:bg-light-surface-container-low"
                    >
                      Reactivar
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Invitations History & Revocation */}
      <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant overflow-hidden">
        <header className="p-gutter-md border-b border-light-outline-variant flex items-center justify-between gap-gutter-sm">
          <div>
            <h2 className="font-headline text-headline-md text-light-on-surface">
              Invitaciones enviadas por correo ({invitations.length})
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Solo los correos con invitación activa pueden iniciar sesión en la App del Empleado.
            </p>
          </div>
        </header>

        {invitations.length === 0 ? (
          <div className="p-gutter-lg text-center font-body text-body-md text-light-on-surface-variant">
            Aún no hay invitaciones registradas. Agrega un empleado o pulsa &ldquo;Enviar invitación&rdquo; en su expediente.
          </div>
        ) : (
          <div className="divide-y divide-light-outline-variant">
            {invitations.map((inv) => (
              <div
                key={inv.id}
                className="p-gutter-md flex flex-wrap items-center justify-between gap-gutter-sm"
              >
                <div>
                  <p className="font-body text-label-lg text-light-on-surface">
                    {inv.employeeName} ({inv.employeeCode})
                  </p>
                  <p className="font-mono text-mono-sm text-light-on-surface-variant">
                    {inv.email} • Enviada {inv.sentAtLabel}
                    {inv.acceptedAtLabel ? ` • Aceptada ${inv.acceptedAtLabel}` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-gutter-sm shrink-0">
                  <span
                    className={`px-gutter-sm py-1 rounded-full font-body text-label-md ${
                      inv.status === 'Aceptada'
                        ? 'bg-success text-on-success'
                        : inv.status === 'Enviada'
                        ? 'bg-light-secondary-container text-light-on-secondary-container'
                        : inv.status === 'Revocada'
                        ? 'bg-light-error-container text-light-on-error-container'
                        : 'bg-light-surface-variant text-light-on-surface-variant'
                    }`}
                  >
                    {inv.status}
                  </span>
                  {inv.status !== 'Revocada' && (
                    <button
                      type="button"
                      onClick={() => void revokeEmployeeInvitation(inv.id)}
                      className="px-3 py-1.5 rounded border border-light-outline-variant text-light-error font-body text-label-md hover:bg-light-error-container"
                    >
                      Revocar
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
