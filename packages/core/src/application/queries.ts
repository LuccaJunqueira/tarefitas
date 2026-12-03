import { DomainError } from '../domain/errors.js';
import type { ChildId } from '../domain/ids.js';
import { isLate, type Occurrence } from '../domain/occurrence.js';
import {
  computeBalance,
  computeRanking,
  type RankableOccurrence,
} from '../domain/points.js';
import { err, ok } from '../domain/result.js';
import { addDays, type LocalDate } from '../domain/time.js';
import { isExpired } from '../domain/timer.js';
import type { CommandContext } from '../domain/transition.js';
import type { ApplicationDeps } from './ports.js';
import { todayIn, windowEnd } from './util.js';

export type OccurrenceView = {
  readonly occurrence: Occurrence;
  readonly isLate: boolean;
  readonly isExpired: boolean;
};

export type PanelDay = {
  readonly date: LocalDate;
  readonly items: readonly OccurrenceView[];
};

export type WeeklyPanel = {
  readonly from: LocalDate;
  readonly to: LocalDate;
  readonly days: readonly PanelDay[];
};

export type QueriesUseCases = ReturnType<typeof createQueriesUseCases>;

function toView(
  deps: ApplicationDeps,
  occurrence: Occurrence,
  today: LocalDate,
): OccurrenceView {
  return {
    occurrence,
    isLate: isLate(occurrence, today),
    isExpired:
      occurrence.timer !== undefined && isExpired(occurrence.timer, deps.clock.now()),
  };
}

function sortViews(left: OccurrenceView, right: OccurrenceView): number {
  const leftTime = left.occurrence.scheduledTime ?? '00:00';
  const rightTime = right.occurrence.scheduledTime ?? '00:00';
  return (
    String(leftTime).localeCompare(String(rightTime)) ||
    left.occurrence.title.localeCompare(right.occurrence.title)
  );
}

export function createQueriesUseCases(deps: ApplicationDeps) {
  const panelFor = async (
    context: CommandContext,
    timeZone: string,
    days: number,
  ): Promise<WeeklyPanel> => {
    const today = todayIn(deps, timeZone);
    const to = windowEnd(today, days);
    const occurrences =
      context.actor.role === 'child' && context.actor.childId !== undefined
        ? await deps.occurrences.listByChildBetween(context.actor.childId, today, to)
        : await deps.occurrences.listByFamilyBetween(context.actor.familyId, today, to);

    const result: PanelDay[] = [];
    for (let index = 0; index < days; index += 1) {
      const date = addDays(today, index);
      const items = occurrences
        .filter((occurrence) => occurrence.localDate === date)
        .map((occurrence) => toView(deps, occurrence, today))
        .sort(sortViews);
      result.push({ date, items });
    }

    return { from: today, to, days: result };
  };

  const getWeeklyPanel = async (input: {
    readonly context: CommandContext;
    readonly timeZone: string;
  }) => ok(await panelFor(input.context, input.timeZone, 7));

  const getMyDay = async (input: {
    readonly context: CommandContext;
    readonly timeZone: string;
  }) => {
    const { actor } = input.context;
    if (actor.role !== 'child' || actor.childId === undefined) {
      return err(new DomainError('INVALID_ACTOR', 'Meu dia exige uma crianca identificada.'));
    }

    const today = todayIn(deps, input.timeZone);
    const occurrences = await deps.occurrences.listByChildBetween(actor.childId, today, today);

    return ok({
      date: today,
      items: occurrences.map((occurrence) => toView(deps, occurrence, today)).sort(sortViews),
    });
  };

  const ranking = async (input: { readonly context: CommandContext }) => {
    const occurrences = await deps.occurrences.listByFamily(input.context.actor.familyId);
    return ok(computeRanking(occurrences as readonly RankableOccurrence[]));
  };

  const balance = async (input: {
    readonly context: CommandContext;
    readonly childId: ChildId;
    readonly spent?: number;
  }) => {
    const { actor } = input.context;
    if (actor.role === 'child' && actor.childId !== input.childId) {
      return err(new DomainError('ROLE_NOT_ALLOWED', 'Saldo de outra crianca.'));
    }

    const occurrences = await deps.occurrences.listByFamily(actor.familyId);
    const own = occurrences.filter((occurrence) => occurrence.childId === input.childId);
    return ok(computeBalance(own as readonly RankableOccurrence[], input.spent ?? 0));
  };

  return { getWeeklyPanel, getMyDay, ranking, balance };
}
