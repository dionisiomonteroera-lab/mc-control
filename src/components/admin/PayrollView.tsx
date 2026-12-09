import React, { useEffect, useState } from 'react';
import {
  formatCop,
  formatMinutesAsHours,
  formatOvertimeRuleLabel,
  getDailyFullShiftHours,
  getWeeklyHoursDivisor,
  useAppStore,
} from '../../store/appStore';
import {
  buildWeeklyPayrollSummary,
  CURRENT_WEEK_ISO,
  RECENT_WEEK_PRESETS,
  shiftIsoWeek,
  WeeklyPayrollEntry,
} from '../../utils/weekReports';

export function PayrollView() {
  const { employees, overtimeRequests, payrollRows, periodStatus, schedule, advancePeriodStatus } =
    useAppStore();
  const [selectedWeek, setSelectedWeek] = useState<string>(CURRENT_WEEK_ISO);
  const [selectedSlip, setSelectedSlip] = useState<WeeklyPayrollEntry | null>(null);
  const [exportNotice, setExportNotice] = useState<string | null>(null);

  useEffect(() => {
    const handler = () => advancePeriodStatus();
    window.addEventListener('mc-advance-period', handler);
    return () => window.removeEventListener('mc-advance-period', handler);
  }, [advancePeriodStatus]);

  const summary = buildWeeklyPayrollSummary(
    selectedWeek,
    employees,
    overtimeRequests,
    schedule,
    payrollRows
  );
  const hasPresetMatch = RECENT_WEEK_PRESETS.some((p) => p.iso === selectedWeek);
  const effectiveStatus =
    selectedWeek === CURRENT_WEEK_ISO
      ? periodStatus
      : summary.isFuture
      ? 'Programado'
      : 'Pagado';

  const downloadCsv = (filename: string, separator = ',') => {
    const header = [
      'Semana',
      'Fecha_Pago_Viernes',
      'Corte',
      'Empleado',
      'Codigo',
      'Modalidad',
      'Ordinario_LV',
      'Extras_LV',
      'Fin_Semana_Anterior_Sumado',
      'Fin_Semana_Proximo_Viernes_Horas',
      'Deducciones',
      'Neto_Pagar_Viernes',
    ].join(separator);
    const lines = summary.entries.map((e) =>
      [
        selectedWeek,
        `"${summary.payPeriod.paydayLabel}"`,
        `"${summary.payPeriod.cutoffRangeLabel}"`,
        `"${e.row.employeeName}"`,
        e.row.code,
        e.row.remuneration,
        e.row.ordinaryCop,
        e.row.overtimeCop,
        e.row.weekendCop,
        `"${formatMinutesAsHours(e.deferredWeekendMinutes)}"`,
        e.row.deductionsCop,
        e.row.netCop,
      ].join(separator)
    );
    const blob = new Blob([[header, ...lines].join('\n')], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    setExportNotice(`Archivo ${filename} generado y descargado.`);
    setTimeout(() => setExportNotice(null), 3000);
  };

  return (
    <>
      {/* Weekly Friday Pay Period Controls */}
      <section
        aria-label="Control de pago semanal todos los viernes"
        className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-md flex flex-col gap-gutter-md"
      >
        <div className="flex flex-wrap items-center justify-between gap-gutter-md">
          <div className="flex flex-wrap items-center gap-gutter-md">
            <div>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                Pago semanal (Todos los viernes) • Corte {summary.payPeriod.cutoffRangeLabel}
              </p>
              <p className="font-body text-title-md text-light-on-surface mt-0.5">
                Pago: {summary.payPeriod.paydayLabel}
              </p>
            </div>
            <span
              role="status"
              className={`inline-flex items-center gap-gutter-xs px-gutter-sm py-1 rounded-full shrink-0 ${
                effectiveStatus === 'En revisión'
                  ? 'bg-light-secondary-container text-light-on-secondary-container'
                  : effectiveStatus === 'Aprobado' || effectiveStatus === 'Pagado'
                  ? 'bg-success text-on-success'
                  : 'bg-light-primary text-light-on-primary'
              }`}
            >
              <span className="material-symbols-outlined text-body-sm" aria-hidden="true">
                {effectiveStatus === 'En revisión'
                  ? 'rate_review'
                  : effectiveStatus === 'Aprobado' || effectiveStatus === 'Pagado'
                  ? 'verified'
                  : 'schedule'}
              </span>
              <span className="font-body text-label-md">{effectiveStatus}</span>
            </span>
          </div>

          {/* Export Actions */}
          <div className="flex flex-wrap items-center gap-gutter-xs shrink-0">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-gutter-xs px-3 py-2 rounded bg-light-surface-container-low border border-light-outline-variant text-light-on-surface font-body text-label-md hover:bg-light-surface-container"
            >
              <span className="material-symbols-outlined text-title-md text-light-primary" aria-hidden="true">
                picture_as_pdf
              </span>
              <span>Exportar PDF</span>
            </button>
            <button
              type="button"
              onClick={() => downloadCsv(`nomina_viernes_${selectedWeek}.xls`, '\t')}
              className="inline-flex items-center gap-gutter-xs px-3 py-2 rounded bg-light-surface-container-low border border-light-outline-variant text-light-on-surface font-body text-label-md hover:bg-light-surface-container"
            >
              <span className="material-symbols-outlined text-title-md text-success" aria-hidden="true">
                table_view
              </span>
              <span>Exportar Excel</span>
            </button>
            <button
              type="button"
              onClick={() => downloadCsv(`nomina_viernes_${selectedWeek}.csv`, ',')}
              className="inline-flex items-center gap-gutter-xs px-3 py-2 rounded bg-light-surface-container-low border border-light-outline-variant text-light-on-surface font-body text-label-md hover:bg-light-surface-container"
            >
              <span className="material-symbols-outlined text-title-md text-light-on-surface-variant" aria-hidden="true">
                csv
              </span>
              <span>CSV</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant">
          <p className="font-body text-body-sm text-light-on-surface-variant">
            Regla de corte: cada viernes se liquidan Lun–Vie de la semana + horas del fin de semana anterior ({summary.payPeriod.prevWeekendRangeLabel}). Las de {summary.payPeriod.currentWeekendRangeLabel} pasan al {summary.payPeriod.nextPaydayLabel}.
          </p>

          <div className="flex flex-wrap items-center gap-gutter-xs shrink-0">
            <button
              type="button"
              onClick={() => setSelectedWeek((w) => shiftIsoWeek(w, -1))}
              aria-label="Viernes anterior"
              className="inline-flex items-center justify-center w-9 h-9 rounded border border-light-outline-variant bg-light-surface-container-low text-light-on-surface hover:bg-light-surface-container"
            >
              <span className="material-symbols-outlined text-title-md">chevron_left</span>
            </button>
            <select
              aria-label="Seleccionar viernes de pago"
              value={hasPresetMatch ? selectedWeek : 'custom'}
              onChange={(e) => {
                if (e.target.value !== 'custom') setSelectedWeek(e.target.value);
              }}
              className="min-h-[36px] px-2.5 py-1 rounded border border-light-outline bg-light-surface-container-lowest font-body text-body-sm text-light-on-surface"
            >
              {RECENT_WEEK_PRESETS.map((preset) => (
                <option key={preset.iso} value={preset.iso}>
                  {preset.label}
                </option>
              ))}
              {!hasPresetMatch && (
                <option value="custom">{summary.payPeriod.paydayLabel}</option>
              )}
            </select>
            <input
              type="week"
              aria-label="Semana de pago"
              value={selectedWeek}
              onChange={(e) => {
                if (e.target.value) setSelectedWeek(e.target.value);
              }}
              className="min-h-[36px] px-2.5 py-1 rounded border border-light-outline bg-light-surface-container-lowest font-mono text-mono-sm text-light-on-surface"
            />
            <button
              type="button"
              onClick={() => setSelectedWeek((w) => shiftIsoWeek(w, 1))}
              aria-label="Viernes siguiente"
              className="inline-flex items-center justify-center w-9 h-9 rounded border border-light-outline-variant bg-light-surface-container-low text-light-on-surface hover:bg-light-surface-container"
            >
              <span className="material-symbols-outlined text-title-md">chevron_right</span>
            </button>
          </div>
        </div>
      </section>

      {exportNotice && (
        <div className="rounded-md bg-light-surface-container-low border border-light-outline-variant px-gutter-md py-2.5 font-body text-body-md text-success">
          {exportNotice}
        </div>
      )}

      {/* Three Separated Economic Categories + Total */}
      <section
        aria-label="Resumen económico semanal"
        className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-gutter-md items-stretch"
      >
        <article className="h-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-md flex flex-col justify-between gap-gutter-sm">
          <header className="flex items-start justify-between gap-gutter-sm">
            <span className="font-body text-label-md text-light-on-surface-variant">
              A. Ordinario Lun–Vie
            </span>
            <span className="px-2 py-0.5 rounded-full bg-light-surface-variant text-light-on-surface-variant font-mono text-mono-sm tabular-nums shrink-0">
              {summary.totalOrdinaryHoursLabel}
            </span>
          </header>
          <div>
            <p className="font-mono text-headline-md text-light-on-surface tabular-nums">
              {formatCop(summary.sumOrdinaryCop)}
            </p>
            <p className="font-body text-body-sm text-light-on-surface-variant mt-gutter-xs">
              Base semanal • {employees.length} empleados
            </p>
          </div>
        </article>

        <article className="h-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-md flex flex-col justify-between gap-gutter-sm">
          <header className="flex items-start justify-between gap-gutter-sm">
            <span className="font-body text-label-md text-light-on-surface-variant">
              B. Extras Lun–Vie
            </span>
            <span className="px-2 py-0.5 rounded-full bg-light-secondary-container text-light-on-secondary-container font-mono text-mono-sm tabular-nums shrink-0">
              {summary.totalOvertimeHoursLabel}
            </span>
          </header>
          <div>
            <p className="font-mono text-headline-md text-light-on-surface tabular-nums">
              {formatCop(summary.sumOvertimeCop)}
            </p>
            <p className="font-body text-body-sm text-light-on-surface-variant mt-gutter-xs">
              Diurna {formatOvertimeRuleLabel(schedule.overtimeRates.overtimeDay)} • Nocturna {formatOvertimeRuleLabel(schedule.overtimeRates.overtimeNight)}
            </p>
          </div>
        </article>

        <article className="h-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-md flex flex-col justify-between gap-gutter-sm">
          <header className="flex items-start justify-between gap-gutter-sm">
            <span className="font-body text-label-md text-light-on-surface-variant">
              C. Fin de sem. sumado ({summary.payPeriod.prevWeekendRangeLabel})
            </span>
            <span className="px-2 py-0.5 rounded-full bg-light-surface-variant text-light-on-surface-variant font-mono text-mono-sm tabular-nums shrink-0">
              {summary.totalWeekendHoursLabel}
            </span>
          </header>
          <div>
            <p className="font-mono text-headline-md text-light-on-surface tabular-nums">
              {formatCop(summary.sumWeekendCop)}
            </p>
            <p className="font-body text-body-sm text-light-on-surface-variant mt-gutter-xs">
              {summary.totalDeferredWeekendHoursLabel !== '0h'
                ? `Este fin de semana (${summary.totalDeferredWeekendHoursLabel}) pasa al ${summary.payPeriod.nextPaydayLabel}`
                : `Tarifa dom/fest: ${formatOvertimeRuleLabel(schedule.overtimeRates.sundayHoliday)}`}
            </p>
          </div>
        </article>

        <article className="h-full rounded-md bg-light-primary text-light-on-primary p-gutter-md flex flex-col justify-between gap-gutter-sm">
          <header className="flex items-start justify-between gap-gutter-sm">
            <span className="font-body text-label-md text-light-on-primary-container">
              Total devengado ({summary.payPeriod.paydayLabel})
            </span>
            <span
              className="material-symbols-outlined text-light-on-primary-container text-title-lg"
              aria-hidden="true"
            >
              account_balance_wallet
            </span>
          </header>
          <div>
            <p className="font-mono text-headline-md text-light-on-primary tabular-nums">
              {formatCop(summary.totalDevengadoCop)}
            </p>
            <p className="font-body text-body-sm text-light-on-primary-container mt-gutter-xs">
              Antes de deducciones legales
            </p>
          </div>
        </article>
      </section>

      {/* Individual Payroll Breakdown Table */}
      <section
        aria-label="Liquidación semanal por empleado"
        className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant flex flex-col"
      >
        <header className="p-gutter-md border-b border-light-outline-variant flex flex-wrap items-center justify-between gap-gutter-sm">
          <div>
            <h2 className="font-headline text-headline-md text-light-on-surface">
              Liquidación semanal — {summary.payPeriod.paydayLabel}
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Corte {summary.payPeriod.cutoffRangeLabel} • Base semanal ({getWeeklyHoursDivisor(schedule)} h/sem • {getDailyFullShiftHours(schedule)}h/día)
            </p>
          </div>
          <span className="font-body text-body-sm text-light-on-surface-variant">
            Cifras en COP • Fin de semana se acumula a la semana siguiente
          </span>
        </header>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-light-outline-variant bg-light-surface-container-low">
                <th className="px-3 py-3 font-body text-label-md text-light-on-surface-variant">
                  Empleado
                </th>
                <th className="px-3 py-3 font-body text-label-md text-light-on-surface-variant text-right">
                  Ord. Lun–Vie
                </th>
                <th className="px-3 py-3 font-body text-label-md text-light-on-surface-variant text-right">
                  Extras Lun–Vie
                </th>
                <th className="px-3 py-3 font-body text-label-md text-light-on-surface-variant text-right">
                  Fin sem. sumado
                </th>
                <th className="px-3 py-3 font-body text-label-md text-light-on-surface-variant text-right">
                  Pasa próx. Vie
                </th>
                <th className="px-3 py-3 font-body text-label-md text-light-on-surface-variant text-right">
                  Deducciones
                </th>
                <th className="px-3 py-3 font-body text-label-md text-light-on-surface-variant text-right">
                  Neto viernes
                </th>
                <th className="px-3 py-3 font-body text-label-md text-light-on-surface-variant text-right">
                  Comprobante
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant">
              {summary.entries.map((entry) => {
                const { row } = entry;
                return (
                  <tr
                    key={row.employeeId}
                    className="hover:bg-light-surface-container-low transition-colors duration-150"
                  >
                    <td className="px-3 py-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="font-body text-label-lg text-light-on-surface">
                          {row.employeeName}
                        </p>
                        {entry.employee.status === 'Vacaciones' && (
                          <span className="px-2 py-0.5 rounded-full bg-light-primary-container text-light-on-primary font-body text-label-sm">
                            Vacaciones • {entry.employee.vacationDays || 7}d
                          </span>
                        )}
                      </div>
                      <p className="font-body text-body-sm text-light-on-surface-variant">
                        {row.code} • {row.remuneration}
                      </p>
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-mono-sm text-light-on-surface tabular-nums">
                      {formatCop(row.ordinaryCop)}
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-mono-sm text-light-on-surface tabular-nums">
                      {formatCop(row.overtimeCop)}
                    </td>
                    <td
                      className={`px-3 py-3 text-right font-mono text-mono-sm tabular-nums ${
                        row.weekendCop > 0 ? 'text-light-primary' : 'text-light-on-surface-variant'
                      }`}
                    >
                      {formatCop(row.weekendCop)}
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
                      {entry.deferredWeekendMinutes > 0
                        ? `${formatMinutesAsHours(entry.deferredWeekendMinutes)} (${formatCop(
                            entry.deferredWeekendCop
                          )})`
                        : '—'}
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-mono-sm tabular-nums">
                      {row.deductionsCop > 0 ? (
                        <span className="text-light-error">-{formatCop(row.deductionsCop)}</span>
                      ) : (
                        <span className="text-success">$0</span>
                      )}
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-mono-md text-light-primary tabular-nums">
                      {formatCop(row.netCop)}
                    </td>
                    <td className="px-3 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => setSelectedSlip(entry)}
                        className="font-body text-label-md text-light-primary hover:underline whitespace-nowrap"
                      >
                        Ver desprendible
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Weekly Friday Payslip Preview Modal */}
      {selectedSlip && (
        <div
          className="fixed inset-0 z-30 bg-light-scrim/50 flex items-center justify-center p-gutter-md"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-slip-title"
        >
          <div className="w-full max-w-md rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
            <header className="flex items-center justify-between gap-gutter-sm">
              <div>
                <h2 id="modal-slip-title" className="font-headline text-headline-md text-light-on-surface">
                  Comprobante de pago semanal
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  {selectedSlip.row.employeeName} • Pago {summary.payPeriod.paydayLabel}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedSlip(null)}
                aria-label="Cerrar comprobante"
                className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-light-surface-container-low border border-light-outline-variant text-light-on-surface hover:bg-light-surface-container"
              >
                <span className="material-symbols-outlined text-title-md">close</span>
              </button>
            </header>

            <div className="divide-y divide-light-outline-variant border border-light-outline-variant rounded">
              <div className="px-gutter-md py-2.5 flex justify-between text-body-md">
                <span className="text-light-on-surface-variant">Ordinario Lun–Vie</span>
                <span className="font-mono tabular-nums">{formatCop(selectedSlip.row.ordinaryCop)}</span>
              </div>
              <div className="px-gutter-md py-2.5 flex justify-between text-body-md">
                <span className="text-light-on-surface-variant">Extras Lun–Vie</span>
                <span className="font-mono tabular-nums">{formatCop(selectedSlip.row.overtimeCop)}</span>
              </div>
              <div className="px-gutter-md py-2.5 flex justify-between text-body-md gap-2">
                <span className="text-light-on-surface-variant">
                  Fin de semana sumado ({summary.payPeriod.prevWeekendRangeLabel})
                </span>
                <span className="font-mono tabular-nums shrink-0">
                  {formatCop(selectedSlip.row.weekendCop)}
                </span>
              </div>
              <div className="px-gutter-md py-2.5 flex justify-between text-body-md">
                <span className="text-light-on-surface-variant">
                  {selectedSlip.employee.status === 'Vacaciones'
                    ? `Vacaciones (${selectedSlip.employee.vacationDays || 7} días) — Sin descuento`
                    : 'Salud y pensión (8%)'}
                </span>
                <span
                  className={`font-mono tabular-nums ${
                    selectedSlip.row.deductionsCop > 0 ? 'text-light-error' : 'text-success'
                  }`}
                >
                  {selectedSlip.row.deductionsCop > 0
                    ? `-${formatCop(selectedSlip.row.deductionsCop)}`
                    : '$0'}
                </span>
              </div>
            </div>

            {selectedSlip.deferredWeekendMinutes > 0 && (
              <p className="rounded bg-light-surface-container-low border border-light-outline-variant px-3 py-2 font-body text-body-sm text-light-on-surface-variant">
                Horas de fin de semana de {summary.payPeriod.currentWeekendRangeLabel} ({formatMinutesAsHours(selectedSlip.deferredWeekendMinutes)} • {formatCop(selectedSlip.deferredWeekendCop)}) pasan al pago del{' '}
                <strong>{summary.payPeriod.nextPaydayLabel}</strong>.
              </p>
            )}

            <div className="rounded bg-light-surface-container-low p-gutter-md flex items-center justify-between">
              <span className="font-body text-label-lg text-light-on-surface">
                Neto a pagar ({summary.payPeriod.paydayLabel})
              </span>
              <span className="font-mono text-headline-md text-light-primary tabular-nums">
                {formatCop(selectedSlip.row.netCop)}
              </span>
            </div>

            <p className="font-body text-body-sm text-light-on-surface-variant">
              Corte semanal {summary.payPeriod.cutoffRangeLabel} • Maderacolor&apos;s carpintería.
            </p>
          </div>
        </div>
      )}
    </>
  );
}
