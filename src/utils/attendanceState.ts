import { AttendanceEvent, AttendanceStatus, DailyObservation, Employee } from '../types';

export type PunchAction = 'ENTRADA' | 'SALIDA';

export interface EmployeeAttendancePatchFields {
  attendanceStatus: AttendanceStatus;
  methodLabel?: string;
  projectLabel?: string;
  lastEventTime: string;
  inBreak: boolean;
  breaksTakenToday?: number;
  breakStartedAtMs?: number;
  breakEndsAtMs?: number;
  preBreakStatus?: 'En turno' | 'Exterior';
  sessionLabel: string;
  clearBreakFields?: boolean;
}

export function isEmployeeShiftOpen(attendanceStatus: AttendanceStatus): boolean {
  return (
    attendanceStatus === 'En turno' ||
    attendanceStatus === 'Exterior' ||
    attendanceStatus === 'Pausa activa'
  );
}

export function getShiftSessionSummary(employee: Pick<Employee, 'attendanceStatus' | 'lastEventTime'>): string {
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
}): {
  event: AttendanceEvent;
  employeePatch: EmployeeAttendancePatchFields;
} {
  const { employee, action, timeLabel, eventId } = params;
  const isEntry = action === 'ENTRADA';
  const emailLower = (employee.emailLower || employee.email).toLowerCase();

  const event: AttendanceEvent = {
    id: eventId,
    employeeId: employee.id,
    employeeEmailLower: emailLower,
    employeeName: (employee.shortName || employee.fullName || 'Empleado').slice(0, 120),
    type: isEntry ? 'ENTRADA_QR' : 'SALIDA_QR',
    title: isEntry ? 'Entrada QR • Sesión abierta' : 'Salida QR • Sesión cerrada',
    subtitle: isEntry ? 'Taller Principal • Validada por QR' : `Cerrada • ${timeLabel}`,
    timeLabel: timeLabel.slice(0, 40),
    dateLabel: 'Hoy',
    project: (employee.projectLabel || 'Taller Principal').slice(0, 140),
    validated: true,
  };

  const employeePatch: EmployeeAttendancePatchFields = {
    attendanceStatus: isEntry ? 'En turno' : 'Fuera de turno',
    methodLabel: 'QR Taller Principal',
    lastEventTime: timeLabel.slice(0, 40),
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
}): {
  event: AttendanceEvent;
  observation: DailyObservation;
  employeePatch: EmployeeAttendancePatchFields;
} {
  const { employee, action, project, location, observation, timeLabel, eventId, obsId } = params;
  const isEntry = action === 'ENTRADA';
  const emailLower = (employee.emailLower || employee.email).toLowerCase();
  const safeName = (employee.shortName || employee.fullName || 'Empleado').slice(0, 120);
  const safeProject = project.trim().slice(0, 140) || 'Obra exterior';
  const safeLocation = location.trim().slice(0, 160) || 'Exterior';
  const safeObs = observation.trim().slice(0, 400);

  const event: AttendanceEvent = {
    id: eventId,
    employeeId: employee.id,
    employeeEmailLower: emailLower,
    employeeName: safeName,
    type: isEntry ? 'ENTRADA_EXTERIOR' : 'SALIDA_EXTERIOR',
    title: isEntry ? 'Entrada exterior (PIN)' : 'Salida exterior (PIN)',
    subtitle: `${safeProject} • ${safeLocation}`.slice(0, 200),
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
