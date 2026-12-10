import React, { useEffect, useState } from 'react';
import {
  calculateBaseHourlyRateCop,
  calculateDailyFullShiftRateCop,
  calculateOvertimeTotalCop,
  EmployeeUpsertInput,
  formatCop,
  formatMinutesAsHours,
  getDailyFullShiftHours,
  useAppStore,
} from '../../store/appStore';
import { Employee, InvitationDispatchResult } from '../../types';
import {
  buildWeeklyPayrollSummary,
  CURRENT_WEEK_ISO,
} from '../../utils/weekReports';
import { pickNextSelectedEmployeeId } from '../../utils/employeeActions';
import {
  calculateLiveWorkedSeconds,
  findOpenShiftStartMs,
  formatElapsedClock,
  getColombiaDateKey,
} from '../../utils/attendanceState';
import { EmployeeFormModal } from './EmployeeFormModal';

function addDaysToIsoDate(isoDate: string, deltaDays: number): string {
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return isoDate;
  const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  d.setUTCDate(d.getUTCDate() + deltaDays);
  return d.toISOString().slice(0, 10);
}

interface EmployeesViewProps {
  selectedEmployeeId: string;
  onSelectEmployee: (id: string) => void;
}

type DossierTab =
  | 'personal'
  | 'laboral'
  | 'contratos'
  | 'salarios'
  | 'asistencia'
  | 'extras'
  | 'pausas'
  | 'proyectos'
  | 'observaciones'
  | 'nomina'
  | 'documentos';

const TABS: { id: DossierTab; label: string }[] = [
  { id: 'personal', label: 'Información personal' },
  { id: 'laboral', label: 'Información laboral' },
  { id: 'contratos', label: 'Contratos' },
  { id: 'salarios', label: 'Salarios' },
  { id: 'asistencia', label: 'Asistencia' },
  { id: 'extras', label: 'Horas extras' },
  { id: 'pausas', label: 'Pausas activas' },
  { id: 'proyectos', label: 'Proyectos' },
  { id: 'observaciones', label: 'Observaciones' },
  { id: 'nomina', label: 'Nómina' },
  { id: 'documentos', label: 'Documentos' },
];

