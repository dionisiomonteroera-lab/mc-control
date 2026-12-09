import React, { useEffect, useState } from 'react';
import { formatCop, formatMinutesAsHours, useAppStore } from '../../store/appStore';
import { Employee } from '../../types';
import {
  buildEmployeeWeeklyReport,
  RECENT_WEEK_PRESETS,
  shiftIsoWeek,
} from '../../utils/weekReports';

interface EmployeeReportsViewProps {
  employee: Employee;
  initialTab?: 'semana' | 'historial' | 'pagos';
}

export function EmployeeReportsView({
  employee,
  initialTab = 'semana',
}: EmployeeReportsViewProps) {
  const { events, overtimeRequests, payrollRows, periodStatus } = useAppStore();
  const [tab, setTab] = useState<'semana' | 'historial' | 'pagos'>(initialTab);
  const [selectedWeek, setSelectedWeek] = useState<string>('2026-W49');
  const [slipOpen, setSlipOpen] = useState(false);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  const empEvents = events.filter((e) => e.employeeId === employee.id);
  const currentPayroll = payrollRows.find((r) => r.employeeId === employee.id);
  const weeklyReport = buildEmployeeWeeklyReport(selectedWeek, employee, overtimeRequests);
  const hasPresetMatch = RECENT_WEEK_PRESETS.some((p) => p.iso === selectedWeek);

  return (
    <>
      <div className="flex items-baseline justify-between gap-gutter-sm">
        <h1 className="font-headline text-headline-lg-mobile text-light-on-surface">
          Mis informes
        </h1>
        <span className="font-body text-body-sm text-light-on-surface-variant shrink-0">
          {weeklyReport.rangeLabel}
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
                Fin semana
              </span>
              <p className="font-mono text-mono-md text-light-primary tabular-nums mt-gutter-xs">
                {formatMinutesAsHours(weeklyReport.weekendMinutes)}
              </p>
            </div>
          </div>

          <article className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant overflow-hidden">
            <header className="px-gutter-md py-3 border-b border-light-outline-variant bg-light-surface-container-low flex items-center justify-between gap-2">
              <h2 className="font-body text-title-md text-light-on-surface">
                Jornada semanal (Lun–Vie)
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
                {formatMinutesAsHours(employee.hoursTodayMinutes)}
              </span>
            </div>
            <div className="p-gutter-md flex items-center justify-between gap-gutter-sm">
              <div>
                <p className="font-body text-label-lg text-light-on-surface">
                  Sáb 5 dic • 1 sesión (QR)
                </p>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  08:00 a. m. – 12:00 p. m. • Fin de semana
                </p>
              </div>
              <span className="font-mono text-mono-sm text-light-on-surface tabular-nums shrink-0">
                04h 00m
              </span>
            </div>
            <div className="p-gutter-md flex items-center justify-between gap-gutter-sm">
              <div>
                <p className="font-body text-label-lg text-light-on-surface">
                  Vie 4 dic • Exterior (PIN)
                </p>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  Edificio Laureles • Instalación puertas
                </p>
              </div>
              <span className="font-mono text-mono-sm text-light-on-surface tabular-nums shrink-0">
                09h 00m
              </span>
            </div>
          </article>
        </section>
      )}

      {/* Tab 3: Comprobantes de Pago */}
      {tab === 'pagos' && (
        <section className="flex flex-col gap-gutter-sm" aria-label="Mis comprobantes de pago">
          <button
            type="button"
            onClick={() => setSlipOpen(true)}
            className="text-left rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-md flex flex-col gap-gutter-sm hover:bg-light-surface-container-low transition-colors"
          >
            <div className="flex items-start justify-between gap-gutter-sm w-full">
              <div>
                <p className="font-body text-title-md text-light-on-surface">
                  Quincena 1 — Dic 2026
                </p>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  01 dic – 15 dic • {periodStatus === 'En revisión' ? 'Preliminar en revisión' : `Estado: ${periodStatus}`}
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
                Neto estimado
              </span>
              <span className="font-mono text-mono-md text-light-primary tabular-nums">
                {formatCop(currentPayroll?.netCop || 1431000)} COP
              </span>
            </div>
          </button>

          <article className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-md flex flex-col gap-gutter-sm">
            <div className="flex items-start justify-between gap-gutter-sm">
              <div>
                <p className="font-body text-title-md text-light-on-surface">
                  Quincena 2 — Nov 2026
                </p>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  16 nov – 30 nov • Pagado 30 nov
                </p>
              </div>
              <span className="px-gutter-sm py-1 rounded-full bg-success text-on-success font-body text-label-md shrink-0">
                Pagado
              </span>
            </div>
            <div className="flex items-center justify-between pt-gutter-xs border-t border-light-outline-variant">
              <span className="font-body text-body-sm text-light-on-surface-variant">
                Neto pagado
              </span>
              <span className="font-mono text-mono-md text-light-on-surface tabular-nums">
                $1.398.500 COP
              </span>
            </div>
          </article>
        </section>
      )}

      {/* Payslip Detail Sheet */}
      {slipOpen && currentPayroll && (
        <div
          className="fixed inset-0 z-30 bg-light-scrim/50 flex items-end justify-center p-gutter-md"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
            <header className="flex items-center justify-between">
              <div>
                <h2 className="font-headline text-headline-md text-light-on-surface">
                  Detalle Quincena 1 — Dic 2026
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  {employee.shortName} • {employee.code}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSlipOpen(false)}
                className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-light-surface-container-low border border-light-outline-variant"
              >
                <span className="material-symbols-outlined text-title-md">close</span>
              </button>
            </header>

            <div className="divide-y divide-light-outline-variant border border-light-outline-variant rounded">
              <div className="px-3 py-2.5 flex justify-between text-body-md">
                <span className="text-light-on-surface-variant">Ordinario Lun–Vie</span>
                <span className="font-mono tabular-nums">{formatCop(currentPayroll.ordinaryCop)}</span>
              </div>
              <div className="px-3 py-2.5 flex justify-between text-body-md">
                <span className="text-light-on-surface-variant">Extras Lun–Vie</span>
                <span className="font-mono tabular-nums">{formatCop(currentPayroll.overtimeCop)}</span>
              </div>
              <div className="px-3 py-2.5 flex justify-between text-body-md">
                <span className="text-light-on-surface-variant">Fin de semana</span>
                <span className="font-mono tabular-nums">{formatCop(currentPayroll.weekendCop)}</span>
              </div>
              <div className="px-3 py-2.5 flex justify-between text-body-md">
                <span className="text-light-on-surface-variant">Deducciones</span>
                <span className="font-mono text-light-error tabular-nums">
                  -{formatCop(currentPayroll.deductionsCop)}
                </span>
              </div>
            </div>

            <div className="rounded bg-light-surface-container-low p-gutter-md flex items-center justify-between">
              <span className="font-body text-label-lg">Neto estimado</span>
              <span className="font-mono text-headline-md text-light-primary tabular-nums">
                {formatCop(currentPayroll.netCop)} COP
              </span>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
