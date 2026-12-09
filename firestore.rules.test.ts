/**
 * Firestore Security Rules — Dirty Dozen Payload Test Suite
 * Verifies the 12 adversarial attack vectors documented in security_spec.md.
 */

export const DIRTY_DOZEN_PAYLOADS = [
  {
    name: '1. Auto-escalamiento a Admin en /users/{uid}',
    path: '/users/empUid1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: {
      uid: 'empUid1',
      email: 'carlos.mejia@maderacolors.co',
      displayName: 'Carlos',
      role: 'admin',
      createdAt: 'SERVER_TIME',
      updatedAt: 'SERVER_TIME',
    },
  },
  {
    name: '2. Ingreso de empleado sin invitacion',
    path: '/users/strangerUid',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: {
      uid: 'strangerUid',
      email: 'intruso@gmail.com',
      displayName: 'Intruso',
      role: 'empleado',
      employeeId: 'emp-1',
      invitationId: 'fake-invite',
      createdAt: 'SERVER_TIME',
      updatedAt: 'SERVER_TIME',
    },
  },
  {
    name: '3. Uso de invitacion de otro correo',
    path: '/invitations/inv-carlos',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payload: {
      status: 'Aceptada',
      acceptedUid: 'otherUserUid',
      acceptedAtLabel: 'Hoy',
      updatedAt: 'SERVER_TIME',
    },
  },
  {
    name: '4. Aceptacion de invitacion revocada',
    path: '/invitations/inv-revoked',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payload: {
      status: 'Aceptada',
      acceptedUid: 'empUid1',
      acceptedAtLabel: 'Hoy',
      updatedAt: 'SERVER_TIME',
    },
  },
  {
    name: '5. Lectura de PII ajena en /employees',
    path: '/employees/emp-2',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
    payload: null,
  },
  {
    name: '6. Modificacion salarial por empleado',
    path: '/employees/emp-1',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payload: {
      salaryCop: 9900000,
      updatedAt: 'SERVER_TIME',
    },
  },
  {
    name: '7. Shadow Update con campo fantasma',
    path: '/employees/emp-1',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payload: {
      attendanceStatus: 'En turno',
      isVerifiedAdmin: true,
      updatedAt: 'SERVER_TIME',
    },
  },
  {
    name: '8. Usuario con email_verified=false',
    path: '/projects/proj-1',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
    payload: null,
  },
  {
    name: '9. ID poisoning (>128 chars o caracteres invalidos)',
    path: '/employees/../../admins/evil',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { id: 'evil' },
  },
  {
    name: '10. Inyeccion de timestamp falso',
    path: '/events/ev-fake-time',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: {
      id: 'ev-fake-time',
      employeeId: 'emp-1',
      createdAt: '2020-01-01T00:00:00Z',
    },
  },
  {
    name: '11. Mutacion o borrado de auditoria',
    path: '/audit/aud-1',
    operation: 'delete',
    expected: 'PERMISSION_DENIED',
    payload: null,
  },
  {
    name: '12. Auto-aprobacion de horas extras por empleado',
    path: '/overtimeRequests/ot-self',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: {
      id: 'ot-self',
      employeeId: 'emp-1',
      status: 'Aprobada',
      hours: 8,
    },
  },
];
