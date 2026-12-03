import { createChoiceGroup } from '../domain/choice-group.js';
import { DomainError, isDomainError } from '../domain/errors.js';
import type {
  ChildId,
  FamilyId,
  TemplateId,
} from '../domain/ids.js';
import { reversionPendingOccurrences } from '../domain/occurrence.js';
import type { Recurrence } from '../domain/recurrence.js';
import { err, ok, type Result } from '../domain/result.js';
import type { TaskStep } from '../domain/steps.js';
import {
  createTaskTemplate,
  createTaskVersion,
  nextTaskVersion,
  rescheduledTaskVersion,
  type StepOrderMode,
  type TaskTemplate,
  type TaskVersion,
  type TaskVersionEdits,
} from '../domain/task.js';
import type { CommandContext } from '../domain/transition.js';
import type { LocalDate, LocalTime } from '../domain/time.js';
import type { TaskDuration } from '../domain/duration.js';
import type { ApplicationDeps } from './ports.js';
import { requireParentInFamily, todayIn } from './util.js';

function asResult<T>(operation: () => T): Result<T> {
  try {
    return ok(operation());
  } catch (error) {
    if (isDomainError(error)) {
      return err(error);
    }
    throw error;
  }
}

export type CreateTaskInput = {
  readonly context: CommandContext;
  readonly familyId: FamilyId;
  readonly childId: ChildId;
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
};

export type TaskUseCases = ReturnType<typeof createTaskUseCases>;

export function createTaskUseCases(deps: ApplicationDeps) {
  const createTask = async (
    input: CreateTaskInput,
  ): Promise<Result<{ template: TaskTemplate; version: TaskVersion }>> => {
    const guard = requireParentInFamily(input.context, input.familyId);
    if (guard !== undefined) {
      return err(guard);
    }

    const built = asResult(() => {
      const templateId = deps.ids.nextId<'TemplateId'>();
      const template = createTaskTemplate({
        id: templateId,
        familyId: input.familyId,
        childId: input.childId,
        responsibleId: input.context.actor.memberId,
        createdAt: input.context.at,
      });

      const version = createTaskVersion({
        id: deps.ids.nextId<'TaskVersionId'>(),
        templateId,
        versionNumber: 1,
        title: input.title,
        icon: input.icon,
        category: input.category,
        steps: input.steps,
        stepOrderMode: input.stepOrderMode,
        recurrence: input.recurrence,
        startsOn: input.startsOn,
        ...(input.scheduledTime === undefined ? {} : { scheduledTime: input.scheduledTime }),
        requiresConfirmation: input.requiresConfirmation,
        pointsBase: input.pointsBase,
        ...(input.timerLimitMs === undefined ? {} : { timerLimitMs: input.timerLimitMs }),
        modifiedBy: input.context.actor.memberId,
        createdAt: input.context.at,
      });

      return { template, version };
    });

    if (!built.ok) {
      return built;
    }

    await deps.tasks.saveTemplate(built.value.template);
    await deps.tasks.saveVersion(built.value.version);
    return built;
  };

  const editTask = async (input: {
    readonly context: CommandContext;
    readonly templateId: TemplateId;
    readonly edits: TaskVersionEdits;
    readonly timeZone: string;
  }): Promise<Result<TaskVersion>> => {
    const template = await deps.tasks.getTemplate(input.templateId);
    if (template === undefined) {
      return err(new DomainError('TASK_NOT_FOUND', 'Tarefa nao encontrada.'));
    }

    const guard = requireParentInFamily(input.context, template.familyId);
    if (guard !== undefined) {
      return err(guard);
    }

    const previous = await deps.tasks.getLatestVersion(input.templateId);
    if (previous === undefined) {
      return err(new DomainError('VERSION_NOT_FOUND', 'Tarefa sem versao.'));
    }

    const created = asResult(() =>
      nextTaskVersion(previous, input.edits, {
        id: deps.ids.nextId<'TaskVersionId'>(),
        modifiedBy: input.context.actor.memberId,
        at: input.context.at,
      }),
    );
    if (!created.ok) {
      return created;
    }

    await deps.tasks.saveVersion(created.value);
    await reversionFuture(deps, template, created.value, input.timeZone);
    return created;
  };

  const rescheduleTask = async (input: {
    readonly context: CommandContext;
    readonly templateId: TemplateId;
    readonly startsOn: LocalDate;
    readonly recurrence?: Recurrence;
    readonly timeZone: string;
  }): Promise<Result<TaskVersion>> => {
    const template = await deps.tasks.getTemplate(input.templateId);
    if (template === undefined) {
      return err(new DomainError('TASK_NOT_FOUND', 'Tarefa nao encontrada.'));
    }

    const guard = requireParentInFamily(input.context, template.familyId);
    if (guard !== undefined) {
      return err(guard);
    }

    const previous = await deps.tasks.getLatestVersion(input.templateId);
    if (previous === undefined) {
      return err(new DomainError('VERSION_NOT_FOUND', 'Tarefa sem versao.'));
    }

    const created = asResult(() =>
      rescheduledTaskVersion(previous, {
        id: deps.ids.nextId<'TaskVersionId'>(),
        modifiedBy: input.context.actor.memberId,
        at: input.context.at,
        startsOn: input.startsOn,
        ...(input.recurrence === undefined ? {} : { recurrence: input.recurrence }),
      }),
    );
    if (!created.ok) {
      return created;
    }

    await deps.tasks.saveVersion(created.value);
    await reversionFuture(deps, template, created.value, input.timeZone);
    return created;
  };

  const createGroup = async (input: {
    readonly context: CommandContext;
    readonly familyId: FamilyId;
    readonly childId: ChildId;
    readonly templateIds: readonly TemplateId[];
    readonly recurrence: Recurrence;
    readonly startsOn: LocalDate;
    readonly scheduledTime?: LocalTime;
  }) => {
    const guard = requireParentInFamily(input.context, input.familyId);
    if (guard !== undefined) {
      return err(guard);
    }

    const templates: TaskTemplate[] = [];
    for (const templateId of input.templateIds) {
      const template = await deps.tasks.getTemplate(templateId);
      if (template === undefined) {
        return err(new DomainError('TASK_NOT_FOUND', `Tarefa ${templateId} nao encontrada.`));
      }
      templates.push(template);
    }

    const created = asResult(() =>
      createChoiceGroup({
        id: deps.ids.nextId<'ChoiceGroupId'>(),
        familyId: input.familyId,
        childId: input.childId,
        responsibleId: input.context.actor.memberId,
        templates,
        recurrence: input.recurrence,
        startsOn: input.startsOn,
        ...(input.scheduledTime === undefined ? {} : { scheduledTime: input.scheduledTime }),
        createdAt: input.context.at,
      }),
    );
    if (!created.ok) {
      return created;
    }

    await deps.choiceGroups.save(created.value);
    return created;
  };

  return {
    createTask,
    editTask,
    rescheduleTask,
    createChoiceGroup: createGroup,
  };
}

async function reversionFuture(
  deps: ApplicationDeps,
  template: TaskTemplate,
  version: TaskVersion,
  timeZone: string,
): Promise<void> {
  const today = todayIn(deps, timeZone);
  const occurrences = await deps.occurrences.listByChild(template.childId);
  const updated = reversionPendingOccurrences(occurrences, version, today);

  for (const occurrence of updated) {
    await deps.occurrences.save(occurrence);
  }
}
