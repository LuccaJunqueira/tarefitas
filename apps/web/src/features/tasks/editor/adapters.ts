import {
  checklistStep,
  createTaskVersion,
  durationMs,
  everyNDaysRecurrence,
  essayStep,
  id,
  instantFromEpochMs,
  localDate,
  localTime,
  nextTaskVersion,
  occurrenceDates,
  planReconciliation,
  quizStep,
  singleRecurrence,
  weeklyRecurrence,
  type Occurrence,
  type Recurrence,
  type StepId,
  type TaskStep,
  type TaskVersion,
  type TaskVersionEdits,
  type Weekday,
} from '@tarefitas/core';

import type {
  CompletedOccurrence,
  OccurrenceTimeline,
  TaskCatalogItem,
  TaskCommandResult,
  TaskEditPlan,
  TaskFormState,
  TaskFormStep,
  TaskVersionSummary,
} from './types';

export const ICON_OPTIONS: readonly { readonly key: string; readonly label: string }[] = [
  { key: 'broom', label: 'Vassoura' },
  { key: 'book', label: 'Livro' },
  { key: 'star', label: 'Estrela' },
  { key: 'brush', label: 'Pincel' },
  { key: 'bed', label: 'Cama' },
  { key: 'shirt', label: 'Roupa' },
  { key: 'utensils', label: 'Refeicao' },
  { key: 'backpack', label: 'Mochila' },
  { key: 'pencil', label: 'Lapis' },
  { key: 'dumbbell', label: 'Exercicio' },
  { key: 'music', label: 'Musica' },
  { key: 'palette', label: 'Pintura' },
  { key: 'sun', label: 'Sol' },
  { key: 'moon', label: 'Lua' },
  { key: 'heart', label: 'Cuidado' },
  { key: 'leaf', label: 'Natureza' },
  { key: 'gamepad', label: 'Brincadeira' },
  { key: 'clock', label: 'Tempo' },
  { key: 'flask', label: 'Experimento' },
  { key: 'globe', label: 'Mundo' },
  { key: 'home', label: 'Casa' },
  { key: 'sparkles', label: 'Brilho' },
  { key: 'trophy', label: 'Conquista' },
  { key: 'bike', label: 'Bicicleta' },
];

export const CATEGORY_OPTIONS: readonly { readonly key: string; readonly label: string }[] = [
  { key: 'casa', label: 'Casa' },
  { key: 'estudo', label: 'Estudo' },
  { key: 'afazer', label: 'Afazer' },
  { key: 'saude', label: 'Saude' },
  { key: 'diversao', label: 'Diversao' },
];

export const WEEKDAY_OPTIONS: readonly { readonly key: Weekday; readonly label: string }[] = [
  { key: 'sun', label: 'Domingo' },
  { key: 'mon', label: 'Segunda' },
  { key: 'tue', label: 'Terca' },
  { key: 'wed', label: 'Quarta' },
  { key: 'thu', label: 'Quinta' },
  { key: 'fri', label: 'Sexta' },
  { key: 'sat', label: 'Sabado' },
];

export function makeId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `id-${Math.random().toString(36).slice(2)}-${Date.now()}`;
}

export function emptyForm(childId: string, todayIso: string): TaskFormState {
  return {
    childId,
    title: '',
    icon: ICON_OPTIONS[0]?.key ?? 'broom',
    category: CATEGORY_OPTIONS[0]?.key ?? 'casa',
    stepOrderMode: 'fixed',
    recurrenceKind: 'single',
    dueDate: todayIso,
    weekdays: [],
    intervalDays: 15,
    startsOn: todayIso,
    scheduledTime: '',
    requiresConfirmation: false,
    pointsBase: 10,
    timerSeconds: '',
    steps: [
      {
        key: makeId(),
        kind: 'checklist',
        title: '',
        items: [{ key: makeId(), label: '' }],
      },
    ],
  };
}

