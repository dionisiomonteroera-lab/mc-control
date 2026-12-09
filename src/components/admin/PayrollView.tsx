import React, { useEffect, useState } from 'react';
import { formatCop, formatOvertimeRuleLabel, useAppStore } from '../../store/appStore';
import { PayrollRow } from '../../types';

export function PayrollView() {
  const { payrollRows, periodStatus, schedule, advancePeriodStatus } = useAppStore();
  const [selectedSlip, setSelectedSlip] = useState<PayrollRow | null>(null);
  const [exportNotice, setExportNotice] = useState<string | null>(null);

  useEffect(() => {
    const handler = () => advancePeriodStatus();
    window.addEventListener('mc-advance-period', handler);
    return () => window.removeEventListener('mc-advance-period', handler);
  }, [advancePeriodStatus]);

  const sumOrdinary = payrollRows.reduce((a, b) => a + b.ordinaryCop, 0);
  const sumOvertime = payrollRows.reduce((a, b) => a + b.overtimeCop, 0);
  const sumWeekend = payrollRows.reduce((a, b) => a + b.weekendCop, 0);
  const totalDevengado = sumOrdinary + sumOvertime + sumWeekend;

  const downloadCsv = (filename: string, separator = ',') => {
    const header = [
      'Empleado',
      'Codigo',
      'Modalidad',
      'Ordinario_LV',
      'Extras_LV',
      'Fin_de_Semana',
      'Deducciones',
      'Neto_Pagar',
    ].join(separator);
    const lines = payrollRows.map((r) =>
      [
        `"${r.employeeName}"`,
        r.code,
        r.remuneration,
        r.ordinaryCop,
        r.overtimeCop,
        r.weekendCop,
        r.deductionsCop,
        r.netCop,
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
      {/* Period Controls & Workflow Status Strip */}
      <section
        aria-label="Control de período de nómina"
        className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-md flex flex-wrap items-center justify-between gap-gutter-md"
      >
        <div className="flex flex-wrap items-center gap-gutter-md">
          <div>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Período activo (Quincenal)
            </p>
            <p className="font-body text-title-md text-light-on-surface mt-0.5">
              Quincena 1 — Diciembre 2026 (01 dic – 15 dic)
            </p>
          </div>
          <span
            role="status"
            className={`inline-flex items-center gap-gutter-xs px-gutter-sm py-1 rounded-full shrink-0 ${
              periodStatus === 'En revisión'
                ? 'bg-light-secondary-container text-light-on-secondary-container'
                : periodStatus === 'Aprobado'
                ? 'bg-success text-on-success'
                : 'bg-light-primary text-light-on-primary'
            }`}
          >
            <span className="material-symbols-outlined text-body-sm" aria-hidden="true">
              {periodStatus === 'En revisión'
                ? 'rate_review'
                : periodStatus === 'Aprobado'
                ? 'verified'
                : 'lock'}
            </span>
            <span className="font-body text-label-md">{periodStatus}</span>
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
            onClick={() => downloadCsv('nomina_quincena1_dic2026.xls', '\t')}
            className="inline-flex items-center gap-gutter-xs px-3 py-2 rounded bg-light-surface-container-low border border-light-outline-variant text-light-on-surface font-body text-label-md hover:bg-light-surface-container"
          >
            <span className="material-symbols-outlined text-title-md text-success" aria-hidden="true">
              table_view
            </span>
            <span>Exportar Excel</span>
          </button>
          <button
            type="button"
            onClick={() => downloadCsv('nomina_quincena1_dic2026.csv', ',')}
            className="inline-flex items-center gap-gutter-xs px-3 py-2 rounded bg-light-surface-container-low border border-light-outline-variant text-light-on-surface font-body text-label-md hover:bg-light-surface-container"
          >
            <span className="material-symbols-outlined text-title-md text-light-on-surface-variant" aria-hidden="true">
              csv
            </span>
            <span>CSV</span>
          </button>
        </div>
      </section>

      {exportNotice && (
        <div className="rounded-md bg-light-surface-container-low border border-light-outline-variant px-gutter-md py-2.5 font-body text-body-md text-success">
          {exportNotice}
        </div>
      )}

      {/* Three Separated Economic Categories + Total */}
      <section
        aria-label="Resumen económico separado"
        className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-gutter-md items-stretch"
      >
        <article className="h-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-md flex flex-col justify-between gap-gutter-sm">
          <header className="flex items-start justify-between gap-gutter-sm">
            <span className="font-body text-label-md text-light-on-surface-variant">
              A. Ordinario L–V
            </span>
            <span className="px-2 py-0.5 rounded-full bg-light-surface-variant text-light-on-surface-variant font-mono text-mono-sm tabular-nums shrink-0">
              1.248h
            </span>
          </header>
          <div>
            <p className="font-mono text-headline-md text-light-on-surface tabular-nums">
              {formatCop(sumOrdinary)}
            </p>
            <p className="font-body text-body-sm text-light-on-surface-variant mt-gutter-xs">
              Jornada ordinaria • 18 empleados
            </p>
          </div>
        </article>

        <article className="h-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-md flex flex-col justify-between gap-gutter-sm">
          <header className="flex items-start justify-between gap-gutter-sm">
            <span className="font-body text-label-md text-light-on-surface-variant">
              B. Extras L–V
            </span>
            <span className="px-2 py-0.5 rounded-full bg-light-secondary-container text-light-on-secondary-container font-mono text-mono-sm tabular-nums shrink-0">
              112h
            </span>
          </header>
          <div>
            <p className="font-mono text-headline-md text-light-on-surface tabular-nums">
              {formatCop(sumOvertime)}
            </p>
            <p className="font-body text-body-sm text-light-on-surface-variant mt-gutter-xs">
              Diurna {formatOvertimeRuleLabel(schedule.overtimeRates.overtimeDay)} • Nocturna {formatOvertimeRuleLabel(schedule.overtimeRates.overtimeNight)}
            </p>
          </div>
        </article>

        <article className="h-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-md flex flex-col justify-between gap-gutter-sm">
          <header className="flex items-start justify-between gap-gutter-sm">
            <span className="font-body text-label-md text-light-on-surface-variant">
              C. Fin de semana
            </span>
            <span className="px-2 py-0.5 rounded-full bg-light-surface-variant text-light-on-surface-variant font-mono text-mono-sm tabular-nums shrink-0">
              54h
            </span>
          </header>
          <div>
            <p className="font-mono text-headline-md text-light-on-surface tabular-nums">
              {formatCop(sumWeekend)}
            </p>
            <p className="font-body text-body-sm text-light-on-surface-variant mt-gutter-xs">
              Tarifa dom/fest: {formatOvertimeRuleLabel(schedule.overtimeRates.sundayHoliday)}
            </p>
          </div>
        </article>

        <article className="h-full rounded-md bg-light-primary text-light-on-primary p-gutter-md flex flex-col justify-between gap-gutter-sm">
          <header className="flex items-start justify-between gap-gutter-sm">
            <span className="font-body text-label-md text-light-on-primary-container">
              Total devengado (COP)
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
              {formatCop(totalDevengado)}
            </p>
            <p className="font-body text-body-sm text-light-on-primary-container mt-gutter-xs">
              Antes de deducciones legales
            </p>
          </div>
        </article>
      </section>

      {/* Individual Payroll Breakdown Table */}
      <section
        aria-label="Liquidación individual por empleado"
        className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant flex flex-col"
      >
        <header className="p-gutter-md border-b border-light-outline-variant flex flex-wrap items-center justify-between gap-gutter-sm">
          <div>
            <h2 className="font-headline text-headline-md text-light-on-surface">
              Liquidación individual del período
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Desglose auditable con tarifa global ({schedule.monthlyHoursDivisor} h/mes) y seguridad social
            </p>
          </div>
          <span className="font-body text-body-sm text-light-on-surface-variant">
            Cifras en COP • Pausas activas no descontadas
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
                  Fin de semana
                </th>
                <th className="px-3 py-3 font-body text-label-md text-light-on-surface-variant text-right">
                  Deducciones
                </th>
                <th className="px-3 py-3 font-body text-label-md text-light-on-surface-variant text-right">
                  Neto a pagar
                </th>
                <th className="px-3 py-3 font-body text-label-md text-light-on-surface-variant text-right">
                  Comprobante
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant">
              {payrollRows.map((row) => (
                <tr
                  key={row.employeeId}
                  className="hover:bg-light-surface-container-low transition-colors duration-150"
                >
                  <td className="px-3 py-3">
                    <p className="font-body text-label-lg text-light-on-surface">
                      {row.employeeName}
                    </p>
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
                      row.weekendCop > 0 ? 'text-light-on-surface' : 'text-light-on-surface-variant'
                    }`}
                  >
                    {formatCop(row.weekendCop)}
                  </td>
                  <td className="px-3 py-3 text-right font-mono text-mono-sm text-light-error tabular-nums">
                    -{formatCop(row.deductionsCop)}
                  </td>
                  <td className="px-3 py-3 text-right font-mono text-mono-md text-light-primary tabular-nums">
                    {formatCop(row.netCop)}
                  </td>
                  <td className="px-3 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => setSelectedSlip(row)}
                      className="font-body text-label-md text-light-primary hover:underline whitespace-nowrap"
                    >
                      Ver desprendible
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Payslip Preview Modal */}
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
                  Comprobante de pago
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  {selectedSlip.employeeName} • Quincena 1 dic 2026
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
                <span className="font-mono tabular-nums">{formatCop(selectedSlip.ordinaryCop)}</span>
              </div>
              <div className="px-gutter-md py-2.5 flex justify-between text-body-md">
                <span className="text-light-on-surface-variant">Extras Lun–Vie</span>
                <span className="font-mono tabular-nums">{formatCop(selectedSlip.overtimeCop)}</span>
              </div>
              <div className="px-gutter-md py-2.5 flex justify-between text-body-md">
                <span className="text-light-on-surface-variant">Trabajo fin de semana</span>
                <span className="font-mono tabular-nums">{formatCop(selectedSlip.weekendCop)}</span>
              </div>
              <div className="px-gutter-md py-2.5 flex justify-between text-body-md">
                <span className="text-light-on-surface-variant">Salud y pensión (8%)</span>
                <span className="font-mono text-light-error tabular-nums">
                  -{formatCop(selectedSlip.deductionsCop)}
                </span>
              </div>
            </div>

            <div className="rounded bg-light-surface-container-low p-gutter-md flex items-center justify-between">
              <span className="font-body text-label-lg text-light-on-surface">Neto a pagar</span>
              <span className="font-mono text-headline-md text-light-primary tabular-nums">
                {formatCop(selectedSlip.netCop)}
              </span>
            </div>

            <p className="font-body text-body-sm text-light-on-surface-variant">
              Documento soporte interno de Maderacolor&apos;s carpintería. Los períodos cerrados no permiten modificaciones silenciosas.
            </p>
          </div>
        </div>
      )}
    </>
  );
}
