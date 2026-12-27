import { createClient as createBrowserClient } from '@/shared/supabase/browser';
import {
  CHILD_DAY_COLUMNS,
  CHILD_OCCURRENCE_COLUMNS,
  CHILD_OPTION_COLUMNS,
  CHILD_STEP_CONTENT_COLUMNS,
  attachStepContent,
  buildChildProgress,
  buildMyDay,
  decodeOccurrencePayload,
  decodeStepContent,
  type ChildDayRow,
  type ChildLedgerRow,
  type ChildOccurrenceRow,
  type ChildOptionRow,
  type ChildStepContentRow,
} from './adapters';
import type { ChildOccurrence, ChildProgress, MyDayView } from './types';

/** Contrato de cliente compartilhado entre o browser e o SSR do Supabase. */
export type ChildDataClient = ReturnType<typeof createBrowserClient>;

export type QueryError = { message: string; code?: string };

/** Meu dia: leitura por RLS, restrita a propria crianca. */
export async function loadMyDay(
  client: ChildDataClient,
  localDate: string,
): Promise<{ data: MyDayView | null; error: QueryError | null }> {
  const result = await client
    .from('occurrences')
    .select(CHILD_DAY_COLUMNS)
    .order('local_date', { ascending: true })
    .order('scheduled_time', { ascending: true, nullsFirst: false })
    .limit(200);

  if (result.error) {
    return { data: null, error: { message: result.error.message, code: result.error.code } };
  }
  return { data: buildMyDay((result.data ?? []) as ChildDayRow[], localDate), error: null };
}

/** Tarefa guiada: monta a mesma projecao allowlisted do banco e adiciona o conteudo das etapas. */
export async function loadOccurrence(
  client: ChildDataClient,
  occurrenceId: string,
): Promise<{ data: ChildOccurrence | null; error: QueryError | null }> {
  const occResult = await client
    .from('occurrences')
    .select(CHILD_OCCURRENCE_COLUMNS)
    .eq('id', occurrenceId)
    .maybeSingle();

  if (occResult.error) {
    return { data: null, error: { message: occResult.error.message, code: occResult.error.code } };
  }
  const row = occResult.data as ChildOccurrenceRow | null;
  if (!row) return { data: null, error: null };

  const [stepsResult, optionsResult] = await Promise.all([
    client
      .from('occurrence_steps')
      .select(
        'step_id, position, kind, auto_corrected, attempts, shield_uses_remaining, completed, last_answer, last_result',
      )
      .eq('occurrence_id', occurrenceId)
      .order('position', { ascending: true }),
    client.from('occurrence_options').select(CHILD_OPTION_COLUMNS).eq('occurrence_id', occurrenceId),
  ]);

  if (stepsResult.error || optionsResult.error) {
    return {
      data: null,
      error: {
        message: (stepsResult.error ?? optionsResult.error)?.message ?? 'Falha ao carregar a tarefa.',
        code: (stepsResult.error ?? optionsResult.error)?.code,
      },
    };
  }

  const stepRows = stepsResult.data ?? [];
  const optionRows = (optionsResult.data ?? []) as ChildOptionRow[];
  let contentRows: ChildStepContentRow[] = [];
  if (row.version_id) {
    const contentResult = await client
      .from('task_steps')
      .select(CHILD_STEP_CONTENT_COLUMNS)
      .eq('version_id', row.version_id)
      .order('position', { ascending: true });
    if (contentResult.error) {
      return {
        data: null,
        error: { message: contentResult.error.message, code: contentResult.error.code },
      };
    }
    contentRows = (contentResult.data ?? []) as ChildStepContentRow[];
  }

  const optionIds = [...new Set(optionRows.map((o) => o.template_id))];
  const templates = new Map<string, string>();
  if (optionIds.length > 0) {
    const versionResult = await client
      .from('task_versions')
      .select('template_id, title, version_number')
      .in('template_id', optionIds)
      .order('version_number', { ascending: false });
    if (versionResult.error) {
      return {
        data: null,
        error: { message: versionResult.error.message, code: versionResult.error.code },
      };
    }
    for (const item of (versionResult.data ?? []) as {
      template_id: string;
      title: string;
    }[]) {
      if (!templates.has(item.template_id)) templates.set(item.template_id, item.title);
    }
  }

  const payload = {
    occurrenceId: row.id,
    childId: row.child_id,
    localDate: row.local_date,
    title: row.title,
    scheduledTime: row.scheduled_time,
    pointsBase: row.points_base,
    pointsGranted: row.points_granted,
    status: row.status,
    waitReason: row.wait_reason,
    round: row.round,
    stepOrderMode: row.step_order_mode,
    requiresConfirmation: row.requires_confirmation,
    feedback: row.feedback,
    updatedAt: row.updated_at,
    timer: row.timer_limit_ms
      ? {
          state: row.timer_state ?? 'notStarted',
          limitMs: row.timer_limit_ms,
          accumulatedMs: row.timer_accumulated_ms ?? 0,
          startedAt: row.timer_started_at,
        }
      : null,
    steps: stepRows,
    options: optionRows.map((o) => ({ templateId: o.template_id, position: o.position })),
  };

  const decoded = decodeOccurrencePayload(payload);
  if (!decoded) return { data: null, error: { message: 'Resposta invalida do banco.' } };
  return {
    data: attachStepContent(decoded, decodeStepContent(contentRows), templates),
    error: null,
  };
}

/** Meu progresso: pontos e saldo da propria crianca + tarefas da semana. */
export async function loadProgress(
  client: ChildDataClient,
  weekStart: string,
  weekEnd: string,
): Promise<{ data: ChildProgress | null; error: QueryError | null }> {
  const [ledgerResult, occResult] = await Promise.all([
    client.from('point_ledger').select('child_id, profile_id, amount, kind'),
    client.from('occurrences').select('local_date, status').order('local_date', { ascending: true }),
  ]);
  if (ledgerResult.error || occResult.error) {
    return {
      data: null,
      error: {
        message: (ledgerResult.error ?? occResult.error)?.message ?? 'Falha ao carregar o progresso.',
        code: (ledgerResult.error ?? occResult.error)?.code,
      },
    };
  }
  return {
    data: buildChildProgress(
      (ledgerResult.data ?? []) as ChildLedgerRow[],
      weekStart,
      weekEnd,
      (occResult.data ?? []) as { local_date: string; status: string }[],
    ),
    error: null,
  };
}
