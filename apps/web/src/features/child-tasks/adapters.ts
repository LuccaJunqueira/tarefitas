import { dayPeriodOf, type DayPeriod } from '@tarefitas/core';
import type {
  ChildChoiceOption,
  ChildOccurrence,
  ChildOccurrenceStep,
  ChildProgress,
  ChildStepContent,
  ChildStepKind,
  ChildTimer,
  MyDayItem,
  MyDayView,
} from './types';

/** Colunas explicitas; nunca select *, nunca private.*. */
export const CHILD_OCCURRENCE_COLUMNS =
  'id, child_id, version_id, local_date, title, scheduled_time, points_base, points_granted, status, wait_reason, round, step_order_mode, requires_confirmation, feedback, updated_at, timer_limit_ms, timer_state, timer_accumulated_ms, timer_started_at';
export const CHILD_DAY_COLUMNS =
  'id, child_id, local_date, title, scheduled_time, status, wait_reason, feedback, points_base';
export const CHILD_STEP_CONTENT_COLUMNS =
  'id, version_id, position, kind, title, question, prompt, checklist_items';
export const CHILD_OPTION_COLUMNS = 'occurrence_id, template_id, position';

export type ChildOccurrenceRow = {
  id: string;
  child_id: string;
  version_id: string | null;
  local_date: string;
  title: string;
  scheduled_time: string | null;
  points_base: number;
  points_granted: number | null;
  status: string;
  wait_reason: string | null;
  round: number;
  step_order_mode: string;
  requires_confirmation: boolean;
  feedback: string | null;
  updated_at: string | null;
  timer_limit_ms: number | null;
  timer_state: string | null;
  timer_accumulated_ms: number | null;
  timer_started_at: string | null;
};

export type ChildDayRow = {
  id: string;
  child_id: string;
  local_date: string;
  title: string;
  scheduled_time: string | null;
  status: string;
  wait_reason: string | null;
  feedback: string | null;
  points_base: number;
};

export type ChildStepContentRow = {
  id: string;
  version_id: string;
  position: number;
  kind: string;
  title: string | null;
  question: string | null;
  prompt: string | null;
  checklist_items: unknown;
};

export type ChildOptionRow = {
  occurrence_id: string;
  template_id: string;
  position: number;
};

export type ChildTemplateRow = { id: string; title: string };
export type ChildLedgerRow = { child_id: string | null; profile_id: string | null; amount: number; kind: string };

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function asString(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}

function asNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function asBoolean(value: unknown): boolean {
  return value === true;
}

function asStepKind(value: unknown): ChildStepKind | null {
  return value === 'checklist' || value === 'quiz' || value === 'essay' ? value : null;
}

/**
 * Decodifica a projecao de `private.occurrence_payload` por allowlist.
 * Campos extras (em especial qualquer gabarito) sao descartados antes de chegar a tela.
 */
export function decodeOccurrencePayload(value: unknown): ChildOccurrence | null {
  const raw = asRecord(value);
  if (!raw) return null;
  const id = asString(raw.occurrenceId);
  const childId = asString(raw.childId);
  const localDate = asString(raw.localDate);
  const title = asString(raw.title);
  if (!id || !childId || !localDate || !title) return null;

  const timerRaw = asRecord(raw.timer);
  const timer: ChildTimer | null = timerRaw
    ? {
        state:
          timerRaw.state === 'running' || timerRaw.state === 'paused' || timerRaw.state === 'notStarted'
            ? timerRaw.state
            : 'notStarted',
        limitMs: asNumber(timerRaw.limitMs) ?? 0,
        accumulatedMs: asNumber(timerRaw.accumulatedMs) ?? 0,
        startedAt: asString(timerRaw.startedAt),
      }
    : null;

  const steps: ChildOccurrenceStep[] = [];
  if (Array.isArray(raw.steps)) {
    for (const item of raw.steps) {
      const s = asRecord(item);
      const stepId = asString(s?.stepId);
      const kind = asStepKind(s?.kind);
      if (!s || !stepId || !kind) continue;
      steps.push({
        stepId,
        position: asNumber(s.position) ?? steps.length + 1,
        kind,
        autoCorrected: asBoolean(s.autoCorrected),
        attempts: asNumber(s.attempts) ?? 0,
        shieldUsesRemaining: asNumber(s.shieldUsesRemaining) ?? 0,
        completed: asBoolean(s.completed),
        lastAnswer: asString(s.lastAnswer),
        lastResult: s.lastResult === 'correct' || s.lastResult === 'wrong' ? s.lastResult : null,
      });
    }
  }
  steps.sort((a, b) => a.position - b.position);

  const options: ChildChoiceOption[] = [];
  if (Array.isArray(raw.options)) {
    for (const item of raw.options) {
      const o = asRecord(item);
      const templateId = asString(o?.templateId);
      if (!o || !templateId) continue;
      options.push({ templateId, position: asNumber(o.position) ?? options.length + 1, title: '' });
    }
  }
  options.sort((a, b) => a.position - b.position);

  return {
    id,
    childId,
    localDate,
    title,
    scheduledTime: asString(raw.scheduledTime),
    pointsBase: asNumber(raw.pointsBase) ?? 0,
    pointsGranted: asNumber(raw.pointsGranted),
    status: asString(raw.status) ?? 'pendente',
    waitReason: asString(raw.waitReason),
    round: asNumber(raw.round) ?? 1,
    stepOrderMode: raw.stepOrderMode === 'child' ? 'child' : 'fixed',
    requiresConfirmation: asBoolean(raw.requiresConfirmation),
    feedback: asString(raw.feedback),
    updatedAt: asString(raw.updatedAt),
    timer,
    steps,
    stepContent: [],
    options,
  };
}

