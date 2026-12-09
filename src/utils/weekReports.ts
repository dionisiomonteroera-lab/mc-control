import { Employee, OvertimeRequest, PayrollRow, ScheduleConfig } from '../types';
import { calculateOvertimeTotalCop, formatMinutesAsHours } from '../store/appStore';

export const CURRENT_WEEK_ISO = '2026-W50';

export interface WeekPreset {
  iso: string;
  label: string;
}

export const RECENT_WEEK_PRESETS: WeekPreset[] = [
  { iso: '2026-W50', label: 'Pago Vie 11 dic • Corte Sáb 5 – Vie 11 dic 2026' },
  { iso: '2026-W49', label: 'Pago Vie 4 dic • Corte Sáb 28 nov – Vie 4 dic 2026' },
  { iso: '2026-W48', label: 'Pago Vie 27 nov • Corte Sáb 21 – Vie 27 nov 2026' },
  { iso: '2026-W47', label: 'Pago Vie 20 nov • Corte Sáb 14 – Vie 20 nov 2026' },
  { iso: '2026-W46', label: 'Pago Vie 13 nov • Corte Sáb 7 – Vie 13 nov 2026' },
];

const MONTHS_SHORT = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const DAYS_FULL = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];

export function parseIsoWeek(weekIso: string): { year: number; week: number; monday: Date; sunday: Date } {
  const match = /^(\d{4})-W(\d{2})$/.exec(weekIso.trim());
  const year = match ? Number(match[1]) : 2026;
  const week = match ? Math.min(53, Math.max(1, Number(match[2]))) : 50;

  // ISO week 1 always contains Jan 4
  const jan4 = new Date(Date.UTC(year, 0, 4));
  const jan4Day = jan4.getUTCDay() || 7; // 1..7 (Mon..Sun)
  const week1Monday = new Date(jan4);
  week1Monday.setUTCDate(jan4.getUTCDate() - (jan4Day - 1));

  const monday = new Date(week1Monday);
  monday.setUTCDate(week1Monday.getUTCDate() + (week - 1) * 7);

  const sunday = new Date(monday);
  sunday.setUTCDate(monday.getUTCDate() + 6);

  return { year, week, monday, sunday };
}

export function shiftIsoWeek(weekIso: string, deltaWeeks: number): string {
  const { monday } = parseIsoWeek(weekIso);
  const shifted = new Date(monday);
  shifted.setUTCDate(monday.getUTCDate() + deltaWeeks * 7);

  // Compute ISO week-year & week number of shifted Monday
  const thursday = new Date(shifted);
  thursday.setUTCDate(shifted.getUTCDate() + 3);
  const isoYear = thursday.getUTCFullYear();
  const jan4 = new Date(Date.UTC(isoYear, 0, 4));
  const jan4Day = jan4.getUTCDay() || 7;
  const week1Monday = new Date(jan4);
  week1Monday.setUTCDate(jan4.getUTCDate() - (jan4Day - 1));
  const weekNum = Math.round((shifted.getTime() - week1Monday.getTime()) / (7 * 86400000)) + 1;

  return `${isoYear}-W${String(weekNum).padStart(2, '0')}`;
}

export function formatShortDateUtc(d: Date): string {
  return `${d.getUTCDate()} ${MONTHS_SHORT[d.getUTCMonth()]}`;
}

export function formatWeekRangeLabel(weekIso: string): string {
  const { monday, sunday } = parseIsoWeek(weekIso);
  return `${formatShortDateUtc(monday)} – ${formatShortDateUtc(sunday)} ${sunday.getUTCFullYear()}`;
}

export interface FridayPayPeriodInfo {
  weekIso: string;
  paydayLabel: string;
  nextPaydayLabel: string;
  cutoffRangeLabel: string;
  prevWeekendRangeLabel: string;
  currentWeekendRangeLabel: string;
}

/**
 * Business rule:
 * Employees are paid every Friday.
 * Weekend hours (Saturday & Sunday) carry forward and add to the FOLLOWING week's Friday payout.
 * Therefore, Friday W pays: [Weekend of W-1] + [Mon..Fri of W].
 */
