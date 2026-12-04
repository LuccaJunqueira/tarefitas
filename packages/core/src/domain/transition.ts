import {
  applyChosenVersion,
  type Occurrence,
  type OccurrenceStatus,
  type WaitReason,
} from './occurrence.js';
import { DomainError, isDomainError, type DomainErrorCode } from './errors.js';
import type { Feedback } from './feedback.js';
import { occurrenceEvent, type OccurrenceEvent, type OccurrenceEventType } from './events.js';
import type { ChildId, FamilyId, MemberId, StepId } from './ids.js';
import { isExpired, pauseTimer, resumeTimer, startTimer, grantMoreTime } from './timer.js';
import type { Instant } from './time.js';
import type { TaskVersion } from './task.js';

export type ActorRole = 'parent' | 'child';

export type Actor = {
  readonly role: ActorRole;
  readonly memberId: MemberId;
  readonly familyId: FamilyId;
  readonly childId?: ChildId;
};

export type CommandContext = {
  readonly actor: Actor;
  readonly at: Instant;
};

export type OccurrenceCommand =
  | { readonly type: 'StartOccurrence' }
  | {
      readonly type: 'AnswerStep';
      readonly stepId: StepId;
      readonly answer: string;
      readonly isCorrect: boolean;
    }
  | { readonly type: 'UseShield'; readonly stepId: StepId; readonly stockAvailable: boolean }
  | { readonly type: 'ChooseOption'; readonly version: TaskVersion }
  | { readonly type: 'ReorderSteps'; readonly stepOrder: readonly StepId[] }
  | { readonly type: 'PauseTimer'; readonly reason: 'appExit' | 'help' | 'timeRequest' }
  | { readonly type: 'ResumeTimer' }
  | { readonly type: 'SubmitOccurrence' }
  | { readonly type: 'RequestHelp' }
  | { readonly type: 'RespondToHelp'; readonly feedback?: Feedback }
  | {
      readonly type: 'Relaunch';
      readonly feedback?: Feedback;
      readonly stepIdsToRedo?: readonly StepId[];
    }
  | { readonly type: 'Approve' }
  | { readonly type: 'Cancel' }
  | { readonly type: 'RequestMoreTime' }
  | { readonly type: 'GrantMoreTime'; readonly extraMs: number }
  | { readonly type: 'DenyMoreTime' };

export type TransitionOutcome = {
  readonly occurrence: Occurrence;
  readonly events: readonly OccurrenceEvent[];
};

export type TransitionResult =
  | { readonly ok: true; readonly value: TransitionOutcome }
  | { readonly ok: false; readonly error: DomainError };

/**
 * Matriz comando x papel. O dominio valida; a UI nao e a barreira.
 */
export const COMMAND_ROLES: Record<OccurrenceCommand['type'], readonly ActorRole[]> = {
  StartOccurrence: ['child'],
  AnswerStep: ['child'],
  UseShield: ['child'],
  ChooseOption: ['child'],
  ReorderSteps: ['child'],
  PauseTimer: ['child'],
  ResumeTimer: ['child'],
  SubmitOccurrence: ['child'],
  RequestHelp: ['child'],
  RespondToHelp: ['parent'],
  Relaunch: ['parent'],
  Approve: ['parent'],
  Cancel: ['parent'],
  RequestMoreTime: ['child'],
  GrantMoreTime: ['parent'],
  DenyMoreTime: ['parent'],
};

function fail(code: DomainErrorCode, message: string): TransitionResult {
  return { ok: false, error: new DomainError(code, message) };
}

function changed(occurrence: Occurrence, at: Instant, patch: Partial<Occurrence>): Occurrence {
  return Object.freeze({ ...occurrence, ...patch, updatedAt: at });
}

function eventOf(
  occurrence: Occurrence,
  context: CommandContext,
  type: OccurrenceEventType,
  extra: { stepId?: StepId; feedback?: Feedback; detail?: string } = {},
): OccurrenceEvent {
  return occurrenceEvent({
    occurrenceId: occurrence.id,
    type,
    at: context.at,
    actorId: context.actor.memberId,
    ...(extra.stepId === undefined ? {} : { stepId: extra.stepId }),
    ...(extra.feedback === undefined ? {} : { feedback: extra.feedback }),
    ...(extra.detail === undefined ? {} : { detail: extra.detail }),
  });
}

