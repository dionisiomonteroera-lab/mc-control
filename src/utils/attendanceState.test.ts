import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildBreakEndPayload,
  buildBreakStartPayload,
  buildExternalPunchPayload,
  buildQrPunchPayload,
  extractReadableErrorMessage,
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

test('QR clock-in opens shift to En turno and QR clock-out closes shift to Fuera de turno', () => {
  const closedEmp = makeEmployee({ attendanceStatus: 'Fuera de turno', lastEventTime: '—' });
  const entry = buildQrPunchPayload({
    employee: closedEmp,
    action: 'ENTRADA',
    timeLabel: '07:05 a. m.',
    eventId: 'ev-100-abc',
  });

  assert.equal(entry.event.type, 'ENTRADA_QR');
  assert.equal(entry.employeePatch.attendanceStatus, 'En turno');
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

  const openEmp = makeEmployee({ attendanceStatus: 'En turno', lastEventTime: '07:05 a. m.' });
  const exit = buildQrPunchPayload({
    employee: openEmp,
    action: 'SALIDA',
    timeLabel: '06:00 p. m.',
    eventId: 'ev-200-def',
  });

  assert.equal(exit.event.type, 'SALIDA_QR');
  assert.equal(exit.employeePatch.attendanceStatus, 'Fuera de turno');
  assert.equal(isEmployeeShiftOpen(exit.employeePatch.attendanceStatus), false);
  assert.equal(
    getShiftSessionSummary({
      attendanceStatus: exit.employeePatch.attendanceStatus,
      lastEventTime: exit.employeePatch.lastEventTime,
    }),
    'Cerrada • 06:00 p. m.'
  );
});

test('External PIN clock-in opens shift to Exterior and clock-out closes shift', () => {
  const closedEmp = makeEmployee({ attendanceStatus: 'Ausente' });
  const entry = buildExternalPunchPayload({
    employee: closedEmp,
    action: 'ENTRADA',
    project: 'Cocina Integral Laureles',
    location: 'Cra 76 #34-18',
    observation: 'Inicio instalación gabinetes',
    timeLabel: '08:15 a. m.',
    eventId: 'ev-300-ghi',
    obsId: 'obs-300-ghi',
  });

  assert.equal(entry.event.type, 'ENTRADA_EXTERIOR');
  assert.equal(entry.employeePatch.attendanceStatus, 'Exterior');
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
    employee: makeEmployee({ attendanceStatus: 'Exterior' }),
    action: 'SALIDA',
    project: 'Cocina Integral Laureles',
    location: 'Cra 76 #34-18',
    observation: 'Cierre de obra del día',
    timeLabel: '05:45 p. m.',
    eventId: 'ev-400-jkl',
    obsId: 'obs-400-jkl',
  });

  assert.equal(exit.event.type, 'SALIDA_EXTERIOR');
  assert.equal(exit.employeePatch.attendanceStatus, 'Fuera de turno');
  assert.equal(isEmployeeShiftOpen(exit.employeePatch.attendanceStatus), false);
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