export function getFridayPayPeriodInfo(weekIso: string): FridayPayPeriodInfo {
  const { monday } = parseIsoWeek(weekIso);
  const prevSat = new Date(monday);
  prevSat.setUTCDate(monday.getUTCDate() - 2);
  const prevSun = new Date(monday);
  prevSun.setUTCDate(monday.getUTCDate() - 1);
  const friday = new Date(monday);
  friday.setUTCDate(monday.getUTCDate() + 4);
  const currSat = new Date(monday);
  currSat.setUTCDate(monday.getUTCDate() + 5);
  const currSun = new Date(monday);
  currSun.setUTCDate(monday.getUTCDate() + 6);
  const nextFriday = new Date(monday);
  nextFriday.setUTCDate(monday.getUTCDate() + 11);

  return {
    weekIso,
    paydayLabel: `Vie ${formatShortDateUtc(friday)} ${friday.getUTCFullYear()}`,
    nextPaydayLabel: `Vie ${formatShortDateUtc(nextFriday)} ${nextFriday.getUTCFullYear()}`,
    cutoffRangeLabel: `Sáb ${formatShortDateUtc(prevSat)} – Vie ${formatShortDateUtc(friday)} ${friday.getUTCFullYear()}`,
    prevWeekendRangeLabel: `Sáb ${formatShortDateUtc(prevSat)} – Dom ${formatShortDateUtc(prevSun)}`,
    currentWeekendRangeLabel: `Sáb ${formatShortDateUtc(currSat)} – Dom ${formatShortDateUtc(currSun)}`,
  };
}

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/**
 * Computes the Mon..Fri ordinary, Mon..Fri overtime, and raw weekend hours worked
 * strictly inside ISO calendar week `weekIso` (before weekend carry-over).
 */
function computeRawCalendarWeekMetrics(
  weekIso: string,
  emp: Employee,
  idx: number,
  overtimeRequests: OvertimeRequest[],
  schedule: ScheduleConfig
): {
  ordinaryMinutes: number;
  overtimeMinutes: number;
  rawWeekendMinutes: number;
  overtimeLvCostCop: number;
  rawWeekendCostCop: number;
} {
  const { monday } = parseIsoWeek(weekIso);
  const currentMonday = parseIsoWeek(CURRENT_WEEK_ISO).monday;
  const isFuture = monday.getTime() > currentMonday.getTime();
  const isCurrent = weekIso === CURRENT_WEEK_ISO;
  const isPrev = weekIso === '2026-W49';

  if (isFuture) {
    return {
      ordinaryMinutes: 0,
      overtimeMinutes: 0,
      rawWeekendMinutes: 0,
      overtimeLvCostCop: 0,
      rawWeekendCostCop: 0,
    };
  }

  if (emp.status === 'Suspendido' || (emp.status === 'Incapacidad' && (isCurrent || isPrev))) {
    return {
      ordinaryMinutes: 0,
      overtimeMinutes: 0,
      rawWeekendMinutes: 0,
      overtimeLvCostCop: 0,
      rawWeekendCostCop: 0,
    };
  }

  if (isCurrent) {
    const empOt = overtimeRequests.filter(
      (ot) => ot.employeeId === emp.id && ot.status === 'Aprobada'
    );
    const lvReqs = empOt.filter((ot) => ot.category !== 'Fin de semana');
    const wkReqs = empOt.filter((ot) => ot.category === 'Fin de semana');

    const approvedExtraMins = lvReqs.reduce((acc, ot) => acc + Math.round(ot.hours * 60), 0);
    const approvedWeekendMins = wkReqs.reduce((acc, ot) => acc + Math.round(ot.hours * 60), 0);

    const overtimeLvCostCop = lvReqs.reduce(
      (acc, ot) => acc + calculateOvertimeTotalCop(emp.salaryCop, ot.category, ot.hours, schedule),
      0
    );
    const rawWeekendCostCop = wkReqs.reduce(
      (acc, ot) => acc + calculateOvertimeTotalCop(emp.salaryCop, ot.category, ot.hours, schedule),
      0
    );

    const baseOrd = emp.hoursTodayMinutes > 0 ? emp.hoursTodayMinutes : 450;
    return {
      ordinaryMinutes: baseOrd,
      overtimeMinutes: approvedExtraMins,
      rawWeekendMinutes: approvedWeekendMins,
      overtimeLvCostCop,
      rawWeekendCostCop,
    };
  }

  if (isPrev) {
    const ordMins = (38 + (idx % 3)) * 60 + 56;
    const otMins = idx % 2 === 0 ? 180 : 90;
    // Also include approved weekend hours if matching seeded/live requests for that weekend
    const wkndMins = idx === 0 || idx === 1 ? 240 : 0;
    const overtimeLvCostCop = calculateOvertimeTotalCop(emp.salaryCop, 'Extra diurna', otMins / 60, schedule);
    const rawWeekendCostCop =
      wkndMins > 0
        ? calculateOvertimeTotalCop(emp.salaryCop, 'Fin de semana', wkndMins / 60, schedule)
        : 0;

    return {
      ordinaryMinutes: ordMins,
      overtimeMinutes: otMins,
      rawWeekendMinutes: wkndMins,
      overtimeLvCostCop,
      rawWeekendCostCop,
    };
  }

  const h = hashSeed(`${weekIso}-${emp.id}`);
  const ordMins = 40 * 60 + ((h % 5) * 30);
  const otMins = (h % 4) * 60;
  const wkndMins = schedule.saturdayEnabled && h % 3 === 0 ? 240 : 0;
  const overtimeLvCostCop =
    otMins > 0 ? calculateOvertimeTotalCop(emp.salaryCop, 'Extra diurna', otMins / 60, schedule) : 0;
  const rawWeekendCostCop =
    wkndMins > 0 ? calculateOvertimeTotalCop(emp.salaryCop, 'Fin de semana', wkndMins / 60, schedule) : 0;

  return {
    ordinaryMinutes: ordMins,
    overtimeMinutes: otMins,
    rawWeekendMinutes: wkndMins,
    overtimeLvCostCop,
    rawWeekendCostCop,
  };
}

