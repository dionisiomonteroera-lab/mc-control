export type UserRole = 'empleado' | 'admin';

export type EmployeeStatus = 'Activo' | 'Vacaciones' | 'Incapacidad' | 'Suspendido';

export type AttendanceStatus = 'En turno' | 'Exterior' | 'Pausa activa' | 'Ausente' | 'Fuera de turno';

export type PunchMethod = 'QR Taller Principal' | 'PIN Exterior';

export type InviteStatus = 'Pendiente' | 'Enviada' | 'Aceptada' | 'Revocada';

export interface EmployeeInvitation {
  id: string;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  email: string;
  invitedByEmail: string;
  status: InviteStatus;
  deliveryMethod: 'email_api' | 'firebase_link' | 'manual_link';
  sentAtLabel: string;
  acceptedUid?: string;
  acceptedAtLabel?: string;
}

export interface InvitationDispatchResult {
  invitation: EmployeeInvitation;
  inviteUrl: string;
  mailtoUrl: string;
  autoSent: boolean;
  deliveryMethod: 'email_api' | 'firebase_link' | 'manual_link';
  deliveryNote: string;
}

export interface SalaryHistoryEntry {
  id: string;
  amountCop: number;
  effectiveRange: string;
  status: 'Vigente' | 'Histórico';
}

export interface ContractRecord {
  id: string;
  type: string;
  startDate: string;
  endDate?: string;
  status: 'Vigente' | 'Finalizado';
  notes: string;
}

export interface DocumentRecord {
  id: string;
  name: string;
  category: string;
  uploadedAt: string;
  verified: boolean;
}

export interface Employee {
  id: string;
  code: string;
  initials: string;
  username: string;
  pin: string;
  fullName: string;
  shortName: string;
  documentId: string;
  birthDate: string;
  phone: string;
  email: string;
  emailLower?: string;
  address: string;
  emergencyContact: string;
  roleTitle: string;
  department: string;
  hireDate: string;
  remunerationType: 'Semanal' | 'Mensual' | 'Por horas' | 'Mixto';
  contractType: string;
  salaryCop: number;
  assignedSchedule: string;
  status: EmployeeStatus;
  attendanceStatus: AttendanceStatus;
  sessionLabel: string;
  methodLabel: string;
  projectLabel: string;
  lastEventTime: string;
  hoursTodayMinutes: number;
  shiftStartedAtMs?: number;
  shiftDateKey?: string;
  breaksTakenToday: number;
  inBreak: boolean;
  breakStartedAtMs?: number;
  breakEndsAtMs?: number;
  preBreakStatus?: 'En turno' | 'Exterior';
  vacationDays?: number;
  vacationStartDate?: string;
  vacationEndDate?: string;
  inviteStatus?: InviteStatus;
  invitedAt?: string;
  authUid?: string;
  contracts: ContractRecord[];
  salaryHistory: SalaryHistoryEntry[];
  documents: DocumentRecord[];
}

export interface AttendanceEvent {
  id: string;
  employeeId: string;
  employeeEmailLower?: string;
  employeeName: string;
  type: 'ENTRADA_QR' | 'SALIDA_QR' | 'ENTRADA_EXTERIOR' | 'SALIDA_EXTERIOR' | 'PAUSA_INICIO' | 'PAUSA_FIN';
  title: string;
  subtitle: string;
  timeLabel: string;
  dateLabel: string;
  location?: string;
  project?: string;
  observation?: string;
  validated: boolean;
}

export interface DailyObservation {
  id: string;
  employeeId: string;
  employeeEmailLower?: string;
  employeeName: string;
  timeLabel: string;
  dateLabel: string;
  text: string;
  project?: string;
  isIssue?: boolean;
}

export interface CarpentryProject {
  id: string;
  name: string;
  type: 'Taller' | 'Exterior';
  location: string;
  assignedCount: number;
  status: 'En progreso' | 'Finalizado' | 'Planeado';
  supervisor: string;
}

export interface IndividualException {
  id: string;
  employeeName: string;
  detail: string;
  badge: string;
}

export type OvertimePricingMode = 'percentage' | 'fixed_cop';

export interface OvertimeRateRule {
  mode: OvertimePricingMode;
  value: number;
}

export interface OvertimeRatesConfig {
  overtimeDay: OvertimeRateRule;
  overtimeNight: OvertimeRateRule;
  nightSurcharge: OvertimeRateRule;
  sundayHoliday: OvertimeRateRule;
}

export interface ScheduleConfig {
  morningEnabled?: boolean;
  morningStart: string;
  morningEnd: string;
  afternoonEnabled?: boolean;
  afternoonStart: string;
  afternoonEnd: string;
  breakMorningTime: string;
  breakAfternoonTime: string;
  breakMorningStart?: string;
  breakAfternoonStart?: string;
  breakWindowMin?: number;
  breakDurationMin: number;
  fullDayHours?: number;
  weeklyHoursDivisor?: number;
  monthlyHoursDivisor: number;
  overtimeDayPct: number;
  overtimeNightPct: number;
  nightSurchargePct: number;
  overtimeRates: OvertimeRatesConfig;
  saturdayEnabled: boolean;
  saturdayScheduleLabel: string;
  sundayEnabled: boolean;
  sundaySurchargePct: number;
  exceptions: IndividualException[];
}

export type OvertimeCategory =
  | 'Extra diurna'
  | 'Extra nocturna'
  | 'Recargo nocturno'
  | 'Fin de semana'
  | 'Extra diurna (+25%)'
  | 'Extra nocturna (+75%)';

export interface OvertimeRequest {
  id: string;
  employeeId: string;
  employeeEmailLower?: string;
  employeeName: string;
  dateLabel: string;
  category: OvertimeCategory;
  hours: number;
  project: string;
  reason: string;
  status: 'Pendiente' | 'Aprobada' | 'Rechazada';
}

export interface PayrollRow {
  employeeId: string;
  employeeEmailLower?: string;
  employeeName: string;
  code: string;
  remuneration: 'Semanal' | 'Mensual' | 'Por horas' | 'Mixto';
  ordinaryCop: number;
  overtimeCop: number;
  weekendCop: number;
  deductionsCop: number;
  netCop: number;
}

export interface AuditEntry {
  id: string;
  timestamp: string;
  actor: string;
  action: string;
  module: string;
  detail: string;
}

export type AdminSection =
  | 'dashboard'
  | 'empleados'
  | 'asistencia'
  | 'horarios'
  | 'proyectos'
  | 'pausas'
  | 'horas-extras'
  | 'informes'
  | 'nomina'
  | 'auditoria'
  | 'configuracion';

export type EmployeeBottomTab = 'marcacion' | 'historial' | 'horario' | 'informes' | 'comprobantes';

export type AdminPrivilegeRole = 'soporte_tecnico' | 'admin';

export interface AdminRecordItem {
  uid: string;
  email: string;
  displayName: string;
  adminRole?: AdminPrivilegeRole;
  adminInviteId?: string;
}

export interface AdminInvitation {
  id: string;
  email: string;
  displayName: string;
  adminRole: AdminPrivilegeRole;
  status: 'Pendiente' | 'Activo' | 'Revocado';
  invitedByEmail: string;
  createdAtLabel: string;
  acceptedUid?: string;
  acceptedAtLabel?: string;
}

export interface SessionUser {
  role: UserRole;
  adminRole?: AdminPrivilegeRole;
  displayName: string;
  email: string;
  uid: string;
  employeeId?: string;
  isAdminPreview?: boolean;
}
