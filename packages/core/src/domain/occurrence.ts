import type { ChoiceGroup } from './choice-group.js';
import { DomainError } from './errors.js';
import type { ChildId, FamilyId, OccurrenceId, StepId, TemplateId } from './ids.js';
import {
  type TaskTemplate,
  type TaskVersion,
  type StepOrderMode,
  versionStepOrder,
} from './task.js';
import { hasCorrectAnswer, shieldStartsEnabled, type StepKind, type TaskStep } from './steps.js';
import { createTimer, type Timer } from './timer.js';
import { daysBetween, type Instant, type LocalDate, type LocalTime } from './time.js';

export type OccurrenceStatus =
  | 'pendente'
  | 'emAndamento'
  | 'aguardandoResponsavel'
  | 'aprovada'
  | 'cancelada';

export type WaitReason =
  | 'exigida'
  | 'dissertativa'
  | 'respostaIncorreta'
  | 'pedidoDeAjuda'
  | 'pedidoDeTempo';

export type OccurrenceSource =
  | { readonly type: 'template'; readonly templateId: TemplateId }
  | { readonly type: 'choiceGroup'; readonly choiceGroupId: ChoiceGroup['id'] };

/** Resultado explicito da ultima resposta corrigida automaticamente. */
export type StepResult = 'correct' | 'wrong';

export type OccurrenceStep = {
  readonly stepId: StepId;
  readonly kind: StepKind;
  /** Quiz com gabarito: a resposta e corrigida sozinha. Sem gabarito, conclui. */
  readonly autoCorrected?: boolean;
  readonly attempts: number;
  readonly shieldUsesRemaining: number;
  readonly completed: boolean;
  readonly lastAnswer?: string;
  /** Fica vazio em etapas sem correcao automatica; nunca e inferido de `lastAnswer`. */
  readonly lastResult?: StepResult;
};

export type Occurrence = {
  readonly id: OccurrenceId;
  readonly familyId: FamilyId;
  readonly childId: ChildId;
  readonly source: OccurrenceSource;
  readonly localDate: LocalDate;
  readonly title: string;
  readonly scheduledTime?: LocalTime;
  readonly pointsBase: number;
  readonly pointsGranted: number;
  readonly status: OccurrenceStatus;
  readonly waitReason?: WaitReason;
  /** Rodada da ocorrencia. Comeca em 1 e so cresce a cada `Relaunch`. */
  readonly round: number;
  readonly stepOrderMode: StepOrderMode;
  readonly stepOrder: readonly StepId[];
  readonly steps: readonly OccurrenceStep[];
  readonly requiresConfirmation: boolean;
  readonly timer?: Timer;
  readonly optionTemplateIds?: readonly TemplateId[];
  readonly templateId?: TemplateId;
  readonly versionNumber?: number;
  readonly feedback?: string;
  readonly createdAt: Instant;
  readonly updatedAt: Instant;
  readonly startedAt?: Instant;
  readonly submittedAt?: Instant;
  readonly finishedAt?: Instant;
};

export const CHOICE_GROUP_TITLE = 'Escolha uma atividade';

export function occurrenceStepOf(step: TaskStep): OccurrenceStep {
  return Object.freeze({
    stepId: step.id,
    kind: step.kind,
    ...(step.kind === 'quiz' ? { autoCorrected: hasCorrectAnswer(step) } : {}),
    attempts: 0,
    shieldUsesRemaining:
      step.kind === 'quiz' && shieldStartsEnabled(step) ? 1 : 0,
    completed: false,
  });
}

function stepsOf(version: TaskVersion): readonly OccurrenceStep[] {
  return Object.freeze(version.steps.map(occurrenceStepOf));
}

function timerOf(version: TaskVersion): Timer | undefined {
  return version.timerLimitMs === undefined ? undefined : createTimer(version.timerLimitMs);
}

export function occurrenceFromTemplate(input: {
  readonly id: OccurrenceId;
  readonly template: TaskTemplate;
  readonly version: TaskVersion;
  readonly localDate: LocalDate;
  readonly createdAt: Instant;
}): Occurrence {
  if (input.version.templateId !== input.template.id) {
    throw new DomainError('VERSION_NOT_FOUND', 'Versao nao pertence a tarefa informada.');
  }

  const timer = timerOf(input.version);

  return Object.freeze({
    id: input.id,
    familyId: input.template.familyId,
    childId: input.template.childId,
    source: Object.freeze({ type: 'template' as const, templateId: input.template.id }),
    localDate: input.localDate,
    title: input.version.title,
    ...(input.version.scheduledTime === undefined
      ? {}
      : { scheduledTime: input.version.scheduledTime }),
    pointsBase: input.version.pointsBase,
    pointsGranted: 0,
    status: 'pendente' as const,
    round: 1,
    stepOrderMode: input.version.stepOrderMode,
    stepOrder: Object.freeze(versionStepOrder(input.version)),
    steps: stepsOf(input.version),
    requiresConfirmation: input.version.requiresConfirmation,
    ...(timer === undefined ? {} : { timer }),
    templateId: input.version.templateId,
    versionNumber: input.version.versionNumber,
    createdAt: input.createdAt,
    updatedAt: input.createdAt,
  });
}

