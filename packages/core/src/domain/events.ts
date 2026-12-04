import type { Feedback } from './feedback.js';
import type { EventId, MemberId, OccurrenceId, StepId } from './ids.js';
import type { Instant } from './time.js';

export type OccurrenceEventType =
  | 'OccurrenceStarted'
  | 'StepAnswered'
  | 'ShieldUsed'
  | 'OptionChosen'
  | 'StepsReordered'
  | 'TimerPaused'
  | 'TimerResumed'
  | 'OccurrenceSubmitted'
  | 'HelpRequested'
  | 'HelpAnswered'
  | 'MoreTimeRequested'
  | 'MoreTimeGranted'
  | 'MoreTimeDenied'
  | 'OccurrenceRelaunched'
  | 'OccurrenceApproved'
  | 'OccurrenceCancelled';

/**
 * Evento do log da ocorrencia. So entra, nunca e alterado.
 */
export type OccurrenceEvent = {
  readonly id?: EventId;
  readonly occurrenceId: OccurrenceId;
  readonly type: OccurrenceEventType;
  readonly at: Instant;
  readonly actorId: MemberId;
  readonly stepId?: StepId;
  readonly feedback?: Feedback;
  readonly detail?: string;
};

export function occurrenceEvent(input: OccurrenceEvent): OccurrenceEvent {
  return Object.freeze({
    ...input,
    ...(input.stepId === undefined ? {} : { stepId: input.stepId }),
    ...(input.feedback === undefined ? {} : { feedback: input.feedback }),
    ...(input.detail === undefined ? {} : { detail: input.detail }),
  });
}