export interface AdminWeeklyEmployeeRow {
  employee: Employee;
  ordinaryMinutes: number;
  overtimeMinutes: number;
  /** Weekend hours from PREVIOUS week (W-1) summed into THIS Friday's payout */
  weekendMinutes: number;
  /** Weekend hours worked at the end of THIS week (W) that carry over to NEXT Friday */
  deferredWeekendMinutes: number;
  overtimeCostCop: number;
  carriedWeekendCostCop: number;
}

export interface AdminWeeklyReport {
  weekIso: string;
  rangeLabel: string;
  payPeriod: FridayPayPeriodInfo;
  isFuture: boolean;
  compliancePct: number;
  tallerSharePct: number;
  exteriorSharePct: number;
  totalOrdinaryMinutes: number;
  totalOvertimeMinutes: number;
  totalWeekendMinutes: number;
  totalDeferredWeekendMinutes: number;
  rows: AdminWeeklyEmployeeRow[];
}

export function buildAdminWeeklyReport(
  weekIso: string,
  employees: Employee[],
  overtimeRequests: OvertimeRequest[],
  schedule: ScheduleConfig
): AdminWeeklyReport {
  const { monday } = parseIsoWeek(weekIso);
  const currentMonday = parseIsoWeek(CURRENT_WEEK_ISO).monday;
  const isFuture = monday.getTime() > currentMonday.getTime();
  const isCurrent = weekIso === CURRENT_WEEK_ISO;
  const isPrev = weekIso === '2026-W49';
  const prevWeekIso = shiftIsoWeek(weekIso, -1);
  const payPeriod = getFridayPayPeriodInfo(weekIso);

  const weekSeed = hashSeed(weekIso);
  const rows: AdminWeeklyEmployeeRow[] = employees.map((emp, idx) => {
    const curr = computeRawCalendarWeekMetrics(weekIso, emp, idx, overtimeRequests, schedule);
    const prev = computeRawCalendarWeekMetrics(prevWeekIso, emp, idx, overtimeRequests, schedule);

    // Future weeks after next Friday have no carried hours either unless right after current week
    const isBeyondNextWeek =
      monday.getTime() > currentMonday.getTime() + 7 * 86400000;
    const carriedWeekendMinutes = isBeyondNextWeek ? 0 : prev.rawWeekendMinutes;
    const carriedWeekendCostCop = isBeyondNextWeek ? 0 : prev.rawWeekendCostCop;

    return {
      employee: emp,
      ordinaryMinutes: curr.ordinaryMinutes,
      overtimeMinutes: curr.overtimeMinutes,
      weekendMinutes: carriedWeekendMinutes,
      deferredWeekendMinutes: isFuture ? 0 : curr.rawWeekendMinutes,
      overtimeCostCop: curr.overtimeLvCostCop + carriedWeekendCostCop,
      carriedWeekendCostCop,
    };
  });

  const totalOrdinaryMinutes = rows.reduce((a, r) => a + r.ordinaryMinutes, 0);
  const totalOvertimeMinutes = rows.reduce((a, r) => a + r.overtimeMinutes, 0);
  const totalWeekendMinutes = rows.reduce((a, r) => a + r.weekendMinutes, 0);
  const totalDeferredWeekendMinutes = rows.reduce((a, r) => a + r.deferredWeekendMinutes, 0);

  const compliancePct = isFuture
    ? 0
    : isCurrent
    ? 97.8
    : isPrev
    ? 96.4
    : Number((93.5 + (weekSeed % 55) / 10).toFixed(1));

  const tallerSharePct = isCurrent ? 74 : isPrev ? 72 : 65 + (weekSeed % 16);
  const exteriorSharePct = 100 - tallerSharePct;

  return {
    weekIso,
    rangeLabel: payPeriod.cutoffRangeLabel,
    payPeriod,
    isFuture,
    compliancePct,
    tallerSharePct,
    exteriorSharePct,
    totalOrdinaryMinutes,
    totalOvertimeMinutes,
    totalWeekendMinutes,
    totalDeferredWeekendMinutes,
    rows,
  };
}

