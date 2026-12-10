import { AttendanceEvent, AttendanceStatus, DailyObservation, Employee } from '../types';

export type PunchAction = 'ENTRADA' | 'SALIDA';

export interface EmployeeAttendancePatchFields {
  attendanceStatus: AttendanceStatus;
  methodLabel?: string;
  projectLabel?: string;
  lastEventTime: string;
  hoursTodayMinutes?: number;
  shiftStartedAtMs?: number;
  shiftDateKey?: string;
  clearShiftStart?: boolean;
  inBreak: boolean;
  breaksTakenToday?: number;
  breakStartedAtMs?: number;
  breakEndsAtMs?: number;
  preBreakStatus?: 'En turno' | 'Exterior';
  sessionLabel: string;
  clearBreakFields?: boolean;
}

export function getColombiaDateKey(date: Date = new Date()): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Bogota',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(date);
    const y = parts.find((p) => p.type === 'year')?.value;
    const m = parts.find((p) => p.type === 'month')?.value;
    const d = parts.find((p) => p.type === 'day')?.value;
    if (y && m && d) return `${y}-${m}-${d}`;
  } catch {
    // Fallback below
  }
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatColombiaDayHeader(date: Date = new Date()): string {
  const weekdays = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
  const months = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  try {
    const dateKey = getColombiaDateKey(date);
    const [yStr, mStr, dStr] = dateKey.split('-');
    const y = Number(yStr);
    const m = Number(mStr);
    const d = Number(dStr);
    if (y && m && d) {
      const utcMidday = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
      const wd = weekdays[utcMidday.getUTCDay()] || '';
      const mon = months[m - 1] || '';
      return `${wd} ${d} ${mon} ${y}`;
    }
  } catch {
    // Fallback below
  }
  return `${weekdays[date.getDay()]} ${date.getDate()} ${months[date.getMonth()]} ${date.getFullYear()}`;
}

export function formatDurationHhMm(totalMinutes: number): string {
  const safe = Math.max(0, Math.floor(totalMinutes));
  const h = Math.floor(safe / 60)
    .toString()
    .padStart(2, '0');
  const m = (safe % 60).toString().padStart(2, '0');
  return `${h}h ${m}m`;
}

export function formatElapsedClock(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(clamped / 3600)
    .toString()
    .padStart(2, '0');
  const m = Math.floor((clamped % 3600) / 60)
    .toString()
    .padStart(2, '0');
  const s = (clamped % 60).toString().padStart(2, '0');
  return `${h}:${m}:${s}`;
}

export function resolveBaseMinutesForDate(
  employee: Pick<Employee, 'hoursTodayMinutes' | 'shiftDateKey'>,
  dateKey: string
): number {
  if (employee.shiftDateKey && employee.shiftDateKey !== dateKey) {
    return 0;
  }
  return Math.min(1440, Math.max(0, Math.round(Number(employee.hoursTodayMinutes) || 0)));
}

export function calculateElapsedShiftMinutes(
  startMs: number | undefined,
  endMs: number
): number {
  if (typeof startMs !== 'number' || !Number.isFinite(startMs) || startMs <= 0 || endMs <= startMs) {
    return 0;
  }
  return Math.min(1440, Math.max(1, Math.round((endMs - startMs) / 60000)));
}

export function isEmployeeShiftOpen(attendanceStatus: AttendanceStatus): boolean {
  return (
    attendanceStatus === 'En turno' ||
    attendanceStatus === 'Exterior' ||
    attendanceStatus === 'Pausa activa'
  );
}

export function getShiftSessionSummary(
  employee: Pick<Employee, 'attendanceStatus' | 'lastEventTime'>
): string {
  if (isEmployeeShiftOpen(employee.attendanceStatus)) {
    if (employee.attendanceStatus === 'Exterior') return '#2 • PIN Ext.';
    if (employee.attendanceStatus === 'Pausa activa') return '#2 • Pausa activa';
    return '#2 • Taller QR';
  }
  return `Cerrada • ${employee.lastEventTime}`;
}