function actorError(occurrence: Occurrence, context: CommandContext): DomainError | undefined {
  if (context.actor.familyId !== occurrence.familyId) {
    return new DomainError('FAMILY_MISMATCH', 'Esta ocorrencia nao pertence a sua familia.');
  }

  if (context.actor.role === 'child') {
    if (context.actor.childId === undefined) {
      return new DomainError('INVALID_ACTOR', 'Crianca sem identificacao nao pode agir.');
    }

    if (context.actor.childId !== occurrence.childId) {
      return new DomainError('ROLE_NOT_ALLOWED', 'Esta ocorrencia nao e desta crianca.');
    }
  }

  return undefined;
}

function pauseIfRunning(occurrence: Occurrence, at: Instant) {
  return occurrence.timer?.state === 'running' ? pauseTimer(occurrence.timer, at) : occurrence.timer;
}

/**
 * Etapas que o relancamento devolve para a crianca.
 *
 * Resposta incorreta refaz so o que ficou marcado como errado. Espera do
 * responsavel refaz a unica etapa direto ou exige a escolha explicita quando ha
 * mais de uma. Etapa nunca respondida nao entra sozinha.
 */
function selectStepsToRedo(
  occurrence: Occurrence,
  requested: readonly StepId[] | undefined,
):
  | { readonly ok: true; readonly stepIds: readonly StepId[] }
  | { readonly ok: false; readonly error: DomainError } {
  if (occurrence.waitReason === 'respostaIncorreta') {
    return {
      ok: true,
      stepIds: occurrence.steps
        .filter((step) => step.lastResult === 'wrong')
        .map((step) => step.stepId),
    };
  }

  const [onlyStep] = occurrence.steps;
  if (occurrence.steps.length === 1 && onlyStep !== undefined) {
    return { ok: true, stepIds: [onlyStep.stepId] };
  }

  if (requested === undefined || requested.length === 0) {
    return {
      ok: false,
      error: new DomainError(
        'INVALID_STEP_SELECTION',
        'Escolha ao menos uma etapa para refazer.',
      ),
    };
  }

  const unique = new Set(requested);
  const known = new Set(occurrence.steps.map((step) => step.stepId));
  if (unique.size !== requested.length || !requested.every((stepId) => known.has(stepId))) {
    return {
      ok: false,
      error: new DomainError(
        'INVALID_STEP_SELECTION',
        'A selecao contem etapa que nao pertence a ocorrencia.',
      ),
    };
  }

  return { ok: true, stepIds: requested };
}

