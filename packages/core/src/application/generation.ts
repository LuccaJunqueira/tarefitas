import type { Occurrence } from '../domain/occurrence.js';
import {
  occurrenceFromChoiceGroup,
  occurrenceFromTemplate,
  occurrenceKey,
  reversionPendingOccurrence,
} from '../domain/occurrence.js';
import { occurrenceDates } from '../domain/recurrence.js';
import { ok } from '../domain/result.js';
import type { CommandContext } from '../domain/transition.js';
import type { ApplicationDeps } from './ports.js';
import { OCCURRENCE_WINDOW_DAYS, todayIn, windowEnd } from './util.js';

export type GenerateOccurrencesResult = {
  readonly created: readonly Occurrence[];
  readonly updated: readonly Occurrence[];
  readonly from: string;
  readonly to: string;
};

/**
 * Gera ocorrencias de hoje em diante, numa janela de duas semanas.
 *
 * Idempotente por `(sourceType, sourceId, childId, localDate)`: rodar duas
 * vezes nao duplica nem cria retroativa. Ocorrencia pendente de versao antiga
 * passa para a versao nova; iniciada ou enviada nunca muda.
 */
export function createGenerationUseCases(deps: ApplicationDeps) {
  const generateOccurrences = async (input: {
    readonly context: CommandContext;
    readonly timeZone: string;
    readonly windowDays?: number;
  }) => {
    const windowDays = input.windowDays ?? OCCURRENCE_WINDOW_DAYS;
    const today = todayIn(deps, input.timeZone);
    const to = windowEnd(today, windowDays);
    const familyId = input.context.actor.familyId;

    const created: Occurrence[] = [];
    const updated: Occurrence[] = [];

    const templates = await deps.tasks.listTemplatesByFamily(familyId);
    for (const template of templates) {
      if (template.archivedAt !== undefined) {
        continue;
      }

      const version = await deps.tasks.getLatestVersion(template.id);
      if (version === undefined) {
        continue;
      }

      for (const date of occurrenceDates(version.recurrence, version.startsOn, today, to)) {
        const source = { type: 'template' as const, templateId: template.id };
        const key = occurrenceKey(source, template.childId, date);
        const existing = await deps.occurrences.findByKey(key);

        if (existing === undefined) {
          const occurrence = occurrenceFromTemplate({
            id: deps.ids.nextId<'OccurrenceId'>(),
            template,
            version,
            localDate: date,
            createdAt: input.context.at,
          });
          await deps.occurrences.save(occurrence);
          created.push(occurrence);
        } else {
          const next = reversionPendingOccurrence(existing, version);
          if (next !== existing) {
            await deps.occurrences.save(next);
            updated.push(next);
          }
        }
      }
    }

    const groups = await deps.choiceGroups.listByFamily(familyId);
    for (const group of groups) {
      for (const date of occurrenceDates(group.recurrence, group.startsOn, today, to)) {
        const source = { type: 'choiceGroup' as const, choiceGroupId: group.id };
        const key = occurrenceKey(source, group.childId, date);
        if ((await deps.occurrences.findByKey(key)) !== undefined) {
          continue;
        }

        const occurrence = occurrenceFromChoiceGroup({
          id: deps.ids.nextId<'OccurrenceId'>(),
          group,
          localDate: date,
          createdAt: input.context.at,
        });
        await deps.occurrences.save(occurrence);
        created.push(occurrence);
      }
    }

    return ok({
      created: Object.freeze(created),
      updated: Object.freeze(updated),
      from: String(today),
      to: String(to),
    });
  };

  return { generateOccurrences };
}

export type GenerationUseCases = ReturnType<typeof createGenerationUseCases>;
