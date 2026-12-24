import type { Database } from '@/shared/database.types';
import { createClient } from '@/shared/supabase/browser';
import { addDaysIso, todayIsoInTimeZone } from '@/features/children/panel-route';
import { tasksApi } from '../api';
import {
  decodeCompletedCursor,
  encodeCompletedCursor,
  isUntouchedRow,
  mapCompletedRow,
  mapOccurrenceTimelinePayload,
  mapTaskCatalogRows,
  mapTaskCommandPayload,
  mapTaskEditPayload,
  mapVersionHistoryRows,
  type EditPlanOccurrenceRow,
  type CreateTaskArgs,
} from './adapters';
import type {
  CompletedPage,
  OccurrenceTimeline,
  TaskCatalogItem,
  TaskCommandResult,
  TaskEditPlan,
  TaskVersionSummary,
} from './types';

type SupabaseClient = ReturnType<typeof createClient>;
type QueryError = { message: string; code?: string };

export const TASK_TEMPLATE_COLUMNS = 'id, child_id, archived_at';
export const TASK_VERSION_COLUMNS =
  'id, template_id, version_number, title, icon, category, step_order_mode, recurrence_kind, recurrence_due_date, recurrence_weekdays, recurrence_interval_days, starts_on, scheduled_time, requires_confirmation, points_base, timer_limit_ms, modified_by, created_at';
export const TASK_STEP_COLUMNS =
  'id, version_id, position, kind, title, question, prompt, checklist_items, shield_enabled';
export const TASK_VERSION_HISTORY_COLUMNS = 'id, version_number, title, modified_by, created_at';
export const COMPLETED_COLUMNS =
  'id, child_id, title, local_date, status, points_base, points_granted, submitted_at, finished_at, feedback';
export const EDIT_PLAN_OCCURRENCE_COLUMNS =
  'id, local_date, status, version_id, template_id, source_type';
export const EDIT_PLAN_STEP_COLUMNS = 'id, occurrence_id, position, original_position';
export const EDIT_PLAN_VERSION_COLUMNS = 'id, version_number';
export const FAMILY_PROFILE_COLUMNS = 'id, display_name';

export const COMPLETED_PAGE_SIZE = 8;

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function rpcResult<T>(
  payload: T | null,
  error: QueryError | null,
): { data: T; error: null } | { data: null; error: QueryError } {
  if (error) return { data: null, error };
  if (payload === null) return { data: null, error: { message: 'Resposta inesperada do servidor.' } };
  return { data: payload, error: null };
}

/** Catalogo ativo da familia; nenhuma coluna de gabarito e lida aqui. */
export async function loadTaskCatalog(
  client: SupabaseClient,
  childId?: string,
): Promise<{ data: TaskCatalogItem[]; error: QueryError | null }> {
  let templates = client
    .from('task_templates')
    .select(TASK_TEMPLATE_COLUMNS)
    .is('archived_at', null)
    .eq('is_demo', false);

  if (childId) templates = templates.eq('child_id', childId);

  const templatesResult = await templates.order('created_at', { ascending: false }).order('id', { ascending: true });
  if (templatesResult.error) {
    return { data: [], error: { message: templatesResult.error.message, code: templatesResult.error.code } };
  }

  const templateRows = templatesResult.data ?? [];
  const templateIds = templateRows.map((row) => text(row.id));
  if (templateIds.length === 0) return { data: [], error: null };

  const versionsResult = await client
    .from('task_versions')
    .select(TASK_VERSION_COLUMNS)
    .in('template_id', templateIds);
  if (versionsResult.error) {
    return { data: [], error: { message: versionsResult.error.message, code: versionsResult.error.code } };
  }

  const versionRows = versionsResult.data ?? [];
  const latestByTemplate = new Map<string, number>();
  for (const raw of versionRows) {
    const row = asRecord(raw);
    if (!row) continue;
    const templateId = text(row.template_id);
    const versionNumber = typeof row.version_number === 'number' ? row.version_number : 0;
    if (!templateId) continue;
    if ((latestByTemplate.get(templateId) ?? -1) < versionNumber) {
      latestByTemplate.set(templateId, versionNumber);
    }
  }
  const latestVersionIds = versionRows
    .map((raw) => asRecord(raw))
    .filter((row): row is Record<string, unknown> =>
      row !== null &&
      latestByTemplate.get(text(row.template_id)) ===
        (typeof row.version_number === 'number' ? row.version_number : -1),
    )
    .map((row) => text(row.id))
    .filter((id) => id !== '');

  let stepRows: unknown[] = [];
  if (latestVersionIds.length > 0) {
    const stepsResult = await client
      .from('task_steps')
      .select(TASK_STEP_COLUMNS)
      .in('version_id', latestVersionIds);
    if (stepsResult.error) {
      return { data: [], error: { message: stepsResult.error.message, code: stepsResult.error.code } };
    }
    stepRows = stepsResult.data ?? [];
  }

  return {
    data: mapTaskCatalogRows(templateRows, versionRows, stepRows),
    error: null,
  };
}

