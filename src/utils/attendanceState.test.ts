import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildBreakEndPayload,
  buildBreakStartPayload,
  buildExternalPunchPayload,
  buildQrPunchPayload,
  calculateElapsedShiftMinutes,
  calculateLiveWorkedSeconds,
  extractReadableErrorMessage,
  findOpenShiftStartMs,
  formatDurationHhMm,
  formatElapsedClock,
  getColombiaDateKey,
  getShiftSessionSummary,
  isEmployeeShiftOpen,
  sortAttendanceEventsDesc,
} from './attendanceState';
import { Employee } from '../types';

function makeEmployee(overrides: Partial<Employee> = {}): Employee {
  return {
    id: 'emp-1',
    code: 'MC-019',
    initials: 'DM',
    username: 'dionisio.montero',
    pin: '4321',
    fullName: 'Dionisio Montero Erazo',
    shortName: 'Dionisio Montero',
    documentId: '10203040',
    birthDate: '1990-01-01',
    phone: '3001234567',
    email: 'diolex2023@gmail.com',
    emailLower: 'diolex2023@gmail.com',
    address: 'Medellín',
    emergencyContact: '3009998877',
    roleTitle: 'Ebanista',
    department: 'Taller',
    hireDate: '07 dic 2026',
    remunerationType: 'Semanal',
    contractType: 'Término indefinido',
    salaryCop: 500000,
    assignedSchedule: 'Lun–Vie • 10h',
    status: 'Activo',
    attendanceStatus: 'Fuera de turno',
    sessionLabel: 'Ebanista • Nuevo ingreso',
    methodLabel: 'Sin marcación hoy',
    projectLabel: 'Taller Principal',
    lastEventTime: '—',
    hoursTodayMinutes: 0,
    breaksTakenToday: 0,
    inBreak: false,
    contracts: [],
    salaryHistory: [],
    documents: [],
    ...overrides,
  };
}

test('isEmployeeShiftOpen transitions between closed and active states', () => {
  assert.equal(isEmployeeShiftOpen('Fuera de turno'), false);
  assert.equal(isEmployeeShiftOpen('Ausente'), false);
  assert.equal(isEmployeeShiftOpen('En turno'), true);
  assert.equal(isEmployeeShiftOpen('Exterior'), true);
  assert.equal(isEmployeeShiftOpen('Pausa activa'), true);
});

test('QR clock-in starts shift timer and QR clock-out persists elapsed duration', () => {
  const startMs = 1_765_360_000_000;
  const endMs = startMs + 90 * 60 * 1000; // 1h 30m later
  const dateKey = getColombiaDateKey(new Date(startMs));

  const closedEmp = makeEmployee({ attendanceStatus: 'Fuera de turno', lastEventTime: '—' });
  const entry = buildQrPunchPayload({
    employee: closedEmp,
    action: 'ENTRADA',
    timeLabel: '07:05 a. m.',
    eventId: 'ev-100-abc',
    nowMs: startMs,
    dateKey,
  });

  assert.equal(entry.event.type, 'ENTRADA_QR');
  assert.equal(entry.employeePatch.attendanceStatus, 'En turno');
  assert.equal(entry.employeePatch.shiftStartedAtMs, startMs);
  assert.equal(entry.employeePatch.shiftDateKey, dateKey);
  assert.equal(entry.employeePatch.hoursTodayMinutes, 0);
  assert.equal(entry.employeePatch.inBreak, false);
  assert.equal(entry.employeePatch.clearBreakFields, true);
  assert.equal(isEmployeeShiftOpen(entry.employeePatch.attendanceStatus), true);
  assert.equal(
    getShiftSessionSummary({
      attendanceStatus: entry.employeePatch.attendanceStatus,
      lastEventTime: entry.employeePatch.lastEventTime,
    }),
    '#2 • Taller QR'
  );

  // Live counter after 45 seconds
  const live = calculateLiveWorkedSeconds(
    {
      attendanceStatus: entry.employeePatch.attendanceStatus,
      hoursTodayMinutes: entry.employeePatch.hoursTodayMinutes!,
      shiftStartedAtMs: entry.employeePatch.shiftStartedAtMs,
      shiftDateKey: entry.employeePatch.shiftDateKey,
    },
    startMs + 45_000,
    dateKey
  );
  assert.equal(live.isRunning, true);
  assert.equal(live.totalSeconds, 45);
  assert.equal(formatElapsedClock(live.totalSeconds), '00:00:45');

  const openEmp = makeEmployee({
    attendanceStatus: 'En turno',
    lastEventTime: '07:05 a. m.',
    shiftStartedAtMs: startMs,
    shiftDateKey: dateKey,
    hoursTodayMinutes: 0,
  });
  const exit = buildQrPunchPayload({
    employee: openEmp,
    action: 'SALIDA',
    timeLabel: '08:35 a. m.',
    eventId: 'ev-200-def',
    nowMs: endMs,
    dateKey,
  });

  assert.equal(exit.event.type, 'SALIDA_QR');
  assert.match(exit.event.subtitle, /Duración: 01h 30m/);
  assert.equal(exit.employeePatch.attendanceStatus, 'Fuera de turno');
  assert.equal(exit.employeePatch.hoursTodayMinutes, 90);
  assert.equal(exit.employeePatch.clearShiftStart, true);
  assert.equal(isEmployeeShiftOpen(exit.employeePatch.attendanceStatus), false);
  assert.equal(
    getShiftSessionSummary({
      attendanceStatus: exit.employeePatch.attendanceStatus,
      lastEventTime: exit.employeePatch.lastEventTime,
    }),
    'Cerrada • 08:35 a. m.'
  );
});