export function EmployeesView({ selectedEmployeeId, onSelectEmployee }: EmployeesViewProps) {
  const {
    employees,
    invitations,
    events,
    observations,
    overtimeRequests,
    payrollRows,
    projects,
    schedule,
    addEmployee,
    updateEmployee,
    deleteEmployee,
    toggleSuspendEmployee,
    setEmployeeVacation,
    sendEmployeeInvitation,
    revokeEmployeeInvitation,
    seedDemoData,
  } = useAppStore();

  const [search, setSearch] = useState('');
  const [activeTab, setActiveTab] = useState<DossierTab>('personal');
  const [modalMode, setModalMode] = useState<'create' | 'edit' | null>(null);
  const [sendingInvite, setSendingInvite] = useState(false);
  const [inviteDialog, setInviteDialog] = useState<InvitationDispatchResult | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [vacationModalOpen, setVacationModalOpen] = useState(false);
  const [vacDays, setVacDays] = useState<number>(7);
  const [vacStart, setVacStart] = useState<string>('2026-12-08');
  const [vacEnd, setVacEnd] = useState<string>('2026-12-14');
  const [savingVacation, setSavingVacation] = useState(false);
  const [deleteConfirmEmployee, setDeleteConfirmEmployee] = useState<Employee | null>(null);
  const [deletingEmployee, setDeletingEmployee] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  useEffect(() => {
    const handler = () => setModalMode('create');
    window.addEventListener('mc-open-new-employee', handler);
    return () => window.removeEventListener('mc-open-new-employee', handler);
  }, []);

  const filteredDirectory = employees.filter((e) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      e.fullName.toLowerCase().includes(q) ||
      e.code.toLowerCase().includes(q) ||
      e.documentId.toLowerCase().includes(q) ||
      e.roleTitle.toLowerCase().includes(q) ||
      e.email.toLowerCase().includes(q)
    );
  });

  const selected: Employee | undefined =
    employees.find((e) => e.id === selectedEmployeeId) || employees[0];

  const handleCreateEmployee = async (input: EmployeeUpsertInput, sendInvite: boolean) => {
    const { employee: created, inviteResult } = await addEmployee(input, { sendInvite });
    onSelectEmployee(created.id);
    setModalMode(null);
    if (inviteResult) {
      setCopiedLink(false);
      setInviteDialog(inviteResult);
    }
  };

  const handleSaveEdit = async (id: string, patch: Partial<Employee>) => {
    await updateEmployee(id, patch);
    setModalMode(null);
  };

  const handleSendInviteForSelected = async () => {
    if (!selected) return;
    setSendingInvite(true);
    try {
      const result = await sendEmployeeInvitation(selected.id, selected.email, selected);
      setCopiedLink(false);
      setInviteDialog(result);
    } finally {
      setSendingInvite(false);
    }
  };

  const handleConfirmDeleteEmployee = async () => {
    if (!deleteConfirmEmployee || deletingEmployee) return;
    setDeletingEmployee(true);
    setDeleteError(null);
    const targetId = deleteConfirmEmployee.id;
    const nextSelectedId = pickNextSelectedEmployeeId(employees, targetId);
    try {
      await deleteEmployee(targetId);
      setDeleteConfirmEmployee(null);
      if (nextSelectedId) {
        onSelectEmployee(nextSelectedId);
      }
    } catch (err) {
      setDeleteError(
        err instanceof Error ? err.message : 'No fue posible eliminar el empleado.'
      );
    } finally {
      setDeletingEmployee(false);
    }
  };

  const selectedInvites = selected
    ? invitations.filter((i) => i.employeeId === selected.id)
    : [];
  const latestInvite = selectedInvites[selectedInvites.length - 1];
  const effectiveInviteStatus = latestInvite?.status || selected?.inviteStatus || 'Pendiente';

  if (!selected) {
    return (
      <>
        <section className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-xl flex flex-col items-center text-center gap-gutter-md">
          <span className="material-symbols-outlined text-[48px] text-light-primary">group_add</span>
          <div className="max-w-md">
            <h2 className="font-headline text-headline-md text-light-on-surface">
              Aún no hay empleados registrados
            </h2>
            <p className="font-body text-body-md text-light-on-surface-variant mt-1">
              Registra a tu primer colaborador con su correo electrónico para generar y enviar su invitación de acceso a la aplicación.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-gutter-sm">
            <button
              type="button"
              onClick={() => setModalMode('create')}
              className="inline-flex items-center gap-gutter-xs px-gutter-lg py-2.5 rounded-md bg-light-primary text-light-on-primary font-body text-label-lg hover:bg-light-primary-container"
            >
              <span className="material-symbols-outlined text-title-md">person_add</span>
              <span>Registrar e invitar empleado</span>
            </button>
            <button
              type="button"
              disabled={seeding}
              onClick={async () => {
                setSeeding(true);
                try {
                  await seedDemoData();
                } finally {
                  setSeeding(false);
                }
              }}
              className="inline-flex items-center gap-gutter-xs px-gutter-md py-2.5 rounded-md border border-light-outline-variant text-light-on-surface font-body text-label-md hover:bg-light-surface-container-low disabled:opacity-60"
            >
              <span>{seeding ? 'Cargando datos...' : 'Cargar empleados de demostración'}</span>
            </button>
          </div>
        </section>

        <EmployeeFormModal
          open={modalMode !== null}
          mode={modalMode === 'edit' ? 'edit' : 'create'}
          onClose={() => setModalMode(null)}
          onSubmitCreate={handleCreateEmployee}
          onSubmitEdit={handleSaveEdit}
        />
      </>
    );
  }

  const empEvents = events.filter((ev) => ev.employeeId === selected.id);
  const empObs = observations.filter((o) => o.employeeId === selected.id);
  const empOvertime = overtimeRequests.filter((ot) => ot.employeeId === selected.id);
  const weeklySummary = buildWeeklyPayrollSummary(
    CURRENT_WEEK_ISO,
    [selected],
    overtimeRequests,
    schedule,
    payrollRows
  );
  const empWeeklyEntry = weeklySummary.entries[0];
  const empPayroll = empWeeklyEntry?.row;

  const renderStatusPill = (status: Employee['status']) => {
    if (status === 'Activo') {
      return (
        <span className="px-gutter-sm py-1 rounded-full bg-success text-on-success font-body text-label-md shrink-0">
          Activo
        </span>
      );
    }
    if (status === 'Vacaciones') {
      return (
        <span className="px-gutter-sm py-1 rounded-full bg-light-primary-container text-light-on-primary font-body text-label-md shrink-0">
          Vacaciones
        </span>
      );
    }
    if (status === 'Incapacidad') {
      return (
        <span className="px-gutter-sm py-1 rounded-full bg-light-secondary-container text-light-on-secondary-container font-body text-label-md shrink-0">
          Incapacidad
        </span>
      );
    }
    return (
      <span className="px-gutter-sm py-1 rounded-full bg-light-error-container text-light-on-error-container font-body text-label-md shrink-0">
        Suspendido
      </span>
    );
  };

  const openVacationModal = () => {
    if (!selected) return;
    const days = selected.vacationDays && selected.vacationDays > 0 ? selected.vacationDays : 7;
    const start = selected.vacationStartDate || '2026-12-08';
    const end = selected.vacationEndDate || addDaysToIsoDate(start, Math.max(0, days - 1));
    setVacDays(days);
    setVacStart(start);
    setVacEnd(end);
    setVacationModalOpen(true);
  };

  return (
    <>
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-gutter-lg items-start">
        {/* Left 4 Columns: Employee Directory */}
        <section
          aria-label="Directorio de empleados"
          className="xl:col-span-4 min-w-0 rounded-md bg-light-surface-container-lowest border border-light-outline-variant flex flex-col"
        >
          <header className="p-gutter-md border-b border-light-outline-variant flex flex-col gap-gutter-sm">
            <div className="flex items-center justify-between gap-gutter-sm">
              <h2 className="font-headline text-headline-md text-light-on-surface">
                Directorio
              </h2>
              <span className="px-gutter-sm py-1 rounded-full bg-light-surface-variant text-light-on-surface-variant font-mono text-label-md tabular-nums">
                {employees.filter((e) => e.status === 'Activo').length} / {employees.length}
              </span>
            </div>

            <label className="relative flex items-center">
              <span
                className="material-symbols-outlined absolute left-3 text-light-on-surface-variant text-title-md pointer-events-none"
                aria-hidden="true"
              >
                search
              </span>
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar por nombre, cédula o código"
                className="w-full min-h-[40px] pl-10 pr-gutter-md py-2 rounded bg-light-surface-container-low border border-light-outline-variant text-light-on-surface font-body text-body-md placeholder:text-light-on-surface-variant focus:outline-none focus:border-light-primary focus:ring-1 focus:ring-light-primary"
              />
            </label>
          </header>

          <div className="divide-y divide-light-outline-variant">
            {filteredDirectory.map((emp) => {
              const isSelected = emp.id === selected.id;
              return (
                <button
                  key={emp.id}
                  type="button"
                  onClick={() => onSelectEmployee(emp.id)}
                  className={`w-full text-left p-gutter-md flex items-center justify-between gap-gutter-sm transition-colors duration-150 ${
                    isSelected
                      ? 'bg-light-surface-variant/60 ring-1 ring-inset ring-light-primary/40'
                      : 'hover:bg-light-surface-container-low'
                  }`}
                >
                  <div className="flex items-center gap-gutter-sm min-w-0 flex-1">
                    <span
                      className={`w-10 h-10 rounded-full flex items-center justify-center font-body text-label-lg shrink-0 ${
                        isSelected
                          ? 'bg-light-primary text-light-on-primary'
                          : 'bg-light-surface-container-high text-light-on-surface'
                      }`}
                    >
                      {emp.initials}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="font-body text-label-lg text-light-on-surface truncate">
                        {emp.shortName}
                      </p>
                      <p className="font-body text-body-sm text-light-on-surface-variant truncate">
                        {emp.code} • {emp.roleTitle}
                      </p>
                    </div>
                  </div>
                  {renderStatusPill(emp.status)}
                </button>
              );
            })}
            {filteredDirectory.length === 0 && (
              <div className="p-gutter-lg text-center font-body text-body-md text-light-on-surface-variant">
                No se encontraron empleados para &ldquo;{search}&rdquo;.
              </div>
            )}
          </div>
        </section>

        {/* Right 8 Columns: Individual Employee File */}
        <section
          aria-label="Expediente individual del empleado"
          className="xl:col-span-8 min-w-0 flex flex-col gap-gutter-md"
        >
          {/* Employee Summary Header Card */}
          <article className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-md sm:p-gutter-lg flex flex-col gap-gutter-md overflow-hidden">
            <header className="flex flex-col gap-gutter-md">
              <div className="flex items-start gap-gutter-sm sm:gap-gutter-md min-w-0">
                <span className="w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-light-primary text-light-on-primary flex items-center justify-center font-headline text-title-lg sm:text-headline-md shrink-0">
                  {selected.initials}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5 sm:gap-gutter-sm">
                    <h2 className="font-headline text-headline-md sm:text-headline-lg text-light-on-surface break-words">
                      {selected.shortName}
                    </h2>
                    {renderStatusPill(selected.status)}
                    <span
                      className={`px-gutter-sm py-1 rounded-full font-body text-label-sm ${
                        effectiveInviteStatus === 'Aceptada'
                          ? 'bg-success/15 text-success'
                          : effectiveInviteStatus === 'Enviada'
                          ? 'bg-light-secondary-container text-light-on-secondary-container'
                          : effectiveInviteStatus === 'Revocada'
                          ? 'bg-light-error-container text-light-on-error-container'
                          : 'bg-light-surface-variant text-light-on-surface-variant'
                      }`}
                    >
                      {effectiveInviteStatus === 'Aceptada'
                        ? 'Invitación aceptada'
                        : effectiveInviteStatus === 'Enviada'
                        ? 'Invitación enviada'
                        : effectiveInviteStatus === 'Revocada'
                        ? 'Acceso revocado'
                        : 'Sin invitar'}
                    </span>
                  </div>
                  <p className="font-body text-body-md text-light-on-surface-variant mt-gutter-xs break-words">
                    Código {selected.code} • {selected.roleTitle} •{' '}
                    <span className="break-all">{selected.email}</span>
                  </p>
                </div>
              </div>

              <div className="w-full pt-gutter-sm border-t border-light-outline-variant/70 grid grid-cols-2 lg:flex lg:flex-wrap items-stretch lg:items-center gap-2">
                <button
                  type="button"
                  disabled={sendingInvite}
                  onClick={handleSendInviteForSelected}
                  className="col-span-2 lg:w-auto inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[40px] rounded-md bg-light-primary text-light-on-primary font-body text-label-md hover:bg-light-primary-container disabled:opacity-70 transition-colors"
                >
                  <span className="material-symbols-outlined text-title-md shrink-0" aria-hidden="true">
                    mail
                  </span>
                  <span className="truncate">
                    {sendingInvite
                      ? 'Enviando...'
                      : effectiveInviteStatus === 'Enviada' || effectiveInviteStatus === 'Aceptada'
                      ? 'Reenviar invitación'
                      : 'Enviar invitación'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setModalMode('edit')}
                  className="w-full lg:w-auto min-w-0 inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[40px] rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface font-body text-label-md hover:bg-light-surface-container-low transition-colors"
                >
                  <span className="material-symbols-outlined text-title-md shrink-0" aria-hidden="true">
                    edit
                  </span>
                  <span className="sm:hidden truncate">Editar</span>
                  <span className="hidden sm:inline">Editar expediente</span>
                </button>
                <button
                  type="button"
                  onClick={openVacationModal}
                  className={`w-full lg:w-auto min-w-0 inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[40px] rounded-md font-body text-label-md transition-colors ${
                    selected.status === 'Vacaciones'
                      ? 'bg-light-primary-container text-light-on-primary'
                      : 'bg-light-secondary-container text-light-on-secondary-container hover:opacity-90'
                  }`}
                >
                  <span className="material-symbols-outlined text-title-md shrink-0" aria-hidden="true">
                    beach_access
                  </span>
                  <span className="sm:hidden truncate">
                    {selected.status === 'Vacaciones' ? 'En vacaciones' : 'Vacaciones'}
                  </span>
                  <span className="hidden sm:inline">
                    {selected.status === 'Vacaciones' ? 'Vacaciones activas' : 'Vacaciones'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => toggleSuspendEmployee(selected.id)}
                  className="w-full lg:w-auto min-w-0 inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[40px] rounded-md bg-light-error-container text-light-on-error-container font-body text-label-md hover:opacity-90 transition-colors"
                >
                  <span className="material-symbols-outlined text-title-md shrink-0" aria-hidden="true">
                    {selected.status === 'Suspendido' ? 'check_circle' : 'block'}
                  </span>
                  <span className="truncate">
                    {selected.status === 'Suspendido' ? 'Reactivar' : 'Suspender'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDeleteError(null);
                    setDeleteConfirmEmployee(selected);
                  }}
                  aria-label={`Eliminar a ${selected.shortName}`}
                  className="w-full lg:w-auto min-w-0 inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[40px] rounded-md border border-light-error/40 bg-light-surface-container-lowest text-light-error font-body text-label-md hover:bg-light-error-container transition-colors"
                >
                  <span className="material-symbols-outlined text-title-md shrink-0" aria-hidden="true">
                    delete
                  </span>
                  <span className="truncate">Eliminar</span>
                </button>
              </div>
            </header>

            {selected.status === 'Vacaciones' && (
              <div className="rounded bg-light-secondary-container/40 border border-light-secondary/40 p-gutter-md flex flex-wrap items-center justify-between gap-gutter-sm">
                <div className="flex items-start gap-gutter-sm min-w-0 flex-1">
                  <span className="material-symbols-outlined text-light-primary text-title-lg mt-0.5 shrink-0" aria-hidden="true">
                    beach_access
                  </span>
                  <div className="min-w-0">
                    <p className="font-body text-label-lg text-light-on-surface">
                      En vacaciones • {selected.vacationDays || 7} días ({selected.vacationStartDate || '—'} al {selected.vacationEndDate || '—'})
                    </p>
                    <p className="font-body text-body-sm text-light-on-surface-variant">
                      Recibe su pago semanal completo de <strong>{formatCop(selected.salaryCop)} COP</strong> todos los viernes sin descuento ($0 deducciones).
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-gutter-xs w-full sm:w-auto">
                  <button
                    type="button"
                    onClick={openVacationModal}
                    className="flex-1 sm:flex-none px-3 py-1.5 rounded border border-light-outline-variant bg-light-surface-container-lowest font-body text-label-sm text-light-on-surface hover:bg-light-surface-container"
                  >
                    Editar duración
                  </button>
                  <button
                    type="button"
                    onClick={() => void setEmployeeVacation(selected.id, { enabled: false })}
                    className="flex-1 sm:flex-none px-3 py-1.5 rounded bg-light-primary text-light-on-primary font-body text-label-sm hover:bg-light-primary-container"
                  >
                    Finalizar vacaciones
                  </button>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-sm pt-gutter-md border-t border-light-outline-variant">
              <div className="rounded bg-light-surface-container-low p-gutter-sm">
                <p className="font-body text-body-sm text-light-on-surface-variant">Contrato vigente</p>
                <p className="font-body text-label-lg text-light-on-surface mt-gutter-xs">
                  {selected.contractType}
                </p>
              </div>
              <div className="rounded bg-light-surface-container-low p-gutter-sm">
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  Salario semanal vigente (viernes)
                </p>
                <p className="font-mono text-mono-md text-light-on-surface tabular-nums mt-gutter-xs">
                  {formatCop(selected.salaryCop)} COP / sem
                </p>
                <p className="font-body text-body-sm text-light-on-surface-variant mt-0.5 tabular-nums">
                  {getDailyFullShiftHours(schedule)}h/día: {formatCop(calculateDailyFullShiftRateCop(selected.salaryCop, schedule))} • {formatCop(calculateBaseHourlyRateCop(selected.salaryCop, schedule))}/h
                </p>
              </div>
              <div className="rounded bg-light-surface-container-low p-gutter-sm">
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  Jornada asignada
                </p>
                <p className="font-body text-label-lg text-light-on-surface mt-gutter-xs">
                  {selected.assignedSchedule}
                </p>
              </div>
            </div>
          </article>

          {/* 11-Tab Record Navigation */}
          <div className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant">
            <nav
              aria-label="Pestañas del expediente"
              className="p-gutter-sm border-b border-light-outline-variant flex flex-wrap gap-gutter-xs"
            >
              {TABS.map((t) => {
                const active = activeTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setActiveTab(t.id)}
                    className={`px-3 py-1.5 rounded font-body text-label-md whitespace-nowrap transition-colors ${
                      active
                        ? 'bg-light-primary text-light-on-primary'
                        : 'bg-light-surface-container-low text-light-on-surface-variant hover:bg-light-surface-container'
                    }`}
                  >
                    {t.label}
                  </button>
                );
              })}
            </nav>

            {/* Tab Panels */}
            {activeTab === 'personal' && (
              <div className="p-gutter-lg flex flex-col gap-gutter-md">
                <h3 className="font-headline text-headline-md text-light-on-surface">
                  Datos personales
                </h3>
                <dl className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
                  <div className="rounded bg-light-surface-container-low p-gutter-sm">
                    <dt className="font-body text-body-sm text-light-on-surface-variant">
                      Nombres y apellidos
                    </dt>
                    <dd className="font-body text-body-lg text-light-on-surface mt-gutter-xs">
                      {selected.fullName}
                    </dd>
                  </div>
                  <div className="rounded bg-light-surface-container-low p-gutter-sm">
                    <dt className="font-body text-body-sm text-light-on-surface-variant">
                      Identificación
                    </dt>
                    <dd className="font-mono text-mono-md text-light-on-surface tabular-nums mt-gutter-xs">
                      {selected.documentId}
                    </dd>
                  </div>
                  <div className="rounded bg-light-surface-container-low p-gutter-sm">
                    <dt className="font-body text-body-sm text-light-on-surface-variant">
                      Fecha de nacimiento
                    </dt>
                    <dd className="font-body text-body-lg text-light-on-surface mt-gutter-xs">
                      {selected.birthDate}
                    </dd>
                  </div>
                  <div className="rounded bg-light-surface-container-low p-gutter-sm">
                    <dt className="font-body text-body-sm text-light-on-surface-variant">
                      Teléfono móvil
                    </dt>
                    <dd className="font-mono text-mono-md text-light-on-surface tabular-nums mt-gutter-xs">
                      {selected.phone}
                    </dd>
                  </div>
                  <div className="rounded bg-light-surface-container-low p-gutter-sm">
                    <dt className="font-body text-body-sm text-light-on-surface-variant">
                      Correo electrónico
                    </dt>
                    <dd className="font-body text-body-lg text-light-on-surface mt-gutter-xs">
                      {selected.email}
                    </dd>
                  </div>
                  <div className="rounded bg-light-surface-container-low p-gutter-sm">
                    <dt className="font-body text-body-sm text-light-on-surface-variant">
                      Dirección de residencia
                    </dt>
                    <dd className="font-body text-body-lg text-light-on-surface mt-gutter-xs">
                      {selected.address}
                    </dd>
                  </div>
                  <div className="md:col-span-2 rounded bg-light-surface-container-low p-gutter-sm">
                    <dt className="font-body text-body-sm text-light-on-surface-variant">
                      Contacto de emergencia
                    </dt>
                    <dd className="font-body text-body-lg text-light-on-surface mt-gutter-xs">
                      {selected.emergencyContact}
                    </dd>
                  </div>
                </dl>
              </div>
            )}

            {activeTab === 'laboral' && (
              <div className="p-gutter-lg flex flex-col gap-gutter-md">
                <h3 className="font-headline text-headline-md text-light-on-surface">
                  Información laboral y contractual
                </h3>
                <dl className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
                  <div className="rounded bg-light-surface-container-low p-gutter-sm">
                    <dt className="font-body text-body-sm text-light-on-surface-variant">
                      Código interno
                    </dt>
                    <dd className="font-mono text-mono-md text-light-on-surface mt-gutter-xs">
                      {selected.code}
                    </dd>
                  </div>
                  <div className="rounded bg-light-surface-container-low p-gutter-sm">
                    <dt className="font-body text-body-sm text-light-on-surface-variant">
                      Cargo y departamento
                    </dt>
                    <dd className="font-body text-body-lg text-light-on-surface mt-gutter-xs">
                      {selected.roleTitle} • {selected.department}
                    </dd>
                  </div>
                  <div className="rounded bg-light-surface-container-low p-gutter-sm">
                    <dt className="font-body text-body-sm text-light-on-surface-variant">
                      Fecha de contratación
                    </dt>
                    <dd className="font-body text-body-lg text-light-on-surface mt-gutter-xs">
                      {selected.hireDate}
                    </dd>
                  </div>
                  <div className="rounded bg-light-surface-container-low p-gutter-sm">
                    <dt className="font-body text-body-sm text-light-on-surface-variant">
                      Modalidad de remuneración
                    </dt>
                    <dd className="font-body text-body-lg text-light-on-surface mt-gutter-xs">
                      Salario {selected.remunerationType.toLowerCase()} + horas extras
                    </dd>
                  </div>
                  <div className="rounded bg-light-surface-container-low p-gutter-sm">
                    <dt className="font-body text-body-sm text-light-on-surface-variant">
                      Usuario de acceso
                    </dt>
                    <dd className="font-mono text-mono-md text-light-on-surface mt-gutter-xs">
                      {selected.username}
                    </dd>
                  </div>
                  <div className="rounded bg-light-surface-container-low p-gutter-sm">
                    <dt className="font-body text-body-sm text-light-on-surface-variant">
                      PIN personal exterior
                    </dt>
                    <dd className="font-mono text-mono-md text-light-on-surface mt-gutter-xs">
                      •••• ({selected.pin})
                    </dd>
                  </div>
                </dl>
              </div>
            )}

            {activeTab === 'contratos' && (
              <div className="p-gutter-lg flex flex-col gap-gutter-md">
                <h3 className="font-headline text-headline-md text-light-on-surface">
                  Contratos registrados
                </h3>
                <div className="divide-y divide-light-outline-variant rounded border border-light-outline-variant">
                  {selected.contracts.map((c) => (
                    <div key={c.id} className="p-gutter-md flex flex-col gap-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-body text-label-lg text-light-on-surface">{c.type}</p>
                        <span
                          className={`px-gutter-sm py-1 rounded-full font-body text-label-md ${
                            c.status === 'Vigente'
                              ? 'bg-success text-on-success'
                              : 'bg-light-surface-variant text-light-on-surface-variant'
                          }`}
                        >
                          {c.status}
                        </span>
                      </div>
                      <p className="font-body text-body-sm text-light-on-surface-variant">
                        Inicio: {c.startDate} {c.endDate ? `• Fin: ${c.endDate}` : ''}
                      </p>
                      <p className="font-body text-body-md text-light-on-surface mt-1">{c.notes}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {activeTab === 'salarios' && (
              <div className="p-gutter-lg flex flex-col gap-gutter-md">
                <div>
                  <h3 className="font-headline text-headline-md text-light-on-surface">
                    Historial salarial semanal con vigencia
                  </h3>
                  <p className="font-body text-body-sm text-light-on-surface-variant mt-0.5">
                    Pago semanal todos los viernes considerando jornada completa de {getDailyFullShiftHours(schedule)}h (mañana y tarde).
                  </p>
                </div>
                <div className="divide-y divide-light-outline-variant rounded border border-light-outline-variant">
                  {selected.salaryHistory.map((s) => (
                    <div
                      key={s.id}
                      className="p-gutter-md flex items-center justify-between gap-gutter-sm"
                    >
                      <div>
                        <p className="font-mono text-mono-md text-light-on-surface tabular-nums">
                          {formatCop(s.amountCop)} COP / sem
                        </p>
                        <p className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                          {s.effectiveRange} • Día ({getDailyFullShiftHours(schedule)}h): {formatCop(calculateDailyFullShiftRateCop(s.amountCop, schedule))} • Hora: {formatCop(calculateBaseHourlyRateCop(s.amountCop, schedule))}/h
                        </p>
                      </div>
                      <span
                        className={`px-gutter-sm py-1 rounded-full font-body text-label-md ${
                          s.status === 'Vigente'
                            ? 'bg-success text-on-success'
                            : 'bg-light-surface-variant text-light-on-surface-variant'
                        }`}
                      >
                        {s.status}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {activeTab === 'asistencia' && (
              <div className="p-gutter-lg flex flex-col gap-gutter-md">
                <div className="flex items-center justify-between">
                  <h3 className="font-headline text-headline-md text-light-on-surface">
                    Registros de asistencia recientes
                  </h3>
                  <span className="font-mono text-mono-sm text-light-primary tabular-nums">
                    {(() => {
                      const live = calculateLiveWorkedSeconds(
                        selected,
                        Date.now(),
                        getColombiaDateKey(new Date()),
                        findOpenShiftStartMs(events, selected.id)
                      );
                      return live.isRunning
                        ? `Hoy (en curso): ${formatElapsedClock(live.totalSeconds)}`
                        : `Hoy: ${formatMinutesAsHours(live.completedMinutes)}`;
                    })()}
                  </span>
                </div>
                {empEvents.length > 0 ? (
                  <div className="divide-y divide-light-outline-variant rounded border border-light-outline-variant">
                    {empEvents.map((ev) => (
                      <div key={ev.id} className="p-gutter-md flex items-center justify-between gap-2">
                        <div>
                          <p className="font-body text-label-lg text-light-on-surface">{ev.title}</p>
                          <p className="font-body text-body-sm text-light-on-surface-variant">
                            {ev.subtitle}
                          </p>
                        </div>
                        <span className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
                          {ev.timeLabel}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="font-body text-body-md text-light-on-surface-variant">
                    No hay marcaciones registradas en la jornada actual para {selected.shortName}.
                  </p>
                )}
              </div>
            )}

            {activeTab === 'extras' && (
              <div className="p-gutter-lg flex flex-col gap-gutter-md">
                <h3 className="font-headline text-headline-md text-light-on-surface">
                  Historial de horas extras
                </h3>
                {empOvertime.length > 0 ? (
                  <div className="divide-y divide-light-outline-variant rounded border border-light-outline-variant">
                    {empOvertime.map((ot) => {
                      const otCop = calculateOvertimeTotalCop(
                        selected.salaryCop,
                        ot.category,
                        ot.hours,
                        schedule
                      );
                      return (
                        <div key={ot.id} className="p-gutter-md flex items-center justify-between gap-2">
                          <div>
                            <p className="font-body text-label-lg text-light-on-surface">
                              {ot.category} • {ot.hours}h
                            </p>
                            <p className="font-body text-body-sm text-light-on-surface-variant">
                              {ot.dateLabel} • {ot.project}
                            </p>
                          </div>
                          <div className="flex items-center gap-gutter-sm shrink-0">
                            <span className="font-mono text-mono-sm text-light-on-surface tabular-nums">
                              {formatCop(otCop)}
                            </span>
                            <span
                              className={`px-gutter-sm py-1 rounded-full font-body text-label-md ${
                                ot.status === 'Aprobada'
                                  ? 'bg-success text-on-success'
                                  : ot.status === 'Pendiente'
                                  ? 'bg-light-secondary-container text-light-on-secondary-container'
                                  : 'bg-light-error-container text-light-on-error-container'
                              }`}
                            >
                              {ot.status}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="font-body text-body-md text-light-on-surface-variant">
                    Sin solicitudes de horas extras en el período vigente.
                  </p>
                )}
              </div>
            )}

            {activeTab === 'pausas' && (
              <div className="p-gutter-lg flex flex-col gap-gutter-md">
                <h3 className="font-headline text-headline-md text-light-on-surface">
                  Cumplimiento de pausas activas
                </h3>
                <div className="rounded bg-light-surface-container-low p-gutter-md flex items-center justify-between">
                  <div>
                    <p className="font-body text-label-lg text-light-on-surface">
                      Pausas registradas hoy
                    </p>
                    <p className="font-body text-body-sm text-light-on-surface-variant">
                      No descontables del tiempo trabajado • {schedule.breakDurationMin} min c/u (ventana {schedule.breakWindowMin} min)
                    </p>
                  </div>
                  <span className="font-mono text-mono-lg text-light-primary tabular-nums">
                    {selected.breaksTakenToday} / 2
                  </span>
                </div>
              </div>
            )}

            {activeTab === 'proyectos' && (
              <div className="p-gutter-lg flex flex-col gap-gutter-md">
                <h3 className="font-headline text-headline-md text-light-on-surface">
                  Proyectos asignados
                </h3>
                <div className="divide-y divide-light-outline-variant rounded border border-light-outline-variant">
                  {projects.slice(0, 3).map((p) => (
                    <div key={p.id} className="p-gutter-md flex items-center justify-between gap-2">
                      <div>
                        <p className="font-body text-label-lg text-light-on-surface">{p.name}</p>
                        <p className="font-body text-body-sm text-light-on-surface-variant">
                          {p.location}
                        </p>
                      </div>
                      <span className="px-gutter-sm py-1 rounded-full bg-light-surface-variant text-light-on-surface-variant font-body text-label-md">
                        {p.type}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {activeTab === 'observaciones' && (
              <div className="p-gutter-lg flex flex-col gap-gutter-md">
                <h3 className="font-headline text-headline-md text-light-on-surface">
                  Observaciones del expediente
                </h3>
                {empObs.length > 0 ? (
                  <div className="flex flex-col gap-gutter-sm">
                    {empObs.map((o) => (
                      <div key={o.id} className="rounded bg-light-surface-container-low p-gutter-md">
                        <p className="font-body text-body-sm text-light-on-surface-variant">
                          {o.dateLabel} • {o.timeLabel}
                        </p>
                        <p className="font-body text-body-md text-light-on-surface mt-1">{o.text}</p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="font-body text-body-md text-light-on-surface-variant">
                    No hay observaciones recientes registradas para este empleado.
                  </p>
                )}
              </div>
            )}

            {activeTab === 'nomina' && (
              <div className="p-gutter-lg flex flex-col gap-gutter-md">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-headline text-headline-md text-light-on-surface">
                    Resumen semanal (Pago {weeklySummary.payPeriod.paydayLabel})
                  </h3>
                  <span className="font-body text-body-sm text-light-on-surface-variant">
                    {weeklySummary.payPeriod.cutoffRangeLabel}
                  </span>
                </div>
                {empPayroll && empPayroll.netCop > 0 ? (
                  <>
                    <div className="grid grid-cols-2 md:grid-cols-5 gap-gutter-sm">
                      <div className="rounded bg-light-surface-container-low p-gutter-sm">
                        <p className="font-body text-body-sm text-light-on-surface-variant">Ordinario</p>
                        <p className="font-mono text-mono-md text-light-on-surface tabular-nums mt-1">
                          {formatCop(empPayroll.ordinaryCop)}
                        </p>
                      </div>
                      <div className="rounded bg-light-surface-container-low p-gutter-sm">
                        <p className="font-body text-body-sm text-light-on-surface-variant">Extras Lun–Vie</p>
                        <p className="font-mono text-mono-md text-light-on-surface tabular-nums mt-1">
                          {formatCop(empPayroll.overtimeCop)}
                        </p>
                      </div>
                      <div className="rounded bg-light-surface-container-low p-gutter-sm">
                        <p className="font-body text-body-sm text-light-on-surface-variant">Fin sem. sumado</p>
                        <p className="font-mono text-mono-md text-light-on-surface tabular-nums mt-1">
                          {formatCop(empPayroll.weekendCop)}
                        </p>
                      </div>
                      <div className="rounded bg-light-surface-container-low p-gutter-sm">
                        <p className="font-body text-body-sm text-light-on-surface-variant">
                          {selected.status === 'Vacaciones' ? 'Deducciones (Vacaciones)' : 'Deducciones'}
                        </p>
                        <p className="font-mono text-mono-md text-light-error tabular-nums mt-1">
                          {empPayroll.deductionsCop > 0 ? `-${formatCop(empPayroll.deductionsCop)}` : '$0 (Sin descuento)'}
                        </p>
                      </div>
                      <div className="rounded bg-light-primary text-light-on-primary p-gutter-sm">
                        <p className="font-body text-body-sm text-light-on-primary-container">Neto viernes</p>
                        <p className="font-mono text-mono-md tabular-nums mt-1">
                          {formatCop(empPayroll.netCop)}
                        </p>
                      </div>
                    </div>
                    {empWeeklyEntry && empWeeklyEntry.deferredWeekendMinutes > 0 && (
                      <p className="font-body text-body-sm text-light-on-surface-variant">
                        +{formatMinutesAsHours(empWeeklyEntry.deferredWeekendMinutes)} de fin de semana ({formatCop(empWeeklyEntry.deferredWeekendCop)}) pasan al pago del {weeklySummary.payPeriod.nextPaydayLabel}.
                      </p>
                    )}
                  </>
                ) : (
                  <p className="font-body text-body-md text-light-on-surface-variant">
                    Sin liquidación activa en este período (estado {selected.status}).
                  </p>
                )}
              </div>
            )}

            {activeTab === 'documentos' && (
              <div className="p-gutter-lg flex flex-col gap-gutter-md">
                <h3 className="font-headline text-headline-md text-light-on-surface">
                  Documentos digitales
                </h3>
                <div className="divide-y divide-light-outline-variant rounded border border-light-outline-variant">
                  {selected.documents.map((doc) => (
                    <div key={doc.id} className="p-gutter-md flex items-center justify-between gap-2">
                      <div className="flex items-center gap-gutter-sm min-w-0">
                        <span className="material-symbols-outlined text-light-primary text-title-lg">
                          description
                        </span>
                        <div className="min-w-0">
                          <p className="font-body text-label-lg text-light-on-surface truncate">
                            {doc.name}
                          </p>
                          <p className="font-body text-body-sm text-light-on-surface-variant">
                            {doc.category} • Cargado {doc.uploadedAt}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`px-gutter-sm py-1 rounded-full font-body text-label-md shrink-0 ${
                          doc.verified
                            ? 'bg-success text-on-success'
                            : 'bg-light-secondary-container text-light-on-secondary-container'
                        }`}
                      >
                        {doc.verified ? 'Verificado' : 'Pendiente'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>
      </div>

      <EmployeeFormModal
        open={modalMode !== null}
        mode={modalMode === 'edit' ? 'edit' : 'create'}
        employee={modalMode === 'edit' ? selected : undefined}
        onClose={() => setModalMode(null)}
        onSubmitCreate={handleCreateEmployee}
        onSubmitEdit={handleSaveEdit}
      />

      {/* Invitation Dispatch Result Modal */}
      {inviteDialog && (
        <div
          className="fixed inset-0 z-40 bg-light-scrim/50 flex items-center justify-center p-gutter-md"
          role="dialog"
          aria-modal="true"
          aria-labelledby="invite-dialog-title"
        >
          <div className="w-full max-w-lg rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
            <header className="flex items-start justify-between gap-gutter-sm">
              <div className="flex items-center gap-gutter-sm">
                <span
                  className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${
                    inviteDialog.autoSent
                      ? 'bg-success/15 text-success'
                      : 'bg-light-secondary-container text-light-on-secondary-container'
                  }`}
                >
                  <span className="material-symbols-outlined text-title-lg">
                    {inviteDialog.autoSent ? 'mark_email_read' : 'forward_to_inbox'}
                  </span>
                </span>
                <div>
                  <h2 id="invite-dialog-title" className="font-headline text-headline-md text-light-on-surface">
                    {inviteDialog.autoSent
                      ? `Invitación enviada a ${inviteDialog.invitation.employeeName}`
                      : `Invitación activada — falta enviar el enlace`}
                  </h2>
                  <p className="font-body text-body-sm text-light-on-surface-variant font-mono">
                    {inviteDialog.invitation.email} • {inviteDialog.invitation.employeeCode}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setInviteDialog(null)}
                aria-label="Cerrar ventana"
                className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-light-surface-container-low border border-light-outline-variant"
              >
                <span className="material-symbols-outlined text-title-md">close</span>
              </button>
            </header>

            <p
              className={`rounded p-gutter-md font-body text-body-sm border ${
                inviteDialog.autoSent
                  ? 'bg-light-surface-container-low border-light-outline-variant text-light-on-surface'
                  : 'bg-light-secondary-container/40 border-light-secondary/40 text-light-on-surface'
              }`}
            >
              {inviteDialog.deliveryNote}
            </p>

            <div className="flex flex-col gap-gutter-xs">
              <span className="font-body text-label-md text-light-on-surface-variant">
                Enlace directo de invitación
              </span>
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-gutter-xs">
                <input
                  type="text"
                  readOnly
                  value={inviteDialog.inviteUrl}
                  className="flex-1 min-w-0 min-h-[40px] px-3 py-1.5 rounded border border-light-outline bg-light-surface-container-low font-mono text-mono-sm text-light-on-surface"
                />
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard?.writeText(inviteDialog.inviteUrl);
                    setCopiedLink(true);
                    setTimeout(() => setCopiedLink(false), 2500);
                  }}
                  className="px-3 py-2 min-h-[40px] rounded border border-light-outline bg-light-surface-container-lowest font-body text-label-md text-light-on-surface hover:bg-light-surface-container shrink-0"
                >
                  {copiedLink ? 'Copiado' : 'Copiar enlace'}
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-gutter-sm pt-gutter-xs">
              {latestInvite && latestInvite.status !== 'Revocada' && (
                <button
                  type="button"
                  onClick={async () => {
                    await revokeEmployeeInvitation(latestInvite.id);
                    setInviteDialog(null);
                  }}
                  className="px-3 py-2 rounded text-light-error font-body text-label-md hover:bg-light-error-container"
                >
                  Revocar invitación
                </button>
              )}
              <div className="flex flex-wrap items-center gap-gutter-sm w-full sm:w-auto sm:ml-auto">
                <a
                  href={inviteDialog.mailtoUrl}
                  className="flex-1 sm:flex-none inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-2.5 rounded-md border border-light-primary text-light-primary font-body text-label-md hover:bg-light-surface-container-low"
                >
                  <span className="material-symbols-outlined text-title-md">forward_to_inbox</span>
                  <span>Enviar desde mi correo</span>
                </a>
                <button
                  type="button"
                  onClick={() => setInviteDialog(null)}
                  className="flex-1 sm:flex-none px-gutter-lg py-2.5 rounded-md bg-light-primary text-light-on-primary font-body text-label-lg hover:bg-light-primary-container"
                >
                  Listo
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {/* Vacation Configuration Modal */}
      {vacationModalOpen && (
        <div
          className="fixed inset-0 z-40 bg-light-scrim/50 flex items-center justify-center p-gutter-md"
          role="dialog"
          aria-modal="true"
          aria-labelledby="vacation-modal-title"
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!selected || savingVacation) return;
              setSavingVacation(true);
              try {
                await setEmployeeVacation(selected.id, {
                  enabled: true,
                  days: Math.max(1, Number(vacDays) || 1),
                  startDate: vacStart,
                  endDate: vacEnd,
                });
                setVacationModalOpen(false);
              } finally {
                setSavingVacation(false);
              }
            }}
            className="w-full max-w-md rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md"
          >
            <header className="flex items-start justify-between gap-gutter-sm">
              <div>
                <h2 id="vacation-modal-title" className="font-headline text-headline-md text-light-on-surface">
                  Vacaciones • {selected.shortName}
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  Configura la duración; el trabajador recibe su pago semanal completo sin descuento.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setVacationModalOpen(false)}
                aria-label="Cerrar modal de vacaciones"
                className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-light-surface-container-low border border-light-outline-variant"
              >
                <span className="material-symbols-outlined text-title-md">close</span>
              </button>
            </header>

            <div className="flex flex-col gap-gutter-xs">
              <span className="font-body text-label-md text-light-on-surface">
                Duración de vacaciones (días) *
              </span>
              <div className="flex flex-wrap items-center gap-gutter-xs">
                {[5, 7, 15, 20].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => {
                      setVacDays(preset);
                      setVacEnd(addDaysToIsoDate(vacStart, preset - 1));
                    }}
                    className={`px-3 py-1.5 rounded font-body text-label-sm border transition-colors ${
                      vacDays === preset
                        ? 'bg-light-primary text-light-on-primary border-light-primary'
                        : 'bg-light-surface-container-low border-light-outline-variant text-light-on-surface hover:bg-light-surface-container'
                    }`}
                  >
                    {preset} días
                  </button>
                ))}
                <input
                  type="number"
                  min={1}
                  max={365}
                  value={vacDays}
                  onChange={(e) => {
                    const nextDays = Math.max(1, Math.min(365, Number(e.target.value) || 1));
                    setVacDays(nextDays);
                    setVacEnd(addDaysToIsoDate(vacStart, nextDays - 1));
                  }}
                  aria-label="Cantidad de días de vacaciones"
                  className="w-24 min-h-[38px] px-2.5 py-1 rounded border border-light-outline bg-light-surface-container-lowest font-mono text-mono-sm tabular-nums"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-body text-label-md text-light-on-surface">Fecha de inicio</span>
                <input
                  type="date"
                  value={vacStart}
                  onChange={(e) => {
                    const nextStart = e.target.value;
                    setVacStart(nextStart);
                    setVacEnd(addDaysToIsoDate(nextStart, Math.max(0, vacDays - 1)));
                  }}
                  className="w-full min-h-[40px] px-2.5 py-1.5 rounded border border-light-outline bg-light-surface-container-lowest font-mono text-mono-sm"
                />
              </label>
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-body text-label-md text-light-on-surface">Fecha de fin</span>
                <input
                  type="date"
                  value={vacEnd}
                  onChange={(e) => setVacEnd(e.target.value)}
                  className="w-full min-h-[40px] px-2.5 py-1.5 rounded border border-light-outline bg-light-surface-container-lowest font-mono text-mono-sm"
                />
              </label>
            </div>

            <div className="rounded bg-light-surface-container-low border border-light-outline-variant p-gutter-md flex flex-col gap-1">
              <div className="flex justify-between gap-2 font-body text-body-sm">
                <span className="text-light-on-surface-variant">Salario semanal base</span>
                <span className="font-mono tabular-nums text-light-on-surface">{formatCop(selected.salaryCop)} COP</span>
              </div>
              <div className="flex justify-between gap-2 font-body text-body-sm">
                <span className="text-light-on-surface-variant">Descuento aplicado</span>
                <span className="font-mono tabular-nums text-success">$0 (Sin descuento)</span>
              </div>
              <div className="flex justify-between gap-2 font-body text-label-lg pt-1 mt-1 border-t border-light-outline-variant">
                <span className="text-light-on-surface">Pago neto cada viernes</span>
                <span className="font-mono tabular-nums text-light-primary">{formatCop(selected.salaryCop)} COP</span>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-gutter-sm pt-gutter-xs">
              {selected.status === 'Vacaciones' && (
                <button
                  type="button"
                  disabled={savingVacation}
                  onClick={async () => {
                    setSavingVacation(true);
                    try {
                      await setEmployeeVacation(selected.id, { enabled: false });
                      setVacationModalOpen(false);
                    } finally {
                      setSavingVacation(false);
                    }
                  }}
                  className="w-full sm:w-auto px-3 py-2 rounded border border-light-outline-variant text-light-error font-body text-label-md hover:bg-light-error-container"
                >
                  Finalizar vacaciones
                </button>
              )}
              <div className="flex flex-wrap items-center gap-gutter-sm w-full sm:w-auto sm:ml-auto">
                <button
                  type="button"
                  onClick={() => setVacationModalOpen(false)}
                  className="flex-1 sm:flex-none px-gutter-md py-2.5 rounded-md border border-light-outline-variant font-body text-label-md text-light-on-surface"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingVacation}
                  className="flex-1 sm:flex-none px-gutter-lg py-2.5 rounded-md bg-light-primary text-light-on-primary font-body text-label-lg hover:bg-light-primary-container disabled:opacity-60"
                >
                  {savingVacation
                    ? 'Guardando...'
                    : selected.status === 'Vacaciones'
                    ? 'Actualizar vacaciones'
                    : 'Activar vacaciones'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Delete Employee Confirmation Modal */}
      {deleteConfirmEmployee && (
        <div
          className="fixed inset-0 z-50 bg-light-scrim/50 flex items-center justify-center p-gutter-md"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-emp-title"
        >
          <div className="w-full max-w-md rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
            <header className="flex items-start justify-between gap-gutter-sm">
              <div className="flex items-center gap-gutter-sm min-w-0">
                <span className="w-10 h-10 rounded-full bg-light-error-container text-light-on-error-container flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                    delete_forever
                  </span>
                </span>
                <div className="min-w-0">
                  <h2 id="delete-emp-title" className="font-headline text-headline-md text-light-on-surface">
                    Eliminar empleado
                  </h2>
                  <p className="font-mono text-mono-sm text-light-on-surface-variant truncate">
                    {deleteConfirmEmployee.code} • {deleteConfirmEmployee.documentId}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={deletingEmployee}
                onClick={() => setDeleteConfirmEmployee(null)}
                aria-label="Cerrar confirmación de eliminación"
                className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-light-surface-container-low border border-light-outline-variant shrink-0"
              >
                <span className="material-symbols-outlined text-title-md">close</span>
              </button>
            </header>

            <div className="rounded bg-light-error-container/35 border border-light-error/30 p-gutter-md flex flex-col gap-1">
              <p className="font-body text-body-md text-light-on-surface">
                ¿Deseas eliminar permanentemente a{' '}
                <strong>{deleteConfirmEmployee.fullName}</strong>?
              </p>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                Se eliminarán su expediente, fila de nómina actual, invitaciones de acceso y registros operativos asociados. Esta acción no se puede deshacer.
              </p>
            </div>

            {deleteError && (
              <p className="rounded bg-light-error-container text-light-on-error-container px-gutter-md py-2 font-body text-body-sm">
                {deleteError}
              </p>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm pt-gutter-xs">
              <button
                type="button"
                disabled={deletingEmployee}
                onClick={() => setDeleteConfirmEmployee(null)}
                className="w-full px-gutter-md py-2.5 rounded-md border border-light-outline-variant bg-light-surface-container-lowest font-body text-label-md text-light-on-surface hover:bg-light-surface-container-low disabled:opacity-60"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={deletingEmployee}
                onClick={handleConfirmDeleteEmployee}
                className="w-full inline-flex items-center justify-center gap-1.5 px-gutter-md py-2.5 rounded-md bg-light-error text-light-on-error font-body text-label-lg hover:opacity-90 disabled:opacity-60"
              >
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  delete
                </span>
                <span>{deletingEmployee ? 'Eliminando...' : 'Confirmar eliminación'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