export async function loadTaskVersions(
  client: SupabaseClient,
  templateId: string,
): Promise<{ data: TaskVersionSummary[]; error: QueryError | null }> {
  const result = await client
    .from('task_versions')
    .select(TASK_VERSION_HISTORY_COLUMNS)
    .eq('template_id', templateId)
    .order('version_number', { ascending: false });
  if (result.error) {
    return { data: [], error: { message: result.error.message, code: result.error.code } };
  }
  return { data: mapVersionHistoryRows(result.data ?? []), error: null };
}

/** Le as ocorrencias da janela de 14 dias para derivar o plano de reconciliacao. */
export async function loadEditPlanInputs(
  client: SupabaseClient,
  input: { templateId: string; childId: string },
): Promise<{
  data: { todayIso: string; windowEndIso: string; occurrences: EditPlanOccurrenceRow[] } | null;
  error: QueryError | null;
}> {
  const familyResult = await client.from('families').select('time_zone').single();
  if (familyResult.error) {
    return { data: null, error: { message: familyResult.error.message, code: familyResult.error.code } };
  }
  const timeZone = text(asRecord(familyResult.data)?.time_zone) || 'UTC';
  const todayIso = todayIsoInTimeZone(timeZone);
  const windowEndIso = addDaysIso(todayIso, 13);

  const occResult = await client
    .from('occurrences')
    .select(EDIT_PLAN_OCCURRENCE_COLUMNS)
    .eq('template_id', input.templateId)
    .eq('child_id', input.childId)
    .gte('local_date', todayIso)
    .lte('local_date', windowEndIso);
  if (occResult.error) {
    return { data: null, error: { message: occResult.error.message, code: occResult.error.code } };
  }

  const occRows = (occResult.data ?? []).map(asRecord).filter((r): r is Record<string, unknown> => r !== null);
  const occIds = occRows.map((row) => text(row.id)).filter((id) => id !== '');
  const versionIds = [...new Set(occRows.map((row) => text(row.version_id)).filter((id) => id !== ''))];

  let stepRows: unknown[] = [];
  if (occIds.length > 0) {
    const stepsResult = await client
      .from('occurrence_steps')
      .select(EDIT_PLAN_STEP_COLUMNS)
      .in('occurrence_id', occIds);
    if (stepsResult.error) {
      return { data: null, error: { message: stepsResult.error.message, code: stepsResult.error.code } };
    }
    stepRows = stepsResult.data ?? [];
  }

  const versionNumbers = new Map<string, number>();
  if (versionIds.length > 0) {
    const versionsResult = await client
      .from('task_versions')
      .select(EDIT_PLAN_VERSION_COLUMNS)
      .in('id', versionIds);
    if (versionsResult.error) {
      return { data: null, error: { message: versionsResult.error.message, code: versionsResult.error.code } };
    }
    for (const raw of versionsResult.data ?? []) {
      const row = asRecord(raw);
      if (!row) continue;
      const id = text(row.id);
      if (id && typeof row.version_number === 'number') versionNumbers.set(id, row.version_number);
    }
  }

  const stepsByOccurrence = new Map<string, unknown[]>();
  for (const raw of stepRows) {
    const row = asRecord(raw);
    const occId = text(row?.occurrence_id);
    if (!row || !occId) continue;
    const list = stepsByOccurrence.get(occId) ?? [];
    list.push(row);
    stepsByOccurrence.set(occId, list);
  }

  const occurrences: EditPlanOccurrenceRow[] = occRows.map((row) => {
    const id = text(row.id);
    const versionId = text(row.version_id);
    return {
      id,
      localDate: text(row.local_date),
      status: text(row.status),
      versionNumber: versionNumbers.get(versionId) ?? null,
      untouched: isUntouchedRow(text(row.status), stepsByOccurrence.get(id) ?? []),
    };
  });

  return { data: { todayIso, windowEndIso, occurrences }, error: null };
}

