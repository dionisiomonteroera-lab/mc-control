import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  isSignInWithEmailLink,
  onAuthStateChanged,
  sendSignInLinkToEmail,
  signInWithEmailLink,
  signInWithPopup,
  signOut,
  User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  INITIAL_AUDIT,
  INITIAL_EMPLOYEES,
  INITIAL_EVENTS,
  INITIAL_OBSERVATIONS,
  INITIAL_OVERTIME,
  INITIAL_PAYROLL,
  INITIAL_PROJECTS,
  INITIAL_SCHEDULE,
} from '../data/seedData';
import {
  auth,
  BOOTSTRAP_ADMIN_EMAIL,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../firebase';
import {
  AdminInvitation,
  AdminPrivilegeRole,
  AdminRecordItem,
  AttendanceEvent,
  AuditEntry,
  CarpentryProject,
  ContractRecord,
  DailyObservation,
  DocumentRecord,
  Employee,
  EmployeeInvitation,
  EmployeeStatus,
  IndividualException,
  InvitationDispatchResult,
  OvertimeCategory,
  OvertimeRateRule,
  OvertimeRatesConfig,
  OvertimeRequest,
  PayrollRow,
  SalaryHistoryEntry,
  ScheduleConfig,
  SessionUser,
  UserRole,
} from '../types';
import {
  buildAdminInviteUrl,
  validateNewAdminInput,
} from '../utils/adminManagement';
import {
  buildBreakEndPayload,
  buildBreakStartPayload,
  buildExternalPunchPayload,
  buildQrPunchPayload,
  EmployeeAttendancePatchFields,
  findOpenShiftStartMs,
  getColombiaDateKey,
} from '../utils/attendanceState';
import {
  chunkItems,
  collectEmployeeRelatedDeletions,
} from '../utils/employeeActions';

export type PeriodStatus = 'En revisión' | 'Aprobado' | 'Cerrado';

export interface EmployeeUpsertInput {
  code?: string;
  username?: string;
  pin: string;
  fullName: string;
  documentId: string;
  birthDate?: string;
  phone: string;
  email: string;
  address?: string;
  emergencyContact?: string;
  roleTitle: string;
  department: string;
  hireDate?: string;
  remunerationType: 'Semanal' | 'Mensual' | 'Por horas' | 'Mixto';
  contractType?: string;
  salaryCop: number;
  assignedSchedule?: string;
  status?: EmployeeStatus;
  vacationDays?: number;
  vacationStartDate?: string;
  vacationEndDate?: string;
  contracts?: ContractRecord[];
  salaryHistory?: SalaryHistoryEntry[];
  documents?: DocumentRecord[];
}

interface PersistedState {
  session: SessionUser | null;
  employees: Employee[];
  invitations: EmployeeInvitation[];
  admins: AdminRecordItem[];
  adminInvites: AdminInvitation[];
  events: AttendanceEvent[];
  observations: DailyObservation[];
  projects: CarpentryProject[];
  schedule: ScheduleConfig;
  overtimeRequests: OvertimeRequest[];
  payrollRows: PayrollRow[];
  periodStatus: PeriodStatus;
  auditLog: AuditEntry[];
  workshopQrToken: string;
}

const PENDING_EMAIL_KEY = 'maderacolors_email_for_signin';
const PENDING_ROLE_KEY = 'maderacolors_intended_role';
const PENDING_INVITE_KEY = 'maderacolors_pending_invite_id';
const PENDING_ADMIN_INVITE_KEY = 'maderacolors_pending_admin_invite_id';

function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefined(item)) as unknown as T;
  }
  if (value && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      if (v !== undefined) {
        out[k] = stripUndefined(v);
      }
    }
    return out as T;
  }
  return value;
}

function makeId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

function parseTime24ToMinutes(hhmm: string | undefined, fallbackMin: number): number {
  if (!hhmm || !hhmm.includes(':')) return fallbackMin;
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) return fallbackMin;
  return Math.max(0, Math.min(23 * 60 + 59, h * 60 + m));
}

export function format24hTo12h(hhmm: string): string {
  const totalMin = parseTime24ToMinutes(hhmm, 10 * 60);
  const h = Math.floor(totalMin / 60) % 24;
  const m = totalMin % 60;
  const suffix = h >= 12 ? 'p. m.' : 'a. m.';
  const h12 = (h % 12 || 12).toString().padStart(2, '0');
  return `${h12}:${m.toString().padStart(2, '0')} ${suffix}`;
}

export function addMinutesTo24hAs12h(hhmm: string, addMinutes: number): string {
  const totalMin = (parseTime24ToMinutes(hhmm, 10 * 60) + Math.max(1, addMinutes)) % (24 * 60);
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  const suffix = h >= 12 ? 'p. m.' : 'a. m.';
  const h12 = (h % 12 || 12).toString().padStart(2, '0');
  return `${h12}:${m.toString().padStart(2, '0')} ${suffix}`;
}

export function formatCountdownSeconds(totalSec: number): string {
  const clamped = Math.max(0, Math.floor(totalSec));
  const mins = Math.floor(clamped / 60)
    .toString()
    .padStart(2, '0');
  const secs = (clamped % 60).toString().padStart(2, '0');
  return `${mins}:${secs}`;
}

export function getBogotaClockParts(now: Date = new Date()): {
  hour: number;
  minute: number;
  second: number;
  secondsIntoDay: number;
} {
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'America/Bogota',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).formatToParts(now);
    const hour = Number(parts.find((p) => p.type === 'hour')?.value ?? now.getHours()) % 24;
    const minute = Number(parts.find((p) => p.type === 'minute')?.value ?? now.getMinutes());
    const second = Number(parts.find((p) => p.type === 'second')?.value ?? now.getSeconds());
    return {
      hour,
      minute,
      second,
      secondsIntoDay: hour * 3600 + minute * 60 + second,
    };
  } catch {
    const hour = now.getHours();
    const minute = now.getMinutes();
    const second = now.getSeconds();
    return {
      hour,
      minute,
      second,
      secondsIntoDay: hour * 3600 + minute * 60 + second,
    };
  }
}

export interface BreakWindowState {
  isWindowOpen: boolean;
  activeSlot: 'morning' | 'afternoon' | null;
  windowEndsInSec: number;
  windowMin: number;
  durationMin: number;
  morningStart24: string;
  afternoonStart24: string;
  morningRangeLabel: string;
  afternoonRangeLabel: string;
  activeWindowRangeLabel: string;
  nextWindowLabel: string;
  canStartBreak: boolean;
  blockedReason: string | null;
  breakRemainingSec: number;
}

export function getBreakWindowState(
  now: Date,
  schedule: ScheduleConfig,
  employee: Employee
): BreakWindowState {
  const windowMin = Math.max(1, Number(schedule.breakWindowMin) || 10);
  const durationMin = Math.max(1, Number(schedule.breakDurationMin) || 10);
  const morningStart24 = schedule.breakMorningStart || '10:00';
  const afternoonStart24 = schedule.breakAfternoonStart || '15:30';

  const morningStartMin = parseTime24ToMinutes(morningStart24, 10 * 60);
  const afternoonStartMin = parseTime24ToMinutes(afternoonStart24, 15 * 60 + 30);

  const morningStartSec = morningStartMin * 60;
  const morningEndSec = morningStartSec + windowMin * 60;
  const afternoonStartSec = afternoonStartMin * 60;
  const afternoonEndSec = afternoonStartSec + windowMin * 60;

  const morningRangeLabel = `${format24hTo12h(morningStart24)} – ${addMinutesTo24hAs12h(
    morningStart24,
    windowMin
  )}`;
  const afternoonRangeLabel = `${format24hTo12h(afternoonStart24)} – ${addMinutesTo24hAs12h(
    afternoonStart24,
    windowMin
  )}`;

  const { secondsIntoDay } = getBogotaClockParts(now);

  let activeSlot: 'morning' | 'afternoon' | null = null;
  let windowEndsInSec = 0;

  if (secondsIntoDay >= morningStartSec && secondsIntoDay < morningEndSec) {
    activeSlot = 'morning';
    windowEndsInSec = morningEndSec - secondsIntoDay;
  } else if (secondsIntoDay >= afternoonStartSec && secondsIntoDay < afternoonEndSec) {
    activeSlot = 'afternoon';
    windowEndsInSec = afternoonEndSec - secondsIntoDay;
  }

  const isWindowOpen = activeSlot !== null;
  const activeWindowRangeLabel =
    activeSlot === 'morning'
      ? morningRangeLabel
      : activeSlot === 'afternoon'
      ? afternoonRangeLabel
      : '';

  let nextWindowLabel = `Mañana ${morningRangeLabel}`;
  if (secondsIntoDay < morningStartSec) {
    nextWindowLabel = `Hoy ${morningRangeLabel}`;
  } else if (secondsIntoDay < afternoonStartSec) {
    nextWindowLabel = `Hoy ${afternoonRangeLabel}`;
  }

  const isShiftOpen =
    employee.attendanceStatus === 'En turno' ||
    employee.attendanceStatus === 'Exterior' ||
    employee.attendanceStatus === 'Pausa activa';

  const breakRemainingSec =
    employee.inBreak && typeof employee.breakEndsAtMs === 'number'
      ? Math.max(0, Math.ceil((employee.breakEndsAtMs - now.getTime()) / 1000))
      : 0;

  let blockedReason: string | null = null;
  if (!isShiftOpen) {
    blockedReason = 'Debes iniciar tu jornada antes de tomar una pausa activa.';
  } else if (employee.inBreak) {
    blockedReason = null;
  } else if (employee.breaksTakenToday >= 2) {
    blockedReason = 'Ya completaste las 2 pausas activas permitidas hoy.';
  } else if (!isWindowOpen) {
    blockedReason = `Disponible solo dentro de las ventanas de ${windowMin} min (${morningRangeLabel} y ${afternoonRangeLabel}). Próxima: ${nextWindowLabel}.`;
  }

  const canStartBreak = isShiftOpen && !employee.inBreak && isWindowOpen && employee.breaksTakenToday < 2;

  return {
    isWindowOpen,
    activeSlot,
    windowEndsInSec,
    windowMin,
    durationMin,
    morningStart24,
    afternoonStart24,
    morningRangeLabel,
    afternoonRangeLabel,
    activeWindowRangeLabel,
    nextWindowLabel,
    canStartBreak,
    blockedReason,
    breakRemainingSec,
  };
}

