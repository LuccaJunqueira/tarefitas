import { spentTimeFromEvents, type SpentTimeEvent } from '@tarefitas/core';
import {
  WAIT_REASONS,
  type OccurrenceCommandResult,
  type QueueCursor,
  type QueueEvent,
  type QueueItem,
  type QueuePage,
  type QueueStep,
  type WaitReason,
} from './types';

/** Colunas explicitas: nunca `select *` e nunca leitura de `private.*`. */
export const QUEUE_OCCURRENCE_COLUMNS =
  'id, child_id, local_date, title, scheduled_time, points_base, status, wait_reason, round, submitted_at, feedback';
export const QUEUE_STEP_COLUMNS =
  'occurrence_id, step_id, position, kind, completed, last_answer, last_result, attempts';
export const QUEUE_EVENT_COLUMNS =
  'id, occurrence_id, type, actor_id, feedback, detail, created_at';

export type QueueOccurrenceRow = {
  id: string;
  child_id: string;
  local_date: string;
  title: string;
  scheduled_time: string | null;
  points_base: number;
  status: 'aguardandoResponsavel';
  wait_reason: WaitReason;
  round: number;
  submitted_at: string | null;
  feedback: string | null;
};

export type QueueStepRow = {
  occurrence_id: string;
  step_id: string;
  position: number;
  kind: string;
  completed: boolean;
  last_answer: string | null;
  last_result: string | null;
  attempts: number;
};

export type QueueEventRow = {
  id: string;
  occurrence_id: string;
  type: string;
  actor_id: string;
  feedback: string | null;
  detail: string | null;
  created_at: string;
};

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

export function isWaitReason(value: unknown): value is WaitReason {
  return typeof value === 'string' && (WAIT_REASONS as readonly string[]).includes(value);
}

export function mapQueueOccurrenceRow(value: unknown): QueueOccurrenceRow | null {
  const r = asRecord(value);
  if (!r) return null;
  const waitReason = r.wait_reason;
  if (
    typeof r.id !== 'string' ||
    typeof r.child_id !== 'string' ||
    typeof r.local_date !== 'string' ||
    typeof r.title !== 'string' ||
    typeof r.points_base !== 'number' ||
    r.status !== 'aguardandoResponsavel' ||
    !isWaitReason(waitReason) ||
    typeof r.round !== 'number'
  ) {
    return null;
  }
  return {
    id: r.id,
    child_id: r.child_id,
    local_date: r.local_date,
    title: r.title,
    scheduled_time: typeof r.scheduled_time === 'string' ? r.scheduled_time : null,
    points_base: r.points_base,
    status: 'aguardandoResponsavel',
    wait_reason: waitReason,
    round: r.round,
    submitted_at: typeof r.submitted_at === 'string' ? r.submitted_at : null,
    feedback: typeof r.feedback === 'string' ? r.feedback : null,
  };
}

export function mapQueueStepRow(value: unknown): QueueStepRow | null {
  const r = asRecord(value);
  if (!r) return null;
  if (
    typeof r.occurrence_id !== 'string' ||
    typeof r.step_id !== 'string' ||
    typeof r.position !== 'number' ||
    typeof r.kind !== 'string' ||
    typeof r.completed !== 'boolean' ||
    typeof r.attempts !== 'number'
  ) {
    return null;
  }
  return {
    occurrence_id: r.occurrence_id,
    step_id: r.step_id,
    position: r.position,
    kind: r.kind,
    completed: r.completed,
    last_answer: typeof r.last_answer === 'string' ? r.last_answer : null,
    last_result: typeof r.last_result === 'string' ? r.last_result : null,
    attempts: r.attempts,
  };
}

export function mapQueueEventRow(value: unknown): QueueEventRow | null {
  const r = asRecord(value);
  if (!r) return null;
  if (
    typeof r.id !== 'string' ||
    typeof r.occurrence_id !== 'string' ||
    typeof r.type !== 'string' ||
    typeof r.actor_id !== 'string' ||
    typeof r.created_at !== 'string'
  ) {
    return null;
  }
  return {
    id: r.id,
    occurrence_id: r.occurrence_id,
    type: r.type,
    actor_id: r.actor_id,
    feedback: typeof r.feedback === 'string' ? r.feedback : null,
    detail: typeof r.detail === 'string' ? r.detail : null,
    created_at: r.created_at,
  };
}

/** Ordem estavel: submitted_at crescente (nulos por ultimo), depois id. */
export function sortQueueRows(rows: readonly QueueOccurrenceRow[]): QueueOccurrenceRow[] {
  return [...rows].sort((left, right) => {
    if (left.submitted_at !== right.submitted_at) {
      if (left.submitted_at === null) return 1;
      if (right.submitted_at === null) return -1;
      return left.submitted_at.localeCompare(right.submitted_at);
    }
    return left.id.localeCompare(right.id);
  });
}