function transitionUnsafe(
  occurrence: Occurrence,
  command: OccurrenceCommand,
  context: CommandContext,
): TransitionResult {
  const contextFailure = actorError(occurrence, context);
  if (contextFailure !== undefined) {
    return { ok: false, error: contextFailure };
  }

  const roles = COMMAND_ROLES[command.type];
  if (roles === undefined) {
    return fail('INVALID_COMMAND', 'Comando desconhecido.');
  }

  if (!roles.includes(context.actor.role)) {
    return fail('ROLE_NOT_ALLOWED', `O papel ${context.actor.role} nao pode executar ${command.type}.`);
  }

  if (occurrence.status === 'aprovada' || occurrence.status === 'cancelada') {
    return fail('INVALID_TRANSITION', 'Esta ocorrencia ja terminou.');
  }

  switch (command.type) {
    case 'StartOccurrence': {
      if (occurrence.status !== 'pendente') {
        return fail('INVALID_TRANSITION', 'So e possivel comecar uma ocorrencia pendente.');
      }

      if (occurrence.source.type === 'choiceGroup' && occurrence.templateId === undefined) {
        return fail('INVALID_TRANSITION', 'Escolha uma opcao antes de comecar.');
      }

      const timer =
        occurrence.timer?.state === 'notStarted'
          ? startTimer(occurrence.timer, context.at)
          : occurrence.timer;

      const next = changed(occurrence, context.at, {
        status: 'emAndamento',
        startedAt: context.at,
        ...(timer === undefined ? {} : { timer }),
      });

      return {
        ok: true,
        value: { occurrence: next, events: [eventOf(next, context, 'OccurrenceStarted')] },
      };
    }

    case 'AnswerStep': {
      if (occurrence.status !== 'emAndamento') {
        return fail('INVALID_TRANSITION', 'Responder exige uma ocorrencia em andamento.');
      }

      const index = occurrence.steps.findIndex((step) => step.stepId === command.stepId);
      const step = occurrence.steps[index];
      if (step === undefined) {
        return fail('STEP_NOT_FOUND', 'Etapa nao encontrada nesta ocorrencia.');
      }

      if (step.completed) {
        return fail('INVALID_TRANSITION', 'Esta etapa ja foi concluida.');
      }

      const steps = [...occurrence.steps];
      const events: OccurrenceEvent[] = [];
      let status: OccurrenceStatus = occurrence.status;
      let waitReason: WaitReason | undefined = occurrence.waitReason;
      let timer = occurrence.timer;

      if (step.kind !== 'quiz' || step.autoCorrected !== true) {
        steps[index] = Object.freeze({
          ...step,
          attempts: step.attempts + 1,
          completed: true,
          ...(command.answer.trim() === '' ? {} : { lastAnswer: command.answer }),
        });
        events.push(eventOf(occurrence, context, 'StepAnswered', { stepId: step.stepId, detail: 'completed' }));
      } else if (command.isCorrect) {
        steps[index] = Object.freeze({
          ...step,
          attempts: step.attempts + 1,
          completed: true,
          lastAnswer: command.answer,
          lastResult: 'correct' as const,
        });
        events.push(eventOf(occurrence, context, 'StepAnswered', { stepId: step.stepId, detail: 'correct' }));
      } else if (step.shieldUsesRemaining > 0) {
        steps[index] = Object.freeze({
          ...step,
          attempts: step.attempts + 1,
          shieldUsesRemaining: step.shieldUsesRemaining - 1,
          lastAnswer: command.answer,
          lastResult: 'wrong' as const,
        });
        events.push(eventOf(occurrence, context, 'StepAnswered', { stepId: step.stepId, detail: 'wrong' }));
        events.push(eventOf(occurrence, context, 'ShieldUsed', { stepId: step.stepId, detail: 'step' }));
      } else {
        steps[index] = Object.freeze({
          ...step,
          attempts: step.attempts + 1,
          lastAnswer: command.answer,
          lastResult: 'wrong' as const,
        });
        status = 'aguardandoResponsavel';
        waitReason = 'respostaIncorreta';
        timer = pauseIfRunning(occurrence, context.at);
        events.push(eventOf(occurrence, context, 'StepAnswered', { stepId: step.stepId, detail: 'wrong' }));
      }

      const next = changed(occurrence, context.at, {
        steps: Object.freeze(steps),
        status,
        waitReason,
        ...(timer === undefined ? {} : { timer }),
      });

      return { ok: true, value: { occurrence: next, events } };
    }

    case 'UseShield': {
      const retrying =
        occurrence.status === 'emAndamento' ||
        (occurrence.status === 'aguardandoResponsavel' && occurrence.waitReason === 'respostaIncorreta');

      if (!retrying) {
        return fail('INVALID_TRANSITION', 'Escudo so e usado durante a tarefa ou apos uma resposta incorreta.');
      }

      const index = occurrence.steps.findIndex((step) => step.stepId === command.stepId);
      const step = occurrence.steps[index];
      if (step === undefined) {
        return fail('STEP_NOT_FOUND', 'Etapa nao encontrada nesta ocorrencia.');
      }

      if (step.kind !== 'quiz') {
        return fail('INVALID_STEP', 'Escudo so existe em passo de quiz.');
      }

      const steps = [...occurrence.steps];
      let source: 'step' | 'stock';

      if (step.shieldUsesRemaining > 0) {
        source = 'step';
        steps[index] = Object.freeze({
          ...step,
          shieldUsesRemaining: step.shieldUsesRemaining - 1,
        });
      } else if (command.stockAvailable) {
        source = 'stock';
      } else {
        return fail('SHIELD_NOT_AVAILABLE', 'Nao ha escudo disponivel para esta etapa.');
      }

      const next = changed(occurrence, context.at, {
        steps: Object.freeze(steps),
        status: 'emAndamento',
        waitReason: undefined,
      });

      return {
        ok: true,
        value: {
          occurrence: next,
          events: [eventOf(next, context, 'ShieldUsed', { stepId: step.stepId, detail: source })],
        },
      };
    }

    case 'ChooseOption': {
      if (occurrence.source.type !== 'choiceGroup') {
        return fail('INVALID_TRANSITION', 'Esta ocorrencia nao e um grupo de escolha.');
      }

      if (occurrence.status !== 'pendente') {
        return fail('INVALID_TRANSITION', 'A escolha so acontece antes de comecar.');
      }

      if (occurrence.templateId !== undefined) {
        return fail('INVALID_TRANSITION', 'A opcao desta ocorrencia ja foi escolhida.');
      }

      const next = Object.freeze({
        ...applyChosenVersion(occurrence, command.version),
        updatedAt: context.at,
      });

      return {
        ok: true,
        value: { occurrence: next, events: [eventOf(next, context, 'OptionChosen')] },
      };
    }

    case 'ReorderSteps': {
      if (occurrence.stepOrderMode !== 'child') {
        return fail('INVALID_STEP_ORDER', 'Esta tarefa tem ordem fixa definida pelo responsavel.');
      }

      if (occurrence.status !== 'pendente' && occurrence.status !== 'emAndamento') {
        return fail('INVALID_TRANSITION', 'A ordem so muda antes do envio.');
      }

      const current = occurrence.steps.map((step) => step.stepId);
      const nextOrder = command.stepOrder;
      const unique = new Set(nextOrder);

      if (nextOrder.length !== current.length || unique.size !== nextOrder.length) {
        return fail('INVALID_STEP_ORDER', 'A nova ordem precisa conter cada etapa exatamente uma vez.');
      }

      const currentSet = new Set(current);
      for (const stepId of nextOrder) {
        if (!currentSet.has(stepId)) {
          return fail('INVALID_STEP_ORDER', 'A nova ordem contem etapa que nao existe.');
        }
      }

      const next = changed(occurrence, context.at, {
        stepOrder: Object.freeze([...nextOrder]),
      });

      return {
        ok: true,
        value: { occurrence: next, events: [eventOf(next, context, 'StepsReordered')] },
      };
    }

    case 'PauseTimer': {
      if (occurrence.status !== 'emAndamento') {
        return fail('INVALID_TRANSITION', 'So e possivel pausar uma tarefa em andamento.');
      }

      if (occurrence.timer?.state !== 'running') {
        return fail('TIMER_NOT_RUNNING', 'O timer nao esta rodando.');
      }

      const next = changed(occurrence, context.at, {
        timer: pauseTimer(occurrence.timer, context.at),
      });

      return {
        ok: true,
        value: {
          occurrence: next,
          events: [eventOf(next, context, 'TimerPaused', { detail: command.reason })],
        },
      };
    }

    case 'ResumeTimer': {
      if (occurrence.status !== 'emAndamento') {
        return fail('INVALID_TRANSITION', 'So e possivel retomar uma tarefa em andamento.');
      }

      if (occurrence.timer?.state !== 'paused') {
        return fail('TIMER_NOT_PAUSED', 'O timer nao esta pausado.');
      }

      const next = changed(occurrence, context.at, {
        timer: resumeTimer(occurrence.timer, context.at),
      });

      return {
        ok: true,
        value: { occurrence: next, events: [eventOf(next, context, 'TimerResumed')] },
      };
    }

    case 'SubmitOccurrence': {
      if (occurrence.status !== 'emAndamento') {
        return fail('INVALID_TRANSITION', 'So e possivel enviar uma tarefa em andamento.');
      }

      const expired = occurrence.timer !== undefined && isExpired(occurrence.timer, context.at);
      if (!expired && occurrence.steps.some((step) => !step.completed)) {
        return fail('INCOMPLETE_STEPS', 'Ainda ha etapas sem concluir.');
      }

      const timer = pauseIfRunning(occurrence, context.at);
      const common = {
        submittedAt: context.at,
        ...(timer === undefined ? {} : { timer }),
      };

      if (occurrence.requiresConfirmation) {
        const waitReason: WaitReason = occurrence.steps.some((step) => step.kind === 'essay')
          ? 'dissertativa'
          : 'exigida';

        const next = changed(occurrence, context.at, {
          ...common,
          status: 'aguardandoResponsavel',
          waitReason,
        });

        return {
          ok: true,
          value: { occurrence: next, events: [eventOf(next, context, 'OccurrenceSubmitted')] },
        };
      }

      const next = changed(occurrence, context.at, {
        ...common,
        status: 'aprovada',
        waitReason: undefined,
        finishedAt: context.at,
        pointsGranted: occurrence.pointsBase,
      });

      return {
        ok: true,
        value: {
          occurrence: next,
          events: [
            eventOf(next, context, 'OccurrenceSubmitted'),
            eventOf(next, context, 'OccurrenceApproved'),
          ],
        },
      };
    }

    case 'RequestHelp': {
      if (occurrence.status !== 'pendente' && occurrence.status !== 'emAndamento') {
        return fail('INVALID_TRANSITION', 'Pedido de ajuda so antes de terminar.');
      }

      const timer = pauseIfRunning(occurrence, context.at);
      const next = changed(occurrence, context.at, {
        status: 'aguardandoResponsavel',
        waitReason: 'pedidoDeAjuda',
        ...(timer === undefined ? {} : { timer }),
      });

      return {
        ok: true,
        value: { occurrence: next, events: [eventOf(next, context, 'HelpRequested')] },
      };
    }

    case 'RespondToHelp': {
      if (
        occurrence.status !== 'aguardandoResponsavel' ||
        occurrence.waitReason !== 'pedidoDeAjuda'
      ) {
        return fail('INVALID_TRANSITION', 'Nao ha pedido de ajuda aguardando resposta.');
      }

      let timer = occurrence.timer;
      if (timer?.state === 'paused') {
        timer = resumeTimer(timer, context.at);
      } else if (timer?.state === 'notStarted') {
        timer = startTimer(timer, context.at);
      }

      const next = changed(occurrence, context.at, {
        status: 'emAndamento',
        waitReason: undefined,
        startedAt: occurrence.startedAt ?? context.at,
        feedback: command.feedback?.message,
        ...(timer === undefined ? {} : { timer }),
      });

      return {
        ok: true,
        value: {
          occurrence: next,
          events: [eventOf(next, context, 'HelpAnswered', { feedback: command.feedback })],
        },
      };
    }

    case 'RequestMoreTime': {
      if (occurrence.status !== 'pendente' && occurrence.status !== 'emAndamento') {
        return fail('INVALID_TRANSITION', 'Pedido de tempo so antes de terminar.');
      }

      const timer = pauseIfRunning(occurrence, context.at);
      const next = changed(occurrence, context.at, {
        status: 'aguardandoResponsavel',
        waitReason: 'pedidoDeTempo',
        ...(timer === undefined ? {} : { timer }),
      });

      return {
        ok: true,
        value: { occurrence: next, events: [eventOf(next, context, 'MoreTimeRequested')] },
      };
    }

    case 'GrantMoreTime': {
      if (occurrence.status !== 'aguardandoResponsavel' || occurrence.waitReason !== 'pedidoDeTempo') {
        return fail('INVALID_TRANSITION', 'Nao ha pedido de tempo aguardando resposta.');
      }

      if (occurrence.timer === undefined) {
        return fail('INVALID_TRANSITION', 'Esta tarefa nao tem timer.');
      }

      let timer = grantMoreTime(occurrence.timer, command.extraMs);
      if (timer.state === 'paused') {
        timer = resumeTimer(timer, context.at);
      }

      const next = changed(occurrence, context.at, {
        status: 'emAndamento',
        waitReason: undefined,
        timer,
      });

      return {
        ok: true,
        value: { occurrence: next, events: [eventOf(next, context, 'MoreTimeGranted')] },
      };
    }

    case 'DenyMoreTime': {
      if (occurrence.status !== 'aguardandoResponsavel' || occurrence.waitReason !== 'pedidoDeTempo') {
        return fail('INVALID_TRANSITION', 'Nao ha pedido de tempo aguardando resposta.');
      }

      const timer =
        occurrence.timer?.state === 'paused'
          ? resumeTimer(occurrence.timer, context.at)
          : occurrence.timer;

      const next = changed(occurrence, context.at, {
        status: 'emAndamento',
        waitReason: undefined,
        ...(timer === undefined ? {} : { timer }),
      });

      return {
        ok: true,
        value: { occurrence: next, events: [eventOf(next, context, 'MoreTimeDenied')] },
      };
    }

    case 'Relaunch': {
      const allowed: readonly WaitReason[] = ['exigida', 'dissertativa', 'respostaIncorreta'];

      if (
        occurrence.status !== 'aguardandoResponsavel' ||
        occurrence.waitReason === undefined ||
        !allowed.includes(occurrence.waitReason)
      ) {
        return fail('INVALID_TRANSITION', 'Esta ocorrencia nao pode ser lancada novamente.');
      }

      const selection = selectStepsToRedo(occurrence, command.stepIdsToRedo);
      if (!selection.ok) {
        return { ok: false, error: selection.error };
      }

      const redo = new Set(selection.stepIds);
      const steps = occurrence.steps.map((step) =>
        redo.has(step.stepId)
          ? Object.freeze({
              ...step,
              completed: false,
              lastAnswer: undefined,
              lastResult: undefined,
            })
          : step,
      );

      const timer =
        occurrence.timer?.state === 'paused'
          ? resumeTimer(occurrence.timer, context.at)
          : occurrence.timer;

      const next = changed(occurrence, context.at, {
        status: 'emAndamento',
        waitReason: undefined,
        round: occurrence.round + 1,
        steps: Object.freeze(steps),
        feedback: command.feedback?.message,
        ...(timer === undefined ? {} : { timer }),
      });

      return {
        ok: true,
        value: {
          occurrence: next,
          events: [eventOf(next, context, 'OccurrenceRelaunched', { feedback: command.feedback })],
        },
      };
    }

    case 'Approve': {
      if (
        occurrence.status !== 'aguardandoResponsavel' ||
        (occurrence.waitReason !== 'exigida' && occurrence.waitReason !== 'dissertativa')
      ) {
        return fail('INVALID_TRANSITION', 'Responder errado nunca permite aprovar.');
      }

      const timer = pauseIfRunning(occurrence, context.at);
      const next = changed(occurrence, context.at, {
        status: 'aprovada',
        waitReason: undefined,
        finishedAt: context.at,
        pointsGranted: occurrence.pointsBase,
        ...(timer === undefined ? {} : { timer }),
      });

      return {
        ok: true,
        value: { occurrence: next, events: [eventOf(next, context, 'OccurrenceApproved')] },
      };
    }

    case 'Cancel': {
      const timer = pauseIfRunning(occurrence, context.at);
      const next = changed(occurrence, context.at, {
        status: 'cancelada',
        waitReason: undefined,
        finishedAt: context.at,
        ...(timer === undefined ? {} : { timer }),
      });

      return {
        ok: true,
        value: { occurrence: next, events: [eventOf(next, context, 'OccurrenceCancelled')] },
      };
    }

    default:
      return fail('INVALID_COMMAND', 'Comando desconhecido.');
  }
}

/**
 * Funcao pura de transicao: devolve a ocorrencia nova mais eventos, ou um erro
 * tipado. Nunca lanca `DomainError` para fora.
 */
export function transition(
  occurrence: Occurrence,
  command: OccurrenceCommand,
  context: CommandContext,
): TransitionResult {
  try {
    return transitionUnsafe(occurrence, command, context);
  } catch (error) {
    if (isDomainError(error)) {
      return { ok: false, error };
    }

    throw error;
  }
}
