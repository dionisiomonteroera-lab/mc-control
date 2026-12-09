import { Employee, OvertimeRequest, ScheduleConfig } from '../types';
import { calculateOvertimeTotalCop, formatMinutesAsHours } from '../store/appStore';

export const CURRENT_WEEK_ISO = '2026-W50';

export interface WeekPreset {
  iso: string;
  label: string;
}

export const RECENT_WEEK_PRESETS: WeekPreset[] = [
  { iso: '2026-W50', label: 'Semana actual (7 dic – 13 dic 2026)' },
  { iso: '2026-W49', label: 'Semana anterior (30 nov – 6 dic 2026)' },
  { iso: '2026-W48', label: '23 nov – 29 nov 2026' },
  { iso: '2026-W47', label: '16 nov – 22 nov 2026' },
  { iso: '2026-W46', label: '9 nov – 15 nov 2026' },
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

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

export interface AdminWeeklyEmployeeRow {
  employee: Employee;
  ordinaryMinutes: number;
  overtimeMinutes: number;
  weekendMinutes: number;
  overtimeCostCop: number;
}

export interface AdminWeeklyReport {
  weekIso: string;
  rangeLabel: string;
  isFuture: boolean;
  compliancePct: number;
  tallerSharePct: number;
  exteriorSharePct: number;
  totalOrdinaryMinutes: number;
  totalOvertimeMinutes: number;
  totalWeekendMinutes: number;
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

  const weekSeed = hashSeed(weekIso);
  const rows: AdminWeeklyEmployeeRow[] = employees.map((emp, idx) => {
    if (isFuture) {
      return {
        employee: emp,
        ordinaryMinutes: 0,
        overtimeMinutes: 0,
        weekendMinutes: 0,
        overtimeCostCop: 0,
      };
    }

    if (emp.status === 'Suspendido' || (emp.status === 'Incapacidad' && (isCurrent || isPrev))) {
      return {
        employee: emp,
        ordinaryMinutes: 0,
        overtimeMinutes: 0,
        weekendMinutes: 0,
        overtimeCostCop: 0,
      };
    }

    if (isCurrent) {
      // Base Monday live hours + realistic week-to-date tracking or approved requests
      const empOt = overtimeRequests.filter(
        (ot) => ot.employeeId === emp.id && ot.status === 'Aprobada'
      );
      const approvedExtraMins = empOt
        .filter((ot) => ot.category !== 'Fin de semana')
        .reduce((acc, ot) => acc + Math.round(ot.hours * 60), 0);
      const approvedWeekendMins = empOt
        .filter((ot) => ot.category === 'Fin de semana')
        .reduce((acc, ot) => acc + Math.round(ot.hours * 60), 0);
      const approvedCost = empOt.reduce(
        (acc, ot) => acc + calculateOvertimeTotalCop(emp.salaryCop, ot.category, ot.hours, schedule),
        0
      );

      const baseOrd = emp.hoursTodayMinutes > 0 ? emp.hoursTodayMinutes : 450;
      return {
        employee: emp,
        ordinaryMinutes: baseOrd,
        overtimeMinutes: approvedExtraMins,
        weekendMinutes: approvedWeekendMins,
        overtimeCostCop: approvedCost,
      };
    }

    if (isPrev) {
      const ordMins = (38 + (idx % 3)) * 60 + 56;
      const otMins = idx % 2 === 0 ? 180 : 90;
      const wkndMins = idx === 0 || idx === 1 ? 240 : 0;
      const otCost =
        calculateOvertimeTotalCop(emp.salaryCop, 'Extra diurna', otMins / 60, schedule) +
        (wkndMins > 0
          ? calculateOvertimeTotalCop(emp.salaryCop, 'Fin de semana', wkndMins / 60, schedule)
          : 0);
      return {
        employee: emp,
        ordinaryMinutes: ordMins,
        overtimeMinutes: otMins,
        weekendMinutes: wkndMins,
        overtimeCostCop: otCost,
      };
    }

    // Any other historical week: deterministic realistic values per employee + week
    const h = hashSeed(`${weekIso}-${emp.id}`);
    const ordMins = 40 * 60 + ((h % 5) * 30); // 40h to 42h
    const otMins = (h % 4) * 60; // 0h to 3h
    const wkndMins = schedule.saturdayEnabled && h % 3 === 0 ? 240 : 0;
    const otCost =
      (otMins > 0
        ? calculateOvertimeTotalCop(emp.salaryCop, 'Extra diurna', otMins / 60, schedule)
        : 0) +
      (wkndMins > 0
        ? calculateOvertimeTotalCop(emp.salaryCop, 'Fin de semana', wkndMins / 60, schedule)
        : 0);

    return {
      employee: emp,
      ordinaryMinutes: ordMins,
      overtimeMinutes: otMins,
      weekendMinutes: wkndMins,
      overtimeCostCop: otCost,
    };
  });

  const totalOrdinaryMinutes = rows.reduce((a, r) => a + r.ordinaryMinutes, 0);
  const totalOvertimeMinutes = rows.reduce((a, r) => a + r.overtimeMinutes, 0);
  const totalWeekendMinutes = rows.reduce((a, r) => a + r.weekendMinutes, 0);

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
    rangeLabel: formatWeekRangeLabel(weekIso),
    isFuture,
    compliancePct,
    tallerSharePct,
    exteriorSharePct,
    totalOrdinaryMinutes,
    totalOvertimeMinutes,
    totalWeekendMinutes,
    rows,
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
  isFuture: boolean;
  ordinaryMinutes: number;
  overtimeMinutes: number;
  weekendMinutes: number;
  days: EmployeeWeekDayRow[];
  weekendSummary?: {
    title: string;
    subtitle: string;
    durationLabel: string;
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
  const isCurrent = weekIso === CURRENT_WEEK_ISO;
  const isPrev = weekIso === '2026-W49';

  const makeDayLabel = (offset: number) => {
    const d = new Date(monday);
    d.setUTCDate(monday.getUTCDate() + offset);
    return `${DAYS_FULL[offset]} ${formatShortDateUtc(d)}`;
  };

  if (isFuture) {
    return {
      weekIso,
      rangeLabel: formatWeekRangeLabel(weekIso),
      isFuture: true,
      ordinaryMinutes: 0,
      overtimeMinutes: 0,
      weekendMinutes: 0,
      days: [0, 1, 2, 3, 4].map((offset) => ({
        dayLabel: makeDayLabel(offset),
        ordinaryMinutes: 0,
        overtimeHours: 0,
      })),
    };
  }

  if (isCurrent) {
    // Current week starting Mon 7 dic 2026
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
      weekIso,
      rangeLabel: formatWeekRangeLabel(weekIso),
      isFuture: false,
      ordinaryMinutes: employee.hoursTodayMinutes,
      overtimeMinutes: Math.round(todayOtHours * 60),
      weekendMinutes: Math.round(weekendOtHours * 60),
      days,
      weekendSummary:
        weekendOtHours > 0
          ? {
              title: `${makeDayLabel(5)} (Extraordinario)`,
              subtitle: `Clasificación independiente • ${employee.projectLabel}`,
              durationLabel: formatMinutesAsHours(Math.round(weekendOtHours * 60)),
            }
          : undefined,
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
      weekIso,
      rangeLabel: formatWeekRangeLabel(weekIso),
      isFuture: false,
      ordinaryMinutes: 2396,
      overtimeMinutes: 180,
      weekendMinutes: 240,
      days,
      weekendSummary: {
        title: `${makeDayLabel(5)} (Extraordinario)`,
        subtitle: 'Clasificación independiente • Taller QR',
        durationLabel: '04h 00m',
      },
    };
  }

  // Historical week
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
    weekIso,
    rangeLabel: formatWeekRangeLabel(weekIso),
    isFuture: false,
    ordinaryMinutes: ordTotal,
    overtimeMinutes: otTotal,
    weekendMinutes: wkndMins,
    days,
    weekendSummary:
      wkndMins > 0
        ? {
            title: `${makeDayLabel(5)} (Extraordinario)`,
            subtitle: 'Clasificación independiente • Taller QR',
            durationLabel: formatMinutesAsHours(wkndMins),
          }
        : undefined,
  };
}