function toStep(step: QueueStepRow): QueueStep | null {
  if (step.kind !== 'checklist' && step.kind !== 'quiz' && step.kind !== 'essay') return null;
  return {
    stepId: step.step_id,
    position: step.position,
    kind: step.kind,
    completed: step.completed,
    lastAnswer: step.last_answer,
    lastResult: step.last_result === 'correct' || step.last_result === 'wrong' ? step.last_result : null,
    attempts: step.attempts,
  };
}

function toEvent(event: QueueEventRow): QueueEvent {
  return {
    id: event.id,
    type: event.type,
    at: event.created_at,
    actorId: event.actor_id,
    feedback: event.feedback,
    detail: event.detail,
  };
}

export function encodeQueueCursor(cursor: QueueCursor): string {
  const json = JSON.stringify({ submittedAt: cursor.submittedAt, id: cursor.id });
  return btoa(json).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decodeQueueCursor(value: string | null | undefined): QueueCursor | null {
  if (!value) return null;
  try {
    const padded = value.replace(/-/g, '+').replace(/_/g, '/');
    const parsed: unknown = JSON.parse(atob(padded));
    const r = asRecord(parsed);
    if (!r || typeof r.id !== 'string' || !r.id) return null;
    if (r.submittedAt !== null && typeof r.submittedAt !== 'string') return null;
    return { submittedAt: r.submittedAt as string | null, id: r.id };
  } catch {
    return null;
  }
}

export function buildQueuePage(
  occurrenceRows: readonly unknown[],
  stepRows: readonly unknown[],
  eventRows: readonly unknown[],
  pageSize: number,
): QueuePage {
  const occurrences = sortQueueRows(
    occurrenceRows.map(mapQueueOccurrenceRow).filter((r): r is QueueOccurrenceRow => r !== null),
  );
  const steps = stepRows.map(mapQueueStepRow).filter((r): r is QueueStepRow => r !== null);
  const events = eventRows.map(mapQueueEventRow).filter((r): r is QueueEventRow => r !== null);

  const hasMore = occurrences.length > pageSize;
  const pageRows = hasMore ? occurrences.slice(0, pageSize) : occurrences;
  const last = pageRows[pageRows.length - 1];
  const nextCursor: QueueCursor | null = hasMore && last
    ? { submittedAt: last.submitted_at, id: last.id }
    : null;

  const items: QueueItem[] = pageRows.map((row) => {
    const itemSteps = steps
      .filter((s) => s.occurrence_id === row.id)
      .sort((a, b) => a.position - b.position)
      .map(toStep)
      .filter((s): s is QueueStep => s !== null);
    const itemEvents = events
      .filter((e) => e.occurrence_id === row.id)
      .sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id))
      .map(toEvent);

    const spentEvents: SpentTimeEvent[] = itemEvents.map((e) => {
      const at = Date.parse(e.at);
      return {
        type: e.type as SpentTimeEvent['type'],
        at: Number.isFinite(at) ? at : 0,
        id: e.id,
      };
    });

    const responseTexts = [
      ...itemSteps.map((s) => s.lastAnswer),
      ...itemEvents.map((e) => e.feedback),
      row.feedback,
    ].filter((text): text is string => typeof text === 'string' && text.trim().length > 0);

    return {
      id: row.id,
      childId: row.child_id,
      localDate: row.local_date,
      title: row.title,
      scheduledTime: row.scheduled_time,
      pointsBase: row.points_base,
      waitReason: row.wait_reason,
      round: row.round,
      submittedAt: row.submitted_at,
      feedback: row.feedback,
      responseTexts: [...new Set(responseTexts)],
      spentMs: spentTimeFromEvents(spentEvents),
      steps: itemSteps,
      events: itemEvents,
    };
  });

  return { items, nextCursor };
}

export function mapOccurrenceCommandPayload(value: unknown): OccurrenceCommandResult | null {
  const r = asRecord(value);
  if (!r) return null;
  const occurrenceId = typeof r.occurrenceId === 'string' ? r.occurrenceId : null;
  const status = typeof r.status === 'string' ? r.status : null;
  const pointsBase = typeof r.pointsBase === 'number' ? r.pointsBase : null;
  if (!occurrenceId || !status || pointsBase === null) return null;
  return {
    occurrenceId,
    status,
    pointsBase,
    pointsGranted: typeof r.pointsGranted === 'number' ? r.pointsGranted : null,
  };
}
