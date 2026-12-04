import { DomainError } from '../domain/errors.js';
import type { Feedback } from '../domain/feedback.js';
import type { Occurrence } from '../domain/occurrence.js';
import { err } from '../domain/result.js';
import type { StepId, TemplateId } from '../domain/ids.js';
import {
  transition,
  type CommandContext,
  type OccurrenceCommand,
} from '../domain/transition.js';
import type { ApplicationDeps, OccurrenceResult } from './ports.js';
import { finalize, loadOccurrence } from './util.js';

type Context = { readonly context: CommandContext };

async function runCommand(
  deps: ApplicationDeps,
  occurrenceId: Occurrence['id'],
  build: (occurrence: Occurrence) => OccurrenceCommand,
  context: CommandContext,
): Promise<OccurrenceResult> {
  const loaded = await loadOccurrence(deps, occurrenceId);
  if (!loaded.ok) {
    return loaded;
  }

  return finalize(deps, transition(loaded.value, build(loaded.value), context));
}

export function createOccurrenceCommands(deps: ApplicationDeps) {
  const start = (input: Context & { occurrenceId: Occurrence['id'] }) =>
    runCommand(deps, input.occurrenceId, () => ({ type: 'StartOccurrence' }), input.context);

  const answer = async (
    input: Context & { occurrenceId: Occurrence['id']; stepId: StepId; answer: string },
  ) => {
    const loaded = await loadOccurrence(deps, input.occurrenceId);
    if (!loaded.ok) {
      return loaded;
    }

    const occurrence = loaded.value;
    const version =
      occurrence.templateId === undefined || occurrence.versionNumber === undefined
        ? undefined
        : await deps.tasks.getVersion(occurrence.templateId, occurrence.versionNumber);
    const step = version?.steps.find((item) => item.id === input.stepId);
    const isCorrect =
      step === undefined ? false : deps.answerChecker.isCorrect(step, input.answer);

    return finalize(
      deps,
      transition(
        occurrence,
        { type: 'AnswerStep', stepId: input.stepId, answer: input.answer, isCorrect },
        input.context,
      ),
    );
  };

  const useShield = async (
    input: Context & { occurrenceId: Occurrence['id']; stepId: StepId },
  ) => {
    const loaded = await loadOccurrence(deps, input.occurrenceId);
    if (!loaded.ok) {
      return loaded;
    }

    const occurrence = loaded.value;
    const stockAvailable = deps.shieldStock.available(occurrence.childId);
    const result = transition(
      occurrence,
      { type: 'UseShield', stepId: input.stepId, stockAvailable },
      input.context,
    );

    if (
      result.ok &&
      result.value.events.some(
        (event) => event.type === 'ShieldUsed' && event.detail === 'stock',
      )
    ) {
      deps.shieldStock.consume(occurrence.childId);
    }

    return finalize(deps, result);
  };

  const chooseOption = async (
    input: Context & { occurrenceId: Occurrence['id']; templateId: TemplateId },
  ) => {
    const loaded = await loadOccurrence(deps, input.occurrenceId);
    if (!loaded.ok) {
      return loaded;
    }

    const version = await deps.tasks.getLatestVersion(input.templateId);
    if (version === undefined) {
      return err(new DomainError('VERSION_NOT_FOUND', 'A opcao escolhida nao tem versao.'));
    }

    return finalize(
      deps,
      transition(
        loaded.value,
        { type: 'ChooseOption', version },
        input.context,
      ),
    );
  };

  const reorderSteps = (
    input: Context & { occurrenceId: Occurrence['id']; stepOrder: readonly StepId[] },
  ) =>
    runCommand(
      deps,
      input.occurrenceId,
      () => ({ type: 'ReorderSteps', stepOrder: input.stepOrder }),
      input.context,
    );

  const pauseTimer = (
    input: Context & {
      occurrenceId: Occurrence['id'];
      reason: 'appExit' | 'help' | 'timeRequest';
    },
  ) =>
    runCommand(
      deps,
      input.occurrenceId,
      () => ({ type: 'PauseTimer', reason: input.reason }),
      input.context,
    );

  const resumeTimer = (input: Context & { occurrenceId: Occurrence['id'] }) =>
    runCommand(deps, input.occurrenceId, () => ({ type: 'ResumeTimer' }), input.context);

  const submit = (input: Context & { occurrenceId: Occurrence['id'] }) =>
    runCommand(deps, input.occurrenceId, () => ({ type: 'SubmitOccurrence' }), input.context);

  const requestHelp = (input: Context & { occurrenceId: Occurrence['id'] }) =>
    runCommand(deps, input.occurrenceId, () => ({ type: 'RequestHelp' }), input.context);

  const respondToHelp = (
    input: Context & { occurrenceId: Occurrence['id']; feedback?: string },
  ) => {
    const feedback: Feedback | undefined =
      input.feedback === undefined
        ? undefined
        : {
            message: input.feedback,
            at: input.context.at,
            authorId: input.context.actor.memberId,
          };

    return runCommand(
      deps,
      input.occurrenceId,
      () => ({ type: 'RespondToHelp', ...(feedback === undefined ? {} : { feedback }) }),
      input.context,
    );
  };

  const relaunch = (
    input: Context & {
      occurrenceId: Occurrence['id'];
      feedback?: string;
      stepIdsToRedo?: readonly StepId[];
    },
  ) => {
    const feedback: Feedback | undefined =
      input.feedback === undefined
        ? undefined
        : {
            message: input.feedback,
            at: input.context.at,
            authorId: input.context.actor.memberId,
          };

    return runCommand(
      deps,
      input.occurrenceId,
      () => ({
        type: 'Relaunch',
        ...(feedback === undefined ? {} : { feedback }),
        ...(input.stepIdsToRedo === undefined ? {} : { stepIdsToRedo: input.stepIdsToRedo }),
      }),
      input.context,
    );
  };

  const approve = (input: Context & { occurrenceId: Occurrence['id'] }) =>
    runCommand(deps, input.occurrenceId, () => ({ type: 'Approve' }), input.context);

  const cancel = (input: Context & { occurrenceId: Occurrence['id'] }) =>
    runCommand(deps, input.occurrenceId, () => ({ type: 'Cancel' }), input.context);

  const requestMoreTime = (input: Context & { occurrenceId: Occurrence['id'] }) =>
    runCommand(deps, input.occurrenceId, () => ({ type: 'RequestMoreTime' }), input.context);

  const grantMoreTime = (
    input: Context & { occurrenceId: Occurrence['id']; extraMs: number },
  ) =>
    runCommand(
      deps,
      input.occurrenceId,
      () => ({ type: 'GrantMoreTime', extraMs: input.extraMs }),
      input.context,
    );

  const denyMoreTime = (input: Context & { occurrenceId: Occurrence['id'] }) =>
    runCommand(deps, input.occurrenceId, () => ({ type: 'DenyMoreTime' }), input.context);

  return {
    start,
    answer,
    useShield,
    chooseOption,
    reorderSteps,
    pauseTimer,
    resumeTimer,
    submit,
    requestHelp,
    respondToHelp,
    relaunch,
    approve,
    cancel,
    requestMoreTime,
    grantMoreTime,
    denyMoreTime,
  };
}

export type OccurrenceCommands = ReturnType<typeof createOccurrenceCommands>;
