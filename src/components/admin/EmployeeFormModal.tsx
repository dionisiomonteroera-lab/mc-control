import React, { useEffect, useState } from 'react';
import {
  calculateBaseHourlyRateCop,
  calculateDailyFullShiftRateCop,
  calculateOvertimeHourPriceCop,
  EmployeeUpsertInput,
  formatCop,
  getDailyFullShiftHours,
  getWeeklyHoursDivisor,
  useAppStore,
} from '../../store/appStore';
import {
  ContractRecord,
  DocumentRecord,
  Employee,
  EmployeeStatus,
  SalaryHistoryEntry,
} from '../../types';

export type ModalSectionId = 'personal' | 'laboral' | 'contratos' | 'salarios' | 'documentos';

interface EmployeeFormModalProps {
  open: boolean;
  mode: 'create' | 'edit';
  employee?: Employee;
  onClose: () => void;
  onSubmitCreate: (input: EmployeeUpsertInput, sendInvite: boolean) => Promise<void> | void;
  onSubmitEdit: (id: string, patch: Partial<Employee>) => Promise<void> | void;
}

const SECTIONS: { id: ModalSectionId; label: string; icon: string }[] = [
  { id: 'personal', label: 'Personal', icon: 'person' },
  { id: 'laboral', label: 'Laboral y acceso', icon: 'badge' },
  { id: 'contratos', label: 'Contratos', icon: 'contract' },
  { id: 'salarios', label: 'Salarios', icon: 'payments' },
  { id: 'documentos', label: 'Documentos', icon: 'folder_open' },
];

