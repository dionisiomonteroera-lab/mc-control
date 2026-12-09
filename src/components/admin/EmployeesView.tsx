import React, { useEffect, useState } from 'react';
import {
  calculateOvertimeTotalCop,
  EmployeeUpsertInput,
  formatCop,
  formatMinutesAsHours,
  useAppStore,
} from '../../store/appStore';
import { Employee, InvitationDispatchResult } from '../../types';
import { EmployeeFormModal } from './EmployeeFormModal';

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
    toggleSuspendEmployee,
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
  const empPayroll = payrollRows.find((p) => p.employeeId === selected.id);

  const renderStatusPill = (status: Employee['status']) => {
    if (status === 'Activo') {
      return (
        <span className="px-gutter-sm py-1 rounded-full bg-success text-on-success font-body text-label-md shrink-0">
          Activo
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

  return (
    <>
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-gutter-lg items-start">
        {/* Left 4 Columns: Employee Directory */}
        <section
          aria-label="Directorio de empleados"
          className="xl:col-span-4 rounded-md bg-light-surface-container-lowest border border-light-outline-variant flex flex-col"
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
                  <div className="flex items-center gap-gutter-sm min-w-0">
                    <span
                      className={`w-10 h-10 rounded-full flex items-center justify-center font-body text-label-lg shrink-0 ${
                        isSelected
                          ? 'bg-light-primary text-light-on-primary'
                          : 'bg-light-surface-container-high text-light-on-surface'
                      }`}
                    >
                      {emp.initials}
                    </span>
                    <div className="min-w-0">
                      <p className="font-body text-label-lg text-light-on-surface truncate">
                        {emp.shortName}
                      </p>
                      <p className="font-body text-body-sm text-light-on-surface-variant">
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
          className="xl:col-span-8 flex flex-col gap-gutter-md"
        >
          {/* Employee Summary Header Card */}
          <article className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
            <header className="flex flex-wrap items-start justify-between gap-gutter-md">
              <div className="flex items-center gap-gutter-md">
                <span className="w-14 h-14 rounded-full bg-light-primary text-light-on-primary flex items-center justify-center font-headline text-headline-md shrink-0">
                  {selected.initials}
                </span>
                <div>
                  <div className="flex flex-wrap items-center gap-gutter-sm">
                    <h2 className="font-headline text-headline-lg text-light-on-surface">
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
                  <p className="font-body text-body-md text-light-on-surface-variant mt-gutter-xs">
                    Código {selected.code} • {selected.roleTitle} • {selected.email}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-gutter-sm shrink-0">
                <button
                  type="button"
                  disabled={sendingInvite}
                  onClick={handleSendInviteForSelected}
                  className="inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-2 min-h-[40px] rounded-md bg-light-primary text-light-on-primary font-body text-label-md hover:bg-light-primary-container disabled:opacity-70"
                >
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    mail
                  </span>
                  <span>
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
                  className="inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-2 min-h-[40px] rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface font-body text-label-md hover:bg-light-surface-container-low"
                >
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    edit
                  </span>
                  <span>Editar expediente</span>
                </button>
                <button
                  type="button"
                  onClick={() => toggleSuspendEmployee(selected.id)}
                  className="inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-2 min-h-[40px] rounded-md bg-light-error-container text-light-on-error-container font-body text-label-md hover:opacity-90"
                >
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    {selected.status === 'Suspendido' ? 'check_circle' : 'block'}
                  </span>
                  <span>{selected.status === 'Suspendido' ? 'Reactivar' : 'Suspender'}</span>
                </button>
              </div>
            </header>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-sm pt-gutter-md border-t border-light-outline-variant">
              <div className="rounded bg-light-surface-container-low p-gutter-sm">
                <p className="font-body text-body-sm text-light-on-surface-variant">Contrato vigente</p>
                <p className="font-body text-label-lg text-light-on-surface mt-gutter-xs">
                  {selected.contractType}
                </p>
              </div>
              <div className="rounded bg-light-surface-container-low p-gutter-sm">
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  Salario básico vigente
                </p>
                <p className="font-mono text-mono-md text-light-on-surface tabular-nums mt-gutter-xs">
                  {formatCop(selected.salaryCop)} COP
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
                <h3 className="font-headline text-headline-md text-light-on-surface">
                  Historial salarial con vigencia
                </h3>
                <div className="divide-y divide-light-outline-variant rounded border border-light-outline-variant">
                  {selected.salaryHistory.map((s) => (
                    <div
                      key={s.id}
                      className="p-gutter-md flex items-center justify-between gap-gutter-sm"
                    >
                      <div>
                        <p className="font-mono text-mono-md text-light-on-surface tabular-nums">
                          {formatCop(s.amountCop)} COP
                        </p>
                        <p className="font-body text-body-sm text-light-on-surface-variant">
                          {s.effectiveRange}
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
                    Hoy: {formatMinutesAsHours(selected.hoursTodayMinutes)}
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
                      No descontables del tiempo trabajado • 15 min c/u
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
                <h3 className="font-headline text-headline-md text-light-on-surface">
                  Resumen de nómina (Quincena 1 Dic 2026)
                </h3>
                {empPayroll ? (
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-gutter-sm">
                    <div className="rounded bg-light-surface-container-low p-gutter-sm">
                      <p className="font-body text-body-sm text-light-on-surface-variant">Ordinario</p>
                      <p className="font-mono text-mono-md text-light-on-surface tabular-nums mt-1">
                        {formatCop(empPayroll.ordinaryCop)}
                      </p>
                    </div>
                    <div className="rounded bg-light-surface-container-low p-gutter-sm">
                      <p className="font-body text-body-sm text-light-on-surface-variant">Extras</p>
                      <p className="font-mono text-mono-md text-light-on-surface tabular-nums mt-1">
                        {formatCop(empPayroll.overtimeCop)}
                      </p>
                    </div>
                    <div className="rounded bg-light-surface-container-low p-gutter-sm">
                      <p className="font-body text-body-sm text-light-on-surface-variant">Deducciones</p>
                      <p className="font-mono text-mono-md text-light-error tabular-nums mt-1">
                        -{formatCop(empPayroll.deductionsCop)}
                      </p>
                    </div>
                    <div className="rounded bg-light-primary text-light-on-primary p-gutter-sm">
                      <p className="font-body text-body-sm text-light-on-primary-container">Neto</p>
                      <p className="font-mono text-mono-md tabular-nums mt-1">
                        {formatCop(empPayroll.netCop)}
                      </p>
                    </div>
                  </div>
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
              <div className="flex items-center gap-gutter-xs">
                <input
                  type="text"
                  readOnly
                  value={inviteDialog.inviteUrl}
                  className="flex-1 min-h-[40px] px-3 py-1.5 rounded border border-light-outline bg-light-surface-container-low font-mono text-mono-sm text-light-on-surface"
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
              <div className="flex flex-wrap items-center gap-gutter-sm ml-auto">
                <a
                  href={inviteDialog.mailtoUrl}
                  className="inline-flex items-center gap-gutter-xs px-gutter-md py-2.5 rounded-md border border-light-primary text-light-primary font-body text-label-md hover:bg-light-surface-container-low"
                >
                  <span className="material-symbols-outlined text-title-md">forward_to_inbox</span>
                  <span>Enviar desde mi correo</span>
                </a>
                <button
                  type="button"
                  onClick={() => setInviteDialog(null)}
                  className="px-gutter-lg py-2.5 rounded-md bg-light-primary text-light-on-primary font-body text-label-lg hover:bg-light-primary-container"
                >
                  Listo
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