export interface WeeklyPayrollEntry {
  employee: Employee;
  row: PayrollRow;
  ordinaryMinutes: number;
  overtimeMinutes: number;
  carriedWeekendMinutes: number;
  deferredWeekendMinutes: number;
  deferredWeekendCop: number;
}

export interface WeeklyPayrollSummary {
  weekIso: string;
  payPeriod: FridayPayPeriodInfo;
  isFuture: boolean;
  entries: WeeklyPayrollEntry[];
  sumOrdinaryCop: number;
  sumOvertimeCop: number;
  sumWeekendCop: number;
  sumDeferredWeekendCop: number;
  totalDevengadoCop: number;
  totalOrdinaryHoursLabel: string;
  totalOvertimeHoursLabel: string;
  totalWeekendHoursLabel: string;
  totalDeferredWeekendHoursLabel: string;
}

export function buildWeeklyPayrollSummary(
  weekIso: string,
  employees: Employee[],
  overtimeRequests: OvertimeRequest[],
  schedule: ScheduleConfig,
  storedPayrollRows: PayrollRow[]
): WeeklyPayrollSummary {
  const report = buildAdminWeeklyReport(weekIso, employees, overtimeRequests, schedule);
  const entries: WeeklyPayrollEntry[] = report.rows.map((r) => {
    const emp = r.employee;
    const stored = storedPayrollRows.find((p) => p.employeeId === emp.id);
    const onVacation = emp.status === 'Vacaciones';
    const activeForWeek =
      !report.isFuture && emp.status !== 'Suspendido' && (onVacation || r.ordinaryMinutes > 0);

    // salaryCop stores the employee's weekly pay (5 days x 10h full shift = 50h/week)
    const weeklyBaseCop = activeForWeek
      ? emp.salaryCop > 0
        ? Math.round(emp.salaryCop)
        : stored
        ? Math.round(stored.ordinaryCop)
        : 0
      : 0;

    const lvOvertimeCop = Math.max(0, r.overtimeCostCop - r.carriedWeekendCostCop);
    const carriedWeekendCop = r.carriedWeekendCostCop;
    const deferredWeekendCop =
      r.deferredWeekendMinutes > 0
        ? calculateOvertimeTotalCop(
            emp.salaryCop,
            'Fin de semana',
            r.deferredWeekendMinutes / 60,
            schedule
          )
        : 0;
    const deductionsCop = onVacation ? 0 : Math.round(weeklyBaseCop * 0.08);
    const netCop = Math.max(0, weeklyBaseCop + lvOvertimeCop + carriedWeekendCop - deductionsCop);

    return {
      employee: emp,
      row: {
        employeeId: emp.id,
        employeeEmailLower: emp.emailLower || emp.email.toLowerCase(),
        employeeName: emp.shortName,
        code: emp.code,
        remuneration: emp.remunerationType,
        ordinaryCop: weeklyBaseCop,
        overtimeCop: lvOvertimeCop,
        weekendCop: carriedWeekendCop,
        deductionsCop,
        netCop,
      },
      ordinaryMinutes: r.ordinaryMinutes,
      overtimeMinutes: r.overtimeMinutes,
      carriedWeekendMinutes: r.weekendMinutes,
      deferredWeekendMinutes: r.deferredWeekendMinutes,
      deferredWeekendCop,
    };
  });

  const sumOrdinaryCop = entries.reduce((a, e) => a + e.row.ordinaryCop, 0);
  const sumOvertimeCop = entries.reduce((a, e) => a + e.row.overtimeCop, 0);
  const sumWeekendCop = entries.reduce((a, e) => a + e.row.weekendCop, 0);
  const sumDeferredWeekendCop = entries.reduce((a, e) => a + e.deferredWeekendCop, 0);

  return {
    weekIso,
    payPeriod: report.payPeriod,
    isFuture: report.isFuture,
    entries,
    sumOrdinaryCop,
    sumOvertimeCop,
    sumWeekendCop,
    sumDeferredWeekendCop,
    totalDevengadoCop: sumOrdinaryCop + sumOvertimeCop + sumWeekendCop,
    totalOrdinaryHoursLabel: `${Math.round(report.totalOrdinaryMinutes / 60)}h`,
    totalOvertimeHoursLabel: `${Math.round((report.totalOvertimeMinutes / 60) * 10) / 10}h`,
    totalWeekendHoursLabel: `${Math.round((report.totalWeekendMinutes / 60) * 10) / 10}h`,
    totalDeferredWeekendHoursLabel: `${
      Math.round((report.totalDeferredWeekendMinutes / 60) * 10) / 10
    }h`,
  };
}