export type CompletedFilters = {
  readonly cursor: string | null;
  readonly status: 'todas' | 'aprovada' | 'cancelada';
  readonly childId?: string;
};

/** Historico minimo de aprovadas/canceladas, paginado por cursor derivado do banco. */
export async function loadCompletedPage(
  client: SupabaseClient,
  filters: CompletedFilters,
  pageSize = COMPLETED_PAGE_SIZE,
): Promise<{ data: CompletedPage | null; error: QueryError | null }> {
  const cursor = decodeCompletedCursor(filters.cursor);
  if (filters.cursor && !cursor) {
    return { data: null, error: { message: 'Cursor de pagina invalido.' } };
  }

  let query = client
    .from('occurrences')
    .select(`${COMPLETED_COLUMNS}, children!inner(is_demo, archived_at)`)
    .eq('children.is_demo', false)
    .is('children.archived_at', null)
    .in(
      'status',
      filters.status === 'todas' ? ['aprovada', 'cancelada'] : [filters.status],
    );

  if (filters.childId) query = query.eq('child_id', filters.childId);
  if (cursor) {
    query = query.or(
      `local_date.lt."${cursor.localDate}",and(local_date.eq."${cursor.localDate}",id.lt."${cursor.id}")`,
    );
  }

  const result = await query
    .order('local_date', { ascending: false })
    .order('id', { ascending: false })
    .limit(pageSize + 1);
  if (result.error) {
    return { data: null, error: { message: result.error.message, code: result.error.code } };
  }

  const rows = (result.data ?? [])
    .map(mapCompletedRow)
    .filter((row): row is NonNullable<typeof row> => row !== null);
  const hasMore = rows.length > pageSize;
  const pageRows = hasMore ? rows.slice(0, pageSize) : rows;
  const last = pageRows[pageRows.length - 1];
  return {
    data: {
      items: pageRows,
      nextCursor: hasMore && last ? encodeCompletedCursor({ localDate: last.localDate, id: last.id }) : null,
    },
    error: null,
  };
}

/** Timeline do detalhe da ocorrencia: eventos e auditoria de ajuste de pontos. */
export async function loadOccurrenceTimeline(
  client: SupabaseClient,
  occurrenceId: string,
): Promise<{ data: OccurrenceTimeline | null; error: QueryError | null }> {
  const { data, error } = await client.rpc('get_occurrence_timeline', {
    p_occurrence_id: occurrenceId,
  });
  if (error) return { data: null, error: { message: error.message, code: error.code } };
  return { data: mapOccurrenceTimelinePayload(data), error: null };
}

export type ApplyTaskEditPayload = {
  readonly args: {
    readonly p_template_id: string;
    readonly p_version_id: string;
    readonly p_edits: Record<string, unknown>;
  };
  readonly plan: TaskEditPlan;
};

