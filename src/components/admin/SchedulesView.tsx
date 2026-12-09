import React, { useEffect, useState } from 'react';
import {
  addMinutesTo24hAs12h,
  calculateOvertimeHourPriceCop,
  format24hTo12h,
  formatCop,
  formatOvertimeRuleLabel,
  useAppStore,
} from '../../store/appStore';
import { OvertimeCategory, OvertimePricingMode, OvertimeRatesConfig } from '../../types';

function diffTimeMinutes(start: string, end: string): number {
  const [sh, sm] = start.split(':').map(Number);
  const [eh, em] = end.split(':').map(Number);
  if (Number.isNaN(sh) || Number.isNaN(eh)) return 0;
  return Math.max(0, eh * 60 + em - (sh * 60 + sm));
}

function formatDur(mins: number): string {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${h}h ${m.toString().padStart(2, '0')}m`;
}

const REFERENCE_SALARY_COP = 500000;

const OVERTIME_RULE_CARDS: {
  key: keyof OvertimeRatesConfig;
  category: OvertimeCategory;
  title: string;
  subtitle: string;
  defaultPct: number;
}[] = [
  {
    key: 'overtimeDay',
    category: 'Extra diurna',
    title: 'Extra diurna',
    subtitle: '06:00 a. m. – 09:00 p. m.',
    defaultPct: 25,
  },
  {
    key: 'overtimeNight',
    category: 'Extra nocturna',
    title: 'Extra nocturna',
    subtitle: '09:00 p. m. – 06:00 a. m.',
    defaultPct: 75,
  },
  {
    key: 'nightSurcharge',
    category: 'Recargo nocturno',
    title: 'Recargo nocturno',
    subtitle: 'Jornada ordinaria nocturna',
    defaultPct: 35,
  },
];

export function SchedulesView() {
  const { schedule, updateSchedule, addException } = useAppStore();
  const [draft, setDraft] = useState(schedule);
  const [excModal, setExcModal] = useState(false);
  const [excForm, setExcForm] = useState({ employeeName: '', detail: '', badge: 'Acuerdo' });
  const [inlineSaved, setInlineSaved] = useState(false);
  const [savingShifts, setSavingShifts] = useState(false);
  const [shiftsSaved, setShiftsSaved] = useState(false);
  const [shiftError, setShiftError] = useState<string | null>(null);

  useEffect(() => {
    setDraft(schedule);
  }, [schedule]);

  const morningEnabled = draft.morningEnabled !== false;
  const afternoonEnabled = draft.afternoonEnabled !== false;
  const morningMins = morningEnabled ? diffTimeMinutes(draft.morningStart, draft.morningEnd) : 0;
  const afternoonMins = afternoonEnabled ? diffTimeMinutes(draft.afternoonStart, draft.afternoonEnd) : 0;
  const totalHoursNumeric = Math.round(((morningMins + afternoonMins) / 60) * 10) / 10;
  const totalHoursLabel = Number.isInteger(totalHoursNumeric)
    ? `${totalHoursNumeric}`
    : totalHoursNumeric.toFixed(1);

  const hasShiftChanges =
    (schedule.morningEnabled !== false) !== morningEnabled ||
    (schedule.afternoonEnabled !== false) !== afternoonEnabled ||
    draft.morningStart !== schedule.morningStart ||
    draft.morningEnd !== schedule.morningEnd ||
    draft.afternoonStart !== schedule.afternoonStart ||
    draft.afternoonEnd !== schedule.afternoonEnd ||
    (draft.breakMorningStart || '10:00') !== (schedule.breakMorningStart || '10:00') ||
    (draft.breakAfternoonStart || '15:30') !== (schedule.breakAfternoonStart || '15:30') ||
    (draft.breakWindowMin || 10) !== (schedule.breakWindowMin || 10) ||
    (draft.breakDurationMin || 10) !== (schedule.breakDurationMin || 10);

  const validateAndSaveSchedule = async (targetDraft = draft): Promise<boolean> => {
    setShiftError(null);
    const mOn = targetDraft.morningEnabled !== false;
    const aOn = targetDraft.afternoonEnabled !== false;

    if (!mOn && !aOn) {
      setShiftError('Debe quedar al menos una jornada activa (mañana o tarde).');
      return false;
    }
    if (mOn && diffTimeMinutes(targetDraft.morningStart, targetDraft.morningEnd) <= 0) {
      setShiftError('En Jornada mañana, la hora de finalización debe ser mayor a la de inicio.');
      return false;
    }
    if (aOn && diffTimeMinutes(targetDraft.afternoonStart, targetDraft.afternoonEnd) <= 0) {
      setShiftError('En Jornada tarde, la hora de finalización debe ser mayor a la de inicio.');
      return false;
    }

    setSavingShifts(true);
    try {
      await updateSchedule(targetDraft);
      window.dispatchEvent(new CustomEvent('mc-schedule-saved'));
      setShiftsSaved(true);
      setTimeout(() => setShiftsSaved(false), 3000);
      return true;
    } catch (err: unknown) {
      setShiftError(err instanceof Error ? err.message : 'No se pudo guardar el horario.');
      return false;
    } finally {
      setSavingShifts(false);
    }
  };

  useEffect(() => {
    const handler = () => {
      void validateAndSaveSchedule(draft);
    };
    window.addEventListener('mc-save-schedule', handler);
    return () => window.removeEventListener('mc-save-schedule', handler);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft]);

  const toggleSat = () => {
    const next = { ...draft, saturdayEnabled: !draft.saturdayEnabled };
    setDraft(next);
    void updateSchedule(next);
  };

  const toggleSun = () => {
    const next = { ...draft, sundayEnabled: !draft.sundayEnabled };
    setDraft(next);
    void updateSchedule(next);
  };

  const updateRateRule = (
    key: keyof OvertimeRatesConfig,
    category: OvertimeCategory,
    defaultPct: number,
    patch: { mode?: OvertimePricingMode; value?: number }
  ) => {
    setDraft((prev) => {
      const current = prev.overtimeRates[key];
      let nextMode = patch.mode ?? current.mode;
      let nextValue = patch.value ?? current.value;

      if (patch.mode && patch.mode !== current.mode && patch.value === undefined) {
        if (patch.mode === 'fixed_cop') {
          const computed = calculateOvertimeHourPriceCop(REFERENCE_SALARY_COP, category, prev);
          nextValue = Math.max(1000, Math.round(computed / 100) * 100);
        } else {
          nextValue = defaultPct;
        }
      }

      return {
        ...prev,
        overtimeRates: {
          ...prev.overtimeRates,
          [key]: {
            mode: nextMode,
            value: Math.max(0, Number(nextValue) || 0),
          },
        },
      };
    });
  };

  const handleSaveRatesInline = async () => {
    await updateSchedule(draft);
    window.dispatchEvent(new CustomEvent('mc-schedule-saved'));
    setInlineSaved(true);
    setTimeout(() => setInlineSaved(false), 2500);
  };

  const handleAddException = (e: React.FormEvent) => {
    e.preventDefault();
    if (!excForm.employeeName.trim() || !excForm.detail.trim()) return;
    addException(excForm);
    setExcForm({ employeeName: '', detail: '', badge: 'Acuerdo' });
    setExcModal(false);
  };

  const sundayRule = draft.overtimeRates.sundayHoliday;
  const sundayPreview = calculateOvertimeHourPriceCop(REFERENCE_SALARY_COP, 'Fin de semana', draft);

  return (
    <>
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-gutter-lg items-start">
        {/* Left 7 Columns: Monday–Friday Ordinary Shift & Overtime Rules */}
        <div className="xl:col-span-7 flex flex-col gap-gutter-md">
          {/* Ordinary Schedule Card */}
          <section
            aria-label="Jornada ordinaria lunes a viernes"
            className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md"
          >
            <header className="flex items-start justify-between gap-gutter-sm">
              <div>
                <h2 className="font-headline text-headline-md text-light-on-surface">
                  Jornada ordinaria (Lunes a viernes)
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  El intervalo de almuerzo entre mañana y tarde no se cuenta como tiempo trabajado
                </p>
              </div>
              <span className="px-gutter-sm py-1 rounded-full bg-success text-on-success font-body text-label-md shrink-0 tabular-nums">
                {totalHoursLabel}h / día
              </span>
            </header>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
              {/* Morning Block */}
              <div
                className={`rounded bg-light-surface-container-low border border-light-outline-variant p-gutter-md flex flex-col gap-gutter-sm ${
                  morningEnabled ? '' : 'opacity-70'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <span className="font-body text-title-md text-light-on-surface block">
                      Jornada mañana
                    </span>
                    <span className="font-body text-body-sm text-light-on-surface-variant">
                      {morningEnabled
                        ? `${format24hTo12h(draft.morningStart)} – ${format24hTo12h(draft.morningEnd)}`
                        : 'Deshabilitada'}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-mono text-mono-sm text-light-primary tabular-nums">
                      {formatDur(morningMins)}
                    </span>
                    <button
                      type="button"
                      aria-pressed={morningEnabled}
                      onClick={() => {
                        setShiftsSaved(false);
                        setShiftError(null);
                        setDraft({ ...draft, morningEnabled: !morningEnabled });
                      }}
                      className={`px-2.5 py-1 rounded-full font-body text-label-sm transition-colors ${
                        morningEnabled
                          ? 'bg-success text-on-success'
                          : 'bg-light-surface-variant text-light-on-surface-variant'
                      }`}
                    >
                      {morningEnabled ? 'Activa' : 'Inactiva'}
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-gutter-sm">
                  <label className="flex flex-col gap-gutter-xs">
                    <span className="font-body text-label-md text-light-on-surface-variant">
                      Inicio
                    </span>
                    <input
                      type="time"
                      disabled={!morningEnabled}
                      value={draft.morningStart}
                      onChange={(e) => {
                        setShiftsSaved(false);
                        setShiftError(null);
                        setDraft({ ...draft, morningStart: e.target.value });
                      }}
                      className="w-full min-h-[40px] px-2.5 py-1.5 rounded bg-light-surface-container-lowest border border-light-outline text-light-on-surface font-mono text-mono-sm disabled:opacity-50"
                    />
                  </label>
                  <label className="flex flex-col gap-gutter-xs">
                    <span className="font-body text-label-md text-light-on-surface-variant">
                      Finalización
                    </span>
                    <input
                      type="time"
                      disabled={!morningEnabled}
                      value={draft.morningEnd}
                      onChange={(e) => {
                        setShiftsSaved(false);
                        setShiftError(null);
                        setDraft({ ...draft, morningEnd: e.target.value });
                      }}
                      className="w-full min-h-[40px] px-2.5 py-1.5 rounded bg-light-surface-container-lowest border border-light-outline text-light-on-surface font-mono text-mono-sm disabled:opacity-50"
                    />
                  </label>
                </div>
              </div>

              {/* Afternoon Block */}
              <div
                className={`rounded bg-light-surface-container-low border border-light-outline-variant p-gutter-md flex flex-col gap-gutter-sm ${
                  afternoonEnabled ? '' : 'opacity-70'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <span className="font-body text-title-md text-light-on-surface block">
                      Jornada tarde
                    </span>
                    <span className="font-body text-body-sm text-light-on-surface-variant">
                      {afternoonEnabled
                        ? `${format24hTo12h(draft.afternoonStart)} – ${format24hTo12h(draft.afternoonEnd)}`
                        : 'Deshabilitada'}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-mono text-mono-sm text-light-primary tabular-nums">
                      {formatDur(afternoonMins)}
                    </span>
                    <button
                      type="button"
                      aria-pressed={afternoonEnabled}
                      onClick={() => {
                        setShiftsSaved(false);
                        setShiftError(null);
                        setDraft({ ...draft, afternoonEnabled: !afternoonEnabled });
                      }}
                      className={`px-2.5 py-1 rounded-full font-body text-label-sm transition-colors ${
                        afternoonEnabled
                          ? 'bg-success text-on-success'
                          : 'bg-light-surface-variant text-light-on-surface-variant'
                      }`}
                    >
                      {afternoonEnabled ? 'Activa' : 'Inactiva'}
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-gutter-sm">
                  <label className="flex flex-col gap-gutter-xs">
                    <span className="font-body text-label-md text-light-on-surface-variant">
                      Inicio
                    </span>
                    <input
                      type="time"
                      disabled={!afternoonEnabled}
                      value={draft.afternoonStart}
                      onChange={(e) => {
                        setShiftsSaved(false);
                        setShiftError(null);
                        setDraft({ ...draft, afternoonStart: e.target.value });
                      }}
                      className="w-full min-h-[40px] px-2.5 py-1.5 rounded bg-light-surface-container-lowest border border-light-outline text-light-on-surface font-mono text-mono-sm disabled:opacity-50"
                    />
                  </label>
                  <label className="flex flex-col gap-gutter-xs">
                    <span className="font-body text-label-md text-light-on-surface-variant">
                      Finalización
                    </span>
                    <input
                      type="time"
                      disabled={!afternoonEnabled}
                      value={draft.afternoonEnd}
                      onChange={(e) => {
                        setShiftsSaved(false);
                        setShiftError(null);
                        setDraft({ ...draft, afternoonEnd: e.target.value });
                      }}
                      className="w-full min-h-[40px] px-2.5 py-1.5 rounded bg-light-surface-container-lowest border border-light-outline text-light-on-surface font-mono text-mono-sm disabled:opacity-50"
                    />
                  </label>
                </div>
              </div>
            </div>

            {/* Active Breaks Schedule & Window Policy */}
            <div className="rounded bg-light-surface-container-low border border-light-outline-variant p-gutter-md flex flex-col gap-gutter-sm">
              <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
                <div>
                  <p className="font-body text-label-lg text-light-on-surface">
                    Pausas activas (ventana de activación y duración automática)
                  </p>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    Solo activables dentro de su ventana • Al terminar la duración, reanuda la jornada automáticamente
                  </p>
                </div>
                <span className="px-gutter-sm py-1 rounded-full bg-light-secondary-container text-light-on-secondary-container font-body text-label-md shrink-0 tabular-nums">
                  Ventana {draft.breakWindowMin || 10}m • Pausa {draft.breakDurationMin || 10}m
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-gutter-sm">
                <label className="flex flex-col gap-1">
                  <span className="font-body text-label-sm text-light-on-surface-variant">
                    Inicio mañana
                  </span>
                  <input
                    type="time"
                    value={draft.breakMorningStart || '10:00'}
                    onChange={(e) => {
                      const v = e.target.value;
                      setDraft({
                        ...draft,
                        breakMorningStart: v,
                        breakMorningTime: format24hTo12h(v),
                      });
                    }}
                    className="w-full min-h-[38px] px-2 py-1 rounded bg-light-surface-container-lowest border border-light-outline font-mono text-mono-sm"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-body text-label-sm text-light-on-surface-variant">
                    Inicio tarde
                  </span>
                  <input
                    type="time"
                    value={draft.breakAfternoonStart || '15:30'}
                    onChange={(e) => {
                      const v = e.target.value;
                      setDraft({
                        ...draft,
                        breakAfternoonStart: v,
                        breakAfternoonTime: format24hTo12h(v),
                      });
                    }}
                    className="w-full min-h-[38px] px-2 py-1 rounded bg-light-surface-container-lowest border border-light-outline font-mono text-mono-sm"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-body text-label-sm text-light-on-surface-variant">
                    Ventana (min)
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={60}
                    value={draft.breakWindowMin || 10}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        breakWindowMin: Math.max(1, Math.min(60, Number(e.target.value) || 10)),
                      })
                    }
                    className="w-full min-h-[38px] px-2.5 py-1 rounded bg-light-surface-container-lowest border border-light-outline font-mono text-mono-sm tabular-nums"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-body text-label-sm text-light-on-surface-variant">
                    Duración (min)
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={60}
                    value={draft.breakDurationMin || 10}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        breakDurationMin: Math.max(1, Math.min(60, Number(e.target.value) || 10)),
                      })
                    }
                    className="w-full min-h-[38px] px-2.5 py-1 rounded bg-light-surface-container-lowest border border-light-outline font-mono text-mono-sm tabular-nums"
                  />
                </label>
              </div>

              <p className="font-body text-body-sm text-light-on-surface-variant">
                Ventanas activas: <strong>{format24hTo12h(draft.breakMorningStart || '10:00')} – {addMinutesTo24hAs12h(draft.breakMorningStart || '10:00', draft.breakWindowMin || 10)}</strong> y{' '}
                <strong>{format24hTo12h(draft.breakAfternoonStart || '15:30')} – {addMinutesTo24hAs12h(draft.breakAfternoonStart || '15:30', draft.breakWindowMin || 10)}</strong>
              </p>
            </div>

            {shiftError && (
              <p className="font-body text-body-sm text-light-error bg-light-error-container px-3 py-2 rounded">
                {shiftError}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-gutter-sm pt-gutter-xs border-t border-light-outline-variant">
              <p className="font-body text-body-sm text-light-on-surface-variant">
                {shiftsSaved
                  ? 'Jornadas y pausas activas guardadas y sincronizadas con los empleados.'
                  : hasShiftChanges
                  ? 'Tienes cambios sin guardar en las jornadas.'
                  : 'Las jornadas vigentes se muestran automáticamente en la app del empleado.'}
              </p>
              <div className="flex items-center gap-gutter-xs">
                {hasShiftChanges && (
                  <button
                    type="button"
                    onClick={() => {
                      setDraft(schedule);
                      setShiftError(null);
                      setShiftsSaved(false);
                    }}
                    className="px-gutter-md py-2 rounded-md border border-light-outline-variant text-light-on-surface font-body text-label-md hover:bg-light-surface-container-low"
                  >
                    Restablecer
                  </button>
                )}
                <button
                  type="button"
                  disabled={savingShifts}
                  onClick={() => void validateAndSaveSchedule(draft)}
                  className="inline-flex items-center gap-gutter-xs px-gutter-md py-2 rounded-md bg-light-primary text-light-on-primary font-body text-label-md hover:bg-light-primary-container disabled:opacity-60 whitespace-nowrap"
                >
                  <span className="material-symbols-outlined text-title-sm" aria-hidden="true">
                    {shiftsSaved ? 'check_circle' : 'save'}
                  </span>
                  <span>
                    {savingShifts
                      ? 'Guardando...'
                      : shiftsSaved
                      ? 'Jornadas guardadas'
                      : 'Guardar jornadas'}
                  </span>
                </button>
              </div>
            </div>
          </section>

          {/* Global Overtime Pricing Rules */}
          <section
            aria-label="Reglas de horas extras y recargos"
            className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md"
          >
            <header className="flex flex-wrap items-start justify-between gap-gutter-sm">
              <div>
                <h2 className="font-headline text-headline-md text-light-on-surface">
                  Tarifas globales de horas extras y recargos
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  Aplica a toda la empresa (COP/h fijo o % de recargo) • No altera períodos cerrados
                </p>
              </div>

              <label className="flex items-center gap-2 rounded bg-light-surface-container-low border border-light-outline-variant px-2.5 py-1.5">
                <span className="font-body text-label-sm text-light-on-surface-variant whitespace-nowrap">
                  Base semanal (10h/día):
                </span>
                <input
                  type="number"
                  min={20}
                  max={80}
                  value={draft.weeklyHoursDivisor || 50}
                  onChange={(e) => {
                    const nextWeekly = Math.max(20, Number(e.target.value) || 50);
                    setDraft({
                      ...draft,
                      weeklyHoursDivisor: nextWeekly,
                      fullDayHours: Math.round((nextWeekly / 5) * 10) / 10,
                    });
                  }}
                  className="w-16 px-2 py-1 rounded border border-light-outline bg-light-surface-container-lowest font-mono text-mono-sm text-right tabular-nums"
                />
                <span className="font-body text-label-sm text-light-on-surface-variant">h/sem</span>
              </label>
            </header>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-sm">
              {OVERTIME_RULE_CARDS.map((item) => {
                const rule = draft.overtimeRates[item.key];
                const previewHourCop = calculateOvertimeHourPriceCop(
                  REFERENCE_SALARY_COP,
                  item.category,
                  draft
                );
                return (
                  <div
                    key={item.key}
                    className="rounded bg-light-surface-container-low border border-light-outline-variant p-gutter-sm flex flex-col justify-between gap-gutter-sm"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-1">
                        <p className="font-body text-label-lg text-light-on-surface">{item.title}</p>
                        <span className="font-mono text-mono-sm text-light-primary tabular-nums">
                          {formatOvertimeRuleLabel(rule)}
                        </span>
                      </div>
                      <p className="font-body text-body-sm text-light-on-surface-variant">
                        {item.subtitle}
                      </p>
                    </div>

                    {/* Mode Selector */}
                    <div className="grid grid-cols-2 gap-1 p-0.5 rounded bg-light-surface-container-lowest border border-light-outline-variant">
                      <button
                        type="button"
                        onClick={() =>
                          updateRateRule(item.key, item.category, item.defaultPct, {
                            mode: 'percentage',
                          })
                        }
                        className={`py-1 rounded font-body text-label-sm whitespace-nowrap transition-colors ${
                          rule.mode === 'percentage'
                            ? 'bg-light-primary text-light-on-primary'
                            : 'text-light-on-surface-variant hover:text-light-on-surface'
                        }`}
                      >
                        % Recargo
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updateRateRule(item.key, item.category, item.defaultPct, {
                            mode: 'fixed_cop',
                          })
                        }
                        className={`py-1 rounded font-body text-label-sm whitespace-nowrap transition-colors ${
                          rule.mode === 'fixed_cop'
                            ? 'bg-light-primary text-light-on-primary'
                            : 'text-light-on-surface-variant hover:text-light-on-surface'
                        }`}
                      >
                        COP fijo/h
                      </button>
                    </div>

                    {/* Value Input */}
                    <label className="flex items-center gap-1.5 rounded border border-light-outline bg-light-surface-container-lowest px-2.5 min-h-[38px]">
                      <span className="font-mono text-mono-sm text-light-on-surface-variant">
                        {rule.mode === 'fixed_cop' ? '$' : '+'}
                      </span>
                      <input
                        type="number"
                        min={0}
                        step="any"
                        value={rule.value}
                        onChange={(e) =>
                          updateRateRule(item.key, item.category, item.defaultPct, {
                            value: Number(e.target.value),
                          })
                        }
                        aria-label={`Valor tarifa ${item.title}`}
                        className="w-full py-1 bg-transparent font-mono text-mono-md text-light-on-surface tabular-nums focus:outline-none"
                      />
                      <span className="font-mono text-mono-sm text-light-on-surface-variant shrink-0">
                        {rule.mode === 'fixed_cop' ? 'COP/h' : '%'}
                      </span>
                    </label>

                    <p className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                      Ref. $500.000/sem: <strong className="font-mono text-light-on-surface">{formatCop(previewHourCop)}/h</strong>
                    </p>
                  </div>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-gutter-sm pt-gutter-xs border-t border-light-outline-variant">
              <p className="font-body text-body-sm text-light-on-surface-variant">
                {inlineSaved
                  ? 'Tarifas globales aplicadas y recalculadas en nómina abierta.'
                  : 'Usa "Aplicar tarifas globales" o "Guardar cambios" en la barra superior.'}
              </p>
              <button
                type="button"
                onClick={handleSaveRatesInline}
                className="px-gutter-md py-2 rounded-md bg-light-primary text-light-on-primary font-body text-label-md hover:bg-light-primary-container whitespace-nowrap"
              >
                {inlineSaved ? 'Tarifas aplicadas' : 'Aplicar tarifas globales'}
              </button>
            </div>
          </section>
        </div>

        {/* Right 5 Columns: Independent Weekend Work Module & Exceptions */}
        <div className="xl:col-span-5 flex flex-col gap-gutter-md">
          <section
            aria-label="Trabajo en fines de semana"
            className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md"
          >
            <header className="flex items-start justify-between gap-gutter-sm">
              <div>
                <h2 className="font-headline text-headline-md text-light-on-surface">
                  Trabajo en fines de semana
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  Registro extraordinario independiente de lunes a viernes
                </p>
              </div>
            </header>

            {/* Saturday Toggle Card */}
            <div className="rounded bg-light-surface-container-low border border-light-outline-variant p-gutter-md flex flex-col gap-gutter-sm">
              <div className="flex items-center justify-between gap-gutter-sm">
                <div>
                  <p className="font-body text-label-lg text-light-on-surface">
                    Habilitar sábado
                  </p>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    {draft.saturdayScheduleLabel}
                  </p>
                </div>
                <button
                  type="button"
                  aria-pressed={draft.saturdayEnabled}
                  onClick={toggleSat}
                  className={`px-3 py-1.5 rounded-full font-body text-label-md shrink-0 transition-colors ${
                    draft.saturdayEnabled
                      ? 'bg-success text-on-success'
                      : 'bg-light-surface-variant text-light-on-surface-variant'
                  }`}
                >
                  {draft.saturdayEnabled ? 'Habilitado' : 'Inactivo'}
                </button>
              </div>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                Concepto: Trabajo extraordinario sábado (clasificación separada en informes).
              </p>
            </div>

            {/* Sunday / Holiday Toggle & Global Tariff Card */}
            <div className="rounded bg-light-surface-container-low border border-light-outline-variant p-gutter-md flex flex-col gap-gutter-sm">
              <div className="flex items-center justify-between gap-gutter-sm">
                <div>
                  <p className="font-body text-label-lg text-light-on-surface">
                    Habilitar domingo / festivo
                  </p>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    Descanso obligatorio • Tarifa {formatOvertimeRuleLabel(sundayRule)}
                  </p>
                </div>
                <button
                  type="button"
                  aria-pressed={draft.sundayEnabled}
                  onClick={toggleSun}
                  className={`px-3 py-1.5 rounded-full font-body text-label-md shrink-0 transition-colors ${
                    draft.sundayEnabled
                      ? 'bg-success text-on-success'
                      : 'bg-light-surface-variant text-light-on-surface-variant'
                  }`}
                >
                  {draft.sundayEnabled ? 'Habilitado' : 'Inactivo'}
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-xs pt-1">
                <div className="grid grid-cols-2 gap-1 p-0.5 rounded bg-light-surface-container-lowest border border-light-outline-variant">
                  <button
                    type="button"
                    onClick={() =>
                      updateRateRule('sundayHoliday', 'Fin de semana', 75, {
                        mode: 'percentage',
                      })
                    }
                    className={`py-1.5 rounded font-body text-label-sm whitespace-nowrap transition-colors ${
                      sundayRule.mode === 'percentage'
                        ? 'bg-light-primary text-light-on-primary'
                        : 'text-light-on-surface-variant hover:text-light-on-surface'
                    }`}
                  >
                    % Recargo
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      updateRateRule('sundayHoliday', 'Fin de semana', 75, {
                        mode: 'fixed_cop',
                      })
                    }
                    className={`py-1.5 rounded font-body text-label-sm whitespace-nowrap transition-colors ${
                      sundayRule.mode === 'fixed_cop'
                        ? 'bg-light-primary text-light-on-primary'
                        : 'text-light-on-surface-variant hover:text-light-on-surface'
                    }`}
                  >
                    COP fijo/h
                  </button>
                </div>

                <label className="flex items-center gap-1.5 rounded border border-light-outline bg-light-surface-container-lowest px-2.5 min-h-[38px]">
                  <span className="font-mono text-mono-sm text-light-on-surface-variant">
                    {sundayRule.mode === 'fixed_cop' ? '$' : '+'}
                  </span>
                  <input
                    type="number"
                    min={0}
                    step="any"
                    value={sundayRule.value}
                    onChange={(e) =>
                      updateRateRule('sundayHoliday', 'Fin de semana', 75, {
                        value: Number(e.target.value),
                      })
                    }
                    aria-label="Tarifa domingo o festivo"
                    className="w-full py-1 bg-transparent font-mono text-mono-md text-light-on-surface tabular-nums focus:outline-none"
                  />
                  <span className="font-mono text-mono-sm text-light-on-surface-variant shrink-0">
                    {sundayRule.mode === 'fixed_cop' ? 'COP/h' : '%'}
                  </span>
                </label>
              </div>

              <p className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                Ref. $500.000/sem: <strong className="font-mono text-light-on-surface">{formatCop(sundayPreview)}/h</strong> • Requiere autorización previa.
              </p>
            </div>
          </section>

          {/* Individual Exceptions */}
          <section
            aria-label="Excepciones individuales autorizadas"
            className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md"
          >
            <header className="flex items-center justify-between gap-gutter-sm">
              <h2 className="font-headline text-headline-md text-light-on-surface">
                Excepciones individuales
              </h2>
              <div className="flex items-center gap-gutter-sm">
                <span className="font-body text-body-sm text-light-on-surface-variant shrink-0">
                  {draft.exceptions.length} activas
                </span>
                <button
                  type="button"
                  onClick={() => setExcModal(true)}
                  className="font-body text-label-md text-light-primary hover:underline"
                >
                  + Agregar
                </button>
              </div>
            </header>

            <div className="divide-y divide-light-outline-variant">
              {draft.exceptions.map((exc) => (
                <div key={exc.id} className="py-2.5 flex items-center justify-between gap-gutter-sm">
                  <div className="min-w-0">
                    <p className="font-body text-label-lg text-light-on-surface truncate">
                      {exc.employeeName}
                    </p>
                    <p className="font-body text-body-sm text-light-on-surface-variant">
                      {exc.detail}
                    </p>
                  </div>
                  <span className="px-gutter-sm py-1 rounded-full bg-light-surface-variant text-light-on-surface-variant font-body text-label-md shrink-0">
                    {exc.badge}
                  </span>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>

      {/* Add Exception Modal */}
      {excModal && (
        <div
          className="fixed inset-0 z-30 bg-light-scrim/50 flex items-center justify-center p-gutter-md"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
            <header className="flex items-center justify-between">
              <h2 className="font-headline text-headline-md text-light-on-surface">
                Nueva excepción de horario
              </h2>
              <button
                type="button"
                onClick={() => setExcModal(false)}
                className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-light-surface-container-low border border-light-outline-variant"
              >
                <span className="material-symbols-outlined text-title-md">close</span>
              </button>
            </header>
            <form onSubmit={handleAddException} className="flex flex-col gap-gutter-md">
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-body text-label-md text-light-on-surface">Empleado</span>
                <input
                  type="text"
                  required
                  value={excForm.employeeName}
                  onChange={(e) => setExcForm({ ...excForm, employeeName: e.target.value })}
                  placeholder="Ej. Mateo Ospina Cardona"
                  className="min-h-[42px] px-3 py-2 rounded border border-light-outline text-body-md"
                />
              </label>
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-body text-label-md text-light-on-surface">
                  Detalle de horario autorizado
                </span>
                <input
                  type="text"
                  required
                  value={excForm.detail}
                  onChange={(e) => setExcForm({ ...excForm, detail: e.target.value })}
                  placeholder="Instalador • 06:30 a. m. – 04:30 p. m."
                  className="min-h-[42px] px-3 py-2 rounded border border-light-outline text-body-md"
                />
              </label>
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-body text-label-md text-light-on-surface">Tipo</span>
                <select
                  value={excForm.badge}
                  onChange={(e) => setExcForm({ ...excForm, badge: e.target.value })}
                  className="min-h-[42px] px-3 py-2 rounded border border-light-outline text-body-md bg-light-surface-container-lowest"
                >
                  <option value="Acuerdo">Acuerdo</option>
                  <option value="Exterior">Exterior</option>
                  <option value="Médico">Médico</option>
                </select>
              </label>
              <button
                type="submit"
                className="w-full py-3 rounded-md bg-light-primary text-light-on-primary text-label-lg hover:bg-light-primary-container"
              >
                Guardar excepción
              </button>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