export function buildQrPunchPayload(params: {
  employee: Employee;
  action: PunchAction;
  timeLabel: string;
  eventId: string;
  nowMs?: number;
  dateKey?: string;
  fallbackStartMs?: number;
}): {
  event: AttendanceEvent;
  employeePatch: EmployeeAttendancePatchFields;
} {
  const {
    employee,
    action,
    timeLabel,
    eventId,
    nowMs = Date.now(),
    dateKey = getColombiaDateKey(new Date(nowMs)),
    fallbackStartMs,
  } = params;
  const isEntry = action === 'ENTRADA';
  const emailLower = (employee.emailLower || employee.email).toLowerCase();
  const baseMinutes = resolveBaseMinutesForDate(employee, dateKey);

  let nextHoursMinutes = baseMinutes;
  let sessionMinutes = 0;

  if (!isEntry) {
    const startMs =
      typeof employee.shiftStartedAtMs === 'number' && employee.shiftStartedAtMs > 0
        ? employee.shiftStartedAtMs
        : fallbackStartMs;
    sessionMinutes = calculateElapsedShiftMinutes(startMs, nowMs);
    nextHoursMinutes = Math.min(1440, baseMinutes + sessionMinutes);
  }

  const event: AttendanceEvent = {
    id: eventId,
    employeeId: employee.id,
    employeeEmailLower: emailLower,
    employeeName: (employee.shortName || employee.fullName || 'Empleado').slice(0, 120),
    type: isEntry ? 'ENTRADA_QR' : 'SALIDA_QR',
    title: isEntry ? 'Entrada QR • Sesión abierta' : 'Salida QR • Sesión cerrada',
    subtitle: (isEntry
      ? 'Taller Principal • Validada por QR • Cronómetro iniciado'
      : sessionMinutes > 0
      ? `Cerrada • ${timeLabel} • Duración: ${formatDurationHhMm(sessionMinutes)}`
      : `Cerrada • ${timeLabel}`
    ).slice(0, 200),
    timeLabel: timeLabel.slice(0, 40),
    dateLabel: 'Hoy',
    project: (employee.projectLabel || 'Taller Principal').slice(0, 140),
    validated: true,
  };

  const employeePatch: EmployeeAttendancePatchFields = {
    attendanceStatus: isEntry ? 'En turno' : 'Fuera de turno',
    methodLabel: 'QR Taller Principal',
    lastEventTime: timeLabel.slice(0, 40),
    hoursTodayMinutes: nextHoursMinutes,
    shiftDateKey: dateKey,
    ...(isEntry ? { shiftStartedAtMs: nowMs } : { clearShiftStart: true }),
    inBreak: false,
    clearBreakFields: true,
    sessionLabel: (isEntry
      ? `${employee.roleTitle} • Sesión activa`
      : `${employee.roleTitle} • Jornada cerrada`
    ).slice(0, 140),
  };

  return { event, employeePatch };
}

export function buildExternalPunchPayload(params: {
  employee: Employee;
  action: PunchAction;
  project: string;
  location: string;
  observation: string;
  timeLabel: string;
  eventId: string;
  obsId: string;
  nowMs?: number;
  dateKey?: string;
  fallbackStartMs?: number;
}): {
  event: AttendanceEvent;
  observation: DailyObservation;
  employeePatch: EmployeeAttendancePatchFields;
} {
  const {
    employee,
    action,
    project,
    location,
    observation,
    timeLabel,
    eventId,
    obsId,
    nowMs = Date.now(),
    dateKey = getColombiaDateKey(new Date(nowMs)),
    fallbackStartMs,
  } = params;
  const isEntry = action === 'ENTRADA';
  const emailLower = (employee.emailLower || employee.email).toLowerCase();
  const safeName = (employee.shortName || employee.fullName || 'Empleado').slice(0, 120);
  const safeProject = project.trim().slice(0, 140) || 'Obra exterior';
  const safeLocation = location.trim().slice(0, 160) || 'Exterior';
  const safeObs = observation.trim().slice(0, 400);

  const baseMinutes = resolveBaseMinutesForDate(employee, dateKey);
  let nextHoursMinutes = baseMinutes;
  let sessionMinutes = 0;

  if (!isEntry) {
    const startMs =
      typeof employee.shiftStartedAtMs === 'number' && employee.shiftStartedAtMs > 0
        ? employee.shiftStartedAtMs
        : fallbackStartMs;
    sessionMinutes = calculateElapsedShiftMinutes(startMs, nowMs);
    nextHoursMinutes = Math.min(1440, baseMinutes + sessionMinutes);
  }

  const event: AttendanceEvent = {
    id: eventId,
    employeeId: employee.id,
    employeeEmailLower: emailLower,
    employeeName: safeName,
    type: isEntry ? 'ENTRADA_EXTERIOR' : 'SALIDA_EXTERIOR',
    title: isEntry ? 'Entrada exterior (PIN)' : 'Salida exterior (PIN)',
    subtitle: (isEntry
      ? `${safeProject} • ${safeLocation} • Cronómetro iniciado`
      : sessionMinutes > 0
      ? `${safeProject} • ${safeLocation} • Duración: ${formatDurationHhMm(sessionMinutes)}`
      : `${safeProject} • ${safeLocation}`
    ).slice(0, 200),
    timeLabel: timeLabel.slice(0, 40),
    dateLabel: 'Hoy',
    project: safeProject,
    location: safeLocation,
    observation: safeObs,
    validated: true,
  };

  const obsRecord: DailyObservation = {
    id: obsId,
    employeeId: employee.id,
    employeeEmailLower: emailLower,
    employeeName: safeName,
    timeLabel: timeLabel.slice(0, 40),
    dateLabel: 'Hoy',
    project: safeProject,
    text: `${isEntry ? 'Ingreso' : 'Salida'} exterior: ${safeObs || safeProject}`.slice(0, 600),
  };

  const employeePatch: EmployeeAttendancePatchFields = {
    attendanceStatus: isEntry ? 'Exterior' : 'Fuera de turno',
    methodLabel: `PIN • ${safeProject}`.slice(0, 140),
    projectLabel: safeLocation.slice(0, 140),
    lastEventTime: timeLabel.slice(0, 40),
    hoursTodayMinutes: nextHoursMinutes,
    shiftDateKey: dateKey,
    ...(isEntry ? { shiftStartedAtMs: nowMs } : { clearShiftStart: true }),
    inBreak: false,
    clearBreakFields: true,
    sessionLabel: (isEntry
      ? `${employee.roleTitle} • Exterior`
      : `${employee.roleTitle} • Salida exterior`
    ).slice(0, 140),
  };

  return { event, observation: obsRecord, employeePatch };
}

