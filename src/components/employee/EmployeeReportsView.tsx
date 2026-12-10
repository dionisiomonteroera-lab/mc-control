import React, { useEffect, useState } from 'react';
import { formatCop, formatMinutesAsHours, useAppStore } from '../../store/appStore';
import { Employee } from '../../types';
import {
  buildEmployeeWeeklyReport,
  buildWeeklyPayrollSummary,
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

interface EmployeeReportsViewProps {
  employee: Employee;
  initialTab?: 'semana' | 'historial' | 'pagos';
}

export function EmployeeReportsView({
  employee,
  initialTab = 'semana',
}: EmployeeReportsViewProps) {
  const { events, overtimeRequests, payrollRows, periodStatus, schedule } = useAppStore();
  const [tab, setTab] = useState<'semana' | 'historial' | 'pagos'>(initialTab);
  const [selectedWeek, setSelectedWeek] = useState<string>(CURRENT_WEEK_ISO);
  const [slipWeekIso, setSlipWeekIso] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (tab !== 'historial' || !isEmployeeShiftOpen(employee.attendanceStatus)) return;
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, [tab, employee.attendanceStatus]);

  const empEvents = events.filter((e) => e.employeeId === employee.id);
  const todayDateKey = getColombiaDateKey(new Date(nowMs));
  const liveWorked = calculateLiveWorkedSeconds(
    employee,
    nowMs,
    todayDateKey,
    findOpenShiftStartMs(events, employee.id)
  );
  const weeklyReport = buildEmployeeWeeklyReport(selectedWeek, employee, overtimeRequests);
  const hasPresetMatch = RECENT_WEEK_PRESETS.some((p) => p.iso === selectedWeek);

  const currentPaySummary = buildWeeklyPayrollSummary(
    CURRENT_WEEK_ISO,
    [employee],
    overtimeRequests,
    schedule,
    payrollRows
  );
  const prevPaySummary = buildWeeklyPayrollSummary(
    shiftIsoWeek(CURRENT_WEEK_ISO, -1),
    [employee],
    overtimeRequests,
    schedule,
    payrollRows
  );
  const prev2PaySummary = buildWeeklyPayrollSummary(
    shiftIsoWeek(CURRENT_WEEK_ISO, -2),
    [employee],
    overtimeRequests,
    schedule,
    payrollRows
  );

  const activeSlipSummary = slipWeekIso
    ? buildWeeklyPayrollSummary(slipWeekIso, [employee], overtimeRequests, schedule, payrollRows)
    : null;
  const activeSlipEntry = activeSlipSummary?.entries[0] || null;

  return (
    <>
      <div className="flex items-baseline justify-between gap-gutter-sm">
        <h1 className="font-headline text-headline-lg-mobile text-light-on-surface">
          Mis informes
        </h1>
        <span className="font-body text-body-sm text-light-on-surface-variant shrink-0">
          {weeklyReport.payPeriod.paydayLabel}
        </span>
      </div>

      {/* Segmented Tab Switcher */}
      <div
        className="grid grid-cols-3 gap-gutter-xs p-1 rounded-md bg-light-surface-container-low border border-light-outline-variant"
        role="tablist"
        aria-label="Vistas del empleado"
      >
        {(
          [
            { id: 'semana', label: 'Mi semana' },
            { id: 'historial', label: 'Historial' },
            { id: 'pagos', label: 'Pagos' },
          ] as const
        ).map((item) => {
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(item.id)}
              className={`py-2 px-2 rounded font-body text-label-md text-center transition-colors ${
                active
                  ? 'bg-light-primary text-light-on-primary'
                  : 'text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      {/* Tab 1: Mi Semana */}
      {tab === 'semana' && (
        <section className="flex flex-col gap-gutter-md" aria-label="Informe semanal de horas">
          {/* Week Selector */}
          <div className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-sm flex flex-col gap-gutter-xs">
            <div className="flex items-center justify-between gap-gutter-xs">
              <button
                type="button"
                onClick={() => setSelectedWeek((w) => shiftIsoWeek(w, -1))}
                aria-label="Semana anterior"
                className="inline-flex items-center justify-center w-10 h-10 rounded border border-light-outline-variant bg-light-surface-container-low text-light-on-surface shrink-0"
              >
                <span className="material-symbols-outlined text-title-md">chevron_left</span>
              </button>

              <select
                aria-label="Elegir semana del informe"
                value={hasPresetMatch ? selectedWeek : 'custom'}
                onChange={(e) => {
                  if (e.target.value !== 'custom') setSelectedWeek(e.target.value);
                }}
                className="flex-1 min-w-0 min-h-[40px] px-2.5 py-1.5 rounded border border-light-outline bg-light-surface-container-lowest font-body text-body-sm text-light-on-surface"
              >
                {RECENT_WEEK_PRESETS.map((preset) => (
                  <option key={preset.iso} value={preset.iso}>
                    {preset.label}
                  </option>
                ))}
                {!hasPresetMatch && (
                  <option value="custom">{weeklyReport.rangeLabel}</option>
                )}
              </select>

              <button
                type="button"
                onClick={() => setSelectedWeek((w) => shiftIsoWeek(w, 1))}
                aria-label="Semana siguiente"
                className="inline-flex items-center justify-center w-10 h-10 rounded border border-light-outline-variant bg-light-surface-container-low text-light-on-surface shrink-0"
              >
                <span className="material-symbols-outlined text-title-md">chevron_right</span>
              </button>
            </div>

            <label className="flex items-center justify-between gap-gutter-sm pt-1 border-t border-light-outline-variant">
              <span className="font-body text-body-sm text-light-on-surface-variant">
                Otra semana:
              </span>
              <input
                type="week"
                aria-label="Calendario de semana"
                value={selectedWeek}
                onChange={(e) => {
                  if (e.target.value) setSelectedWeek(e.target.value);
                }}
                className="min-h-[36px] px-2.5 py-1 rounded border border-light-outline bg-light-surface-container-lowest font-mono text-mono-sm text-light-on-surface"
              />
            </label>
          </div>

          <div className="grid grid-cols-3 gap-gutter-xs items-stretch">
            <div className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-sm flex flex-col justify-between">
              <span className="font-body text-body-sm text-light-on-surface-variant">
                Ordinarias
              </span>
              <p className="font-mono text-mono-md text-light-on-surface tabular-nums mt-gutter-xs">
                {formatMinutesAsHours(weeklyReport.ordinaryMinutes)}
              </p>
            </div>
            <div className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-sm flex flex-col justify-between">
              <span className="font-body text-body-sm text-light-on-surface-variant">
                Extras L–V
              </span>
              <p className="font-mono text-mono-md text-light-secondary tabular-nums mt-gutter-xs">
                {formatMinutesAsHours(weeklyReport.overtimeMinutes)}
              </p>
            </div>
            <div className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-sm flex flex-col justify-between">
              <span className="font-body text-body-sm text-light-on-surface-variant">
                Fin sem. sumado
              </span>
              <p className="font-mono text-mono-md text-light-primary tabular-nums mt-gutter-xs">
                {formatMinutesAsHours(weeklyReport.weekendMinutes)}
              </p>
            </div>
          </div>

          <article className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant overflow-hidden">
            <header className="px-gutter-md py-3 border-b border-light-outline-variant bg-light-surface-container-low flex items-center justify-between gap-2">
              <h2 className="font-body text-title-md text-light-on-surface">
                Corte Sáb–Vie (Pago viernes)
              </h2>
              <span className="font-body text-body-sm text-light-on-surface-variant">
                {weeklyReport.rangeLabel}
              </span>
            </header>

            {weeklyReport.isFuture ? (
              <div className="p-gutter-md font-body text-body-md text-light-on-surface-variant">
                Esta semana aún no tiene marcaciones registradas.
              </div>
            ) : (
              <div className="divide-y divide-light-outline-variant">
                {weeklyReport.days.map((day) => (
                  <div
                    key={day.dayLabel}
                    className="px-gutter-md py-3 flex items-center justify-between gap-gutter-sm"
                  >
                    <div>
                      <span className="font-body text-label-lg text-light-on-surface">
                        {day.dayLabel}
                      </span>
                      {day.note && (
                        <p className="font-body text-body-sm text-light-on-surface-variant">
                          {day.note}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-gutter-sm shrink-0">
                      <span className="font-mono text-mono-sm text-light-on-surface tabular-nums">
                        {formatMinutesAsHours(day.ordinaryMinutes)} ord.
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full font-mono text-mono-sm tabular-nums ${
                          day.overtimeHours > 0
                            ? 'bg-light-secondary-container text-light-on-secondary-container'
                            : 'bg-light-surface-variant text-light-on-surface-variant'
                        }`}
                      >
                        +{day.overtimeHours}h{day.overtimeHours > 0 ? ' ext' : ''}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </article>

          {weeklyReport.weekendSummary && (
            <article className="rounded-md bg-light-surface-container-low border border-light-outline-variant p-gutter-md flex items-center justify-between gap-gutter-sm">
              <div>
                <p className="font-body text-label-lg text-light-on-surface">
                  {weeklyReport.weekendSummary.title}
                </p>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  {weeklyReport.weekendSummary.subtitle}
                </p>
              </div>
              <span className="font-mono text-mono-md text-light-primary tabular-nums shrink-0">
                {weeklyReport.weekendSummary.durationLabel}
              </span>
            </article>
          )}

          {weeklyReport.deferredWeekendSummary && (
            <article className="rounded-md bg-light-secondary-container/35 border border-light-secondary/40 p-gutter-md flex items-center justify-between gap-gutter-sm">
              <div>
                <p className="font-body text-label-lg text-light-on-surface">
                  {weeklyReport.deferredWeekendSummary.title}
                </p>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  {weeklyReport.deferredWeekendSummary.subtitle}
                </p>
              </div>
              <span className="font-mono text-mono-md text-light-secondary tabular-nums shrink-0">
                {weeklyReport.deferredWeekendSummary.durationLabel}
              </span>
            </article>
          )}
        </section>
      )}

      {/* Tab 2: Historial */}
      {tab === 'historial' && (
        <section className="flex flex-col gap-gutter-sm" aria-label="Historial de marcaciones">
          <article className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant divide-y divide-light-outline-variant">
            <div className="p-gutter-md flex items-center justify-between gap-gutter-sm">
              <div>
                <p className="font-body text-label-lg text-light-on-surface">
                  Hoy • {empEvents.length} eventos
                </p>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  {employee.breaksTakenToday} pausas activas • {employee.projectLabel}
                </p>
              </div>
              <span className="font-mono text-mono-sm text-light-primary tabular-nums shrink-0">
                {liveWorked.isRunning
                  ? `${formatElapsedClock(liveWorked.totalSeconds)} (en curso)`
                  : formatMinutesAsHours(liveWorked.completedMinutes)}
              </span>
            </div>
            <div className="p-gutter-md flex items-center justify-between gap-gutter-sm">
              <div>
                <p className="font-body text-label-lg text-light-on-surface">
                  Sáb 5 dic • Fin de semana anterior
                </p>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  Se suma al pago del Vie 11 dic 2026
                </p>
              </div>
              <span className="font-mono text-mono-sm text-light-on-surface tabular-nums shrink-0">
                04h 00m
              </span>
            </div>
            <div className="p-gutter-md flex items-center justify-between gap-gutter-sm">
              <div>
                <p className="font-body text-label-lg text-light-on-surface">
                  Vie 4 dic • Pago semanal
                </p>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  Corte Sáb 28 nov – Vie 4 dic 2026
                </p>
              </div>
              <span className="font-mono text-mono-sm text-light-on-surface tabular-nums shrink-0">
                Pagado
              </span>
            </div>
          </article>
        </section>
      )}

      {/* Tab 3: Comprobantes de Pago (Todos los viernes) */}
      {tab === 'pagos' && (
        <section className="flex flex-col gap-gutter-sm" aria-label="Mis comprobantes de pago">
          <p className="rounded bg-light-surface-container-low border border-light-outline-variant px-3 py-2 font-body text-body-sm text-light-on-surface-variant">
            Ciclo de pago: <strong>todos los viernes</strong>. Las horas de fin de semana se suman al pago del viernes siguiente.
          </p>

          {employee.status === 'Vacaciones' && (
            <p className="rounded bg-light-secondary-container/40 border border-light-secondary/40 px-3 py-2 font-body text-body-sm text-light-on-surface">
              Estado: <strong>Vacaciones ({employee.vacationDays || 7} días)</strong> — Recibes tu pago semanal completo sin descuento.
            </p>
          )}

          <button
            type="button"
            onClick={() => setSlipWeekIso(CURRENT_WEEK_ISO)}
            className="text-left rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-md flex flex-col gap-gutter-sm hover:bg-light-surface-container-low transition-colors"
          >
            <div className="flex items-start justify-between gap-gutter-sm w-full">
              <div>
                <p className="font-body text-title-md text-light-on-surface">
                  Pago {currentPaySummary.payPeriod.paydayLabel}
                </p>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  Corte {currentPaySummary.payPeriod.cutoffRangeLabel} • {periodStatus}
                </p>
              </div>
              <span
                className={`px-gutter-sm py-1 rounded-full font-body text-label-md shrink-0 ${
                  periodStatus === 'En revisión'
                    ? 'bg-light-secondary-container text-light-on-secondary-container'
                    : 'bg-success text-on-success'
                }`}
              >
                {periodStatus}
              </span>
            </div>
            <div className="flex items-center justify-between pt-gutter-xs border-t border-light-outline-variant w-full">
              <span className="font-body text-body-sm text-light-on-surface-variant">
                Neto estimado viernes
              </span>
              <span className="font-mono text-mono-md text-light-primary tabular-nums">
                {formatCop(currentPaySummary.entries[0]?.row.netCop || 0)} COP
              </span>
            </div>
          </button>

          {[prevPaySummary, prev2PaySummary].map((past) => (
            <button
              key={past.weekIso}
              type="button"
              onClick={() => setSlipWeekIso(past.weekIso)}
              className="text-left rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-md flex flex-col gap-gutter-sm hover:bg-light-surface-container-low transition-colors"
            >
              <div className="flex items-start justify-between gap-gutter-sm w-full">
                <div>
                  <p className="font-body text-title-md text-light-on-surface">
                    Pago {past.payPeriod.paydayLabel}
                  </p>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    Corte {past.payPeriod.cutoffRangeLabel}
                  </p>
                </div>
                <span className="px-gutter-sm py-1 rounded-full bg-success text-on-success font-body text-label-md shrink-0">
                  Pagado
                </span>
              </div>
              <div className="flex items-center justify-between pt-gutter-xs border-t border-light-outline-variant w-full">
                <span className="font-body text-body-sm text-light-on-surface-variant">
                  Neto pagado
                </span>
                <span className="font-mono text-mono-md text-light-on-surface tabular-nums">
                  {formatCop(past.entries[0]?.row.netCop || 0)} COP
                </span>
              </div>
            </button>
          ))}
        </section>
      )}

      {/* Weekly Payslip Detail Sheet */}
      {activeSlipSummary && activeSlipEntry && (
        <div
          className="fixed inset-0 z-30 bg-light-scrim/50 flex items-end justify-center p-gutter-md"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
            <header className="flex items-center justify-between">
              <div>
                <h2 className="font-headline text-headline-md text-light-on-surface">
                  Pago {activeSlipSummary.payPeriod.paydayLabel}
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  {employee.shortName} • Corte {activeSlipSummary.payPeriod.cutoffRangeLabel}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSlipWeekIso(null)}
                className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-light-surface-container-low border border-light-outline-variant"
              >
                <span className="material-symbols-outlined text-title-md">close</span>
              </button>
            </header>

            <div className="divide-y divide-light-outline-variant border border-light-outline-variant rounded">
              <div className="px-3 py-2.5 flex justify-between text-body-md">
                <span className="text-light-on-surface-variant">Ordinario Lun–Vie</span>
                <span className="font-mono tabular-nums">{formatCop(activeSlipEntry.row.ordinaryCop)}</span>
              </div>
              <div className="px-3 py-2.5 flex justify-between text-body-md">
                <span className="text-light-on-surface-variant">Extras Lun–Vie</span>
                <span className="font-mono tabular-nums">{formatCop(activeSlipEntry.row.overtimeCop)}</span>
              </div>
              <div className="px-3 py-2.5 flex justify-between text-body-md gap-2">
                <span className="text-light-on-surface-variant">
                  Fin de semana sumado ({activeSlipSummary.payPeriod.prevWeekendRangeLabel})
                </span>
                <span className="font-mono tabular-nums shrink-0">
                  {formatCop(activeSlipEntry.row.weekendCop)}
                </span>
              </div>
              <div className="px-3 py-2.5 flex justify-between text-body-md">
                <span className="text-light-on-surface-variant">
                  {employee.status === 'Vacaciones' ? 'Vacaciones (Sin descuento)' : 'Deducciones (8%)'}
                </span>
                <span
                  className={`font-mono tabular-nums ${
                    activeSlipEntry.row.deductionsCop > 0 ? 'text-light-error' : 'text-success'
                  }`}
                >
                  {activeSlipEntry.row.deductionsCop > 0
                    ? `-${formatCop(activeSlipEntry.row.deductionsCop)}`
                    : '$0'}
                </span>
              </div>
            </div>

            {activeSlipEntry.deferredWeekendMinutes > 0 && (
              <p className="rounded bg-light-surface-container-low border border-light-outline-variant px-3 py-2 font-body text-body-sm text-light-on-surface-variant">
                Tus horas de {activeSlipSummary.payPeriod.currentWeekendRangeLabel} (
                {formatMinutesAsHours(activeSlipEntry.deferredWeekendMinutes)} •{' '}
                {formatCop(activeSlipEntry.deferredWeekendCop)}) pasan al pago del{' '}
                <strong>{activeSlipSummary.payPeriod.nextPaydayLabel}</strong>.
              </p>
            )}

            <div className="rounded bg-light-surface-container-low p-gutter-md flex items-center justify-between">
              <span className="font-body text-label-lg">Neto del viernes</span>
              <span className="font-mono text-headline-md text-light-primary tabular-nums">
                {formatCop(activeSlipEntry.row.netCop)} COP
              </span>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