/** Decodifica `get_choice_group_options` por allowlist, descartando campos extras. */
export function decodeChoiceOptions(value: unknown): ChildChoiceOption[] {
  if (!Array.isArray(value)) return [];
  const options: ChildChoiceOption[] = [];
  for (const item of value) {
    const o = asRecord(item);
    const templateId = asString(o?.templateId);
    if (!o || !templateId) continue;
    options.push({
      templateId,
      position: asNumber(o.position) ?? options.length + 1,
      title: asString(o.title) ?? 'Atividade',
    });
  }
  return options.sort((a, b) => a.position - b.position);
}

export function decodeStepContent(rows: readonly ChildStepContentRow[]): ChildStepContent[] {
  return [...rows]
    .sort((a, b) => a.position - b.position)
    .map((row) => {
      const checklistItems = Array.isArray(row.checklist_items)
        ? row.checklist_items.filter((item): item is string => typeof item === 'string')
        : [];
      return {
        stepId: row.id,
        title: row.title,
        question: row.question,
        prompt: row.prompt,
        checklistItems,
      };
    });
}

export function attachStepContent(
  occurrence: ChildOccurrence,
  content: readonly ChildStepContent[],
  optionTitles: ReadonlyMap<string, string>,
): ChildOccurrence {
  return {
    ...occurrence,
    stepContent: content,
    options: occurrence.options.map((o) => ({ ...o, title: optionTitles.get(o.templateId) ?? 'Atividade' })),
  };
}

function toMyDayItem(row: ChildDayRow): MyDayItem {
  return {
    id: row.id,
    localDate: row.local_date,
    title: row.title,
    scheduledTime: row.scheduled_time,
    status: row.status,
    waitReason: row.wait_reason,
    feedback: row.feedback,
    pointsBase: row.points_base,
  };
}

/** Agrupa o dia por faixa no fuso da familia e separa o que ficou para tras. */
export function buildMyDay(rows: readonly ChildDayRow[], localDate: string): MyDayView {
  const today = rows.filter((row) => row.local_date === localDate).map(toMyDayItem);
  const overdue = rows
    .filter(
      (row) =>
        row.local_date < localDate && (row.status === 'pendente' || row.status === 'emAndamento'),
    )
    .map(toMyDayItem);

  const active = today.filter((item) => item.status !== 'cancelada');
  const priority = (item: MyDayItem) => {
    if (item.status === 'emAndamento') return 0;
    if (item.status === 'aguardandoResponsavel') return 1;
    if (item.feedback && item.feedback.trim() !== '') return 2;
    return 3;
  };
  const ordered = [...active].sort(
    (a, b) => priority(a) - priority(b) || (a.scheduledTime ?? '99:99').localeCompare(b.scheduledTime ?? '99:99'),
  );

  return {
    localDate,
    items: ordered,
    overdue,
    highlightedId: ordered[0]?.id ?? overdue[0]?.id ?? null,
  };
}

export function itemsByPeriod(items: readonly MyDayItem[]): Record<DayPeriod, readonly MyDayItem[]> {
  const grouped: Record<DayPeriod, MyDayItem[]> = { manha: [], tarde: [], noite: [] };
  for (const item of items) {
    grouped[dayPeriodOf(item.scheduledTime)].push(item);
  }
  return grouped;
}

export function buildChildProgress(
  rows: readonly ChildLedgerRow[],
  weekStart: string,
  weekEnd: string,
  weekOccurrences: readonly { local_date: string; status: string }[],
): ChildProgress {
  // RLS ja limita ao proprio saldo; mantemos apenas linhas da crianca (sem ajustes de familia).
  const own = rows.filter((r) => r.child_id !== null);
  const earned = own.reduce((sum, r) => sum + (r.amount > 0 ? r.amount : 0), 0);
  const spent = own.reduce((sum, r) => sum + (r.kind === 'store_spend' ? Math.abs(r.amount) : 0), 0);
  const balance = own.reduce((sum, r) => sum + r.amount, 0);
  const inWeek = weekOccurrences.filter(
    (o) => o.local_date >= weekStart && o.local_date <= weekEnd,
  );
  return {
    weekStart,
    weekEnd,
    points: earned,
    spent,
    balance,
    weekApproved: inWeek.filter((o) => o.status === 'aprovada').length,
    weekTotal: inWeek.length,
  };
}
