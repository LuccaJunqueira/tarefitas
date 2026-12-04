import { DomainError } from '../domain/errors.js';
import { occurrenceEvent, type OccurrenceEvent } from '../domain/events.js';
import type { Occurrence } from '../domain/occurrence.js';
import { err, ok, type Result } from '../domain/result.js';
import { addDays, localDateOf, type LocalDate } from '../domain/time.js';
import type { CommandContext, TransitionResult } from '../domain/transition.js';
import type { ApplicationDeps, OccurrenceResult } from './ports.js';

export function todayIn(deps: ApplicationDeps, timeZone: string): LocalDate {
  return localDateOf(deps.clock.now(), timeZone);
}

/** Janela de geracao e reconciliacao: hoje ate hoje + 13, inclusive. */
export const OCCURRENCE_WINDOW_DAYS = 14;

export function windowEnd(today: LocalDate, days: number): LocalDate {
  return addDays(today, days - 1);
}

export function isParent(context: CommandContext): boolean {
  return context.actor.role === 'parent';
}

export function requireParentInFamily(
  context: CommandContext,
  familyId: Occurrence['familyId'],
): DomainError | undefined {
  if (!isParent(context)) {
    return new DomainError('ROLE_NOT_ALLOWED', 'Somente o responsavel pode executar esta acao.');
  }

  if (context.actor.familyId !== familyId) {
    return new DomainError('FAMILY_MISMATCH', 'Esta familia nao e a sua.');
  }

  return undefined;
}

export function withEventIds(
  deps: ApplicationDeps,
  events: readonly OccurrenceEvent[],
): readonly OccurrenceEvent[] {
  return events.map((event) =>
    occurrenceEvent({ ...event, id: deps.ids.nextId<'EventId'>() }),
  );
}

export async function finalize(
  deps: ApplicationDeps,
  result: TransitionResult,
): Promise<OccurrenceResult> {
  if (!result.ok) {
    return result;
  }

  const events = withEventIds(deps, result.value.events);
  await deps.occurrences.save(result.value.occurrence);
  for (const event of events) {
    deps.notifier.notify(event);
  }

  return ok({ occurrence: result.value.occurrence, events });
}

export async function loadOccurrence(
  deps: ApplicationDeps,
  occurrenceId: Occurrence['id'],
): Promise<Result<Occurrence>> {
  const occurrence = await deps.occurrences.get(occurrenceId);
  if (occurrence === undefined) {
    return err(new DomainError('OCCURRENCE_NOT_FOUND', 'Ocorrencia nao encontrada.'));
  }

  return ok(occurrence);
}
