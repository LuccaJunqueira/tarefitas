export type WaitReason =
  | 'exigida'
  | 'dissertativa'
  | 'respostaIncorreta'
  | 'pedidoDeAjuda'
  | 'pedidoDeTempo';

export const WAIT_REASONS: readonly WaitReason[] = [
  'exigida',
  'dissertativa',
  'respostaIncorreta',
  'pedidoDeAjuda',
  'pedidoDeTempo',
];

export type QueueStep = {
  readonly stepId: string;
  readonly position: number;
  readonly kind: 'checklist' | 'quiz' | 'essay';
  readonly completed: boolean;
  readonly lastAnswer: string | null;
  readonly lastResult: 'correct' | 'wrong' | null;
  readonly attempts: number;
};

export type QueueEvent = {
  readonly id: string;
  readonly type: string;
  readonly at: string;
  readonly actorId: string;
  readonly feedback: string | null;
  readonly detail: string | null;
};

export type QueueItem = {
  readonly id: string;
  readonly childId: string;
  readonly localDate: string;
  readonly title: string;
  readonly scheduledTime: string | null;
  readonly pointsBase: number;
  readonly waitReason: WaitReason;
  readonly round: number;
  readonly submittedAt: string | null;
  readonly feedback: string | null;
  readonly responseTexts: readonly string[];
  readonly spentMs: number;
  readonly steps: readonly QueueStep[];
  readonly events: readonly QueueEvent[];
};

/** Cursor opaco derivado da ultima linha devolvida pelo banco. */
export type QueueCursor = {
  readonly submittedAt: string | null;
  readonly id: string;
};

export type QueuePage = {
  readonly items: readonly QueueItem[];
  readonly nextCursor: QueueCursor | null;
};

export type OccurrenceCommandResult = {
  readonly occurrenceId: string;
  readonly status: string;
  readonly pointsBase: number;
  readonly pointsGranted: number | null;
};