export function buildBreakStartPayload(params: {
  employee: Employee;
  durationMin: number;
  nowMs: number;
  timeLabel: string;
  resumeLabel: string;
  eventId: string;
}): {
  event: AttendanceEvent;
  employeePatch: EmployeeAttendancePatchFields;
} {
  const { employee, durationMin, nowMs, timeLabel, resumeLabel, eventId } = params;
  const emailLower = (employee.emailLower || employee.email).toLowerCase();
  const breakEndsAtMs = nowMs + durationMin * 60 * 1000;
  const nextCount = Math.min(2, (employee.breaksTakenToday || 0) + 1);
  const preBreakStatus: 'En turno' | 'Exterior' =
    employee.attendanceStatus === 'Exterior' ? 'Exterior' : 'En turno';

  const event: AttendanceEvent = {
    id: eventId,
    employeeId: employee.id,
    employeeEmailLower: emailLower,
    employeeName: (employee.shortName || employee.fullName || 'Empleado').slice(0, 120),
    type: 'PAUSA_INICIO',
    title: `Pausa activa #${nextCount}`,
    subtitle: `Duración ${durationMin} min • Reanuda jornada a las ${resumeLabel}`.slice(0, 200),
    timeLabel: timeLabel.slice(0, 40),
    dateLabel: 'Hoy',
    validated: true,
  };

  const employeePatch: EmployeeAttendancePatchFields = {
    inBreak: true,
    breaksTakenToday: nextCount,
    breakStartedAtMs: nowMs,
    breakEndsAtMs,
    preBreakStatus,
    attendanceStatus: 'Pausa activa',
    sessionLabel: `${employee.roleTitle} • Pausa #${nextCount} (${durationMin} min)`.slice(0, 140),
    lastEventTime: timeLabel.slice(0, 40),
  };

  return { event, employeePatch };
}

export function buildBreakEndPayload(params: {
  employee: Employee;
  durationMin: number;
  autoExpired: boolean;
  timeLabel: string;
  eventId: string;
}): {
  event: AttendanceEvent;
  employeePatch: EmployeeAttendancePatchFields;
} {
  const { employee, durationMin, autoExpired, timeLabel, eventId } = params;
  const emailLower = (employee.emailLower || employee.email).toLowerCase();
  const resumedStatus: 'En turno' | 'Exterior' =
    employee.preBreakStatus === 'Exterior' ? 'Exterior' : 'En turno';
  const countLabel = employee.breaksTakenToday || 1;

  const event: AttendanceEvent = {
    id: eventId,
    employeeId: employee.id,
    employeeEmailLower: emailLower,
    employeeName: (employee.shortName || employee.fullName || 'Empleado').slice(0, 120),
    type: 'PAUSA_FIN',
    title: `Fin pausa activa #${countLabel}`,
    subtitle: (autoExpired
      ? `Completada (${durationMin} min) • Jornada reanudada automáticamente`
      : 'Finalizada anticipadamente • Jornada reanudada'
    ).slice(0, 200),
    timeLabel: timeLabel.slice(0, 40),
    dateLabel: 'Hoy',
    validated: true,
  };

  const employeePatch: EmployeeAttendancePatchFields = {
    inBreak: false,
    clearBreakFields: true,
    attendanceStatus: resumedStatus,
    sessionLabel: `${employee.roleTitle} • ${
      resumedStatus === 'Exterior' ? 'Exterior' : 'Sesión activa'
    }`.slice(0, 140),
    lastEventTime: timeLabel.slice(0, 40),
  };

  return { event, employeePatch };
}