export function formFromCatalog(item: TaskCatalogItem): TaskFormState {
  return {
    childId: item.childId,
    title: item.title,
    icon: item.icon,
    category: item.category,
    stepOrderMode: item.stepOrderMode,
    recurrenceKind: item.recurrenceKind,
    dueDate: item.dueDate ?? item.startsOn,
    weekdays: [...item.weekdays],
    intervalDays: item.intervalDays === 30 ? 30 : 15,
    startsOn: item.startsOn,
    scheduledTime: item.scheduledTime ? item.scheduledTime.slice(0, 5) : '',
    requiresConfirmation: item.requiresConfirmation,
    pointsBase: item.pointsBase,
    timerSeconds: item.timerLimitMs === null ? '' : String(Math.floor(item.timerLimitMs / 1000)),
    steps: item.steps.map((step) => ({ ...step })),
  };
}

export function recurrenceToForm(
  kind: string | null | undefined,
  dueDate: string | null | undefined,
  weekdays: readonly string[] | null | undefined,
  intervalDays: number | null | undefined,
): {
  readonly recurrenceKind: TaskCatalogItem['recurrenceKind'];
  readonly dueDate: string | null;
  readonly weekdays: readonly Weekday[];
  readonly intervalDays: number | null;
} {
  if (kind === 'single') {
    return { recurrenceKind: 'single', dueDate: dueDate ?? null, weekdays: [], intervalDays: null };
  }
  if (kind === 'weekly') {
    return {
      recurrenceKind: 'weekly',
      dueDate: null,
      weekdays: (weekdays ?? []).filter((d): d is Weekday =>
        WEEKDAY_OPTIONS.some((option) => option.key === d),
      ),
      intervalDays: null,
    };
  }
  if (kind === 'every_n_days' || kind === 'everyNDays') {
    return {
      recurrenceKind: 'every_n_days',
      dueDate: null,
      weekdays: [],
      intervalDays: intervalDays ?? null,
    };
  }
  return { recurrenceKind: 'single', dueDate: dueDate ?? null, weekdays: [], intervalDays: null };
}

export function toCoreRecurrence(form: TaskFormState): Recurrence {
  if (form.recurrenceKind === 'single') return singleRecurrence(localDate(form.dueDate));
  if (form.recurrenceKind === 'weekly') return weeklyRecurrence(form.weekdays);
  return everyNDaysRecurrence(form.intervalDays);
}

export function recurrenceToDb(form: TaskFormState): {
  readonly kind: 'single' | 'weekly' | 'every_n_days';
  readonly dueDate: string | null;
  readonly weekdays: readonly Weekday[] | null;
  readonly intervalDays: number | null;
} {
  if (form.recurrenceKind === 'single') {
    return { kind: 'single', dueDate: form.dueDate, weekdays: null, intervalDays: null };
  }
  if (form.recurrenceKind === 'weekly') {
    return { kind: 'weekly', dueDate: null, weekdays: form.weekdays, intervalDays: null };
  }
  return {
    kind: 'every_n_days',
    dueDate: null,
    weekdays: null,
    intervalDays: form.intervalDays,
  };
}

export function timerMsFromForm(timerSeconds: string): number | null {
  if (timerSeconds.trim() === '') return null;
  const seconds = Number(timerSeconds);
  if (!Number.isInteger(seconds) || seconds <= 0) return Number.NaN;
  return seconds * 1000;
}

export function toCoreSteps(form: TaskFormState, idFactory: () => string = makeId): TaskStep[] {
  const stepId = (): StepId => id<'StepId'>(idFactory());
  return form.steps.map((step) => {
    if (step.kind === 'checklist') {
      return checklistStep({
        id: stepId(),
        title: step.title,
        items: step.items.map((item) => ({ id: stepId(), label: item.label })),
      });
    }
    if (step.kind === 'quiz') {
      return quizStep({
        id: stepId(),
        question: step.question,
        ...(step.correctAnswer.trim() === '' ? {} : { correctAnswer: step.correctAnswer.trim() }),
        shieldEnabled: step.shieldEnabled,
      });
    }
    return essayStep({ id: stepId(), prompt: step.prompt });
  });
}

/** `create_task` gera os ids das etapas no banco; o gabarito vai em `private`. */
export function stepToRpc(step: TaskStep): Record<string, unknown> {
  if (step.kind === 'checklist') {
    return {
      kind: 'checklist',
      title: step.title,
      items: step.items.map((item) => ({ id: String(item.id), label: item.label })),
    };
  }
  if (step.kind === 'quiz') {
    return {
      kind: 'quiz',
      question: step.question,
      ...(step.correctAnswer === undefined ? {} : { correctAnswer: step.correctAnswer }),
      shieldEnabled: step.shieldEnabled,
    };
  }
  return { kind: 'essay', prompt: step.prompt };
}

