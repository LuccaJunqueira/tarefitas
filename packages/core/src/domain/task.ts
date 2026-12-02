import { DomainError } from './errors.js';
import { durationMs, type TaskDuration } from './duration.js';
import type { ChildId, FamilyId, MemberId, StepId, TaskVersionId, TemplateId } from './ids.js';
import { points } from './points.js';
import { assertRecurrence, type Recurrence } from './recurrence.js';
import { hasCorrectAnswer, type TaskStep } from './steps.js';
import { type Instant, type LocalDate, type LocalTime, localDate, localTime } from './time.js';

export type StepOrderMode = 'fixed' | 'child';

export type TaskTemplate = {
  readonly id: TemplateId;
  readonly familyId: FamilyId;
  readonly childId: ChildId;
  readonly responsibleId: MemberId;
  readonly createdAt: Instant;
  readonly archivedAt?: Instant;
};

export type TaskVersion = {
  readonly id: TaskVersionId;
  readonly templateId: TemplateId;
  readonly versionNumber: number;
  readonly title: string;
  readonly icon: string;
  readonly category: string;
  readonly steps: readonly TaskStep[];
  readonly stepOrderMode: StepOrderMode;
  readonly recurrence: Recurrence;
  readonly startsOn: LocalDate;
  readonly scheduledTime?: LocalTime;
  readonly requiresConfirmation: boolean;
  readonly pointsBase: number;
  readonly timerLimitMs?: TaskDuration;
  readonly modifiedBy: MemberId;
  readonly createdAt: Instant;
};

export function createTaskTemplate(input: TaskTemplate): TaskTemplate {
  if (String(input.id).trim() === '') {
    throw new DomainError('INVALID_ID', 'Tarefa precisa de identificador.');
  }

  return Object.freeze({
    ...input,
    createdAt: input.createdAt,
    ...(input.archivedAt === undefined ? {} : { archivedAt: input.archivedAt }),
  });
}

export type TaskVersionInput = {
  readonly id: TaskVersionId;
  readonly templateId: TemplateId;
  readonly versionNumber: number;
  readonly title: string;
  readonly icon: string;
  readonly category: string;
  readonly steps: readonly TaskStep[];
  readonly stepOrderMode: StepOrderMode;
  readonly recurrence: Recurrence;
  readonly startsOn: LocalDate;
  readonly scheduledTime?: LocalTime;
  readonly requiresConfirmation: boolean;
  readonly pointsBase: number;
  readonly timerLimitMs?: TaskDuration;
  readonly modifiedBy: MemberId;
  readonly createdAt: Instant;
};

function assertText(value: string, field: string): void {
  if (value.trim() === '') {
    throw new DomainError('INVALID_STEP', `${field} nao pode ficar vazio.`);
  }
}

export function createTaskVersion(input: TaskVersionInput): TaskVersion {
  if (!Number.isInteger(input.versionNumber) || input.versionNumber < 1) {
    throw new DomainError('INVALID_STEP', 'Numero da versao precisa ser inteiro e comecar em 1.');
  }

  assertText(input.title, 'Titulo');
  assertText(input.icon, 'Icone');
  assertText(input.category, 'Categoria');

  if (input.stepOrderMode !== 'fixed' && input.stepOrderMode !== 'child') {
    throw new DomainError('INVALID_STEP', 'Modo de ordem das etapas invalido.');
  }

  if (input.steps.length === 0) {
    throw new DomainError('INVALID_STEP', 'Tarefa precisa de pelo menos uma etapa.');
  }

  const stepIds = new Set<StepId>();
  for (const step of input.steps) {
    if (stepIds.has(step.id)) {
      throw new DomainError('INVALID_STEP', 'Etapas precisam ter identificadores unicos.');
    }
    stepIds.add(step.id);

    if (step.kind === 'quiz' && step.shieldEnabled && !hasCorrectAnswer(step)) {
      throw new DomainError('SHIELD_WITHOUT_ANSWER', 'Escudo exige gabarito no passo de quiz.');
    }
  }

  if (input.steps.some((step) => step.kind === 'essay') && !input.requiresConfirmation) {
    throw new DomainError(
      'ESSAY_REQUIRES_CONFIRMATION',
      'Tarefa com dissertativa exige confirmacao do responsavel.',
    );
  }

  assertRecurrence(input.recurrence);
  localDate(String(input.startsOn));
  if (input.scheduledTime !== undefined) {
    localTime(String(input.scheduledTime));
  }
  points(input.pointsBase);
  const timerLimitMs = input.timerLimitMs === undefined ? undefined : durationMs(input.timerLimitMs);

  return Object.freeze({
    id: input.id,
    templateId: input.templateId,
    versionNumber: input.versionNumber,
    title: input.title,
    icon: input.icon,
    category: input.category,
    steps: Object.freeze([...input.steps]),
    stepOrderMode: input.stepOrderMode,
    recurrence: input.recurrence,
    startsOn: input.startsOn,
    ...(input.scheduledTime === undefined ? {} : { scheduledTime: input.scheduledTime }),
    requiresConfirmation: input.requiresConfirmation,
    pointsBase: input.pointsBase,
    ...(timerLimitMs === undefined ? {} : { timerLimitMs }),
    modifiedBy: input.modifiedBy,
    createdAt: input.createdAt,
  });
}

export type TaskVersionEdits = Partial<
  Pick<
    TaskVersion,
    | 'title'
    | 'icon'
    | 'category'
    | 'steps'
    | 'stepOrderMode'
    | 'recurrence'
    | 'scheduledTime'
    | 'requiresConfirmation'
    | 'pointsBase'
    | 'timerLimitMs'
  >
>;

/**
 * Edicao cria a proxima versao e preserva a ancora `startsOn`.
 * Mudar a ancora exige `rescheduledTaskVersion`.
 */
export function nextTaskVersion(
  previous: TaskVersion,
  edits: TaskVersionEdits,
  options: { readonly id: TaskVersionId; readonly modifiedBy: MemberId; readonly at: Instant },
): TaskVersion {
  return createTaskVersion({
    ...previous,
    ...edits,
    id: options.id,
    versionNumber: previous.versionNumber + 1,
    templateId: previous.templateId,
    startsOn: previous.startsOn,
    modifiedBy: options.modifiedBy,
    createdAt: options.at,
  });
}

export function rescheduledTaskVersion(
  previous: TaskVersion,
  options: {
    readonly id: TaskVersionId;
    readonly modifiedBy: MemberId;
    readonly at: Instant;
    readonly startsOn: LocalDate;
    readonly recurrence?: Recurrence;
  },
): TaskVersion {
  return createTaskVersion({
    ...previous,
    ...(options.recurrence === undefined ? {} : { recurrence: options.recurrence }),
    id: options.id,
    versionNumber: previous.versionNumber + 1,
    templateId: previous.templateId,
    startsOn: options.startsOn,
    modifiedBy: options.modifiedBy,
    createdAt: options.at,
  });
}

export function versionStepOrder(version: TaskVersion): readonly StepId[] {
  return version.steps.map((step) => step.id);
}