test('External PIN clock-in starts timer and clock-out accumulates onto same-day hours', () => {
  const startMs = 1_765_365_000_000;
  const endMs = startMs + 135 * 60 * 1000; // 2h 15m
  const dateKey = getColombiaDateKey(new Date(startMs));

  const closedEmp = makeEmployee({
    attendanceStatus: 'Ausente',
    hoursTodayMinutes: 60, // 1h earlier shift today
    shiftDateKey: dateKey,
  });
  const entry = buildExternalPunchPayload({
    employee: closedEmp,
    action: 'ENTRADA',
    project: 'Cocina Integral Laureles',
    location: 'Cra 76 #34-18',
    observation: 'Inicio instalación gabinetes',
    timeLabel: '10:15 a. m.',
    eventId: 'ev-300-ghi',
    obsId: 'obs-300-ghi',
    nowMs: startMs,
    dateKey,
  });

  assert.equal(entry.event.type, 'ENTRADA_EXTERIOR');
  assert.equal(entry.employeePatch.attendanceStatus, 'Exterior');
  assert.equal(entry.employeePatch.shiftStartedAtMs, startMs);
  assert.equal(entry.employeePatch.shiftDateKey, dateKey);
  assert.equal(entry.employeePatch.hoursTodayMinutes, 60);
  assert.equal(entry.employeePatch.projectLabel, 'Cra 76 #34-18');
  assert.equal(entry.observation.project, 'Cocina Integral Laureles');
  assert.equal(isEmployeeShiftOpen(entry.employeePatch.attendanceStatus), true);
  assert.equal(
    getShiftSessionSummary({
      attendanceStatus: entry.employeePatch.attendanceStatus,
      lastEventTime: entry.employeePatch.lastEventTime,
    }),
    '#2 • PIN Ext.'
  );

  const exit = buildExternalPunchPayload({
    employee: makeEmployee({
      attendanceStatus: 'Exterior',
      hoursTodayMinutes: 60,
      shiftStartedAtMs: startMs,
      shiftDateKey: dateKey,
    }),
    action: 'SALIDA',
    project: 'Cocina Integral Laureles',
    location: 'Cra 76 #34-18',
    observation: 'Cierre de obra del día',
    timeLabel: '12:30 p. m.',
    eventId: 'ev-400-jkl',
    obsId: 'obs-400-jkl',
    nowMs: endMs,
    dateKey,
  });

  assert.equal(exit.event.type, 'SALIDA_EXTERIOR');
  assert.match(exit.event.subtitle, /Duración: 02h 15m/);
  assert.equal(exit.employeePatch.attendanceStatus, 'Fuera de turno');
  assert.equal(exit.employeePatch.hoursTodayMinutes, 195); // 60 + 135
  assert.equal(exit.employeePatch.clearShiftStart, true);
  assert.equal(formatDurationHhMm(exit.employeePatch.hoursTodayMinutes!), '03h 15m');
  assert.equal(isEmployeeShiftOpen(exit.employeePatch.attendanceStatus), false);
});