export type TaskIdInputs = {
  readonly templateId?: string;
  readonly versionId?: string;
  readonly idFactory?: () => string;
};

export type CreateTaskArgs = {
  readonly p_template_id: string;
  readonly p_version_id: string;
  readonly p_child_id: string;
  readonly p_title: string;
  readonly p_icon: string;
  readonly p_category: string;
  readonly p_step_order_mode: 'fixed' | 'child';
  readonly p_recurrence_kind: 'single' | 'weekly' | 'every_n_days';
  readonly p_recurrence_due_date: string | null;
  readonly p_recurrence_weekdays: readonly Weekday[] | null;
  readonly p_recurrence_interval_days: number | null;
  readonly p_starts_on: string;
  readonly p_scheduled_time: string | null;
  readonly p_requires_confirmation: boolean;
  readonly p_points_base: number;
  readonly p_timer_limit_ms: number | null;
  readonly p_steps: readonly Record<string, unknown>[];
};

/** Valida pelo core antes de montar os argumentos da RPC de criacao. */
export function buildCreateArgs(form: TaskFormState, inputs: TaskIdInputs = {}): CreateTaskArgs {
  const idFactory = inputs.idFactory ?? makeId;
  const templateId = inputs.templateId ?? idFactory();
  const versionId = inputs.versionId ?? idFactory();
  const steps = toCoreSteps(form, idFactory);
  const recurrence = toCoreRecurrence(form);
  const timerLimitMs = timerMsFromForm(form.timerSeconds);
  const scheduledTime = form.scheduledTime.trim() === '' ? undefined : form.scheduledTime;

  createTaskVersion({
    id: id<'TaskVersionId'>(versionId),
    templateId: id<'TemplateId'>(templateId),
    versionNumber: 1,
    title: form.title,
    icon: form.icon,
    category: form.category,
    steps,
    stepOrderMode: form.stepOrderMode,
    recurrence,
    startsOn: localDate(form.startsOn),
    ...(scheduledTime === undefined ? {} : { scheduledTime: localTime(scheduledTime) }),
    requiresConfirmation: form.requiresConfirmation,
    pointsBase: form.pointsBase,
    ...(timerLimitMs === null ? {} : { timerLimitMs: durationMs(timerLimitMs) }),
    modifiedBy: id<'MemberId'>('editor'),
    createdAt: instantFromEpochMs(Date.now()),
  });

  const dbRecurrence = recurrenceToDb(form);

  return {
    p_template_id: templateId,
    p_version_id: versionId,
    p_child_id: form.childId,
    p_title: form.title,
    p_icon: form.icon,
    p_category: form.category,
    p_step_order_mode: form.stepOrderMode,
    p_recurrence_kind: dbRecurrence.kind,
    p_recurrence_due_date: dbRecurrence.dueDate,
    p_recurrence_weekdays: dbRecurrence.weekdays,
    p_recurrence_interval_days: dbRecurrence.intervalDays,
    p_starts_on: form.startsOn,
    p_scheduled_time: scheduledTime === undefined ? null : `${scheduledTime}:00`,
    p_requires_confirmation: form.requiresConfirmation,
    p_points_base: form.pointsBase,
    p_timer_limit_ms: timerLimitMs,
    p_steps: steps.map(stepToRpc),
  };
}

export type EditTaskArgs = {
  readonly p_template_id: string;
  readonly p_version_id: string;
  readonly p_edits: Record<string, unknown>;
};

export type EditBuildResult = {
  readonly args: EditTaskArgs;
  readonly nextVersion: TaskVersion;
};