export interface EmployeeWeekDayRow {
  dayLabel: string;
  ordinaryMinutes: number;
  overtimeHours: number;
  note?: string;
}

export interface EmployeeWeeklyReport {
  weekIso: string;
  rangeLabel: string;
  payPeriod: FridayPayPeriodInfo;
  isFuture: boolean;
  ordinaryMinutes: number;
  overtimeMinutes: number;
  /** Weekend hours from previous weekend summed into THIS week's Friday payout */
  weekendMinutes: number;
  /** Weekend hours worked at the end of THIS week that carry forward to next Friday */
  deferredWeekendMinutes: number;
  days: EmployeeWeekDayRow[];
  weekendSummary?: {
    title: string;
    subtitle: string;
    durationLabel: string;
  };
  deferredWeekendSummary?: {
    title: string;
    subtitle: string;
    durationLabel: string;
  };
}

function getEmployeeRawWeekStats(
  weekIso: string,
  employee: Employee,
  overtimeRequests: OvertimeRequest[]
): {
  ordinaryMinutes: number;
  overtimeMinutes: number;
  rawWeekendMinutes: number;
  days: EmployeeWeekDayRow[];
} {
  const { monday } = parseIsoWeek(weekIso);
  const currentMonday = parseIsoWeek(CURRENT_WEEK_ISO).monday;
  const isFuture = monday.getTime() > currentMonday.getTime();
  const isCurrent = weekIso === CURRENT_WEEK_ISO;
  const isPrev = weekIso === '2026-W49';

  const makeDayLabel = (offset: number) => {
    const d = new Date(monday);
    d.setUTCDate(monday.getUTCDate() + offset);
    return `${DAYS_FULL[offset]} ${formatShortDateUtc(d)}`;
  };

  if (isFuture) {
    return {
      ordinaryMinutes: 0,
      overtimeMinutes: 0,
      rawWeekendMinutes: 0,
      days: [0, 1, 2, 3, 4].map((offset) => ({
        dayLabel: makeDayLabel(offset),
        ordinaryMinutes: 0,
        overtimeHours: 0,
      })),
    };
  }

  if (isCurrent) {
    const empApproved = overtimeRequests.filter(
      (ot) => ot.employeeId === employee.id && ot.status === 'Aprobada'
    );
    const todayOtHours = empApproved
      .filter((ot) => ot.category !== 'Fin de semana')
      .reduce((acc, ot) => acc + ot.hours, 0);
    const weekendOtHours = empApproved
      .filter((ot) => ot.category === 'Fin de semana')
      .reduce((acc, ot) => acc + ot.hours, 0);

    const days: EmployeeWeekDayRow[] = [0, 1, 2, 3, 4].map((offset) => ({
      dayLabel: makeDayLabel(offset),
      ordinaryMinutes: offset === 0 ? employee.hoursTodayMinutes : 0,
      overtimeHours: offset === 0 ? todayOtHours : 0,
      note: offset === 0 ? 'Hoy en curso' : 'Programado',
    }));

    return {
      ordinaryMinutes: employee.hoursTodayMinutes,
      overtimeMinutes: Math.round(todayOtHours * 60),
      rawWeekendMinutes: Math.round(weekendOtHours * 60),
      days,
    };
  }

  if (isPrev) {
    const days: EmployeeWeekDayRow[] = [
      { dayLabel: makeDayLabel(4), ordinaryMinutes: 480, overtimeHours: 1 },
      { dayLabel: makeDayLabel(3), ordinaryMinutes: 480, overtimeHours: 0 },
      { dayLabel: makeDayLabel(2), ordinaryMinutes: 480, overtimeHours: 2 },
      { dayLabel: makeDayLabel(1), ordinaryMinutes: 480, overtimeHours: 0 },
      { dayLabel: makeDayLabel(0), ordinaryMinutes: 476, overtimeHours: 0 },
    ];
    return {
      ordinaryMinutes: 2396,
      overtimeMinutes: 180,
      rawWeekendMinutes: 240,
      days,
    };
  }

  const h = hashSeed(`${weekIso}-${employee.id}`);
  const days: EmployeeWeekDayRow[] = [4, 3, 2, 1, 0].map((offset) => {
    const dayH = hashSeed(`${weekIso}-${employee.id}-${offset}`);
    const ord = employee.status === 'Suspendido' ? 0 : 480 + (dayH % 2 === 0 ? 15 : 0);
    const ot = dayH % 4 === 0 ? 1.5 : dayH % 5 === 0 ? 1 : 0;
    return {
      dayLabel: makeDayLabel(offset),
      ordinaryMinutes: ord,
      overtimeHours: ot,
    };
  });

  const ordTotal = days.reduce((a, d) => a + d.ordinaryMinutes, 0);
  const otTotal = Math.round(days.reduce((a, d) => a + d.overtimeHours, 0) * 60);
  const wkndMins = h % 2 === 0 ? 240 : 0;

  return {
    ordinaryMinutes: ordTotal,
    overtimeMinutes: otTotal,
    rawWeekendMinutes: wkndMins,
    days,
  };
}