function extractEventTimestampScore(ev: AttendanceEvent): number {
  const createdAt = (ev as AttendanceEvent & { createdAt?: { toMillis?: () => number; seconds?: number } })
    .createdAt;
  if (createdAt && typeof createdAt.toMillis === 'function') {
    return createdAt.toMillis();
  }
  if (createdAt && typeof createdAt.seconds === 'number') {
    return createdAt.seconds * 1000;
  }
  const match = /^ev-(\d+)-/.exec(ev.id);
  if (match) return Number(match[1]);
  return 0;
}

export function sortAttendanceEventsDesc(events: AttendanceEvent[]): AttendanceEvent[] {
  return [...events].sort((a, b) => extractEventTimestampScore(b) - extractEventTimestampScore(a));
}

export function findOpenShiftStartMs(
  events: AttendanceEvent[],
  employeeId: string
): number | undefined {
  const empEvents = sortAttendanceEventsDesc(
    events.filter((e) => e.employeeId === employeeId)
  );
  const latestBoundary = empEvents.find(
    (e) =>
      e.type === 'ENTRADA_QR' ||
      e.type === 'ENTRADA_EXTERIOR' ||
      e.type === 'SALIDA_QR' ||
      e.type === 'SALIDA_EXTERIOR'
  );
  if (!latestBoundary) return undefined;
  if (latestBoundary.type === 'ENTRADA_QR' || latestBoundary.type === 'ENTRADA_EXTERIOR') {
    const score = extractEventTimestampScore(latestBoundary);
    return score > 0 ? score : undefined;
  }
  return undefined;
}

export function calculateLiveWorkedSeconds(
  employee: Pick<
    Employee,
    'attendanceStatus' | 'hoursTodayMinutes' | 'shiftStartedAtMs' | 'shiftDateKey'
  >,
  nowMs: number,
  todayDateKey: string,
  fallbackStartMs?: number
): {
  totalSeconds: number;
  activeSessionSeconds: number;
  completedMinutes: number;
  isRunning: boolean;
  startMs?: number;
} {
  const completedMinutes = resolveBaseMinutesForDate(employee, todayDateKey);
  const isRunning = isEmployeeShiftOpen(employee.attendanceStatus);
  if (!isRunning) {
    return {
      totalSeconds: completedMinutes * 60,
      activeSessionSeconds: 0,
      completedMinutes,
      isRunning: false,
    };
  }

  const effectiveStartMs =
    typeof employee.shiftStartedAtMs === 'number' && employee.shiftStartedAtMs > 0
      ? employee.shiftStartedAtMs
      : fallbackStartMs;

  const activeSessionSeconds =
    typeof effectiveStartMs === 'number' && effectiveStartMs > 0 && nowMs > effectiveStartMs
      ? Math.floor((nowMs - effectiveStartMs) / 1000)
      : 0;

  return {
    totalSeconds: completedMinutes * 60 + activeSessionSeconds,
    activeSessionSeconds,
    completedMinutes,
    isRunning: true,
    startMs: effectiveStartMs,
  };
}

export function extractReadableErrorMessage(err: unknown, fallback: string): string {
  if (!(err instanceof Error)) return fallback;
  const raw = err.message.trim();
  if (!raw) return fallback;
  if (raw.startsWith('{') && raw.endsWith('}')) {
    try {
      const parsed = JSON.parse(raw) as { error?: string };
      if (parsed.error && parsed.error.toLowerCase().includes('permission')) {
        return 'Permiso denegado en Firestore al actualizar tu jornada. Recarga la app o consulta al administrador.';
      }
      if (parsed.error) return parsed.error;
    } catch {
      return raw;
    }
  }
  return raw;
}