test('New day entry resets previous day minutes and active break does not stop timer', () => {
  const prevDayEmp = makeEmployee({
    attendanceStatus: 'Fuera de turno',
    hoursTodayMinutes: 480,
    shiftDateKey: '2026-12-09',
  });
  const startMs = 1_765_368_000_000;
  const entryNewDay = buildQrPunchPayload({
    employee: prevDayEmp,
    action: 'ENTRADA',
    timeLabel: '07:00 a. m.',
    eventId: 'ev-newday-1',
    nowMs: startMs,
    dateKey: '2026-12-10',
  });

  assert.equal(entryNewDay.employeePatch.hoursTodayMinutes, 0);
  assert.equal(entryNewDay.employeePatch.shiftDateKey, '2026-12-10');

  // Paid active break preserves live timer
  const liveDuringBreak = calculateLiveWorkedSeconds(
    {
      attendanceStatus: 'Pausa activa',
      hoursTodayMinutes: 0,
      shiftStartedAtMs: startMs,
      shiftDateKey: '2026-12-10',
    },
    startMs + 3725_000,
    '2026-12-10'
  );
  assert.equal(liveDuringBreak.isRunning, true);
  assert.equal(liveDuringBreak.totalSeconds, 3725);
  assert.equal(formatElapsedClock(liveDuringBreak.totalSeconds), '01:02:05');
});

test('Fallback event timestamp recovery works for shifts opened before shiftStartedAtMs existed', () => {
  const openEventMs = 1_765_360_000_000;
  const events = [
    {
      id: `ev-${openEventMs}-abc`,
      employeeId: 'emp-1',
      employeeName: 'Dionisio',
      type: 'ENTRADA_QR' as const,
      title: 'Entrada QR',
      subtitle: 'Taller',
      timeLabel: '07:00 a. m.',
      dateLabel: 'Hoy',
      validated: true,
    },
  ];
  const recoveredStart = findOpenShiftStartMs(events, 'emp-1');
  assert.equal(recoveredStart, openEventMs);
  assert.equal(calculateElapsedShiftMinutes(recoveredStart, openEventMs + 20_000), 1);

  const legacyOpenEmp = makeEmployee({
    attendanceStatus: 'En turno',
    hoursTodayMinutes: 0,
  });
  const dateKey = getColombiaDateKey(new Date(openEventMs));
  const exit = buildQrPunchPayload({
    employee: legacyOpenEmp,
    action: 'SALIDA',
    timeLabel: '07:20 a. m.',
    eventId: 'ev-close-1',
    nowMs: openEventMs + 20 * 60 * 1000,
    dateKey,
    fallbackStartMs: recoveredStart,
  });
  assert.equal(exit.employeePatch.hoursTodayMinutes, 20);
});

test('Active break preserves preBreakStatus and resumes cleanly', () => {
  const extEmp = makeEmployee({ attendanceStatus: 'Exterior', breaksTakenToday: 0 });
  const start = buildBreakStartPayload({
    employee: extEmp,
    durationMin: 10,
    nowMs: 1_700_000_000_000,
    timeLabel: '10:02 a. m.',
    resumeLabel: '10:12 a. m.',
    eventId: 'ev-500-mno',
  });

  assert.equal(start.employeePatch.attendanceStatus, 'Pausa activa');
  assert.equal(start.employeePatch.preBreakStatus, 'Exterior');
  assert.equal(start.employeePatch.breaksTakenToday, 1);

  const end = buildBreakEndPayload({
    employee: makeEmployee({
      attendanceStatus: 'Pausa activa',
      inBreak: true,
      breaksTakenToday: 1,
      preBreakStatus: 'Exterior',
    }),
    durationMin: 10,
    autoExpired: true,
    timeLabel: '10:12 a. m.',
    eventId: 'ev-600-pqr',
  });

  assert.equal(end.employeePatch.attendanceStatus, 'Exterior');
  assert.equal(end.employeePatch.inBreak, false);
  assert.equal(end.employeePatch.clearBreakFields, true);
});

test('sortAttendanceEventsDesc orders newest events first and extractReadableErrorMessage parses Firestore JSON errors', () => {
  const sorted = sortAttendanceEventsDesc([
    {
      id: 'ev-1000-aa',
      employeeId: 'emp-1',
      employeeName: 'Test',
      type: 'ENTRADA_QR',
      title: 'A',
      subtitle: 'B',
      timeLabel: '07:00',
      dateLabel: 'Hoy',
      validated: true,
    },
    {
      id: 'ev-2000-bb',
      employeeId: 'emp-1',
      employeeName: 'Test',
      type: 'SALIDA_QR',
      title: 'C',
      subtitle: 'D',
      timeLabel: '18:00',
      dateLabel: 'Hoy',
      validated: true,
    },
  ]);

  assert.equal(sorted[0].id, 'ev-2000-bb');
  assert.match(
    extractReadableErrorMessage(
      new Error('{"error":"Missing or insufficient permissions."}'),
      'Fallback'
    ),
    /Permiso denegado en Firestore/
  );
});