function mergeScheduleWithDefaults(raw?: Partial<ScheduleConfig>): ScheduleConfig {
  const base = INITIAL_SCHEDULE;
  const r = raw || {};
  const rawRates = (r.overtimeRates || {}) as Partial<OvertimeRatesConfig>;
  const breakMorningStart = r.breakMorningStart || base.breakMorningStart || '10:00';
  const breakAfternoonStart = r.breakAfternoonStart || base.breakAfternoonStart || '15:30';
  const hasExplicitWindow = typeof r.breakWindowMin === 'number' && r.breakWindowMin > 0;
  const breakWindowMin = hasExplicitWindow ? r.breakWindowMin! : base.breakWindowMin || 10;
  // Normalize legacy initial 15-min default when breakWindowMin was not yet stored
  const breakDurationMin =
    !hasExplicitWindow && r.breakDurationMin === 15
      ? 10
      : typeof r.breakDurationMin === 'number' && r.breakDurationMin > 0
      ? r.breakDurationMin
      : base.breakDurationMin;

  return {
    ...base,
    ...r,
    breakMorningStart,
    breakAfternoonStart,
    breakMorningTime: r.breakMorningStart ? format24hTo12h(r.breakMorningStart) : r.breakMorningTime || base.breakMorningTime,
    breakAfternoonTime: r.breakAfternoonStart
      ? format24hTo12h(r.breakAfternoonStart)
      : r.breakAfternoonTime || base.breakAfternoonTime,
    breakWindowMin,
    breakDurationMin,
    fullDayHours:
      typeof r.fullDayHours === 'number' && r.fullDayHours > 0
        ? r.fullDayHours
        : base.fullDayHours || 10,
    weeklyHoursDivisor:
      typeof r.weeklyHoursDivisor === 'number' && r.weeklyHoursDivisor > 0
        ? r.weeklyHoursDivisor
        : base.weeklyHoursDivisor || 50,
    monthlyHoursDivisor:
      typeof r.monthlyHoursDivisor === 'number' && r.monthlyHoursDivisor > 0
        ? r.monthlyHoursDivisor
        : base.monthlyHoursDivisor,
    overtimeRates: {
      overtimeDay: rawRates.overtimeDay || {
        mode: 'percentage',
        value: typeof r.overtimeDayPct === 'number' ? r.overtimeDayPct : base.overtimeRates.overtimeDay.value,
      },
      overtimeNight: rawRates.overtimeNight || {
        mode: 'percentage',
        value:
          typeof r.overtimeNightPct === 'number' ? r.overtimeNightPct : base.overtimeRates.overtimeNight.value,
      },
      nightSurcharge: rawRates.nightSurcharge || {
        mode: 'percentage',
        value:
          typeof r.nightSurchargePct === 'number' ? r.nightSurchargePct : base.overtimeRates.nightSurcharge.value,
      },
      sundayHoliday: rawRates.sundayHoliday || {
        mode: 'percentage',
        value:
          typeof r.sundaySurchargePct === 'number' ? r.sundaySurchargePct : base.overtimeRates.sundayHoliday.value,
      },
    },
  };
}

export function formatColombiaTime(date: Date): string {
  const hours = date.getHours();
  const minutes = date.getMinutes().toString().padStart(2, '0');
  const suffix = hours >= 12 ? 'p. m.' : 'a. m.';
  const h12 = (hours % 12 || 12).toString().padStart(2, '0');
  return `${h12}:${minutes} ${suffix}`;
}

export function formatColombiaDateTimeLabel(date: Date): string {
  const months = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  const day = date.getDate().toString().padStart(2, '0');
  const month = months[date.getMonth()] || 'dic';
  const year = date.getFullYear();
  return `${day} ${month} ${year} • ${formatColombiaTime(date)}`;
}

export function formatMinutesAsHours(totalMinutes: number): string {
  const h = Math.floor(totalMinutes / 60)
    .toString()
    .padStart(2, '0');
  const m = (totalMinutes % 60).toString().padStart(2, '0');
  return `${h}h ${m}m`;
}

export function formatCop(amount: number): string {
  return '$' + Math.round(amount).toLocaleString('es-CO');
}

export function getOvertimeRateKey(category: OvertimeCategory): keyof OvertimeRatesConfig {
  if (category === 'Extra nocturna' || category === 'Extra nocturna (+75%)') {
    return 'overtimeNight';
  }
  if (category === 'Recargo nocturno') {
    return 'nightSurcharge';
  }
  if (category === 'Fin de semana') {
    return 'sundayHoliday';
  }
  return 'overtimeDay';
}

export function getOvertimeRuleForCategory(
  category: OvertimeCategory,
  schedule: ScheduleConfig
): OvertimeRateRule {
  const key = getOvertimeRateKey(category);
  const rates = schedule.overtimeRates || INITIAL_SCHEDULE.overtimeRates;
  return rates[key] || INITIAL_SCHEDULE.overtimeRates[key];
}

export function getDailyFullShiftHours(schedule?: ScheduleConfig): number {
  return schedule?.fullDayHours && schedule.fullDayHours > 0 ? schedule.fullDayHours : 10;
}

export function getWeeklyHoursDivisor(schedule?: ScheduleConfig): number {
  if (schedule?.weeklyHoursDivisor && schedule.weeklyHoursDivisor > 0) {
    return schedule.weeklyHoursDivisor;
  }
  return getDailyFullShiftHours(schedule) * 5;
}

export function calculateBaseHourlyRateCop(
  weeklySalaryCop: number,
  schedule?: ScheduleConfig
): number {
  const divisor = getWeeklyHoursDivisor(schedule);
  return Math.max(0, weeklySalaryCop) / divisor;
}

export function calculateDailyFullShiftRateCop(
  weeklySalaryCop: number,
  schedule?: ScheduleConfig
): number {
  return Math.round(
    calculateBaseHourlyRateCop(weeklySalaryCop, schedule) * getDailyFullShiftHours(schedule)
  );
}

export function calculateOvertimeHourPriceCop(
  weeklySalaryCop: number,
  category: OvertimeCategory,
  schedule: ScheduleConfig
): number {
  const key = getOvertimeRateKey(category);
  const rule = getOvertimeRuleForCategory(category, schedule);
  if (rule.mode === 'fixed_cop') {
    return Math.max(0, Math.round(rule.value));
  }
  const baseHourly = calculateBaseHourlyRateCop(weeklySalaryCop, schedule);
  if (key === 'nightSurcharge') {
    return Math.round(baseHourly * (rule.value / 100));
  }
  return Math.round(baseHourly * (1 + rule.value / 100));
}

export function calculateOvertimeTotalCop(
  weeklySalaryCop: number,
  category: OvertimeCategory,
  hours: number,
  schedule: ScheduleConfig
): number {
  return Math.round(
    calculateOvertimeHourPriceCop(weeklySalaryCop, category, schedule) * Math.max(0, hours)
  );
}

export function formatOvertimeRuleLabel(rule: OvertimeRateRule): string {
  return rule.mode === 'fixed_cop' ? `${formatCop(rule.value)}/h` : `+${rule.value}%`;
}

function createEmptyState(): PersistedState {
  return {
    session: null,
    employees: [],
    invitations: [],
    admins: [],
    adminInvites: [],
    events: [],
    observations: [],
    projects: [],
    schedule: INITIAL_SCHEDULE,
    overtimeRequests: [],
    payrollRows: [],
    periodStatus: 'En revisión',
    auditLog: [],
    workshopQrToken: 'TOKEN-MC-2026-8941',
  };
}

interface AppContextValue extends PersistedState {
  authReady: boolean;
  resolvingSession: boolean;
  authError: string | null;
  clearAuthError: () => void;
  signInWithGoogle: (intendedRole?: UserRole) => Promise<{ ok: boolean; error?: string }>;
  sendMagicEmailLink: (
    email: string,
    intendedRole: UserRole
  ) => Promise<{ ok: boolean; error?: string; info?: string }>;
  logout: () => Promise<void>;
  switchToRoleView: (role: UserRole, employeeId?: string) => void;
  addEmployee: (
    input: EmployeeUpsertInput,
    options?: { sendInvite?: boolean }
  ) => Promise<{ employee: Employee; inviteResult?: InvitationDispatchResult }>;
  updateEmployee: (id: string, patch: Partial<Employee>) => Promise<void>;
  deleteEmployee: (id: string) => Promise<void>;
  toggleSuspendEmployee: (id: string) => Promise<void>;
  setEmployeeVacation: (
    id: string,
    input: { enabled: boolean; days?: number; startDate?: string; endDate?: string }
  ) => Promise<void>;
  sendEmployeeInvitation: (
    employeeId: string,
    overrideEmail?: string,
    employeeSnapshot?: Employee
  ) => Promise<InvitationDispatchResult>;
  revokeEmployeeInvitation: (invitationId: string) => Promise<void>;
  addAdminInvitation: (input: { displayName: string; email: string }) => Promise<{
    ok: boolean;
    error?: string;
    inviteUrl?: string;
  }>;
  revokeAdminInvitation: (inviteId: string) => Promise<void>;
  reactivateAdminInvitation: (inviteId: string) => Promise<void>;
  updateSchedule: (next: ScheduleConfig) => Promise<void>;
  addException: (exc: Omit<IndividualException, 'id'>) => Promise<void>;
  addProject: (proj: Omit<CarpentryProject, 'id'>) => Promise<void>;
  advancePeriodStatus: () => Promise<void>;
  addOvertimeRequest: (input: {
    employeeId: string;
    dateLabel: string;
    category: OvertimeCategory;
    hours: number;
    project: string;
    reason: string;
    status?: 'Pendiente' | 'Aprobada';
  }) => Promise<void>;
  updateOvertimeStatus: (id: string, status: 'Aprobada' | 'Rechazada') => Promise<void>;
  regenerateQrToken: () => Promise<void>;
  employeePunchQr: (
    employeeId: string,
    action: 'ENTRADA' | 'SALIDA',
    scannedToken?: string
  ) => Promise<{ ok: boolean; error?: string }>;
  employeePunchExternal: (
    employeeId: string,
    action: 'ENTRADA' | 'SALIDA',
    payload: { project: string; location: string; pin: string; observation: string }
  ) => Promise<{ ok: boolean; error?: string }>;
  employeeToggleBreak: (
    employeeId: string,
    options?: { autoExpired?: boolean }
  ) => Promise<{ ok: boolean; error?: string }>;
  employeeSaveObservation: (employeeId: string, text: string, project?: string) => Promise<void>;
  seedDemoData: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<PersistedState>(createEmptyState);
  const [authReady, setAuthReady] = useState(false);
  const [resolvingSession, setResolvingSession] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const intendedRoleRef = useRef<UserRole | null>(null);
  const listenersRef = useRef<(() => void)[]>([]);
  const autoClosingBreakKeysRef = useRef<Set<string>>(new Set());

  const clearListeners = useCallback(() => {
    listenersRef.current.forEach((unsub) => {
      try {
        unsub();
      } catch {
        // ignore unsubscribe errors
      }
    });
    listenersRef.current = [];
  }, []);

