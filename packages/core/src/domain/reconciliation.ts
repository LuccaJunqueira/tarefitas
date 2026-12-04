import type { ChildId, OccurrenceId } from './ids.js';
import {
  isUntouched,
  reversionPendingOccurrence,
  type Occurrence,
  type OccurrenceSource,
} from './occurrence.js';
import type { TaskVersion } from './task.js';
import { daysBetween, type LocalDate } from './time.js';

export type ReconciliationWindow = {
  readonly from: LocalDate;
  readonly to: LocalDate;
};

export type ReconciliationPlan = {
  /** Datas desejadas que ainda nao tem ocorrencia. */
  readonly create: readonly LocalDate[];
  /** Ocorrencias intocadas que passam para a versao nova. */
  readonly update: readonly Occurrence[];
  /** Ocorrencias intocadas que deixaram de ser desejadas. */
  readonly remove: readonly OccurrenceId[];
  /** Ocorrencias tocadas que deixaram de ser desejadas; ficam como estao. */
  readonly keptTouched: readonly Occurrence[];
};

function inWindow(date: LocalDate, window: ReconciliationWindow): boolean {
  return daysBetween(window.from, date) >= 0 && daysBetween(date, window.to) >= 0;
}

function sameSource(left: OccurrenceSource, right: OccurrenceSource): boolean {
  if (left.type === 'template' && right.type === 'template') {
    return left.templateId === right.templateId;
  }

  if (left.type === 'choiceGroup' && right.type === 'choiceGroup') {
    return left.choiceGroupId === right.choiceGroupId;
  }

  return false;
}

/**
 * Plano puro de reconciliacao entre as datas desejadas e as ocorrencias
 * existentes. Nunca considera datas fora da janela, entao o passado fica
 * intocado. O mesmo motor serve para template e para grupo de escolha.
 */
export function planReconciliation(input: {
  readonly source: OccurrenceSource;
  readonly childId: ChildId;
  readonly desiredDates: readonly LocalDate[];
  readonly existing: readonly Occurrence[];
  readonly window: ReconciliationWindow;
  readonly version?: TaskVersion;
}): ReconciliationPlan {
  const desired = new Map<string, LocalDate>();
  for (const date of input.desiredDates) {
    if (inWindow(date, input.window)) {
      desired.set(String(date), date);
    }
  }

  const existing = input.existing.filter(
    (occurrence) =>
      occurrence.childId === input.childId &&
      sameSource(occurrence.source, input.source) &&
      inWindow(occurrence.localDate, input.window),
  );

  const byDate = new Map<string, Occurrence>();
  for (const occurrence of existing) {
    byDate.set(String(occurrence.localDate), occurrence);
  }

  const create: LocalDate[] = [];
  const update: Occurrence[] = [];
  const remove: OccurrenceId[] = [];
  const keptTouched: Occurrence[] = [];

  for (const [key, date] of desired) {
    const current = byDate.get(key);
    if (current === undefined) {
      create.push(date);
      continue;
    }

    if (!isUntouched(current) || input.version === undefined) {
      continue;
    }

    if (current.versionNumber === input.version.versionNumber) {
      continue;
    }

    const next = reversionPendingOccurrence(current, input.version);
    if (next !== current) {
      update.push(next);
    }
  }

  for (const occurrence of existing) {
    if (desired.has(String(occurrence.localDate))) {
      continue;
    }

    if (isUntouched(occurrence)) {
      remove.push(occurrence.id);
    } else {
      keptTouched.push(occurrence);
    }
  }

  return Object.freeze({
    create: Object.freeze(create),
    update: Object.freeze(update),
    remove: Object.freeze(remove),
    keptTouched: Object.freeze(keptTouched),
  });
}