function deriveUsername(fullName: string): string {
  return fullName
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .join('.')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

interface FormState {
  fullName: string;
  documentId: string;
  birthDate: string;
  phone: string;
  email: string;
  address: string;
  emergencyContact: string;
  code: string;
  roleTitle: string;
  department: string;
  hireDate: string;
  remunerationType: 'Semanal' | 'Mensual' | 'Por horas' | 'Mixto';
  contractType: string;
  assignedSchedule: string;
  status: EmployeeStatus;
  vacationDays: number;
  vacationStartDate: string;
  vacationEndDate: string;
  username: string;
  pin: string;
  salaryCop: number;
  contracts: ContractRecord[];
  salaryHistory: SalaryHistoryEntry[];
  documents: DocumentRecord[];
}

export function EmployeeFormModal({
  open,
  mode,
  employee,
  onClose,
  onSubmitCreate,
  onSubmitEdit,
}: EmployeeFormModalProps) {
  const { employees, schedule } = useAppStore();
  const [section, setSection] = useState<ModalSectionId>('personal');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [usernameTouched, setUsernameTouched] = useState(false);
  const [sendInviteOnCreate, setSendInviteOnCreate] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const buildInitialState = (): FormState => {
    if (mode === 'edit' && employee) {
      return {
        fullName: employee.fullName,
        documentId: employee.documentId,
        birthDate: employee.birthDate,
        phone: employee.phone,
        email: employee.email,
        address: employee.address,
        emergencyContact: employee.emergencyContact,
        code: employee.code,
        roleTitle: employee.roleTitle,
        department: employee.department,
        hireDate: employee.hireDate,
        remunerationType: employee.remunerationType,
        contractType: employee.contractType,
        assignedSchedule: employee.assignedSchedule,
        status: employee.status,
        vacationDays: employee.vacationDays || 7,
        vacationStartDate: employee.vacationStartDate || '2026-12-08',
        vacationEndDate: employee.vacationEndDate || '2026-12-14',
        username: employee.username,
        pin: employee.pin,
        salaryCop: employee.salaryCop,
        contracts: employee.contracts.map((c) => ({ ...c })),
        salaryHistory: employee.salaryHistory.map((s) => ({ ...s })),
        documents: employee.documents.map((d) => ({ ...d })),
      };
    }

    const nextCode = `MC-0${employees.length + 19}`;
    const todayLabel = '07 dic 2026';
    return {
      fullName: '',
      documentId: '',
      birthDate: '',
      phone: '',
      email: '',
      address: 'Medellín, Antioquia',
      emergencyContact: '',
      code: nextCode,
      roleTitle: 'Ebanista',
      department: 'Producción y Taller',
      hireDate: todayLabel,
      remunerationType: 'Semanal',
      contractType: 'Término indefinido',
      assignedSchedule: 'Lun–Vie • 10h (Mañana y tarde)',
      status: 'Activo',
      vacationDays: 7,
      vacationStartDate: '2026-12-08',
      vacationEndDate: '2026-12-14',
      username: '',
      pin: '1234',
      salaryCop: 500000,
      contracts: [
        {
          id: `c-${Date.now()}`,
          type: 'Contrato a término indefinido',
          startDate: todayLabel,
          endDate: '',
          status: 'Vigente',
          notes: 'Vinculación laboral semanal (pago viernes • jornada completa 10h/día).',
        },
      ],
      salaryHistory: [
        {
          id: `s-${Date.now()}`,
          amountCop: 500000,
          effectiveRange: `Semanal vigente desde ${todayLabel}`,
          status: 'Vigente',
        },
      ],
      documents: [
        {
          id: `d-${Date.now()}`,
          name: `Cédula_ciudadanía_${nextCode}.pdf`,
          category: 'Identidad',
          uploadedAt: todayLabel,
          verified: true,
        },
      ],
    };
  };

  const [form, setForm] = useState<FormState>(buildInitialState);

  useEffect(() => {
    if (open) {
      setForm(buildInitialState());
      setSection('personal');
      setErrorMsg(null);
      setUsernameTouched(mode === 'edit');
      setSendInviteOnCreate(mode === 'create');
      setSubmitting(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, mode, employee?.id]);

  if (!open) return null;

  const handleFullNameChange = (value: string) => {
    setForm((prev) => ({
      ...prev,
      fullName: value,
      username: !usernameTouched && mode === 'create' ? deriveUsername(value) : prev.username,
    }));
  };

  const handlePrimarySalaryChange = (amount: number) => {
    setForm((prev) => {
      const nextHistory = prev.salaryHistory.map((item, idx) =>
        item.status === 'Vigente' || (idx === 0 && !prev.salaryHistory.some((s) => s.status === 'Vigente'))
          ? { ...item, amountCop: amount }
          : item
      );
      return {
        ...prev,
        salaryCop: amount,
        salaryHistory: nextHistory,
      };
    });
  };

  // Contract list handlers
  const addContractRow = () => {
    setForm((prev) => ({
      ...prev,
      contracts: [
        {
          id: `c-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          type: prev.contractType || 'Contrato a término indefinido',
          startDate: '07 dic 2026',
          endDate: '',
          status: 'Vigente',
          notes: '',
        },
        ...prev.contracts,
      ],
    }));
  };

  const updateContractRow = (idx: number, patch: Partial<ContractRecord>) => {
    setForm((prev) => {
      const next = prev.contracts.map((c, i) => (i === idx ? { ...c, ...patch } : c));
      const active = next.find((c) => c.status === 'Vigente');
      return {
        ...prev,
        contracts: next,
        contractType: active ? active.type : prev.contractType,
      };
    });
  };

  const removeContractRow = (idx: number) => {
    setForm((prev) => ({
      ...prev,
      contracts: prev.contracts.filter((_, i) => i !== idx),
    }));
  };

  // Salary history handlers
  const addSalaryRow = () => {
    setForm((prev) => ({
      ...prev,
      salaryHistory: [
        {
          id: `s-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          amountCop: prev.salaryCop || 500000,
          effectiveRange: 'Semanal vigente desde 07 dic 2026',
          status: 'Vigente',
        },
        ...prev.salaryHistory.map((s) => ({ ...s, status: 'Histórico' as const })),
      ],
    }));
  };

  const updateSalaryRow = (idx: number, patch: Partial<SalaryHistoryEntry>) => {
    setForm((prev) => {
      const next = prev.salaryHistory.map((s, i) => (i === idx ? { ...s, ...patch } : s));
      const active = next.find((s) => s.status === 'Vigente');
      return {
        ...prev,
        salaryHistory: next,
        salaryCop: active && active.amountCop > 0 ? active.amountCop : prev.salaryCop,
      };
    });
  };

  const removeSalaryRow = (idx: number) => {
    setForm((prev) => {
      const next = prev.salaryHistory.filter((_, i) => i !== idx);
      const active = next.find((s) => s.status === 'Vigente');
      return {
        ...prev,
        salaryHistory: next,
        salaryCop: active ? active.amountCop : prev.salaryCop,
      };
    });
  };

  // Documents handlers
  const addDocumentRow = () => {
    setForm((prev) => ({
      ...prev,
      documents: [
        {
          id: `d-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name: '',
          category: 'Contractual',
          uploadedAt: '07 dic 2026',
          verified: true,
        },
        ...prev.documents,
      ],
    }));
  };

  const updateDocumentRow = (idx: number, patch: Partial<DocumentRecord>) => {
    setForm((prev) => ({
      ...prev,
      documents: prev.documents.map((d, i) => (i === idx ? { ...d, ...patch } : d)),
    }));
  };

  const removeDocumentRow = (idx: number) => {
    setForm((prev) => ({
      ...prev,
      documents: prev.documents.filter((_, i) => i !== idx),
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!form.fullName.trim() || !form.documentId.trim() || !form.phone.trim() || !form.email.trim()) {
      setSection('personal');
      setErrorMsg('Completa nombre completo, identificación, teléfono y correo en Datos personales.');
      return;
    }

    if (!form.email.includes('@') || !form.email.includes('.')) {
      setSection('personal');
      setErrorMsg('Ingresa un correo electrónico válido (se usará para enviar la invitación de acceso).');
      return;
    }

    if (!form.roleTitle.trim() || !form.department.trim() || form.pin.trim().length < 4) {
      setSection('laboral');
      setErrorMsg('Completa cargo, departamento y un PIN de mínimo 4 dígitos en Laboral y acceso.');
      return;
    }

    if (!form.salaryCop || form.salaryCop <= 0) {
      setSection('salarios');
      setErrorMsg('Ingresa un salario básico vigente mayor a $0 COP.');
      return;
    }

    const cleanContracts = form.contracts
      .filter((c) => c.type.trim().length > 0)
      .map((c) => ({
        ...c,
        type: c.type.trim(),
        startDate: c.startDate.trim() || form.hireDate || '07 dic 2026',
        endDate: c.endDate?.trim() || undefined,
        notes: c.notes.trim(),
      }));

    const cleanSalaryHistory = form.salaryHistory
      .filter((s) => s.amountCop > 0)
      .map((s) => ({
        ...s,
        effectiveRange: s.effectiveRange.trim() || `Vigente desde ${form.hireDate || '07 dic 2026'}`,
      }));

    const cleanDocs = form.documents
      .filter((d) => d.name.trim().length > 0)
      .map((d) => ({
        ...d,
        name: d.name.trim(),
        category: d.category.trim() || 'General',
        uploadedAt: d.uploadedAt.trim() || '07 dic 2026',
      }));

    setSubmitting(true);
    try {
      if (mode === 'create') {
        await onSubmitCreate(
          {
            fullName: form.fullName,
            documentId: form.documentId,
            birthDate: form.birthDate,
            phone: form.phone,
            email: form.email,
            address: form.address,
            emergencyContact: form.emergencyContact,
            code: form.code,
            roleTitle: form.roleTitle,
            department: form.department,
            hireDate: form.hireDate,
            remunerationType: form.remunerationType,
            contractType: form.contractType,
            salaryCop: Number(form.salaryCop),
            assignedSchedule: form.assignedSchedule,
            status: form.status,
            vacationDays: form.status === 'Vacaciones' ? form.vacationDays : undefined,
            vacationStartDate: form.status === 'Vacaciones' ? form.vacationStartDate : undefined,
            vacationEndDate: form.status === 'Vacaciones' ? form.vacationEndDate : undefined,
            username: form.username,
            pin: form.pin,
            contracts: cleanContracts,
            salaryHistory: cleanSalaryHistory,
            documents: cleanDocs,
          },
          sendInviteOnCreate
        );
      } else if (employee) {
        await onSubmitEdit(employee.id, {
        fullName: form.fullName,
        documentId: form.documentId,
        birthDate: form.birthDate.trim() || 'Por registrar',
        phone: form.phone.trim(),
        email: form.email.trim(),
        address: form.address.trim() || 'Medellín, Antioquia',
        emergencyContact: form.emergencyContact.trim() || 'Por registrar',
        code: form.code.trim() || employee.code,
        roleTitle: form.roleTitle.trim(),
        department: form.department.trim(),
        hireDate: form.hireDate.trim() || employee.hireDate,
        remunerationType: form.remunerationType,
        contractType: form.contractType.trim() || employee.contractType,
        salaryCop: Number(form.salaryCop),
        assignedSchedule: form.assignedSchedule.trim() || employee.assignedSchedule,
        status: form.status,
        vacationDays: form.status === 'Vacaciones' ? form.vacationDays : 0,
        vacationStartDate: form.status === 'Vacaciones' ? form.vacationStartDate : '',
        vacationEndDate: form.status === 'Vacaciones' ? form.vacationEndDate : '',
        attendanceStatus:
          form.status === 'Suspendido' || form.status === 'Incapacidad' || form.status === 'Vacaciones'
            ? 'Ausente'
            : employee.attendanceStatus === 'Ausente'
            ? 'Fuera de turno'
            : employee.attendanceStatus,
        username: form.username.trim() || employee.username,
        pin: form.pin.trim() || employee.pin,
        contracts: cleanContracts,
        salaryHistory: cleanSalaryHistory,
          documents: cleanDocs,
        });
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No fue posible guardar el expediente.');
    } finally {
      setSubmitting(false);
    }
  };

  const fullDayHours = getDailyFullShiftHours(schedule);
  const weeklyDivisor = getWeeklyHoursDivisor(schedule);
  const baseHourly = Math.round(calculateBaseHourlyRateCop(form.salaryCop || 0, schedule));
  const fullDayRate = calculateDailyFullShiftRateCop(form.salaryCop || 0, schedule);
  const dayExtraRate = calculateOvertimeHourPriceCop(form.salaryCop || 0, 'Extra diurna', schedule);
  const nightExtraRate = calculateOvertimeHourPriceCop(form.salaryCop || 0, 'Extra nocturna', schedule);

  return (
    <div
      className="fixed inset-0 z-30 bg-light-scrim/50 flex items-center justify-center p-gutter-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="emp-modal-title"
    >
      <div className="w-full max-w-3xl rounded-lg bg-light-surface-container-lowest border border-light-outline-variant flex flex-col max-h-[92vh] overflow-hidden">
        {/* Header */}
        <header className="px-gutter-lg py-gutter-md border-b border-light-outline-variant flex items-center justify-between gap-gutter-sm shrink-0">
          <div>
            <h2 id="emp-modal-title" className="font-headline text-headline-md text-light-on-surface">
              {mode === 'create'
                ? 'Registrar nuevo empleado'
                : `Editar expediente • ${employee?.code || form.code}`}
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              {mode === 'create'
                ? 'Completa los datos personales, laborales, contratos, salario y documentos.'
                : 'Modifica cualquier sección del expediente, contratos, historial salarial o documentos.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar modal"
            className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-light-surface-container-low border border-light-outline-variant text-light-on-surface hover:bg-light-surface-container shrink-0"
          >
            <span className="material-symbols-outlined text-title-md">close</span>
          </button>
        </header>

        {/* 5-Section Switcher */}
        <nav
          aria-label="Secciones del formulario de empleado"
          className="px-gutter-lg py-gutter-sm border-b border-light-outline-variant bg-light-surface-container-low flex items-center gap-gutter-xs overflow-x-auto shrink-0"
        >
          {SECTIONS.map((item) => {
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSection(item.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded font-body text-label-md whitespace-nowrap transition-colors shrink-0 ${
                  active
                    ? 'bg-light-primary text-light-on-primary'
                    : 'bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface-variant hover:text-light-on-surface'
                }`}
              >
                <span className="material-symbols-outlined text-body-lg" aria-hidden="true">
                  {item.icon}
                </span>
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 flex flex-col min-h-0">
          <div className="flex-1 overflow-y-auto p-gutter-lg flex flex-col gap-gutter-md">
            {errorMsg && (
              <div className="rounded bg-light-error-container text-light-on-error-container px-gutter-md py-2.5 font-body text-body-md">
                {errorMsg}
              </div>
            )}

            {/* Section 1: Personal */}
            {section === 'personal' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
                <label className="md:col-span-2 flex flex-col gap-gutter-xs">
                  <span className="font-body text-label-md text-light-on-surface">
                    Nombres y apellidos completos *
                  </span>
                  <input
                    type="text"
                    value={form.fullName}
                    onChange={(e) => handleFullNameChange(e.target.value)}
                    placeholder="Ej. Sebastián Mora Álvarez"
                    className="min-h-[42px] px-3 py-2 rounded border border-light-outline bg-light-surface-container-lowest text-body-md"
                  />
                </label>

                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-body text-label-md text-light-on-surface">
                    Identificación / Cédula *
                  </span>
                  <input
                    type="text"
                    value={form.documentId}
                    onChange={(e) => setForm({ ...form, documentId: e.target.value })}
                    placeholder="CC 1.035.420.118"
                    className="min-h-[42px] px-3 py-2 rounded border border-light-outline bg-light-surface-container-lowest font-mono text-mono-sm"
                  />
                </label>

                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-body text-label-md text-light-on-surface">
                    Fecha de nacimiento
                  </span>
                  <input
                    type="text"
                    value={form.birthDate}
                    onChange={(e) => setForm({ ...form, birthDate: e.target.value })}
                    placeholder="Ej. 14 ago 1995 (31 años)"
                    className="min-h-[42px] px-3 py-2 rounded border border-light-outline bg-light-surface-container-lowest text-body-md"
                  />
                </label>

                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-body text-label-md text-light-on-surface">
                    Teléfono móvil *
                  </span>
                  <input
                    type="text"
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    placeholder="+57 310 000 0000"
                    className="min-h-[42px] px-3 py-2 rounded border border-light-outline bg-light-surface-container-lowest font-mono text-mono-sm"
                  />
                </label>

                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-body text-label-md text-light-on-surface">
                    Correo electrónico *
                  </span>
                  <input
                    type="email"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    placeholder="nombre@maderacolors.co"
                    className="min-h-[42px] px-3 py-2 rounded border border-light-outline bg-light-surface-container-lowest text-body-md"
                  />
                </label>

                <label className="md:col-span-2 flex flex-col gap-gutter-xs">
                  <span className="font-body text-label-md text-light-on-surface">
                    Dirección de residencia
                  </span>
                  <input
                    type="text"
                    value={form.address}
                    onChange={(e) => setForm({ ...form, address: e.target.value })}
                    placeholder="Ej. Cl 48 #65-22, Itagüí, Antioquia"
                    className="min-h-[42px] px-3 py-2 rounded border border-light-outline bg-light-surface-container-lowest text-body-md"
                  />
                </label>

                <label className="md:col-span-2 flex flex-col gap-gutter-xs">
                  <span className="font-body text-label-md text-light-on-surface">
                    Contacto de emergencia
                  </span>
                  <input
                    type="text"
                    value={form.emergencyContact}
                    onChange={(e) => setForm({ ...form, emergencyContact: e.target.value })}
                    placeholder="Nombre, parentesco y teléfono"
                    className="min-h-[42px] px-3 py-2 rounded border border-light-outline bg-light-surface-container-lowest text-body-md"
                  />
                </label>
              </div>
            )}

            {/* Section 2: Laboral y Acceso */}
            {section === 'laboral' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-body text-label-md text-light-on-surface">
                    Código interno
                  </span>
                  <input
                    type="text"
                    value={form.code}
                    onChange={(e) => setForm({ ...form, code: e.target.value })}
                    className="min-h-[42px] px-3 py-2 rounded border border-light-outline bg-light-surface-container-lowest font-mono text-mono-sm"
                  />
                </label>

                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-body text-label-md text-light-on-surface">
                    Estado del empleado
                  </span>
                  <select
                    value={form.status}
                    onChange={(e) => setForm({ ...form, status: e.target.value as EmployeeStatus })}
                    className="min-h-[42px] px-3 py-2 rounded border border-light-outline bg-light-surface-container-lowest text-body-md"
                  >
                    <option value="Activo">Activo</option>
                    <option value="Vacaciones">Vacaciones (pago sin descuento)</option>
                    <option value="Incapacidad">Incapacidad</option>
                    <option value="Suspendido">Suspendido</option>
                  </select>
                </label>

                {form.status === 'Vacaciones' && (
                  <div className="md:col-span-2 rounded border border-light-secondary/40 bg-light-secondary-container/30 p-gutter-md grid grid-cols-1 sm:grid-cols-3 gap-gutter-sm">
                    <label className="flex flex-col gap-1">
                      <span className="font-body text-label-sm text-light-on-surface">
                        Duración (días)
                      </span>
                      <input
                        type="number"
                        min={1}
                        max={365}
                        value={form.vacationDays}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            vacationDays: Math.max(1, Number(e.target.value) || 1),
                          })
                        }
                        className="min-h-[38px] px-2.5 py-1.5 rounded border border-light-outline bg-light-surface-container-lowest font-mono text-mono-sm tabular-nums"
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="font-body text-label-sm text-light-on-surface">
                        Inicio vacaciones
                      </span>
                      <input
                        type="date"
                        value={form.vacationStartDate}
                        onChange={(e) => setForm({ ...form, vacationStartDate: e.target.value })}
                        className="min-h-[38px] px-2.5 py-1.5 rounded border border-light-outline bg-light-surface-container-lowest font-mono text-mono-sm"
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="font-body text-label-sm text-light-on-surface">
                        Fin vacaciones
                      </span>
                      <input
                        type="date"
                        value={form.vacationEndDate}
                        onChange={(e) => setForm({ ...form, vacationEndDate: e.target.value })}
                        className="min-h-[38px] px-2.5 py-1.5 rounded border border-light-outline bg-light-surface-container-lowest font-mono text-mono-sm"
                      />
                    </label>
                    <p className="sm:col-span-3 font-body text-body-sm text-light-on-surface-variant">
                      Durante las vacaciones recibe su pago semanal completo de {formatCop(form.salaryCop)} COP sin descuento.
                    </p>
                  </div>
                )}

                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-body text-label-md text-light-on-surface">Cargo *</span>
                  <input
                    type="text"
                    value={form.roleTitle}
                    onChange={(e) => setForm({ ...form, roleTitle: e.target.value })}
                    placeholder="Ej. Ebanista / Instalador / Acabados"
                    className="min-h-[42px] px-3 py-2 rounded border border-light-outline bg-light-surface-container-lowest text-body-md"
                  />
                </label>

                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-body text-label-md text-light-on-surface">
                    Departamento *
                  </span>
                  <input
                    type="text"
                    value={form.department}
                    onChange={(e) => setForm({ ...form, department: e.target.value })}
                    placeholder="Ej. Producción y Taller"
                    className="min-h-[42px] px-3 py-2 rounded border border-light-outline bg-light-surface-container-lowest text-body-md"
                  />
                </label>

                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-body text-label-md text-light-on-surface">
                    Fecha de contratación
                  </span>
                  <input
                    type="text"
                    value={form.hireDate}
                    onChange={(e) => setForm({ ...form, hireDate: e.target.value })}
                    placeholder="Ej. 07 dic 2026"
                    className="min-h-[42px] px-3 py-2 rounded border border-light-outline bg-light-surface-container-lowest text-body-md"
                  />
                </label>

                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-body text-label-md text-light-on-surface">
                    Modalidad de remuneración
                  </span>
                  <select
                    value={form.remunerationType}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        remunerationType: e.target.value as 'Semanal' | 'Mensual' | 'Por horas' | 'Mixto',
                      })
                    }
                    className="min-h-[42px] px-3 py-2 rounded border border-light-outline bg-light-surface-container-lowest text-body-md"
                  >
                    <option value="Semanal">Semanal (viernes)</option>
                    <option value="Por horas">Por horas</option>
                    <option value="Mixto">Mixto</option>
                    <option value="Mensual">Mensual (legacy)</option>
                  </select>
                </label>

                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-body text-label-md text-light-on-surface">
                    Tipo de contrato principal
                  </span>
                  <input
                    type="text"
                    value={form.contractType}
                    onChange={(e) => setForm({ ...form, contractType: e.target.value })}
                    placeholder="Término indefinido"
                    className="min-h-[42px] px-3 py-2 rounded border border-light-outline bg-light-surface-container-lowest text-body-md"
                  />
                </label>

                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-body text-label-md text-light-on-surface">
                    Jornada asignada
                  </span>
                  <input
                    type="text"
                    value={form.assignedSchedule}
                    onChange={(e) => setForm({ ...form, assignedSchedule: e.target.value })}
                    placeholder="Lun–Vie • 7 a. m. – 5 p. m."
                    className="min-h-[42px] px-3 py-2 rounded border border-light-outline bg-light-surface-container-lowest text-body-md"
                  />
                </label>

                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-body text-label-md text-light-on-surface">
                    Usuario de acceso móvil
                  </span>
                  <input
                    type="text"
                    value={form.username}
                    onChange={(e) => {
                      setUsernameTouched(true);
                      setForm({ ...form, username: e.target.value });
                    }}
                    placeholder="nombre.apellido"
                    className="min-h-[42px] px-3 py-2 rounded border border-light-outline bg-light-surface-container-lowest font-mono text-mono-sm"
                  />
                </label>

                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-body text-label-md text-light-on-surface">
                    PIN personal exterior (4–6 dígitos) *
                  </span>
                  <input
                    type="text"
                    maxLength={6}
                    value={form.pin}
                    onChange={(e) => setForm({ ...form, pin: e.target.value.replace(/\D/g, '') })}
                    placeholder="1234"
                    className="min-h-[42px] px-3 py-2 rounded border border-light-outline bg-light-surface-container-lowest font-mono text-mono-sm"
                  />
                </label>
              </div>
            )}

            {/* Section 3: Contratos */}
            {section === 'contratos' && (
              <div className="flex flex-col gap-gutter-md">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-headline text-title-md text-light-on-surface">
                      Gestión de contratos laborales
                    </h3>
                    <p className="font-body text-body-sm text-light-on-surface-variant">
                      Agrega, edita o finaliza contratos asociados al expediente.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={addContractRow}
                    className="inline-flex items-center gap-1 px-3 py-2 rounded bg-light-primary text-light-on-primary font-body text-label-md whitespace-nowrap hover:bg-light-primary-container"
                  >
                    <span className="material-symbols-outlined text-body-lg">add</span>
                    <span>Agregar contrato</span>
                  </button>
                </div>

                {form.contracts.length === 0 ? (
                  <p className="rounded bg-light-surface-container-low p-gutter-md font-body text-body-md text-light-on-surface-variant">
                    No hay contratos registrados. Usa &ldquo;Agregar contrato&rdquo; para añadir uno.
                  </p>
                ) : (
                  <div className="flex flex-col gap-gutter-sm">
                    {form.contracts.map((contract, idx) => (
                      <div
                        key={contract.id}
                        className="rounded border border-light-outline-variant bg-light-surface-container-low p-gutter-md flex flex-col gap-gutter-sm"
                      >
                        <div className="grid grid-cols-1 md:grid-cols-12 gap-gutter-sm items-end">
                          <label className="md:col-span-5 flex flex-col gap-1">
                            <span className="font-body text-label-sm text-light-on-surface-variant">
                              Tipo de contrato
                            </span>
                            <input
                              type="text"
                              value={contract.type}
                              onChange={(e) => updateContractRow(idx, { type: e.target.value })}
                              placeholder="Contrato a término indefinido"
                              className="min-h-[38px] px-2.5 py-1.5 rounded border border-light-outline bg-light-surface-container-lowest text-body-md"
                            />
                          </label>
                          <label className="md:col-span-2 flex flex-col gap-1">
                            <span className="font-body text-label-sm text-light-on-surface-variant">
                              Inicio
                            </span>
                            <input
                              type="text"
                              value={contract.startDate}
                              onChange={(e) => updateContractRow(idx, { startDate: e.target.value })}
                              placeholder="07 dic 2026"
                              className="min-h-[38px] px-2.5 py-1.5 rounded border border-light-outline bg-light-surface-container-lowest text-body-sm"
                            />
                          </label>
                          <label className="md:col-span-2 flex flex-col gap-1">
                            <span className="font-body text-label-sm text-light-on-surface-variant">
                              Fin (opcional)
                            </span>
                            <input
                              type="text"
                              value={contract.endDate || ''}
                              onChange={(e) => updateContractRow(idx, { endDate: e.target.value })}
                              placeholder="—"
                              className="min-h-[38px] px-2.5 py-1.5 rounded border border-light-outline bg-light-surface-container-lowest text-body-sm"
                            />
                          </label>
                          <label className="md:col-span-2 flex flex-col gap-1">
                            <span className="font-body text-label-sm text-light-on-surface-variant">
                              Estado
                            </span>
                            <select
                              value={contract.status}
                              onChange={(e) =>
                                updateContractRow(idx, {
                                  status: e.target.value as 'Vigente' | 'Finalizado',
                                })
                              }
                              className="min-h-[38px] px-2 py-1.5 rounded border border-light-outline bg-light-surface-container-lowest text-body-sm"
                            >
                              <option value="Vigente">Vigente</option>
                              <option value="Finalizado">Finalizado</option>
                            </select>
                          </label>
                          <div className="md:col-span-1 flex justify-end">
                            <button
                              type="button"
                              onClick={() => removeContractRow(idx)}
                              aria-label="Eliminar contrato"
                              className="inline-flex items-center justify-center w-9 h-9 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-error hover:bg-light-error-container"
                            >
                              <span className="material-symbols-outlined text-title-md">delete</span>
                            </button>
                          </div>
                        </div>
                        <label className="flex flex-col gap-1">
                          <span className="font-body text-label-sm text-light-on-surface-variant">
                            Notas contractuales / Seguridad social
                          </span>
                          <input
                            type="text"
                            value={contract.notes}
                            onChange={(e) => updateContractRow(idx, { notes: e.target.value })}
                            placeholder="Detalles de jornada, afiliaciones o cláusulas"
                            className="min-h-[38px] px-2.5 py-1.5 rounded border border-light-outline bg-light-surface-container-lowest text-body-sm"
                          />
                        </label>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Section 4: Salarios */}
            {section === 'salarios' && (
              <div className="flex flex-col gap-gutter-md">
                <div className="rounded border border-light-outline-variant bg-light-surface-container-low p-gutter-md grid grid-cols-1 md:grid-cols-2 gap-gutter-md items-center">
                  <label className="flex flex-col gap-gutter-xs">
                    <span className="font-body text-label-md text-light-on-surface">
                      Salario semanal vigente (pago todos los viernes, COP) *
                    </span>
                    <input
                      type="number"
                      min={1}
                      step={1}
                      value={form.salaryCop}
                      onChange={(e) => handlePrimarySalaryChange(Number(e.target.value))}
                      className="min-h-[42px] px-3 py-2 rounded border border-light-outline bg-light-surface-container-lowest font-mono text-mono-md tabular-nums"
                    />
                    <span className="font-body text-body-sm text-light-on-surface-variant">
                      Calculado sobre jornada completa de {fullDayHours}h/día (mañana y tarde • {weeklyDivisor}h/semana Lun–Vie).
                    </span>
                  </label>

                  <div className="rounded bg-light-surface-container-lowest border border-light-outline-variant p-gutter-sm flex flex-col gap-1">
                    <p className="font-body text-label-sm text-light-on-surface-variant">
                      Equivalencia jornada {fullDayHours}h/día ({weeklyDivisor} h/sem)
                    </p>
                    <p className="font-mono text-mono-sm text-light-on-surface tabular-nums">
                      Día completo ({fullDayHours}h): {formatCop(fullDayRate)} • Hora: {formatCop(baseHourly)}/h
                    </p>
                    <p className="font-mono text-mono-sm text-light-primary tabular-nums">
                      Extra diurna: {formatCop(dayExtraRate)}/h • Nocturna: {formatCop(nightExtraRate)}/h
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="font-headline text-title-md text-light-on-surface">
                      Historial salarial semanal con vigencia
                    </h3>
                    <p className="font-body text-body-sm text-light-on-surface-variant">
                      Registra incrementos semanales o cambios de vigencia.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={addSalaryRow}
                    className="inline-flex items-center gap-1 px-3 py-2 rounded bg-light-primary text-light-on-primary font-body text-label-md whitespace-nowrap hover:bg-light-primary-container"
                  >
                    <span className="material-symbols-outlined text-body-lg">add</span>
                    <span>Agregar salario</span>
                  </button>
                </div>

                <div className="flex flex-col gap-gutter-xs">
                  {form.salaryHistory.map((item, idx) => (
                    <div
                      key={item.id}
                      className="rounded border border-light-outline-variant bg-light-surface-container-low p-gutter-sm grid grid-cols-1 md:grid-cols-12 gap-gutter-sm items-end"
                    >
                      <label className="md:col-span-4 flex flex-col gap-1">
                        <span className="font-body text-label-sm text-light-on-surface-variant">
                          Pago semanal (COP)
                        </span>
                        <input
                          type="number"
                          min={0}
                          step={1}
                          value={item.amountCop}
                          onChange={(e) =>
                            updateSalaryRow(idx, { amountCop: Number(e.target.value) })
                          }
                          className="min-h-[38px] px-2.5 py-1.5 rounded border border-light-outline bg-light-surface-container-lowest font-mono text-mono-sm tabular-nums"
                        />
                      </label>
                      <label className="md:col-span-5 flex flex-col gap-1">
                        <span className="font-body text-label-sm text-light-on-surface-variant">
                          Período / Vigencia
                        </span>
                        <input
                          type="text"
                          value={item.effectiveRange}
                          onChange={(e) =>
                            updateSalaryRow(idx, { effectiveRange: e.target.value })
                          }
                          placeholder="Vigente desde 01 ene 2026"
                          className="min-h-[38px] px-2.5 py-1.5 rounded border border-light-outline bg-light-surface-container-lowest text-body-sm"
                        />
                      </label>
                      <label className="md:col-span-2 flex flex-col gap-1">
                        <span className="font-body text-label-sm text-light-on-surface-variant">
                          Estado
                        </span>
                        <select
                          value={item.status}
                          onChange={(e) =>
                            updateSalaryRow(idx, {
                              status: e.target.value as 'Vigente' | 'Histórico',
                            })
                          }
                          className="min-h-[38px] px-2 py-1.5 rounded border border-light-outline bg-light-surface-container-lowest text-body-sm"
                        >
                          <option value="Vigente">Vigente</option>
                          <option value="Histórico">Histórico</option>
                        </select>
                      </label>
                      <div className="md:col-span-1 flex justify-end">
                        <button
                          type="button"
                          onClick={() => removeSalaryRow(idx)}
                          aria-label="Eliminar registro salarial"
                          className="inline-flex items-center justify-center w-9 h-9 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-error hover:bg-light-error-container"
                        >
                          <span className="material-symbols-outlined text-title-md">delete</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Section 5: Documentos */}
            {section === 'documentos' && (
              <div className="flex flex-col gap-gutter-md">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-headline text-title-md text-light-on-surface">
                      Documentos del expediente
                    </h3>
                    <p className="font-body text-body-sm text-light-on-surface-variant">
                      Administra soportes digitales, certificados SST, identidad y novedades.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={addDocumentRow}
                    className="inline-flex items-center gap-1 px-3 py-2 rounded bg-light-primary text-light-on-primary font-body text-label-md whitespace-nowrap hover:bg-light-primary-container"
                  >
                    <span className="material-symbols-outlined text-body-lg">add</span>
                    <span>Agregar documento</span>
                  </button>
                </div>

                {form.documents.length === 0 ? (
                  <p className="rounded bg-light-surface-container-low p-gutter-md font-body text-body-md text-light-on-surface-variant">
                    No hay documentos cargados. Usa &ldquo;Agregar documento&rdquo; para añadir uno.
                  </p>
                ) : (
                  <div className="flex flex-col gap-gutter-xs">
                    {form.documents.map((doc, idx) => (
                      <div
                        key={doc.id}
                        className="rounded border border-light-outline-variant bg-light-surface-container-low p-gutter-sm grid grid-cols-1 md:grid-cols-12 gap-gutter-sm items-end"
                      >
                        <label className="md:col-span-4 flex flex-col gap-1">
                          <span className="font-body text-label-sm text-light-on-surface-variant">
                            Nombre del archivo / documento
                          </span>
                          <input
                            type="text"
                            value={doc.name}
                            onChange={(e) => updateDocumentRow(idx, { name: e.target.value })}
                            placeholder="Ej. Contrato_firmado.pdf"
                            className="min-h-[38px] px-2.5 py-1.5 rounded border border-light-outline bg-light-surface-container-lowest text-body-sm"
                          />
                        </label>
                        <label className="md:col-span-3 flex flex-col gap-1">
                          <span className="font-body text-label-sm text-light-on-surface-variant">
                            Categoría
                          </span>
                          <select
                            value={doc.category}
                            onChange={(e) => updateDocumentRow(idx, { category: e.target.value })}
                            className="min-h-[38px] px-2 py-1.5 rounded border border-light-outline bg-light-surface-container-lowest text-body-sm"
                          >
                            <option value="Identidad">Identidad</option>
                            <option value="Contractual">Contractual</option>
                            <option value="SST / ARL">SST / ARL</option>
                            <option value="Seguridad social">Seguridad social</option>
                            <option value="Movilidad">Movilidad</option>
                            <option value="Formación">Formación</option>
                            <option value="Novedades">Novedades</option>
                            <option value="General">General</option>
                          </select>
                        </label>
                        <label className="md:col-span-2 flex flex-col gap-1">
                          <span className="font-body text-label-sm text-light-on-surface-variant">
                            Fecha carga
                          </span>
                          <input
                            type="text"
                            value={doc.uploadedAt}
                            onChange={(e) => updateDocumentRow(idx, { uploadedAt: e.target.value })}
                            placeholder="07 dic 2026"
                            className="min-h-[38px] px-2.5 py-1.5 rounded border border-light-outline bg-light-surface-container-lowest text-body-sm"
                          />
                        </label>
                        <label className="md:col-span-2 flex items-center gap-2 min-h-[38px] px-2">
                          <input
                            type="checkbox"
                            checked={doc.verified}
                            onChange={(e) =>
                              updateDocumentRow(idx, { verified: e.target.checked })
                            }
                            className="w-4 h-4 accent-light-primary"
                          />
                          <span className="font-body text-label-sm text-light-on-surface">
                            Verificado
                          </span>
                        </label>
                        <div className="md:col-span-1 flex justify-end">
                          <button
                            type="button"
                            onClick={() => removeDocumentRow(idx)}
                            aria-label="Eliminar documento"
                            className="inline-flex items-center justify-center w-9 h-9 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-error hover:bg-light-error-container"
                          >
                            <span className="material-symbols-outlined text-title-md">delete</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Sticky Footer */}
          <footer className="px-gutter-lg py-gutter-md border-t border-light-outline-variant bg-light-surface-container-low flex flex-wrap items-center justify-between gap-gutter-sm shrink-0">
            {mode === 'create' ? (
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={sendInviteOnCreate}
                  onChange={(e) => setSendInviteOnCreate(e.target.checked)}
                  className="w-4 h-4 accent-light-primary"
                />
                <span className="font-body text-label-md text-light-on-surface">
                  Enviar invitación por correo al guardar
                </span>
              </label>
            ) : (
              <div className="flex items-center gap-gutter-xs text-body-sm text-light-on-surface-variant">
                <span>Sección actual:</span>
                <span className="font-body text-label-md text-light-on-surface">
                  {SECTIONS.find((s) => s.id === section)?.label}
                </span>
              </div>
            )}
            <div className="flex flex-wrap items-center justify-end gap-gutter-sm w-full sm:w-auto">
              <button
                type="button"
                onClick={onClose}
                disabled={submitting}
                className="flex-1 sm:flex-none px-gutter-md py-2.5 rounded-md border border-light-outline-variant bg-light-surface-container-lowest font-body text-label-md text-light-on-surface hover:bg-light-surface-container disabled:opacity-60"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="flex-1 sm:flex-none px-gutter-lg py-2.5 rounded-md bg-light-primary text-light-on-primary font-body text-label-lg hover:bg-light-primary-container disabled:opacity-75"
              >
                {submitting
                  ? 'Guardando...'
                  : mode === 'create'
                  ? sendInviteOnCreate
                    ? 'Guardar y enviar invitación'
                    : 'Crear expediente completo'
                  : 'Guardar cambios del expediente'}
              </button>
            </div>
          </footer>
        </form>
      </div>
    </div>
  );
}