  const writeAudit = useCallback(
    async (actor: string, action: string, module: string, detail: string) => {
      const id = makeId('aud');
      const entry: AuditEntry = {
        id,
        timestamp: formatColombiaDateTimeLabel(new Date()),
        actor: actor.slice(0, 140),
        action: action.slice(0, 160),
        module: module.slice(0, 80),
        detail: detail.slice(0, 400),
      };
      try {
        await setDoc(doc(db, 'audit', id), {
          ...entry,
          createdAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, `audit/${id}`);
      }
    },
    []
  );

  // Capture URL invite params & handle Firebase Email Link callback if present
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const continueUrlRaw = params.get('continueUrl');
    let continueParams: URLSearchParams | null = null;
    if (continueUrlRaw) {
      try {
        continueParams = new URL(continueUrlRaw).searchParams;
      } catch {
        continueParams = null;
      }
    }

    const inviteParam = params.get('invite') || continueParams?.get('invite') || null;
    if (inviteParam) {
      try {
        localStorage.setItem(PENDING_INVITE_KEY, inviteParam);
      } catch {
        // ignore
      }
    }

    const adminInviteParam =
      params.get('adminInvite') || continueParams?.get('adminInvite') || null;
    if (adminInviteParam) {
      try {
        localStorage.setItem(PENDING_ADMIN_INVITE_KEY, adminInviteParam);
      } catch {
        // ignore
      }
    }

    if (isSignInWithEmailLink(auth, window.location.href)) {
      let email = params.get('email') || continueParams?.get('email') || '';
      if (!email) {
        try {
          email = localStorage.getItem(PENDING_EMAIL_KEY) || '';
        } catch {
          email = '';
        }
      }
      if (!email) {
        setAuthError('Ingresa tu correo invitado en el formulario para completar el enlace de acceso.');
      } else {
        void signInWithEmailLink(auth, email.trim().toLowerCase(), window.location.href)
          .then(() => {
            try {
              localStorage.removeItem(PENDING_EMAIL_KEY);
              window.history.replaceState({}, document.title, window.location.pathname);
            } catch {
              // ignore
            }
          })
          .catch((err: unknown) => {
            const msg = err instanceof Error ? err.message : 'Enlace inválido o expirado.';
            setAuthError(`No fue posible completar el ingreso con enlace: ${msg}`);
          });
      }
    }
  }, []);

  // Auth Readiness Gate + Scoped Firestore Subscriptions
  useEffect(() => {
    const unsubscribeAuth = onAuthStateChanged(auth, async (user: User | null) => {
      clearListeners();

      if (!user) {
        setState(createEmptyState());
        setAuthReady(true);
        setResolvingSession(false);
        return;
      }

      setResolvingSession(true);
      setAuthError(null);

      try {
        const emailLower = (user.email || '').trim().toLowerCase();
        if (!emailLower || !user.emailVerified) {
          await signOut(auth);
          setAuthError('Tu cuenta debe tener un correo electrónico verificado para ingresar.');
          setAuthReady(true);
          setResolvingSession(false);
          return;
        }

        // 1. Check Admin / Soporte Técnico eligibility
        const isBootstrappedAdmin = emailLower === BOOTSTRAP_ADMIN_EMAIL.toLowerCase();
        let isAdminUser = isBootstrappedAdmin;
        let existingAdminRecord: AdminRecordItem | null = null;

        try {
          const adminSnap = await getDoc(doc(db, 'admins', user.uid));
          if (adminSnap.exists()) {
            existingAdminRecord = adminSnap.data() as AdminRecordItem;
            isAdminUser = true;
          }
        } catch (error) {
          // If user isn't admin and tries reading /admins/{uid}, firestore.rules allows get on own uid!
          handleFirestoreError(error, OperationType.GET, `admins/${user.uid}`);
        }

        // Check intended role vs real permissions
        const savedIntendedRole =
          intendedRoleRef.current ||
          (() => {
            try {
              return (localStorage.getItem(PENDING_ROLE_KEY) as UserRole | null) || null;
            } catch {
              return null;
            }
          })();

        // If user is not yet in /admins/{uid} and isn't explicitly trying employee login,
        // check if they have an active admin invitation in /adminInvites
        if (!isAdminUser && savedIntendedRole !== 'empleado') {
          try {
            const adminInvSnap = await getDocs(
              query(
                collection(db, 'adminInvites'),
                where('email', '==', emailLower),
                limit(10)
              )
            );
            const allAdminInvites = adminInvSnap.docs.map((d) => d.data() as AdminInvitation);
            const pendingAdminInviteParam = (() => {
              try {
                return (
                  new URLSearchParams(window.location.search).get('adminInvite') ||
                  localStorage.getItem(PENDING_ADMIN_INVITE_KEY)
                );
              } catch {
                return null;
              }
            })();

            const activeAdminInvite =
              (pendingAdminInviteParam
                ? allAdminInvites.find(
                    (i) => i.id === pendingAdminInviteParam && i.status !== 'Revocado'
                  )
                : undefined) ||
              allAdminInvites.find((i) => i.status !== 'Revocado') ||
              null;

            if (activeAdminInvite) {
              const newAdminRecord: AdminRecordItem = {
                uid: user.uid,
                email: emailLower,
                displayName: (user.displayName || activeAdminInvite.displayName).slice(0, 120),
                adminRole: 'admin',
                adminInviteId: activeAdminInvite.id,
              };
              await setDoc(doc(db, 'admins', user.uid), {
                ...newAdminRecord,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
              await updateDoc(doc(db, 'adminInvites', activeAdminInvite.id), {
                status: 'Activo',
                acceptedUid: user.uid,
                acceptedAtLabel: formatColombiaDateTimeLabel(new Date()),
                updatedAt: serverTimestamp(),
              });
              existingAdminRecord = newAdminRecord;
              isAdminUser = true;
            }
          } catch (error) {
            handleFirestoreError(error, OperationType.LIST, 'adminInvites');
          }
        }

        if (isAdminUser && savedIntendedRole !== 'empleado') {
          const resolvedAdminRole: AdminPrivilegeRole = isBootstrappedAdmin
            ? 'soporte_tecnico'
            : existingAdminRecord?.adminRole || 'admin';

          // Ensure admin doc exists & Soporte Técnico role stays synced
          try {
            const adminRef = doc(db, 'admins', user.uid);
            if (!existingAdminRecord) {
              const adminSnap = await getDoc(adminRef);
              if (adminSnap.exists()) {
                existingAdminRecord = adminSnap.data() as AdminRecordItem;
              }
            }
            if (!existingAdminRecord) {
              await setDoc(adminRef, {
                uid: user.uid,
                email: emailLower,
                displayName: (
                  user.displayName || (isBootstrappedAdmin ? 'Soporte Técnico' : 'Administrador')
                ).slice(0, 120),
                adminRole: resolvedAdminRole,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
            } else if (isBootstrappedAdmin && existingAdminRecord.adminRole !== 'soporte_tecnico') {
              await updateDoc(adminRef, {
                adminRole: 'soporte_tecnico',
                updatedAt: serverTimestamp(),
              });
            }
          } catch (error) {
            handleFirestoreError(error, OperationType.WRITE, `admins/${user.uid}`);
          }

          // Upsert user doc
          try {
            const userRef = doc(db, 'users', user.uid);
            const userSnap = await getDoc(userRef);
            if (!userSnap.exists()) {
              await setDoc(userRef, {
                uid: user.uid,
                email: emailLower,
                displayName: (
                  user.displayName || (isBootstrappedAdmin ? 'Soporte Técnico' : 'Administrador')
                ).slice(0, 120),
                role: 'admin',
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
            }
          } catch (error) {
            handleFirestoreError(error, OperationType.WRITE, `users/${user.uid}`);
          }

          // Ensure company/config exists once
          try {
            const companyRef = doc(db, 'company', 'config');
            const companySnap = await getDoc(companyRef);
            if (!companySnap.exists()) {
              await setDoc(companyRef, {
                schedule: INITIAL_SCHEDULE,
                periodStatus: 'En revisión',
                workshopQrToken: 'TOKEN-MC-2026-8941',
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
            }
          } catch (error) {
            handleFirestoreError(error, OperationType.WRITE, 'company/config');
          }

          try {
            localStorage.removeItem(PENDING_ADMIN_INVITE_KEY);
            if (window.location.search.includes('adminInvite=')) {
              window.history.replaceState({}, document.title, window.location.pathname);
            }
          } catch {
            // ignore
          }

          setState((prev) => ({
            ...prev,
            session: {
              role: 'admin',
              adminRole: resolvedAdminRole,
              displayName:
                user.displayName || (isBootstrappedAdmin ? 'Soporte Técnico' : 'Administrador'),
              email: emailLower,
              uid: user.uid,
            },
          }));

          // Attach bounded Admin listeners
          const unsubs: (() => void)[] = [];

          unsubs.push(
            onSnapshot(
              query(collection(db, 'employees'), limit(100)),
              (snap) => {
                const items = snap.docs.map((d) => d.data() as Employee);
                setState((prev) => ({ ...prev, employees: items }));
              },
              (err) => handleFirestoreError(err, OperationType.LIST, 'employees')
            )
          );

          unsubs.push(
            onSnapshot(
              query(collection(db, 'invitations'), limit(100)),
              (snap) => {
                const items = snap.docs.map((d) => d.data() as EmployeeInvitation);
                setState((prev) => ({ ...prev, invitations: items }));
              },
              (err) => handleFirestoreError(err, OperationType.LIST, 'invitations')
            )
          );

          unsubs.push(
            onSnapshot(
              query(collection(db, 'admins'), limit(30)),
              (snap) => {
                const items = snap.docs.map((d) => d.data() as AdminRecordItem);
                setState((prev) => ({ ...prev, admins: items }));
              },
              (err) => handleFirestoreError(err, OperationType.LIST, 'admins')
            )
          );

          unsubs.push(
            onSnapshot(
              query(collection(db, 'adminInvites'), limit(50)),
              (snap) => {
                const items = snap.docs.map((d) => d.data() as AdminInvitation);
                setState((prev) => ({ ...prev, adminInvites: items }));
              },
              (err) => handleFirestoreError(err, OperationType.LIST, 'adminInvites')
            )
          );

          unsubs.push(
            onSnapshot(
              query(collection(db, 'events'), orderBy('createdAt', 'desc'), limit(120)),
              (snap) => {
                const items = snap.docs.map((d) => d.data() as AttendanceEvent);
                setState((prev) => ({ ...prev, events: items }));
              },
              (err) => handleFirestoreError(err, OperationType.LIST, 'events')
            )
          );

          unsubs.push(
            onSnapshot(
              query(collection(db, 'observations'), orderBy('createdAt', 'desc'), limit(80)),
              (snap) => {
                const items = snap.docs.map((d) => d.data() as DailyObservation);
                setState((prev) => ({ ...prev, observations: items }));
              },
              (err) => handleFirestoreError(err, OperationType.LIST, 'observations')
            )
          );

          unsubs.push(
            onSnapshot(
              query(collection(db, 'projects'), limit(60)),
              (snap) => {
                const items = snap.docs.map((d) => d.data() as CarpentryProject);
                setState((prev) => ({ ...prev, projects: items }));
              },
              (err) => handleFirestoreError(err, OperationType.LIST, 'projects')
            )
          );

          unsubs.push(
            onSnapshot(
              query(collection(db, 'overtimeRequests'), orderBy('createdAt', 'desc'), limit(100)),
              (snap) => {
                const items = snap.docs.map((d) => d.data() as OvertimeRequest);
                setState((prev) => ({ ...prev, overtimeRequests: items }));
              },
              (err) => handleFirestoreError(err, OperationType.LIST, 'overtimeRequests')
            )
          );

          unsubs.push(
            onSnapshot(
              query(collection(db, 'payroll'), limit(100)),
              (snap) => {
                const items = snap.docs.map((d) => d.data() as PayrollRow);
                setState((prev) => ({ ...prev, payrollRows: items }));
              },
              (err) => handleFirestoreError(err, OperationType.LIST, 'payroll')
            )
          );

          unsubs.push(
            onSnapshot(
              query(collection(db, 'audit'), orderBy('createdAt', 'desc'), limit(100)),
              (snap) => {
                const items = snap.docs.map((d) => d.data() as AuditEntry);
                setState((prev) => ({ ...prev, auditLog: items }));
              },
              (err) => handleFirestoreError(err, OperationType.LIST, 'audit')
            )
          );

          unsubs.push(
            onSnapshot(
              doc(db, 'company', 'config'),
              (snap) => {
                if (!snap.exists()) return;
                const data = snap.data() as {
                  schedule?: Partial<ScheduleConfig>;
                  periodStatus?: PeriodStatus;
                  workshopQrToken?: string;
                };
                setState((prev) => ({
                  ...prev,
                  schedule: mergeScheduleWithDefaults(data.schedule),
                  periodStatus: data.periodStatus || prev.periodStatus,
                  workshopQrToken: data.workshopQrToken || prev.workshopQrToken,
                }));
              },
              (err) => handleFirestoreError(err, OperationType.GET, 'company/config')
            )
          );

          listenersRef.current = unsubs;
          setAuthReady(true);
          setResolvingSession(false);
          return;
        }

        // If non-admin specifically tried Admin tab
        if (savedIntendedRole === 'admin' && !isAdminUser) {
          await signOut(auth);
          intendedRoleRef.current = null;
          setAuthError(
            `El correo ${emailLower} no tiene permisos de administrador. Si eres empleado, cambia a la pestaña "Empleado" e ingresa con tu correo invitado.`
          );
          setAuthReady(true);
          setResolvingSession(false);
          return;
        }

        // 2. Employee Invitation Gate
        let activeInvite: EmployeeInvitation | null = null;
        try {
          const invQuery = query(
            collection(db, 'invitations'),
            where('email', '==', emailLower),
            limit(10)
          );
          const invSnap = await getDocs(invQuery);
          const allInvites = invSnap.docs.map((d) => d.data() as EmployeeInvitation);
          const pendingInviteParam = (() => {
            try {
              return (
                new URLSearchParams(window.location.search).get('invite') ||
                localStorage.getItem(PENDING_INVITE_KEY)
              );
            } catch {
              return null;
            }
          })();

          activeInvite =
            (pendingInviteParam
              ? allInvites.find((i) => i.id === pendingInviteParam && i.status !== 'Revocada')
              : undefined) ||
            allInvites.find((i) => i.status !== 'Revocada') ||
            null;
        } catch (error) {
          handleFirestoreError(error, OperationType.LIST, 'invitations');
        }

        if (!activeInvite) {
          await signOut(auth);
          setAuthError(
            `El correo ${emailLower} no tiene una invitación activa. Pide al administrador que te registre como empleado y envíe tu invitación.`
          );
          setAuthReady(true);
          setResolvingSession(false);
          return;
        }

        // Mark invitation accepted if not yet accepted
        if (activeInvite.status !== 'Aceptada' || activeInvite.acceptedUid !== user.uid) {
          try {
            await updateDoc(doc(db, 'invitations', activeInvite.id), {
              status: 'Aceptada',
              acceptedUid: user.uid,
              acceptedAtLabel: formatColombiaDateTimeLabel(new Date()),
              updatedAt: serverTimestamp(),
            });
          } catch (error) {
            handleFirestoreError(error, OperationType.UPDATE, `invitations/${activeInvite.id}`);
          }
        }

        // Register / verify /users/{uid} link
        try {
          const userRef = doc(db, 'users', user.uid);
          const userSnap = await getDoc(userRef);
          if (!userSnap.exists()) {
            await setDoc(userRef, {
              uid: user.uid,
              email: emailLower,
              displayName: (user.displayName || activeInvite.employeeName).slice(0, 120),
              role: 'empleado',
              employeeId: activeInvite.employeeId,
              invitationId: activeInvite.id,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        } catch (error) {
          handleFirestoreError(error, OperationType.WRITE, `users/${user.uid}`);
        }

        // Clear pending URL/storage token
        try {
          localStorage.removeItem(PENDING_INVITE_KEY);
          if (window.location.search.includes('invite=')) {
            window.history.replaceState({}, document.title, window.location.pathname);
          }
        } catch {
          // ignore
        }

        setState((prev) => ({
          ...prev,
          session: {
            role: 'empleado',
            displayName: activeInvite!.employeeName,
            email: emailLower,
            uid: user.uid,
            employeeId: activeInvite!.employeeId,
          },
        }));

        // Scoped Employee listeners
        const unsubs: (() => void)[] = [];

        unsubs.push(
          onSnapshot(
            query(
              collection(db, 'employees'),
              where('emailLower', '==', emailLower),
              limit(5)
            ),
            (snap) => {
              const items = snap.docs.map((d) => d.data() as Employee);
              setState((prev) => ({ ...prev, employees: items }));
            },
            (err) => handleFirestoreError(err, OperationType.LIST, 'employees')
          )
        );

        unsubs.push(
          onSnapshot(
            query(
              collection(db, 'events'),
              where('employeeEmailLower', '==', emailLower),
              limit(60)
            ),
            (snap) => {
              const items = snap.docs.map((d) => d.data() as AttendanceEvent);
              setState((prev) => ({ ...prev, events: items }));
            },
            (err) => handleFirestoreError(err, OperationType.LIST, 'events')
          )
        );

        unsubs.push(
          onSnapshot(
            query(
              collection(db, 'observations'),
              where('employeeEmailLower', '==', emailLower),
              limit(40)
            ),
            (snap) => {
              const items = snap.docs.map((d) => d.data() as DailyObservation);
              setState((prev) => ({ ...prev, observations: items }));
            },
            (err) => handleFirestoreError(err, OperationType.LIST, 'observations')
          )
        );

        unsubs.push(
          onSnapshot(
            query(
              collection(db, 'overtimeRequests'),
              where('employeeEmailLower', '==', emailLower),
              limit(40)
            ),
            (snap) => {
              const items = snap.docs.map((d) => d.data() as OvertimeRequest);
              setState((prev) => ({ ...prev, overtimeRequests: items }));
            },
            (err) => handleFirestoreError(err, OperationType.LIST, 'overtimeRequests')
          )
        );

        unsubs.push(
          onSnapshot(
            query(
              collection(db, 'payroll'),
              where('employeeEmailLower', '==', emailLower),
              limit(5)
            ),
            (snap) => {
              const items = snap.docs.map((d) => d.data() as PayrollRow);
              setState((prev) => ({ ...prev, payrollRows: items }));
            },
            (err) => handleFirestoreError(err, OperationType.LIST, 'payroll')
          )
        );

        unsubs.push(
          onSnapshot(
            query(collection(db, 'projects'), limit(60)),
            (snap) => {
              const items = snap.docs.map((d) => d.data() as CarpentryProject);
              setState((prev) => ({ ...prev, projects: items }));
            },
            (err) => handleFirestoreError(err, OperationType.LIST, 'projects')
          )
        );

        unsubs.push(
          onSnapshot(
            doc(db, 'company', 'config'),
            (snap) => {
              if (!snap.exists()) return;
              const data = snap.data() as {
                schedule?: Partial<ScheduleConfig>;
                periodStatus?: PeriodStatus;
                workshopQrToken?: string;
              };
              setState((prev) => ({
                ...prev,
                schedule: mergeScheduleWithDefaults(data.schedule),
                periodStatus: data.periodStatus || prev.periodStatus,
                workshopQrToken: data.workshopQrToken || prev.workshopQrToken,
              }));
            },
            (err) => handleFirestoreError(err, OperationType.GET, 'company/config')
          )
        );

        listenersRef.current = unsubs;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Error validando acceso.';
        setAuthError(msg);
      } finally {
        setAuthReady(true);
        setResolvingSession(false);
      }
    });

    return () => {
      clearListeners();
      unsubscribeAuth();
    };
  }, [clearListeners]);

  const signInWithGoogle = async (intendedRole?: UserRole): Promise<{ ok: boolean; error?: string }> => {
    setAuthError(null);
    if (intendedRole) {
      intendedRoleRef.current = intendedRole;
      try {
        localStorage.setItem(PENDING_ROLE_KEY, intendedRole);
      } catch {
        // ignore
      }
    }
    try {
      await signInWithPopup(auth, googleProvider);
      return { ok: true };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error al iniciar sesión con Google.';
      if (msg.includes('popup-closed-by-user')) {
        return { ok: false, error: 'Se cerró la ventana antes de completar el inicio de sesión.' };
      }
      if (msg.includes('unauthorized-domain')) {
        return {
          ok: false,
          error:
            'Este dominio aún no está autorizado en Firebase Authentication (Settings → Authorized domains).',
        };
      }
      return { ok: false, error: msg };
    }
  };

  const sendMagicEmailLink = async (
    email: string,
    intendedRole: UserRole
  ): Promise<{ ok: boolean; error?: string; info?: string }> => {
    const clean = email.trim().toLowerCase();
    if (!clean || !clean.includes('@')) {
      return { ok: false, error: 'Ingresa un correo electrónico válido.' };
    }
    intendedRoleRef.current = intendedRole;
    try {
      localStorage.setItem(PENDING_EMAIL_KEY, clean);
      localStorage.setItem(PENDING_ROLE_KEY, intendedRole);
    } catch {
      // ignore
    }

    try {
      await sendSignInLinkToEmail(auth, clean, {
        url: `${window.location.origin}/?email=${encodeURIComponent(clean)}`,
        handleCodeInApp: true,
      });
      return {
        ok: true,
        info: `Enlace de acceso enviado a ${clean}. Revisa tu bandeja o spam y ábrelo en este dispositivo.`,
      };
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/operation-not-allowed') {
        return {
          ok: false,
          error:
            'El acceso por enlace sin contraseña no está habilitado aún en Firebase Console (Authentication → Sign-in method → Email link). Mientras tanto, usa el botón "Continuar con Google".',
        };
      }
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'No fue posible enviar el enlace por correo.',
      };
    }
  };

  const logout = async () => {
    intendedRoleRef.current = null;
    try {
      localStorage.removeItem(PENDING_ROLE_KEY);
    } catch {
      // ignore
    }
    clearListeners();
    await signOut(auth);
  };

  const switchToRoleView = (role: UserRole, employeeId?: string) => {
    setState((prev) => {
      if (prev.session?.role === 'empleado' && !prev.session?.isAdminPreview) {
        return prev;
      }
      if (role === 'admin') {
        return {
          ...prev,
          session: prev.session
            ? {
                role: 'admin',
                adminRole:
                  prev.session.adminRole ||
                  (prev.session.email.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase()
                    ? 'soporte_tecnico'
                    : 'admin'),
                displayName: auth.currentUser?.displayName || 'Soporte Técnico',
                email: prev.session.email,
                uid: prev.session.uid,
                isAdminPreview: false,
              }
            : null,
        };
      }
      const emp = prev.employees.find((e) => e.id === employeeId) || prev.employees[0];
      if (!emp || !prev.session) return prev;
      return {
        ...prev,
        session: {
          role: 'empleado',
          adminRole: prev.session.adminRole,
          displayName: emp.shortName,
          email: prev.session.email,
          uid: prev.session.uid,
          employeeId: emp.id,
          isAdminPreview: true,
        },
      };
    });
  };

  const sendEmployeeInvitation: AppContextValue['sendEmployeeInvitation'] = async (
    employeeId,
    overrideEmail,
    employeeSnapshot
  ) => {
    const emp = employeeSnapshot || state.employees.find((e) => e.id === employeeId);
    if (!emp) {
      throw new Error('Empleado no encontrado para enviar invitación.');
    }

    const emailLower = (overrideEmail || emp.email).trim().toLowerCase();
    const invId = makeId('inv');
    const inviteUrl = `${window.location.origin}/?invite=${encodeURIComponent(invId)}&email=${encodeURIComponent(
      emailLower
    )}`;
    const invitedByEmail = (auth.currentUser?.email || BOOTSTRAP_ADMIN_EMAIL).toLowerCase();
    const sentAtLabel = formatColombiaDateTimeLabel(new Date());

    const subject = `Invitación de acceso a Maderacolor's (${emp.code})`;
    const bodyText = `Hola ${emp.fullName},\n\nHas sido registrado como ${emp.roleTitle} (${emp.code}) en Maderacolor's Control Empresarial.\n\nIngresa a la aplicación con este correo (${emailLower}) abriendo el siguiente enlace:\n${inviteUrl}\n\nAtentamente,\nAdministración Maderacolor's`;
    const mailtoUrl = `mailto:${encodeURIComponent(emailLower)}?subject=${encodeURIComponent(
      subject
    )}&body=${encodeURIComponent(bodyText)}`;

    let deliveryMethod: 'email_api' | 'firebase_link' | 'manual_link' = 'manual_link';
    let autoSent = false;
    let apiReason = '';
    let firebaseReason = '';

    // 1. Try Vercel Serverless Email Route (/api/send-invite)
    try {
      const resp = await fetch('/api/send-invite', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          to: emailLower,
          employeeName: emp.fullName,
          employeeCode: emp.code,
          roleTitle: emp.roleTitle,
          inviteUrl,
          invitedByEmail,
        }),
      });
      const contentType = resp.headers.get('content-type') || '';
      if (resp.ok && contentType.includes('application/json')) {
        const data = (await resp.json()) as { sent?: boolean; reason?: string; message?: string };
        if (data.sent) {
          deliveryMethod = 'email_api';
          autoSent = true;
        } else {
          apiReason = data.reason || data.message || 'Sin configuración SMTP/Resend';
        }
      } else {
        apiReason = 'Ruta /api/send-invite no disponible en este entorno';
      }
    } catch {
      apiReason = 'No se pudo conectar con /api/send-invite';
    }

    // 2. If not sent via Resend API, try Firebase Email Link (if enabled in Firebase Console)
    if (!autoSent) {
      try {
        await sendSignInLinkToEmail(auth, emailLower, {
          url: inviteUrl,
          handleCodeInApp: true,
        });
        deliveryMethod = 'firebase_link';
        autoSent = true;
      } catch (err: unknown) {
        const code = (err as { code?: string })?.code || '';
        if (code === 'auth/operation-not-allowed') {
          firebaseReason = 'El método "Email link" está desactivado en Firebase Authentication.';
        } else if (code === 'auth/unauthorized-continue-uri' || code === 'auth/invalid-continue-uri') {
          firebaseReason = `El dominio ${window.location.hostname} no está en Authorized domains de Firebase.`;
        } else {
          firebaseReason = err instanceof Error ? err.message : 'Firebase Email Link no disponible.';
        }
      }
    }

    let deliveryNote = '';
    if (deliveryMethod === 'email_api') {
      deliveryNote = `Correo de invitación enviado automáticamente a ${emailLower}.`;
    } else if (deliveryMethod === 'firebase_link') {
      deliveryNote = `Enlace mágico de acceso enviado automáticamente por Firebase a ${emailLower} (revisa también spam/promociones).`;
    } else {
      const reasons: string[] = [];
      if (firebaseReason) reasons.push(firebaseReason);
      if (apiReason === 'missing_api_key') {
        reasons.push('Falta RESEND_API_KEY en Vercel.');
      } else if (apiReason) {
        reasons.push(apiReason);
      }
      deliveryNote = `La invitación quedó activa en el sistema para ${emailLower}, pero no se envió correo automático todavía (${reasons.join(' ')}). Compártele el enlace o envíalo con "Enviar desde mi correo"; el empleado también puede entrar directo con "Entrar como Empleado con Google".`;
    }

    const invitation: EmployeeInvitation = {
      id: invId,
      employeeId: emp.id,
      employeeCode: emp.code,
      employeeName: emp.shortName.slice(0, 120),
      email: emailLower,
      invitedByEmail,
      status: 'Enviada',
      deliveryMethod,
      sentAtLabel,
    };

    try {
      await setDoc(doc(db, 'invitations', invId), {
        ...invitation,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `invitations/${invId}`);
    }

    try {
      await updateDoc(doc(db, 'employees', emp.id), {
        inviteStatus: 'Enviada',
        invitedAt: sentAtLabel,
        email: emp.email.trim(),
        emailLower,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `employees/${emp.id}`);
    }

    await writeAudit(
      auth.currentUser?.displayName || invitedByEmail,
      `Invitación enviada (${emp.code})`,
      'Accesos',
      `${emp.shortName} • ${emailLower} (${deliveryMethod})`
    );

    return {
      invitation,
      inviteUrl,
      mailtoUrl,
      autoSent,
      deliveryMethod,
      deliveryNote,
    };
  };

  const revokeEmployeeInvitation = async (invitationId: string) => {
    const target = state.invitations.find((i) => i.id === invitationId);
    try {
      await updateDoc(doc(db, 'invitations', invitationId), {
        status: 'Revocada',
        updatedAt: serverTimestamp(),
      });
      if (target) {
        await updateDoc(doc(db, 'employees', target.employeeId), {
          inviteStatus: 'Revocada',
          updatedAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `invitations/${invitationId}`);
    }
  };

  const addAdminInvitation: AppContextValue['addAdminInvitation'] = async (input) => {
    const check = validateNewAdminInput({
      displayName: input.displayName,
      email: input.email,
      bootstrapAdminEmail: BOOTSTRAP_ADMIN_EMAIL,
      existingInvites: state.adminInvites,
      existingAdmins: state.admins,
    });
    if (!check.ok) {
      return { ok: false, error: check.error };
    }

    const inviteId = makeId('admi');
    const invitedByEmail = (
      auth.currentUser?.email ||
      state.session?.email ||
      BOOTSTRAP_ADMIN_EMAIL
    )
      .trim()
      .toLowerCase();
    const createdAtLabel = formatColombiaDateTimeLabel(new Date());

    const newAdminInvite: AdminInvitation = {
      id: inviteId,
      email: check.emailLower,
      displayName: check.cleanName,
      adminRole: 'admin',
      status: 'Pendiente',
      invitedByEmail,
      createdAtLabel,
    };

    try {
      await setDoc(doc(db, 'adminInvites', inviteId), {
        ...newAdminInvite,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `adminInvites/${inviteId}`);
    }

    await writeAudit(
      auth.currentUser?.displayName || invitedByEmail,
      'Nuevo administrador autorizado',
      'Configuración',
      `${check.cleanName} (${check.emailLower}) agregado como Administrador.`
    );

    return {
      ok: true,
      inviteUrl: buildAdminInviteUrl(window.location.origin, inviteId, check.emailLower),
    };
  };

  const revokeAdminInvitation = async (inviteId: string) => {
    const target = state.adminInvites.find((i) => i.id === inviteId);
    if (!target) return;
    if (target.email.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase()) return;

    try {
      await updateDoc(doc(db, 'adminInvites', inviteId), {
        status: 'Revocado',
        updatedAt: serverTimestamp(),
      });
      const adminDoc =
        (target.acceptedUid && state.admins.find((a) => a.uid === target.acceptedUid)) ||
        state.admins.find((a) => a.email.toLowerCase() === target.email.toLowerCase());
      if (
        adminDoc &&
        adminDoc.uid !== auth.currentUser?.uid &&
        adminDoc.email.toLowerCase() !== BOOTSTRAP_ADMIN_EMAIL.toLowerCase()
      ) {
        await deleteDoc(doc(db, 'admins', adminDoc.uid));
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `adminInvites/${inviteId}`);
    }

    await writeAudit(
      auth.currentUser?.displayName || 'Soporte Técnico',
      'Acceso de administrador revocado',
      'Configuración',
      `${target.displayName} (${target.email}) fue revocado.`
    );
  };

  const reactivateAdminInvitation = async (inviteId: string) => {
    const target = state.adminInvites.find((i) => i.id === inviteId);
    if (!target) return;

    try {
      await updateDoc(doc(db, 'adminInvites', inviteId), {
        status: 'Pendiente',
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `adminInvites/${inviteId}`);
    }

    await writeAudit(
      auth.currentUser?.displayName || 'Soporte Técnico',
      'Autorización de administrador reactivada',
      'Configuración',
      `${target.displayName} (${target.email}) puede volver a ingresar como Administrador.`
    );
  };

  const addEmployee: AppContextValue['addEmployee'] = async (input, options) => {
    const parts = input.fullName.trim().split(/\s+/).filter(Boolean);
    const shortName = parts.slice(0, 3).join(' ').slice(0, 120);
    const initials =
      parts
        .slice(0, 2)
        .map((p) => p[0]?.toUpperCase() || '')
        .join('')
        .slice(0, 8) || 'MC';
    const num = state.employees.length + 19;
    const code = (input.code?.trim() || `MC-0${num}`).slice(0, 32);
    const defaultUsername = parts
      .slice(0, 2)
      .join('.')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
    const username = (input.username?.trim() || defaultUsername || code.toLowerCase()).slice(0, 80);
    const hireDate = (input.hireDate?.trim() || '07 dic 2026').slice(0, 60);

    const contracts: ContractRecord[] =
      input.contracts && input.contracts.length > 0
        ? input.contracts.slice(0, 30)
        : [
            {
              id: makeId('c'),
              type: input.contractType?.trim() || 'Contrato a término indefinido',
              startDate: hireDate,
              status: 'Vigente',
              notes: 'Vinculación registrada desde módulo administrativo.',
            },
          ];

    const activeContract = contracts.find((c) => c.status === 'Vigente') || contracts[0];

    const salaryHistory: SalaryHistoryEntry[] =
      input.salaryHistory && input.salaryHistory.length > 0
        ? input.salaryHistory.slice(0, 30)
        : [
            {
              id: makeId('s'),
              amountCop: input.salaryCop,
              effectiveRange: `Vigente desde ${hireDate}`,
              status: 'Vigente',
            },
          ];

    const activeSalaryEntry = salaryHistory.find((s) => s.status === 'Vigente');
    const resolvedSalary =
      input.salaryCop > 0 ? input.salaryCop : activeSalaryEntry?.amountCop || 500000;

    const documents: DocumentRecord[] =
      input.documents && input.documents.length > 0
        ? input.documents.slice(0, 50)
        : [
            {
              id: makeId('d'),
              name: `Ficha_ingreso_${code}.pdf`,
              category: 'Contractual',
              uploadedAt: hireDate,
              verified: true,
            },
          ];

    const status: EmployeeStatus = input.status || 'Activo';
    const emailClean = input.email.trim().slice(0, 160);
    const emailLower = emailClean.toLowerCase();
    const empId = makeId('emp');

    const created: Employee = {
      id: empId,
      code,
      initials,
      username,
      pin: (input.pin?.trim() || '1234').slice(0, 10),
      fullName: input.fullName.trim().slice(0, 140),
      shortName: shortName || input.fullName.trim().slice(0, 120),
      documentId: input.documentId.trim().slice(0, 40),
      birthDate: (input.birthDate?.trim() || 'Por registrar').slice(0, 80),
      phone: input.phone.trim().slice(0, 40),
      email: emailClean,
      emailLower,
      address: (input.address?.trim() || 'Medellín, Antioquia').slice(0, 200),
      emergencyContact: (input.emergencyContact?.trim() || 'Por registrar').slice(0, 160),
      roleTitle: input.roleTitle.trim().slice(0, 80),
      department: input.department.trim().slice(0, 80),
      hireDate,
      remunerationType: input.remunerationType,
      contractType: (input.contractType?.trim() || activeContract?.type || 'Término indefinido').slice(0, 100),
      salaryCop: resolvedSalary,
      assignedSchedule: (
        input.assignedSchedule?.trim() || 'Lun–Vie • 10h (Mañana y tarde)'
      ).slice(0, 120),
      status,
      attendanceStatus: status === 'Activo' ? 'Fuera de turno' : 'Ausente',
      sessionLabel: `${input.roleTitle.trim()} • Nuevo ingreso`.slice(0, 140),
      methodLabel: 'Sin marcación hoy',
      projectLabel: 'Taller Principal',
      lastEventTime: '—',
      hoursTodayMinutes: 0,
      breaksTakenToday: 0,
      inBreak: false,
      inviteStatus: options?.sendInvite ? 'Enviada' : 'Pendiente',
      invitedAt: options?.sendInvite ? formatColombiaDateTimeLabel(new Date()) : '',
      vacationDays: status === 'Vacaciones' ? Math.max(1, Number(input.vacationDays) || 7) : undefined,
      vacationStartDate: status === 'Vacaciones' ? input.vacationStartDate || '' : undefined,
      vacationEndDate: status === 'Vacaciones' ? input.vacationEndDate || '' : undefined,
      contracts,
      salaryHistory,
      documents,
    };

    try {
      await setDoc(
        doc(db, 'employees', created.id),
        stripUndefined({
          ...created,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `employees/${created.id}`);
    }

    if (state.periodStatus === 'En revisión' && status !== 'Suspendido') {
      const weeklySalary = Math.round(resolvedSalary);
      const ded = status === 'Vacaciones' ? 0 : Math.round(weeklySalary * 0.08);
      const newPayrollRow: PayrollRow = {
        employeeId: created.id,
        employeeEmailLower: emailLower,
        employeeName: created.shortName,
        code: created.code,
        remuneration: created.remunerationType,
        ordinaryCop: weeklySalary,
        overtimeCop: 0,
        weekendCop: 0,
        deductionsCop: ded,
        netCop: weeklySalary - ded,
      };
      try {
        await setDoc(doc(db, 'payroll', created.id), {
          ...newPayrollRow,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, `payroll/${created.id}`);
      }
    }

    await writeAudit(
      auth.currentUser?.displayName || 'Admin General',
      `Nuevo empleado creado (${code})`,
      'Empleados',
      `${created.fullName} • ${created.roleTitle}`
    );

    let inviteResult: InvitationDispatchResult | undefined;
    if (options?.sendInvite) {
      inviteResult = await sendEmployeeInvitation(created.id, emailClean, created);
    }

    return { employee: created, inviteResult };
  };

  const updateEmployee = async (id: string, patch: Partial<Employee>) => {
    const target = state.employees.find((e) => e.id === id);
    if (!target) return;

    const nextFullName = (patch.fullName !== undefined ? patch.fullName.trim() : target.fullName).slice(0, 140);
    const parts = nextFullName.split(/\s+/).filter(Boolean);
    const nextShortName = (
      patch.shortName || (patch.fullName !== undefined ? parts.slice(0, 3).join(' ') : target.shortName)
    ).slice(0, 120);
    const nextInitials = (
      patch.initials ||
      (patch.fullName !== undefined
        ? parts
            .slice(0, 2)
            .map((p) => p[0]?.toUpperCase() || '')
            .join('') || target.initials
        : target.initials)
    ).slice(0, 8);

    const nextSalaryHistory = (patch.salaryHistory ?? target.salaryHistory).slice(0, 30);
    const currentSalaryEntry = nextSalaryHistory.find((s) => s.status === 'Vigente');
    const nextSalaryCop =
      patch.salaryCop !== undefined
        ? patch.salaryCop
        : currentSalaryEntry
        ? currentSalaryEntry.amountCop
        : target.salaryCop;

    const nextContracts = (patch.contracts ?? target.contracts).slice(0, 30);
    const activeContract = nextContracts.find((c) => c.status === 'Vigente') || nextContracts[0];
    const nextContractType = (
      patch.contractType !== undefined
        ? patch.contractType
        : activeContract
        ? activeContract.type
        : target.contractType
    ).slice(0, 100);

    const nextEmail = (patch.email !== undefined ? patch.email.trim() : target.email).slice(0, 160);
    const nextEmailLower = nextEmail.toLowerCase();

    const nextStatus = patch.status ?? target.status;
    const nextVacationDays =
      nextStatus === 'Vacaciones'
        ? Math.max(1, Math.min(365, Number(patch.vacationDays ?? target.vacationDays ?? 7) || 7))
        : 0;
    const nextVacationStart =
      nextStatus === 'Vacaciones'
        ? (patch.vacationStartDate ?? target.vacationStartDate ?? '').slice(0, 40)
        : '';
    const nextVacationEnd =
      nextStatus === 'Vacaciones'
        ? (patch.vacationEndDate ?? target.vacationEndDate ?? '').slice(0, 40)
        : '';

    const updatePayload = stripUndefined({
      code: (patch.code ?? target.code).slice(0, 32),
      initials: nextInitials,
      username: (patch.username ?? target.username).slice(0, 80),
      pin: (patch.pin ?? target.pin).slice(0, 10),
      fullName: nextFullName,
      shortName: nextShortName,
      documentId: (patch.documentId ?? target.documentId).slice(0, 40),
      birthDate: (patch.birthDate ?? target.birthDate).slice(0, 80),
      phone: (patch.phone ?? target.phone).slice(0, 40),
      email: nextEmail,
      emailLower: nextEmailLower,
      address: (patch.address ?? target.address).slice(0, 200),
      emergencyContact: (patch.emergencyContact ?? target.emergencyContact).slice(0, 160),
      roleTitle: (patch.roleTitle ?? target.roleTitle).slice(0, 80),
      department: (patch.department ?? target.department).slice(0, 80),
      hireDate: (patch.hireDate ?? target.hireDate).slice(0, 60),
      remunerationType: patch.remunerationType ?? target.remunerationType,
      contractType: nextContractType,
      salaryCop: nextSalaryCop,
      assignedSchedule: (patch.assignedSchedule ?? target.assignedSchedule).slice(0, 120),
      status: nextStatus,
      attendanceStatus: patch.attendanceStatus ?? target.attendanceStatus,
      methodLabel:
        nextStatus === 'Vacaciones'
          ? 'Vacaciones remuneradas'
          : target.status === 'Vacaciones' && nextStatus === 'Activo'
          ? 'Sin marcación hoy'
          : target.methodLabel,
      projectLabel:
        nextStatus === 'Vacaciones'
          ? `Vacaciones • ${nextVacationDays} días`
          : target.status === 'Vacaciones' && nextStatus === 'Activo'
          ? 'Taller Principal'
          : target.projectLabel,
      vacationDays: nextVacationDays,
      vacationStartDate: nextVacationStart,
      vacationEndDate: nextVacationEnd,
      contracts: nextContracts,
      salaryHistory: nextSalaryHistory,
      documents: (patch.documents ?? target.documents).slice(0, 50),
      updatedAt: serverTimestamp(),
    });

    try {
      await updateDoc(doc(db, 'employees', id), updatePayload);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `employees/${id}`);
    }

    if (state.periodStatus === 'En revisión') {
      const payrollRow = state.payrollRows.find((r) => r.employeeId === id);
      if (payrollRow) {
        const ordinaryCop = Math.round(nextSalaryCop);
        const deductionsCop = nextStatus === 'Vacaciones' ? 0 : Math.round(ordinaryCop * 0.08);
        try {
          await updateDoc(doc(db, 'payroll', id), {
            employeeName: nextShortName,
            code: updatePayload.code,
            remuneration: updatePayload.remunerationType,
            ordinaryCop,
            deductionsCop,
            netCop: ordinaryCop + payrollRow.overtimeCop + payrollRow.weekendCop - deductionsCop,
            updatedAt: serverTimestamp(),
          });
        } catch (error) {
          handleFirestoreError(error, OperationType.UPDATE, `payroll/${id}`);
        }
      }
    }

    await writeAudit(
      auth.currentUser?.displayName || 'Admin General',
      'Actualización integral de expediente',
      'Empleados',
      `Expediente actualizado para ${nextShortName} (${updatePayload.code}).`
    );
  };

  const setEmployeeVacation: AppContextValue['setEmployeeVacation'] = async (id, input) => {
    const target = state.employees.find((e) => e.id === id);
    if (!target) return;

    const enabled = input.enabled;
    const days = enabled ? Math.max(1, Math.min(365, Math.round(input.days || 7))) : 0;
    const startDate = enabled ? (input.startDate || '2026-12-08').slice(0, 40) : '';
    const endDate = enabled ? (input.endDate || startDate).slice(0, 40) : '';
    const nextStatus: EmployeeStatus = enabled ? 'Vacaciones' : 'Activo';

    try {
      await updateDoc(doc(db, 'employees', id), {
        status: nextStatus,
        attendanceStatus: enabled ? 'Ausente' : 'Fuera de turno',
        inBreak: false,
        methodLabel: enabled ? 'Vacaciones remuneradas' : 'Sin marcación hoy',
        projectLabel: enabled ? `Vacaciones • ${days} días` : 'Taller Principal',
        vacationDays: days,
        vacationStartDate: startDate,
        vacationEndDate: endDate,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `employees/${id}`);
    }

    if (state.periodStatus === 'En revisión') {
      const payrollRow = state.payrollRows.find((r) => r.employeeId === id);
      if (payrollRow) {
        const ordinaryCop = Math.round(target.salaryCop);
        const deductionsCop = enabled ? 0 : Math.round(ordinaryCop * 0.08);
        try {
          await updateDoc(doc(db, 'payroll', id), {
            ordinaryCop,
            deductionsCop,
            netCop: ordinaryCop + payrollRow.overtimeCop + payrollRow.weekendCop - deductionsCop,
            updatedAt: serverTimestamp(),
          });
        } catch (error) {
          handleFirestoreError(error, OperationType.UPDATE, `payroll/${id}`);
        }
      }
    }

    await writeAudit(
      auth.currentUser?.displayName || 'Admin General',
      enabled ? `Vacaciones asignadas (${days} días)` : 'Fin de vacaciones',
      'Empleados',
      enabled
        ? `${target.shortName} (${target.code}) en vacaciones del ${startDate} al ${endDate} con pago semanal sin descuento.`
        : `${target.shortName} (${target.code}) regresó de vacaciones a estado Activo.`
    );
  };

  const toggleSuspendEmployee = async (id: string) => {
    const target = state.employees.find((e) => e.id === id);
    if (!target) return;
    const nextStatus: EmployeeStatus = target.status === 'Suspendido' ? 'Activo' : 'Suspendido';
    const nextAttendance = nextStatus === 'Suspendido' ? 'Ausente' : 'Fuera de turno';
    try {
      await updateDoc(doc(db, 'employees', id), {
        status: nextStatus,
        attendanceStatus: nextAttendance,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `employees/${id}`);
    }

    await writeAudit(
      auth.currentUser?.displayName || 'Admin General',
      nextStatus === 'Suspendido' ? 'Suspensión de empleado' : 'Reactivación de empleado',
      'Empleados',
      `${target.shortName} (${target.code}) cambió a estado ${nextStatus}.`
    );
  };

  const deleteEmployee = async (id: string) => {
    const target = state.employees.find((e) => e.id === id);
    if (!target) return;

    const deletionTargets = collectEmployeeRelatedDeletions({
      employeeId: id,
      authUid: target.authUid,
      currentAdminUid: auth.currentUser?.uid,
      invitationIds: state.invitations.filter((inv) => inv.employeeId === id).map((inv) => inv.id),
      eventIds: state.events.filter((ev) => ev.employeeId === id).map((ev) => ev.id),
      observationIds: state.observations.filter((o) => o.employeeId === id).map((o) => o.id),
      overtimeRequestIds: state.overtimeRequests
        .filter((ot) => ot.employeeId === id)
        .map((ot) => ot.id),
    });

    const batches = chunkItems(deletionTargets, 450);
    for (const chunk of batches) {
      const batch = writeBatch(db);
      for (const item of chunk) {
        batch.delete(doc(db, item.collection, item.id));
      }
      try {
        await batch.commit();
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, `employees/${id}`);
      }
    }

    await writeAudit(
      auth.currentUser?.displayName || 'Admin General',
      'Eliminación de empleado',
      'Empleados',
      `${target.fullName} (${target.code}) fue eliminado del sistema.`
    );
  };

  const updateSchedule = async (next: ScheduleConfig) => {
    const breakMorningStart = next.breakMorningStart || '10:00';
    const breakAfternoonStart = next.breakAfternoonStart || '15:30';
    const syncedNext: ScheduleConfig = {
      ...next,
      breakMorningStart,
      breakAfternoonStart,
      breakMorningTime: format24hTo12h(breakMorningStart),
      breakAfternoonTime: format24hTo12h(breakAfternoonStart),
      breakWindowMin: Math.max(1, Number(next.breakWindowMin) || 10),
      breakDurationMin: Math.max(1, Number(next.breakDurationMin) || 10),
      overtimeDayPct:
        next.overtimeRates.overtimeDay.mode === 'percentage'
          ? next.overtimeRates.overtimeDay.value
          : next.overtimeDayPct,
      overtimeNightPct:
        next.overtimeRates.overtimeNight.mode === 'percentage'
          ? next.overtimeRates.overtimeNight.value
          : next.overtimeNightPct,
      nightSurchargePct:
        next.overtimeRates.nightSurcharge.mode === 'percentage'
          ? next.overtimeRates.nightSurcharge.value
          : next.nightSurchargePct,
      sundaySurchargePct:
        next.overtimeRates.sundayHoliday.mode === 'percentage'
          ? next.overtimeRates.sundayHoliday.value
          : next.sundaySurchargePct,
    };

    try {
      await updateDoc(doc(db, 'company', 'config'), {
        schedule: stripUndefined(syncedNext),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, 'company/config');
    }

    if (state.periodStatus === 'En revisión') {
      const batch = writeBatch(db);
      let hasPayrollChanges = false;
      for (const row of state.payrollRows) {
        const emp = state.employees.find((e) => e.id === row.employeeId);
        if (!emp) continue;
        const approved = state.overtimeRequests.filter(
          (ot) => ot.employeeId === row.employeeId && ot.status === 'Aprobada'
        );
        if (approved.length === 0) continue;

        let oldExtra = 0;
        let newExtra = 0;
        let oldWeekend = 0;
        let newWeekend = 0;
        for (const ot of approved) {
          const prevCost = calculateOvertimeTotalCop(emp.salaryCop, ot.category, ot.hours, state.schedule);
          const nextCost = calculateOvertimeTotalCop(emp.salaryCop, ot.category, ot.hours, syncedNext);
          if (ot.category === 'Fin de semana') {
            oldWeekend += prevCost;
            newWeekend += nextCost;
          } else {
            oldExtra += prevCost;
            newExtra += nextCost;
          }
        }
        const overtimeCop = Math.max(0, row.overtimeCop - oldExtra + newExtra);
        const weekendCop = Math.max(0, row.weekendCop - oldWeekend + newWeekend);
        if (overtimeCop !== row.overtimeCop || weekendCop !== row.weekendCop) {
          hasPayrollChanges = true;
          batch.update(doc(db, 'payroll', row.employeeId), {
            overtimeCop,
            weekendCop,
            netCop: row.ordinaryCop + overtimeCop + weekendCop - row.deductionsCop,
            updatedAt: serverTimestamp(),
          });
        }
      }
      if (hasPayrollChanges) {
        try {
          await batch.commit();
        } catch (error) {
          handleFirestoreError(error, OperationType.WRITE, 'payroll');
        }
      }
    }

    await writeAudit(
      auth.currentUser?.displayName || 'Admin General',
      'Actualización de jornada y tarifas globales',
      'Horarios',
      `L–V ${syncedNext.morningStart}-${syncedNext.morningEnd} / ${syncedNext.afternoonStart}-${syncedNext.afternoonEnd} • Extra diurna: ${formatOvertimeRuleLabel(syncedNext.overtimeRates.overtimeDay)} • Nocturna: ${formatOvertimeRuleLabel(syncedNext.overtimeRates.overtimeNight)} • Dom/Fest: ${formatOvertimeRuleLabel(syncedNext.overtimeRates.sundayHoliday)}`
    );
  };

  const addException = async (exc: Omit<IndividualException, 'id'>) => {
    const nextSchedule: ScheduleConfig = {
      ...state.schedule,
      exceptions: [...state.schedule.exceptions, { ...exc, id: makeId('exc') }],
    };
    try {
      await updateDoc(doc(db, 'company', 'config'), {
        schedule: stripUndefined(nextSchedule),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, 'company/config');
    }

    await writeAudit(
      auth.currentUser?.displayName || 'Admin General',
      'Excepción individual agregada',
      'Horarios',
      `${exc.employeeName} — ${exc.detail}`
    );
  };

  const addProject = async (proj: Omit<CarpentryProject, 'id'>) => {
    const id = makeId('proj');
    const created: CarpentryProject = {
      id,
      name: proj.name.trim().slice(0, 140),
      type: proj.type,
      location: proj.location.trim().slice(0, 180),
      assignedCount: Math.max(0, Math.min(200, Number(proj.assignedCount) || 1)),
      status: proj.status,
      supervisor: proj.supervisor.trim().slice(0, 120),
    };
    try {
      await setDoc(doc(db, 'projects', id), {
        ...created,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `projects/${id}`);
    }

    await writeAudit(
      auth.currentUser?.displayName || 'Admin General',
      'Proyecto registrado',
      'Proyectos',
      `${created.name} (${created.type})`
    );
  };

  const advancePeriodStatus = async () => {
    const next: PeriodStatus =
      state.periodStatus === 'En revisión'
        ? 'Aprobado'
        : state.periodStatus === 'Aprobado'
        ? 'Cerrado'
        : 'Cerrado';
    try {
      await updateDoc(doc(db, 'company', 'config'), {
        periodStatus: next,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, 'company/config');
    }

    await writeAudit(
      auth.currentUser?.displayName || 'Admin General',
      `Período de nómina: ${next}`,
      'Nómina',
      `Ciclo semanal (Pago Vie 11 dic 2026) pasó a estado ${next}.`
    );
  };

  const addOvertimeRequest: AppContextValue['addOvertimeRequest'] = async (input) => {
    const emp = state.employees.find((e) => e.id === input.employeeId);
    if (!emp) return;
    const status = input.status || 'Pendiente';
    const id = makeId('ot');
    const emailLower = (emp.emailLower || emp.email).toLowerCase();
    const newReq: OvertimeRequest = {
      id,
      employeeId: emp.id,
      employeeEmailLower: emailLower,
      employeeName: emp.shortName.slice(0, 120),
      dateLabel: (input.dateLabel.trim() || 'Hoy, 7 dic 2026').slice(0, 60),
      category: input.category,
      hours: Math.min(24, Math.max(0.5, Number(input.hours) || 1)),
      project: (input.project.trim() || 'Taller Principal').slice(0, 140),
      reason: (input.reason.trim() || 'Extensión de jornada autorizada.').slice(0, 400),
      status,
    };

    try {
      await setDoc(doc(db, 'overtimeRequests', id), {
        ...newReq,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `overtimeRequests/${id}`);
    }

    const costCop = calculateOvertimeTotalCop(emp.salaryCop, newReq.category, newReq.hours, state.schedule);
    if (status === 'Aprobada' && state.periodStatus === 'En revisión') {
      const row = state.payrollRows.find((r) => r.employeeId === emp.id);
      if (row) {
        const overtimeCop =
          newReq.category === 'Fin de semana' ? row.overtimeCop : row.overtimeCop + costCop;
        const weekendCop =
          newReq.category === 'Fin de semana' ? row.weekendCop + costCop : row.weekendCop;
        try {
          await updateDoc(doc(db, 'payroll', emp.id), {
            overtimeCop,
            weekendCop,
            netCop: row.ordinaryCop + overtimeCop + weekendCop - row.deductionsCop,
            updatedAt: serverTimestamp(),
          });
        } catch (error) {
          handleFirestoreError(error, OperationType.UPDATE, `payroll/${emp.id}`);
        }
      }
    }

    await writeAudit(
      auth.currentUser?.displayName || 'Admin General',
      `Registro de horas extras (${newReq.hours}h)`,
      'Horas extras',
      `${emp.shortName} • ${newReq.category} (${formatCop(costCop)} COP) • ${status}.`
    );
  };

  const updateOvertimeStatus = async (id: string, status: 'Aprobada' | 'Rechazada') => {
    const item = state.overtimeRequests.find((o) => o.id === id);
    if (!item || item.status === status) return;

    try {
      await updateDoc(doc(db, 'overtimeRequests', id), {
        status,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `overtimeRequests/${id}`);
    }

    const emp = state.employees.find((e) => e.id === item.employeeId);
    const itemValue = emp
      ? calculateOvertimeTotalCop(emp.salaryCop, item.category, item.hours, state.schedule)
      : 0;

    if (state.periodStatus === 'En revisión' && itemValue > 0 && status === 'Aprobada' && item.status !== 'Aprobada') {
      const row = state.payrollRows.find((r) => r.employeeId === item.employeeId);
      if (row) {
        const overtimeCop =
          item.category === 'Fin de semana' ? row.overtimeCop : row.overtimeCop + itemValue;
        const weekendCop =
          item.category === 'Fin de semana' ? row.weekendCop + itemValue : row.weekendCop;
        try {
          await updateDoc(doc(db, 'payroll', row.employeeId), {
            overtimeCop,
            weekendCop,
            netCop: row.ordinaryCop + overtimeCop + weekendCop - row.deductionsCop,
            updatedAt: serverTimestamp(),
          });
        } catch (error) {
          handleFirestoreError(error, OperationType.UPDATE, `payroll/${row.employeeId}`);
        }
      }
    }

    await writeAudit(
      auth.currentUser?.displayName || 'Admin General',
      `Hora extra ${status.toLowerCase()}`,
      'Horas extras',
      `${item.employeeName} (${item.hours}h • ${formatCop(itemValue)}) marcada como ${status}.`
    );
  };

  const regenerateQrToken = async () => {
    const suffix = Math.floor(1000 + Math.random() * 9000);
    try {
      await updateDoc(doc(db, 'company', 'config'), {
        workshopQrToken: `TOKEN-MC-2026-${suffix}`,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, 'company/config');
    }
  };

  const buildFirestoreEmployeeAttendancePatch = (
    emp: Employee,
    patch: EmployeeAttendancePatchFields
  ): Record<string, unknown> => {
    const payload: Record<string, unknown> = {
      attendanceStatus: patch.attendanceStatus,
      lastEventTime: patch.lastEventTime,
      inBreak: patch.inBreak,
      sessionLabel: patch.sessionLabel,
      updatedAt: serverTimestamp(),
    };
    if (patch.methodLabel !== undefined) payload.methodLabel = patch.methodLabel;
    if (patch.projectLabel !== undefined) payload.projectLabel = patch.projectLabel;
    if (patch.hoursTodayMinutes !== undefined) payload.hoursTodayMinutes = patch.hoursTodayMinutes;
    if (patch.shiftStartedAtMs !== undefined) payload.shiftStartedAtMs = patch.shiftStartedAtMs;
    if (patch.shiftDateKey !== undefined) payload.shiftDateKey = patch.shiftDateKey;
    if (patch.clearShiftStart && emp.shiftStartedAtMs !== undefined) {
      payload.shiftStartedAtMs = deleteField();
    }
    if (patch.breaksTakenToday !== undefined) payload.breaksTakenToday = patch.breaksTakenToday;
    if (patch.breakStartedAtMs !== undefined) payload.breakStartedAtMs = patch.breakStartedAtMs;
    if (patch.breakEndsAtMs !== undefined) payload.breakEndsAtMs = patch.breakEndsAtMs;
    if (patch.preBreakStatus !== undefined) payload.preBreakStatus = patch.preBreakStatus;
    if (patch.clearBreakFields) {
      if (emp.breakStartedAtMs !== undefined) payload.breakStartedAtMs = deleteField();
      if (emp.breakEndsAtMs !== undefined) payload.breakEndsAtMs = deleteField();
      if (emp.preBreakStatus !== undefined) payload.preBreakStatus = deleteField();
    }
    return payload;
  };

  const employeePunchQr: AppContextValue['employeePunchQr'] = async (
    employeeId,
    action,
    scannedToken
  ) => {
    const emp = state.employees.find((e) => e.id === employeeId);
    if (!emp) return { ok: false, error: 'Empleado no encontrado.' };
    if (emp.status === 'Suspendido') {
      return { ok: false, error: 'Tu usuario está suspendido y no puede registrar asistencia.' };
    }

    if (
      typeof scannedToken === 'string' &&
      scannedToken.trim().toUpperCase() !== state.workshopQrToken.trim().toUpperCase()
    ) {
      return {
        ok: false,
        error: 'El código QR escaneado no coincide con el token vigente del taller.',
      };
    }

    const now = new Date();
    const nowMs = now.getTime();
    const dateKey = getColombiaDateKey(now);
    const timeLabel = formatColombiaTime(now);
    const isEntry = action === 'ENTRADA';
    const fallbackStartMs = isEntry ? undefined : findOpenShiftStartMs(state.events, employeeId);
    const eventId = makeId('ev');
    const { event: newEvent, employeePatch } = buildQrPunchPayload({
      employee: emp,
      action,
      timeLabel,
      eventId,
      nowMs,
      dateKey,
      fallbackStartMs,
    });

    try {
      const batch = writeBatch(db);
      batch.set(
        doc(db, 'events', eventId),
        stripUndefined({
          ...newEvent,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
      batch.update(
        doc(db, 'employees', employeeId),
        buildFirestoreEmployeeAttendancePatch(emp, employeePatch)
      );
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `employees/${employeeId}`);
    }

    try {
      await writeAudit(
        `${emp.shortName} (${emp.code})`,
        isEntry ? 'Entrada QR registrada' : 'Salida QR registrada',
        'Asistencia',
        `Marcación QR validada a las ${timeLabel}.`
      );
    } catch (auditErr) {
      console.error('Audit log skipped after QR punch:', auditErr);
    }

    return { ok: true };
  };

  const employeePunchExternal: AppContextValue['employeePunchExternal'] = async (
    employeeId,
    action,
    payload
  ) => {
    const emp = state.employees.find((e) => e.id === employeeId);
    if (!emp) return { ok: false, error: 'Empleado no encontrado.' };
    if (emp.status === 'Suspendido') {
      return { ok: false, error: 'Tu usuario está suspendido y no puede registrar asistencia.' };
    }
    if (payload.pin.trim().length < 4) {
      return { ok: false, error: 'El PIN personal debe tener al menos 4 dígitos.' };
    }

    const now = new Date();
    const nowMs = now.getTime();
    const dateKey = getColombiaDateKey(now);
    const timeLabel = formatColombiaTime(now);
    const isEntry = action === 'ENTRADA';
    const fallbackStartMs = isEntry ? undefined : findOpenShiftStartMs(state.events, employeeId);
    const eventId = makeId('ev');
    const obsId = makeId('obs');
    const {
      event: newEvent,
      observation: newObs,
      employeePatch,
    } = buildExternalPunchPayload({
      employee: emp,
      action,
      project: payload.project,
      location: payload.location,
      observation: payload.observation,
      timeLabel,
      eventId,
      obsId,
      nowMs,
      dateKey,
      fallbackStartMs,
    });

    try {
      const batch = writeBatch(db);
      batch.set(
        doc(db, 'events', eventId),
        stripUndefined({
          ...newEvent,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
      batch.set(
        doc(db, 'observations', obsId),
        stripUndefined({
          ...newObs,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
      batch.update(
        doc(db, 'employees', employeeId),
        buildFirestoreEmployeeAttendancePatch(emp, employeePatch)
      );
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `employees/${employeeId}`);
    }

    try {
      await writeAudit(
        `${emp.shortName} (${emp.code})`,
        isEntry ? 'Entrada exterior PIN' : 'Salida exterior PIN',
        'Asistencia',
        `${payload.project} (${payload.location}) • ${timeLabel}`
      );
    } catch (auditErr) {
      console.error('Audit log skipped after external PIN punch:', auditErr);
    }

    return { ok: true };
  };

  const employeeToggleBreak = useCallback(
    async (
      employeeId: string,
      options?: { autoExpired?: boolean }
    ): Promise<{ ok: boolean; error?: string }> => {
      const emp = state.employees.find((e) => e.id === employeeId);
      if (!emp) return { ok: false, error: 'Empleado no encontrado.' };
      if (emp.status === 'Suspendido') {
        return { ok: false, error: 'Tu usuario está suspendido y no puede registrar pausas.' };
      }

      const now = new Date();
      const nowMs = now.getTime();
      const timeLabel = formatColombiaTime(now);
      const starting = !emp.inBreak;
      const eventId = makeId('ev');

      if (starting) {
        const windowInfo = getBreakWindowState(now, state.schedule, emp);
        if (!windowInfo.canStartBreak) {
          return {
            ok: false,
            error:
              windowInfo.blockedReason ||
              `La pausa activa solo puede iniciarse dentro de la ventana de ${windowInfo.windowMin} minutos.`,
          };
        }

        const durationMin = windowInfo.durationMin;
        const breakEndsAtMs = nowMs + durationMin * 60 * 1000;
        const resumeLabel = formatColombiaTime(new Date(breakEndsAtMs));
        const { event: newEvent, employeePatch } = buildBreakStartPayload({
          employee: emp,
          durationMin,
          nowMs,
          timeLabel,
          resumeLabel,
          eventId,
        });

        try {
          const batch = writeBatch(db);
          batch.set(
            doc(db, 'events', eventId),
            stripUndefined({
              ...newEvent,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            })
          );
          batch.update(
            doc(db, 'employees', employeeId),
            buildFirestoreEmployeeAttendancePatch(emp, employeePatch)
          );
          await batch.commit();
        } catch (error) {
          handleFirestoreError(error, OperationType.WRITE, `employees/${employeeId}`);
        }

        return { ok: true };
      }

      // Finishing break (either manually or automatically when 10 min elapsed)
      const durationMin = Math.max(1, state.schedule.breakDurationMin || 10);
      const autoExpired = Boolean(options?.autoExpired);
      const { event: newEvent, employeePatch } = buildBreakEndPayload({
        employee: emp,
        durationMin,
        autoExpired,
        timeLabel,
        eventId,
      });

      try {
        const batch = writeBatch(db);
        batch.set(
          doc(db, 'events', eventId),
          stripUndefined({
            ...newEvent,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          })
        );
        batch.update(
          doc(db, 'employees', employeeId),
          buildFirestoreEmployeeAttendancePatch(emp, employeePatch)
        );
        await batch.commit();
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, `employees/${employeeId}`);
      }

      return { ok: true };
    },
    [state.employees, state.schedule]
  );

  // Automatic 10-minute break expiration -> resumes shift automatically
  useEffect(() => {
    const activeBreakEmployees = state.employees.filter(
      (e) => e.inBreak && typeof e.breakEndsAtMs === 'number'
    );
    if (activeBreakEmployees.length === 0 || !state.session) return;

    const checkExpiredBreaks = () => {
      const nowMs = Date.now();
      for (const emp of activeBreakEmployees) {
        if (!emp.breakEndsAtMs) continue;

        const isOwnEmployeeClient =
          state.session?.role === 'empleado' &&
          !state.session.isAdminPreview &&
          state.session.employeeId === emp.id;
        const isAdminClient = state.session?.role === 'admin' || Boolean(state.session?.isAdminPreview);

        if (!isOwnEmployeeClient && !isAdminClient) continue;

        // Employee client closes immediately at T_end; Admin client waits 2s grace to avoid duplicate PAUSA_FIN events
        const thresholdMs = isOwnEmployeeClient ? emp.breakEndsAtMs : emp.breakEndsAtMs + 2000;
        if (nowMs >= thresholdMs) {
          const dedupeKey = `${emp.id}:${emp.breakEndsAtMs}`;
          if (autoClosingBreakKeysRef.current.has(dedupeKey)) continue;
          autoClosingBreakKeysRef.current.add(dedupeKey);
          void employeeToggleBreak(emp.id, { autoExpired: true });
        }
      }
    };

    checkExpiredBreaks();
    const id = setInterval(checkExpiredBreaks, 1000);
    return () => clearInterval(id);
  }, [state.employees, state.session, employeeToggleBreak]);

  const employeeSaveObservation = async (employeeId: string, text: string, project?: string) => {
    const emp = state.employees.find((e) => e.id === employeeId);
    if (!emp) return;
    const timeLabel = formatColombiaTime(new Date());
    const obsId = makeId('obs');
    const emailLower = (emp.emailLower || emp.email).toLowerCase();

    const obs: DailyObservation = {
      id: obsId,
      employeeId,
      employeeEmailLower: emailLower,
      employeeName: emp.shortName.slice(0, 120),
      timeLabel,
      dateLabel: 'Hoy',
      project: (project || emp.projectLabel).slice(0, 140),
      text: text.slice(0, 600),
    };

    try {
      await setDoc(
        doc(db, 'observations', obsId),
        stripUndefined({
          ...obs,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `observations/${obsId}`);
    }

    try {
      await writeAudit(
        `${emp.shortName} (${emp.code})`,
        'Observación diaria registrada',
        'Asistencia',
        text
      );
    } catch (auditErr) {
      console.error('Audit log skipped after daily observation:', auditErr);
    }
  };

  // Explicit user-triggered demo seeding (guarded <= 10 docs)
  const seedDemoData = async () => {
    if (state.session?.role !== 'admin') return;
    const demoEmployees = INITIAL_EMPLOYEES.slice(0, 3);
    const demoProjects = INITIAL_PROJECTS.slice(0, 3);

    try {
      const batch = writeBatch(db);
      for (const emp of demoEmployees) {
        const emailLower = emp.email.toLowerCase();
        batch.set(
          doc(db, 'employees', emp.id),
          stripUndefined({
            ...emp,
            emailLower,
            inviteStatus: 'Pendiente',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          })
        );
      }
      for (const proj of demoProjects) {
        batch.set(
          doc(db, 'projects', proj.id),
          stripUndefined({
            ...proj,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          })
        );
      }
      for (const row of INITIAL_PAYROLL.slice(0, 3)) {
        const emp = demoEmployees.find((e) => e.id === row.employeeId);
        batch.set(
          doc(db, 'payroll', row.employeeId),
          stripUndefined({
            ...row,
            employeeEmailLower: (emp?.email || 'carlos.mejia@maderacolors.co').toLowerCase(),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          })
        );
      }
      await batch.commit();

      // Secondary small batch for sample events/overtime/audit
      const batch2 = writeBatch(db);
      for (const ev of INITIAL_EVENTS.slice(0, 3)) {
        const emp = demoEmployees.find((e) => e.id === ev.employeeId);
        batch2.set(
          doc(db, 'events', ev.id),
          stripUndefined({
            ...ev,
            employeeEmailLower: (emp?.email || 'carlos.mejia@maderacolors.co').toLowerCase(),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          })
        );
      }
      for (const ot of INITIAL_OVERTIME.slice(0, 2)) {
        const emp = demoEmployees.find((e) => e.id === ot.employeeId);
        batch2.set(
          doc(db, 'overtimeRequests', ot.id),
          stripUndefined({
            ...ot,
            employeeEmailLower: (emp?.email || 'carlos.mejia@maderacolors.co').toLowerCase(),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          })
        );
      }
      for (const obs of INITIAL_OBSERVATIONS.slice(0, 1)) {
        batch2.set(
          doc(db, 'observations', obs.id),
          stripUndefined({
            ...obs,
            employeeEmailLower: 'julian.restrepo@maderacolors.co',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          })
        );
      }
      for (const aud of INITIAL_AUDIT.slice(0, 2)) {
        batch2.set(
          doc(db, 'audit', aud.id),
          stripUndefined({
            ...aud,
            createdAt: serverTimestamp(),
          })
        );
      }
      await batch2.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'employees');
    }
  };

  return (
    <AppContext.Provider
      value={{
        ...state,
        authReady,
        resolvingSession,
        authError,
        clearAuthError: () => setAuthError(null),
        signInWithGoogle,
        sendMagicEmailLink,
        logout,
        switchToRoleView,
        addEmployee,
        updateEmployee,
        deleteEmployee,
        toggleSuspendEmployee,
        setEmployeeVacation,
        sendEmployeeInvitation,
        revokeEmployeeInvitation,
        addAdminInvitation,
        revokeAdminInvitation,
        reactivateAdminInvitation,
        updateSchedule,
        addException,
        addProject,
        advancePeriodStatus,
        addOvertimeRequest,
        updateOvertimeStatus,
        regenerateQrToken,
        employeePunchQr,
        employeePunchExternal,
        employeeToggleBreak,
        employeeSaveObservation,
        seedDemoData,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useAppStore() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useAppStore must be used within AppProvider');
  return ctx;
}