function coreVersionOfCatalog(item: TaskCatalogItem, idFactory: () => string): TaskVersion {
  const form = formFromCatalog(item);
  const steps = toCoreSteps(form, idFactory);
  return createTaskVersion({
    id: id<'TaskVersionId'>(item.versionId),
    templateId: id<'TemplateId'>(item.templateId),
    versionNumber: item.versionNumber,
    title: item.title,
    icon: item.icon,
    category: item.category,
    steps,
    stepOrderMode: item.stepOrderMode,
    recurrence: toCoreRecurrence(form),
    startsOn: localDate(item.startsOn),
    ...(item.scheduledTime === null ? {} : { scheduledTime: localTime(item.scheduledTime) }),
    requiresConfirmation: item.requiresConfirmation,
    pointsBase: item.pointsBase,
    ...(item.timerLimitMs === null ? {} : { timerLimitMs: durationMs(item.timerLimitMs) }),
    modifiedBy: id<'MemberId'>(item.modifiedBy || 'editor'),
    createdAt: instantFromIsoSafe(item.createdAt),
  });
}

/** Valida a versao seguinte pelo core antes de chamar `apply_task_edit`. */
export function buildEditArgs(
  form: TaskFormState,
  previous: TaskCatalogItem,
  inputs: TaskIdInputs = {},
): EditBuildResult {
  const idFactory = inputs.idFactory ?? makeId;
  const versionId = inputs.versionId ?? idFactory();
  const steps = toCoreSteps(form, idFactory);
  const timerLimitMs = timerMsFromForm(form.timerSeconds);
  const scheduledTime = form.scheduledTime.trim() === '' ? null : form.scheduledTime;
  const edits: TaskVersionEdits = {
    title: form.title,
    icon: form.icon,
    category: form.category,
    stepOrderMode: form.stepOrderMode,
    recurrence: toCoreRecurrence(form),
    startsOn: localDate(form.startsOn),
    ...(scheduledTime === null ? { scheduledTime: undefined } : { scheduledTime: localTime(scheduledTime) }),
    requiresConfirmation: form.requiresConfirmation,
    pointsBase: form.pointsBase,
    ...(timerLimitMs === null ? { timerLimitMs: undefined } : { timerLimitMs: durationMs(timerLimitMs) }),
    steps,
  };

  const nextVersion = nextTaskVersion(coreVersionOfCatalog(previous, idFactory), edits, {
    id: id<'TaskVersionId'>(versionId),
    modifiedBy: id<'MemberId'>(previous.modifiedBy || 'editor'),
    at: instantFromEpochMs(Date.now()),
  });

  return {
    args: {
      p_template_id: previous.templateId,
      p_version_id: versionId,
      p_edits: {
        title: form.title,
        icon: form.icon,
        category: form.category,
        stepOrderMode: form.stepOrderMode,
        recurrence: recurrenceToDb(form),
        startsOn: form.startsOn,
        scheduledTime: scheduledTime === null ? null : `${scheduledTime}:00`,
        requiresConfirmation: form.requiresConfirmation,
        pointsBase: form.pointsBase,
        timerLimitMs,
        steps: steps.map(stepToRpc),
      },
    },
    nextVersion,
  };
}

