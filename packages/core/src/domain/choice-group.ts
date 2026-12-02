import { DomainError } from './errors.js';
import type { ChildId, ChoiceGroupId, FamilyId, MemberId, TemplateId } from './ids.js';
import { assertRecurrence, type Recurrence } from './recurrence.js';
import type { TaskTemplate } from './task.js';
import { type Instant, type LocalDate, type LocalTime, localDate, localTime } from './time.js';

/**
 * "Eu escolho": um grupo de 1 a 3 tarefas do mesmo responsavel e da mesma
 * crianca. A ocorrencia nasce uma por grupo e data; a versao so e fixada
 * quando a crianca escolhe.
 */
export type ChoiceGroup = {
  readonly id: ChoiceGroupId;
  readonly familyId: FamilyId;
  readonly childId: ChildId;
  readonly responsibleId: MemberId;
  readonly optionTemplateIds: readonly TemplateId[];
  readonly recurrence: Recurrence;
  readonly startsOn: LocalDate;
  readonly scheduledTime?: LocalTime;
  readonly createdAt: Instant;
};

export function createChoiceGroup(input: {
  readonly id: ChoiceGroupId;
  readonly familyId: FamilyId;
  readonly childId: ChildId;
  readonly responsibleId: MemberId;
  readonly templates: readonly TaskTemplate[];
  readonly recurrence: Recurrence;
  readonly startsOn: LocalDate;
  readonly scheduledTime?: LocalTime;
  readonly createdAt: Instant;
}): ChoiceGroup {
  if (input.templates.length < 1 || input.templates.length > 3) {
    throw new DomainError('INVALID_CHOICE_GROUP', 'Grupo de escolha precisa de 1 a 3 opcoes.');
  }

  const ids = new Set<TemplateId>();
  for (const template of input.templates) {
    if (ids.has(template.id)) {
      throw new DomainError('INVALID_CHOICE_GROUP', 'Opcoes do grupo precisam ser distintas.');
    }
    ids.add(template.id);

    if (
      template.familyId !== input.familyId ||
      template.childId !== input.childId ||
      template.responsibleId !== input.responsibleId
    ) {
      throw new DomainError(
        'INVALID_CHOICE_GROUP',
        'Todas as opcoes precisam ser da mesma familia, crianca e responsavel.',
      );
    }
  }

  assertRecurrence(input.recurrence);
  localDate(String(input.startsOn));
  if (input.scheduledTime !== undefined) {
    localTime(String(input.scheduledTime));
  }

  return Object.freeze({
    id: input.id,
    familyId: input.familyId,
    childId: input.childId,
    responsibleId: input.responsibleId,
    optionTemplateIds: Object.freeze([...ids]),
    recurrence: input.recurrence,
    startsOn: input.startsOn,
    ...(input.scheduledTime === undefined ? {} : { scheduledTime: input.scheduledTime }),
    createdAt: input.createdAt,
  });
}