export function occurrenceFromChoiceGroup(input: {
  readonly id: OccurrenceId;
  readonly group: ChoiceGroup;
  readonly localDate: LocalDate;
  readonly createdAt: Instant;
}): Occurrence {
  return Object.freeze({
    id: input.id,
    familyId: input.group.familyId,
    childId: input.group.childId,
    source: Object.freeze({ type: 'choiceGroup' as const, choiceGroupId: input.group.id }),
    localDate: input.localDate,
    title: CHOICE_GROUP_TITLE,
    ...(input.group.scheduledTime === undefined ? {} : { scheduledTime: input.group.scheduledTime }),
    pointsBase: 0,
    pointsGranted: 0,
    status: 'pendente' as const,
    round: 1,
    stepOrderMode: 'fixed' as const,
    stepOrder: Object.freeze([]),
    steps: Object.freeze([]),
    requiresConfirmation: false,
    optionTemplateIds: input.group.optionTemplateIds,
    createdAt: input.createdAt,
    updatedAt: input.createdAt,
  });
}

/**
 * Fixa a opcao escolhida e a versao naquele instante.
 *
 * Antes da escolha, `templateId` e `versionNumber` ficam vazios; depois, nao
 * mudam mais. Por isso a chave de idempotencia usa o grupo, nunca o template.
 */
export function applyChosenVersion(occurrence: Occurrence, version: TaskVersion): Occurrence {
  if (occurrence.source.type !== 'choiceGroup') {
    throw new DomainError('INVALID_TRANSITION', 'Esta ocorrencia nao e um grupo de escolha.');
  }

  if (occurrence.status !== 'pendente') {
    throw new DomainError('INVALID_TRANSITION', 'A escolha so acontece antes de comecar.');
  }

  if (occurrence.templateId !== undefined || occurrence.versionNumber !== undefined) {
    throw new DomainError('INVALID_TRANSITION', 'A opcao desta ocorrencia ja foi escolhida.');
  }

  const options = occurrence.optionTemplateIds ?? [];
  if (!options.includes(version.templateId)) {
    throw new DomainError('INVALID_CHOICE_GROUP', 'Opcao escolhida nao pertence ao grupo.');
  }

  const timer = timerOf(version);

  return Object.freeze({
    ...occurrence,
    title: version.title,
    ...(version.scheduledTime === undefined ? {} : { scheduledTime: version.scheduledTime }),
    pointsBase: version.pointsBase,
    stepOrderMode: version.stepOrderMode,
    stepOrder: Object.freeze(versionStepOrder(version)),
    steps: stepsOf(version),
    requiresConfirmation: version.requiresConfirmation,
    ...(timer === undefined ? {} : { timer }),
    templateId: version.templateId,
    versionNumber: version.versionNumber,
    updatedAt: occurrence.updatedAt,
  });
}

export function occurrenceKey(
  source: OccurrenceSource,
  childId: ChildId,
  localDate: LocalDate,
): string {
  const sourceId = source.type === 'template' ? source.templateId : source.choiceGroupId;
  return `${source.type}:${sourceId}:${childId}:${localDate}`;
}

/**
 * "Intocada" e a ocorrencia pendente em que a crianca ainda nao escolheu a
 * opcao de um grupo nem mudou a ordem original das etapas. O banco reproduz
 * exatamente esta regra: status pendente, grupo sem escolha e ordem atual
 * igual a original. Eventos nao entram na conta.
 */
export function isUntouched(occurrence: Occurrence): boolean {
  if (occurrence.status !== 'pendente') {
    return false;
  }

  if (occurrence.source.type === 'choiceGroup' && occurrence.templateId !== undefined) {
    return false;
  }

  const originalOrder = occurrence.steps.map((step) => step.stepId);
  return (
    originalOrder.length === occurrence.stepOrder.length &&
    originalOrder.every((stepId, index) => occurrence.stepOrder[index] === stepId)
  );
}

/**
 * "Atrasada" e sempre calculada: so `pendente`/`emAndamento` e so quando o dia
 * local ja passou. Esperar o responsavel nunca marca atraso.
 */
export function isLate(occurrence: Occurrence, todayLocalDate: LocalDate): boolean {
  if (occurrence.status !== 'pendente' && occurrence.status !== 'emAndamento') {
    return false;
  }

  return daysBetween(occurrence.localDate, todayLocalDate) > 0;
}

/**
 * Atualiza uma ocorrencia futura ainda intocada para a versao nova.
 * Iniciada, reordenada, escolhida, enviada ou terminal nunca muda de versao.
 */
export function reversionPendingOccurrence(
  occurrence: Occurrence,
  version: TaskVersion,
): Occurrence {
  if (!isUntouched(occurrence)) {
    return occurrence;
  }

  if (occurrence.source.type !== 'template' || occurrence.source.templateId !== version.templateId) {
    return occurrence;
  }

  const timer = timerOf(version);

  return Object.freeze({
    ...occurrence,
    title: version.title,
    ...(version.scheduledTime === undefined ? {} : { scheduledTime: version.scheduledTime }),
    pointsBase: version.pointsBase,
    stepOrderMode: version.stepOrderMode,
    stepOrder: Object.freeze(versionStepOrder(version)),
    steps: stepsOf(version),
    requiresConfirmation: version.requiresConfirmation,
    ...(timer === undefined ? {} : { timer }),
    versionNumber: version.versionNumber,
  });
}

export function reversionPendingOccurrences(
  occurrences: readonly Occurrence[],
  version: TaskVersion,
  todayLocalDate: LocalDate,
): readonly Occurrence[] {
  return Object.freeze(
    occurrences.map((occurrence) =>
      daysBetween(todayLocalDate, occurrence.localDate) >= 0
        ? reversionPendingOccurrence(occurrence, version)
        : occurrence,
    ),
  );
}