function instantFromIsoSafe(value: string): ReturnType<typeof instantFromEpochMs> {
  const ms = Date.parse(value);
  return instantFromEpochMs(Number.isNaN(ms) ? 0 : ms);
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function nullableText(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}

function numberOrNull(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function mapFormSteps(value: unknown): TaskFormStep[] {
  if (!Array.isArray(value)) return [];
  const result: TaskFormStep[] = [];
  for (const raw of value) {
    const step = asRecord(raw);
    if (!step) continue;
    const key = text(step.id) || makeId();
    if (step.kind === 'checklist') {
      const items = Array.isArray(step.items)
        ? step.items
            .map((item, index) => {
              const r = asRecord(item);
              if (!r) return null;
              return { key: text(r.id) || `${key}-item-${index}`, label: text(r.label) };
            })
            .filter((item): item is { key: string; label: string } => item !== null)
        : [];
      result.push({ key, kind: 'checklist', title: text(step.title), items });
    } else if (step.kind === 'quiz') {
      result.push({
        key,
        kind: 'quiz',
        question: text(step.question),
        correctAnswer: text(step.correctAnswer),
        shieldEnabled: step.shieldEnabled === true,
      });
    } else if (step.kind === 'essay') {
      result.push({ key, kind: 'essay', prompt: text(step.prompt) });
    }
  }
  return result;
}

/** `get_task_edit`: unico caminho com gabarito, somente para o responsavel. */
export function mapTaskEditPayload(value: unknown): TaskCatalogItem | null {
  const root = asRecord(value);
  const version = asRecord(root?.version);
  if (!root || !version) return null;
  const templateId = text(root.templateId);
  const versionId = text(version.versionId);
  if (!templateId || !versionId) return null;
  const recurrence = asRecord(version.recurrence) ?? {};
  const mapped = recurrenceToForm(
    text(recurrence.kind),
    nullableText(recurrence.dueDate),
    Array.isArray(recurrence.weekdays)
      ? recurrence.weekdays.filter((d): d is string => typeof d === 'string')
      : null,
    numberOrNull(recurrence.intervalDays) ?? undefined,
  );

  return {
    templateId,
    childId: text(root.childId),
    archivedAt: nullableText(root.archivedAt),
    versionId,
    versionNumber: numberOrNull(version.versionNumber) ?? 1,
    title: text(version.title),
    icon: text(version.icon),
    category: text(version.category),
    stepOrderMode: version.stepOrderMode === 'child' ? 'child' : 'fixed',
    recurrenceKind: mapped.recurrenceKind,
    dueDate: mapped.dueDate,
    weekdays: mapped.weekdays,
    intervalDays: mapped.intervalDays,
    startsOn: text(version.startsOn),
    scheduledTime: nullableText(version.scheduledTime),
    requiresConfirmation: version.requiresConfirmation === true,
    pointsBase: numberOrNull(version.pointsBase) ?? 0,
    timerLimitMs: numberOrNull(version.timerLimitMs),
    modifiedBy: text(root.responsibleId),
    createdAt: '',
    steps: mapFormSteps(version.steps),
  };
}

export function mapTaskCommandPayload(value: unknown): TaskCommandResult | null {
  const r = asRecord(value);
  if (!r) return null;
  return {
    templateId: nullableText(r.templateId) ?? undefined,
    versionId: nullableText(r.versionId) ?? undefined,
    versionNumber: numberOrNull(r.versionNumber) ?? undefined,
    created: numberOrNull(r.created) ?? (typeof r.created === 'boolean' ? Number(r.created) : undefined),
    updated: numberOrNull(r.updated) ?? undefined,
    removed: numberOrNull(r.removed) ?? undefined,
    keptTouched: numberOrNull(r.keptTouched) ?? undefined,
    archived: typeof r.archived === 'boolean' ? r.archived : undefined,
    changed: typeof r.changed === 'boolean' ? r.changed : undefined,
  };
}

/** Catalogo de lista: le versoes e etapas sem gabarito (so `get_task_edit` o devolve). */
export function mapTaskCatalogRows(
  templateRows: readonly unknown[],
  versionRows: readonly unknown[],
  stepRows: readonly unknown[],
): TaskCatalogItem[] {
  const versionsByTemplate = new Map<string, Record<string, unknown>[]>();
  for (const raw of versionRows) {
    const r = asRecord(raw);
    const templateId = text(r?.template_id);
    if (!r || !templateId) continue;
    const list = versionsByTemplate.get(templateId) ?? [];
    list.push(r);
    versionsByTemplate.set(templateId, list);
  }

  const stepsByVersion = new Map<string, Record<string, unknown>[]>();
  for (const raw of stepRows) {
    const r = asRecord(raw);
    const versionId = text(r?.version_id);
    if (!r || !versionId) continue;
    const list = stepsByVersion.get(versionId) ?? [];
    list.push(r);
    stepsByVersion.set(versionId, list);
  }

  const items: TaskCatalogItem[] = [];
  for (const raw of templateRows) {
    const template = asRecord(raw);
    const templateId = text(template?.id);
    if (!template || !templateId) continue;
    const versions = versionsByTemplate.get(templateId) ?? [];
    versions.sort((a, b) => (numberOrNull(b.version_number) ?? 0) - (numberOrNull(a.version_number) ?? 0));
    const version = versions[0];
    if (!version) continue;

    const steps = (stepsByVersion.get(text(version.id)) ?? [])
      .slice()
      .sort((a, b) => (numberOrNull(a.position) ?? 0) - (numberOrNull(b.position) ?? 0))
      .map((step): TaskFormStep | null => {
        const key = text(step.id);
        if (!key) return null;
        if (step.kind === 'checklist') {
          const items = Array.isArray(step.checklist_items)
            ? step.checklist_items
                .map((item, index) => {
                  const r = asRecord(item);
                  if (!r) return null;
                  return { key: text(r.id) || `${key}-item-${index}`, label: text(r.label) };
                })
                .filter((item): item is { key: string; label: string } => item !== null)
            : [];
          return { key, kind: 'checklist', title: text(step.title), items };
        }
        if (step.kind === 'quiz') {
          return {
            key,
            kind: 'quiz',
            question: text(step.question),
            correctAnswer: '',
            shieldEnabled: step.shield_enabled === true,
          };
        }
        if (step.kind === 'essay') {
          return { key, kind: 'essay', prompt: text(step.prompt) };
        }
        return null;
      })
      .filter((step): step is TaskFormStep => step !== null);

    const mapped = recurrenceToForm(
      nullableText(version.recurrence_kind),
      nullableText(version.recurrence_due_date),
      Array.isArray(version.recurrence_weekdays)
        ? version.recurrence_weekdays.filter((d): d is string => typeof d === 'string')
        : null,
      numberOrNull(version.recurrence_interval_days) ?? undefined,
    );

    items.push({
      templateId,
      childId: text(template.child_id),
      archivedAt: nullableText(template.archived_at),
      versionId: text(version.id),
      versionNumber: numberOrNull(version.version_number) ?? 1,
      title: text(version.title),
      icon: text(version.icon),
      category: text(version.category),
      stepOrderMode: version.step_order_mode === 'child' ? 'child' : 'fixed',
      recurrenceKind: mapped.recurrenceKind,
      dueDate: mapped.dueDate,
      weekdays: mapped.weekdays,
      intervalDays: mapped.intervalDays,
      startsOn: text(version.starts_on),
      scheduledTime: nullableText(version.scheduled_time),
      requiresConfirmation: version.requires_confirmation === true,
      pointsBase: numberOrNull(version.points_base) ?? 0,
      timerLimitMs: numberOrNull(version.timer_limit_ms),
      modifiedBy: text(version.modified_by),
      createdAt: text(version.created_at),
      steps,
    });
  }
  return items;
}

export function mapVersionHistoryRows(rows: readonly unknown[]): TaskVersionSummary[] {
  return rows
    .map((raw) => {
      const r = asRecord(raw);
      if (!r) return null;
      return {
        versionId: text(r.id),
        versionNumber: numberOrNull(r.version_number) ?? 0,
        title: text(r.title),
        modifiedBy: text(r.modified_by),
        createdAt: text(r.created_at),
      };
    })
    .filter((row): row is TaskVersionSummary => row !== null && row.versionId !== '')
    .sort((a, b) => b.versionNumber - a.versionNumber);
}

export function mapCompletedRow(raw: unknown): CompletedOccurrence | null {
  const r = asRecord(raw);
  if (!r || (r.status !== 'aprovada' && r.status !== 'cancelada')) return null;
  return {
    id: text(r.id),
    childId: text(r.child_id),
    title: text(r.title),
    localDate: text(r.local_date),
    status: r.status,
    pointsBase: numberOrNull(r.points_base) ?? 0,
    pointsGranted: numberOrNull(r.points_granted) ?? 0,
    submittedAt: nullableText(r.submitted_at),
    finishedAt: nullableText(r.finished_at),
    feedback: nullableText(r.feedback),
  };
}

/** Mapeia `public.get_occurrence_timeline`: so eventos e ajustes auditados. */
export function mapOccurrenceTimelinePayload(raw: unknown): OccurrenceTimeline | null {
  const r = asRecord(raw);
  if (!r || typeof r.occurrenceId !== 'string') return null;

  const events = Array.isArray(r.events)
    ? r.events
        .map((item): OccurrenceTimeline['events'][number] | null => {
          const e = asRecord(item);
          if (
            !e ||
            typeof e.id !== 'string' ||
            typeof e.type !== 'string' ||
            typeof e.actorId !== 'string' ||
            typeof e.at !== 'string'
          ) {
            return null;
          }
          return {
            id: e.id,
            type: e.type,
            actorId: e.actorId,
            actorName: text(e.actorName) || 'Responsavel',
            at: e.at,
            feedback: nullableText(e.feedback),
            detail: nullableText(e.detail),
          };
        })
        .filter((item): item is NonNullable<typeof item> => item !== null)
    : [];

  const adjustments = Array.isArray(r.adjustments)
    ? r.adjustments
        .map((item): OccurrenceTimeline['adjustments'][number] | null => {
          const a = asRecord(item);
          if (
            !a ||
            typeof a.id !== 'string' ||
            typeof a.actorId !== 'string' ||
            typeof a.at !== 'string' ||
            typeof a.pointsBase !== 'number' ||
            typeof a.pointsGranted !== 'number'
          ) {
            return null;
          }
          return {
            id: a.id,
            actorId: a.actorId,
            actorName: text(a.actorName) || 'Responsavel',
            pointsBase: a.pointsBase,
            pointsGranted: a.pointsGranted,
            at: a.at,
          };
        })
        .filter((item): item is NonNullable<typeof item> => item !== null)
    : [];

  return { occurrenceId: r.occurrenceId, events, adjustments };
}

export function encodeCompletedCursor(cursor: { localDate: string; id: string }): string {
  return btoa(JSON.stringify(cursor)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decodeCompletedCursor(value: string | null | undefined): { localDate: string; id: string } | null {
  if (!value) return null;
  try {
    const parsed: unknown = JSON.parse(atob(value.replace(/-/g, '+').replace(/_/g, '/')));
    const r = asRecord(parsed);
    if (!r || typeof r.id !== 'string' || typeof r.localDate !== 'string') return null;
    return { localDate: r.localDate, id: r.id };
  } catch {
    return null;
  }
}

export type EditPlanOccurrenceRow = {
  readonly id: string;
  readonly localDate: string;
  readonly status: string;
  readonly versionNumber: number | null;
  readonly untouched: boolean;
};

/** `intocada` do banco: pendente e nenhuma etapa fora da posicao original. */
export function isUntouchedRow(status: string, stepRows: readonly unknown[]): boolean {
  if (status !== 'pendente') return false;
  return stepRows.every((raw) => {
    const r = asRecord(raw);
    if (!r) return false;
    return r.position === r.original_position;
  });
}

/**
 * Deriva `create`/`update`/`remove` com o motor puro do core a partir da
 * versao seguinte e das ocorrencias ja existentes na janela de 14 dias.
 *
 * As linhas do banco sao projetadas no subconjunto que `planReconciliation`
 * usa; `stepOrder` vazio vs. `['reordenada']` reproduz `isUntouched`
 * (`steps: []`) sem duplicar a regra na tela.
 */
export function deriveEditPlan(input: {
  readonly nextVersion: TaskVersion;
  readonly childId: string;
  readonly templateId: string;
  readonly todayIso: string;
  readonly windowEndIso: string;
  readonly occurrences: readonly EditPlanOccurrenceRow[];
}): TaskEditPlan {
  const from = localDate(input.todayIso);
  const to = localDate(input.windowEndIso);
  const desiredDates = occurrenceDates(input.nextVersion.recurrence, input.nextVersion.startsOn, from, to);

  const childId = id<'ChildId'>(input.childId);
  const templateId = id<'TemplateId'>(input.templateId);
  const epoch = instantFromEpochMs(0);
  const existing: Occurrence[] = input.occurrences.map((row) => ({
    id: id<'OccurrenceId'>(row.id),
    familyId: id<'FamilyId'>('family'),
    childId,
    source: { type: 'template' as const, templateId },
    localDate: localDate(row.localDate),
    title: '',
    pointsBase: 0,
    pointsGranted: 0,
    status: 'pendente',
    round: 1,
    stepOrderMode: 'fixed',
    stepOrder: row.untouched ? [] : [id<'StepId'>('reordenada')],
    steps: [],
    requiresConfirmation: false,
    ...(row.versionNumber === null ? {} : { versionNumber: row.versionNumber }),
    createdAt: epoch,
    updatedAt: epoch,
  }));

  const plan = planReconciliation({
    source: { type: 'template', templateId },
    childId,
    desiredDates,
    existing,
    window: { from, to },
    version: input.nextVersion,
  });

  return {
    create: plan.create.map(String),
    update: plan.update.map((occurrence) => String(occurrence.localDate)),
    remove: plan.remove.map(String),
    keptTouched: plan.keptTouched.length,
  };
}