export function buildEmployeeWeeklyReport(
  weekIso: string,
  employee: Employee,
  overtimeRequests: OvertimeRequest[]
): EmployeeWeeklyReport {
  const { monday } = parseIsoWeek(weekIso);
  const currentMonday = parseIsoWeek(CURRENT_WEEK_ISO).monday;
  const isFuture = monday.getTime() > currentMonday.getTime();
  const isBeyondNextWeek = monday.getTime() > currentMonday.getTime() + 7 * 86400000;
  const prevWeekIso = shiftIsoWeek(weekIso, -1);
  const payPeriod = getFridayPayPeriodInfo(weekIso);

  const curr = getEmployeeRawWeekStats(weekIso, employee, overtimeRequests);
  const prev = getEmployeeRawWeekStats(prevWeekIso, employee, overtimeRequests);

  const carriedWeekendMinutes = isBeyondNextWeek ? 0 : prev.rawWeekendMinutes;
  const deferredWeekendMinutes = isFuture ? 0 : curr.rawWeekendMinutes;

  return {
    weekIso,
    rangeLabel: payPeriod.cutoffRangeLabel,
    payPeriod,
    isFuture,
    ordinaryMinutes: curr.ordinaryMinutes,
    overtimeMinutes: curr.overtimeMinutes,
    weekendMinutes: carriedWeekendMinutes,
    deferredWeekendMinutes,
    days: curr.days,
    weekendSummary:
      carriedWeekendMinutes > 0
        ? {
            title: `${payPeriod.prevWeekendRangeLabel} • Sumado a este pago`,
            subtitle: `Horas de fin de semana anterior • Se pagan el ${payPeriod.paydayLabel}`,
            durationLabel: formatMinutesAsHours(carriedWeekendMinutes),
          }
        : undefined,
    deferredWeekendSummary:
      deferredWeekendMinutes > 0
        ? {
            title: `${payPeriod.currentWeekendRangeLabel} • Pasa a la semana siguiente`,
            subtitle: `Se suma automáticamente al pago del ${payPeriod.nextPaydayLabel}`,
            durationLabel: formatMinutesAsHours(deferredWeekendMinutes),
          }
        : undefined,
  };
}