export const editorApi = tasksApi.injectEndpoints({
  endpoints: (builder) => ({
    getTaskCatalog: builder.query<TaskCatalogItem[], { childId?: string }>({
      query: ({ childId }) => ({ query: () => loadTaskCatalog(createClient(), childId) }),
      providesTags: ['TaskCatalog'],
    }),

    getFamilyProfiles: builder.query<readonly { readonly id: string; readonly displayName: string }[], undefined>({
      query: () => ({
        query: async () => {
          const { data, error } = await createClient().from('profiles').select(FAMILY_PROFILE_COLUMNS);
          if (error) return { data: null, error: { message: error.message, code: error.code } };
          const profiles = (data ?? [])
            .map(asRecord)
            .filter((r): r is Record<string, unknown> => r !== null)
            .map((r) => ({ id: text(r.id), displayName: text(r.display_name) || 'Responsavel' }))
            .filter((r) => r.id !== '');
          return { data: profiles, error: null };
        },
      }),
      providesTags: ['TaskCatalog'],
    }),

    getTaskVersions: builder.query<TaskVersionSummary[], { templateId: string }>({
      query: ({ templateId }) => ({ query: () => loadTaskVersions(createClient(), templateId) }),
      providesTags: ['TaskCatalog'],
    }),

    getEditPlanInputs: builder.query<
      { todayIso: string; windowEndIso: string; occurrences: readonly EditPlanOccurrenceRow[] },
      { templateId: string; childId: string }
    >({
      query: ({ templateId, childId }) => ({
        query: async () => {
          const result = await loadEditPlanInputs(createClient(), { templateId, childId });
          return rpcResult(result.data, result.error);
        },
      }),
      providesTags: ['Queue'],
    }),

    getTaskEdit: builder.query<TaskCatalogItem, { templateId: string }>({
      query: ({ templateId }) => ({
        query: async () => {
          const supabase = createClient();
          const { data, error } = await supabase.rpc('get_task_edit', { p_template_id: templateId });
          return rpcResult(mapTaskEditPayload(data), error);
        },
      }),
      providesTags: ['TaskCatalog'],
    }),

    getCompletedHistory: builder.query<CompletedPage, CompletedFilters>({
      query: (filters) => ({
        query: async () => {
          const result = await loadCompletedPage(createClient(), filters);
          return rpcResult(result.data, result.error);
        },
      }),
      providesTags: ['History'],
    }),

    getOccurrenceTimeline: builder.query<OccurrenceTimeline, { occurrenceId: string }>({
      query: ({ occurrenceId }) => ({
        query: async () => {
          const result = await loadOccurrenceTimeline(createClient(), occurrenceId);
          return rpcResult(result.data, result.error);
        },
      }),
      providesTags: ['History'],
    }),

    createTask: builder.mutation<TaskCommandResult | null, CreateTaskArgs>({
      query: (args) => ({
        query: async () => {
          const { data, error } = await createClient().rpc(
            'create_task',
            args as unknown as Database['public']['Functions']['create_task']['Args'],
          );
          return { data: mapTaskCommandPayload(data), error };
        },
      }),
      invalidatesTags: ['TaskCatalog', 'Queue', 'WeeklyPanel', 'History'],
    }),

    applyTaskEdit: builder.mutation<TaskCommandResult | null, ApplyTaskEditPayload>({
      query: ({ args, plan }) => ({
        query: async () => {
          const { data, error } = await createClient().rpc('apply_task_edit', {
            p_template_id: args.p_template_id,
            p_version_id: args.p_version_id,
            p_edits: args.p_edits as Database['public']['Functions']['apply_task_edit']['Args']['p_edits'],
            p_create: [...plan.create],
            p_update: [...plan.update],
            p_remove: [...plan.remove],
          });
          return { data: mapTaskCommandPayload(data), error };
        },
      }),
      invalidatesTags: ['TaskCatalog', 'Queue', 'WeeklyPanel', 'History'],
    }),

    archiveTask: builder.mutation<TaskCommandResult | null, { templateId: string }>({
      query: ({ templateId }) => ({
        query: async () => {
          const { data, error } = await createClient().rpc('archive_task', { p_template_id: templateId });
          return { data: mapTaskCommandPayload(data), error };
        },
      }),
      invalidatesTags: ['TaskCatalog', 'Queue', 'WeeklyPanel', 'History'],
    }),
  }),
});

export const {
  useGetTaskCatalogQuery,
  useGetFamilyProfilesQuery,
  useGetTaskVersionsQuery,
  useGetTaskEditQuery,
  useGetEditPlanInputsQuery,
  useGetCompletedHistoryQuery,
  useGetOccurrenceTimelineQuery,
  useCreateTaskMutation,
  useApplyTaskEditMutation,
  useArchiveTaskMutation,
} = editorApi;
