import { createApi } from '@reduxjs/toolkit/query/react';
import { createClient } from '@/shared/supabase/browser';
import { supabaseBaseQuery } from '@/shared/store/base-query';
import {
  QUEUE_EVENT_COLUMNS,
  QUEUE_OCCURRENCE_COLUMNS,
  QUEUE_STEP_COLUMNS,
  buildQueuePage,
  decodeQueueCursor,
  mapOccurrenceCommandPayload,
} from './adapters';
import type { OccurrenceCommandResult, QueuePage } from './types';

export const QUEUE_PAGE_SIZE = 5;

type SupabaseClient = ReturnType<typeof createClient>;
type QueryError = { message: string; code?: string };

/** Le a fila por RLS, com colunas explicitas e cursor derivado do banco. */
export async function loadQueuePage(
  client: SupabaseClient,
  cursorString: string | null | undefined,
  pageSize = QUEUE_PAGE_SIZE,
): Promise<{ data: QueuePage | null; error: QueryError | null }> {
  const cursor = decodeQueueCursor(cursorString);
  if (cursorString && !cursor) {
    return { data: null, error: { message: 'Cursor de paginação inválido.' } };
  }

  let occurrences = client
    .from('occurrences')
    .select(`${QUEUE_OCCURRENCE_COLUMNS}, children!inner(archived_at)`)
    .eq('status', 'aguardandoResponsavel')
    .is('children.archived_at', null);

  if (cursor) {
    if (cursor.submittedAt !== null) {
      occurrences = occurrences.or(
        `submitted_at.gt."${cursor.submittedAt}",and(submitted_at.eq."${cursor.submittedAt}",id.gt."${cursor.id}")`,
      );
    } else {
      occurrences = occurrences.is('submitted_at', null).gt('id', cursor.id);
    }
  }

  const occResult = await occurrences
    .order('submitted_at', { ascending: true, nullsFirst: false })
    .order('id', { ascending: true })
    .limit(pageSize + 1);

  if (occResult.error) {
    return { data: null, error: { message: occResult.error.message, code: occResult.error.code } };
  }

  const occRows = occResult.data ?? [];
  const ids = [...new Set(occRows.map((row) => row.id))];

  let stepRows: unknown[] = [];
  let eventRows: unknown[] = [];

  if (ids.length > 0) {
    const [stepsResult, eventsResult] = await Promise.all([
      client.from('occurrence_steps').select(QUEUE_STEP_COLUMNS).in('occurrence_id', ids),
      client
        .from('occurrence_events')
        .select(QUEUE_EVENT_COLUMNS)
        .in('occurrence_id', ids)
        .order('created_at', { ascending: true })
        .order('id', { ascending: true }),
    ]);

    if (stepsResult.error) {
      return { data: null, error: { message: stepsResult.error.message, code: stepsResult.error.code } };
    }
    if (eventsResult.error) {
      return { data: null, error: { message: eventsResult.error.message, code: eventsResult.error.code } };
    }
    stepRows = stepsResult.data ?? [];
    eventRows = eventsResult.data ?? [];
  }

  return {
    data: buildQueuePage(occRows, stepRows, eventRows, pageSize),
    error: null,
  };
}

export type ApproveArgs = { occurrenceId: string; pointsGranted?: number };
export type RelaunchArgs = { occurrenceId: string; stepIds?: string[]; feedback?: string };
export type RespondToHelpArgs = { occurrenceId: string; feedback: string };
export type GrantMoreTimeArgs = { occurrenceId: string; extraMs: number };

export const QUEUE_INVALIDATION_TAGS = ['Queue', 'WeeklyPanel', 'History'] as const;

export const tasksApi = createApi({
  reducerPath: 'tasksApi',
  baseQuery: supabaseBaseQuery,
  tagTypes: [...QUEUE_INVALIDATION_TAGS, 'TaskCatalog'],
  endpoints: (builder) => ({
    getQueue: builder.query<QueuePage, { cursor: string | null }>({
      query: ({ cursor }) => ({
        query: () => loadQueuePage(createClient(), cursor),
      }),
      providesTags: () => [{ type: 'Queue', id: 'LIST' }],
    }),

    approve: builder.mutation<OccurrenceCommandResult | null, ApproveArgs>({
      query: ({ occurrenceId, pointsGranted }) => ({
        query: async () => {
          const supabase = createClient();
          const { data, error } = await supabase.rpc('approve', {
            p_occurrence_id: occurrenceId,
            ...(pointsGranted === undefined ? {} : { p_points_granted: pointsGranted }),
          });
          return { data: data ? mapOccurrenceCommandPayload(data) : null, error };
        },
      }),
      invalidatesTags: [...QUEUE_INVALIDATION_TAGS],
    }),

    relaunch: builder.mutation<OccurrenceCommandResult | null, RelaunchArgs>({
      query: ({ occurrenceId, stepIds, feedback }) => ({
        query: async () => {
          const supabase = createClient();
          const { data, error } = await supabase.rpc('relaunch', {
            p_occurrence_id: occurrenceId,
            ...(stepIds ? { p_step_ids: stepIds } : {}),
            ...(feedback ? { p_feedback: feedback } : {}),
          });
          return { data: data ? mapOccurrenceCommandPayload(data) : null, error };
        },
      }),
      invalidatesTags: [...QUEUE_INVALIDATION_TAGS],
    }),

    cancel: builder.mutation<OccurrenceCommandResult | null, { occurrenceId: string }>({
      query: ({ occurrenceId }) => ({
        query: async () => {
          const supabase = createClient();
          const { data, error } = await supabase.rpc('cancel', { p_occurrence_id: occurrenceId });
          return { data: data ? mapOccurrenceCommandPayload(data) : null, error };
        },
      }),
      invalidatesTags: [...QUEUE_INVALIDATION_TAGS],
    }),

    respondToHelp: builder.mutation<OccurrenceCommandResult | null, RespondToHelpArgs>({
      query: ({ occurrenceId, feedback }) => ({
        query: async () => {
          const supabase = createClient();
          const { data, error } = await supabase.rpc('respond_to_help', {
            p_occurrence_id: occurrenceId,
            p_feedback: feedback,
          });
          return { data: data ? mapOccurrenceCommandPayload(data) : null, error };
        },
      }),
      invalidatesTags: [...QUEUE_INVALIDATION_TAGS],
    }),

    grantMoreTime: builder.mutation<OccurrenceCommandResult | null, GrantMoreTimeArgs>({
      query: ({ occurrenceId, extraMs }) => ({
        query: async () => {
          const supabase = createClient();
          const { data, error } = await supabase.rpc('grant_more_time', {
            p_occurrence_id: occurrenceId,
            p_extra_ms: extraMs,
          });
          return { data: data ? mapOccurrenceCommandPayload(data) : null, error };
        },
      }),
      invalidatesTags: [...QUEUE_INVALIDATION_TAGS],
    }),

    denyMoreTime: builder.mutation<OccurrenceCommandResult | null, { occurrenceId: string }>({
      query: ({ occurrenceId }) => ({
        query: async () => {
          const supabase = createClient();
          const { data, error } = await supabase.rpc('deny_more_time', { p_occurrence_id: occurrenceId });
          return { data: data ? mapOccurrenceCommandPayload(data) : null, error };
        },
      }),
      invalidatesTags: [...QUEUE_INVALIDATION_TAGS],
    }),
  }),
});

export const {
  useGetQueueQuery,
  useApproveMutation,
  useRelaunchMutation,
  useCancelMutation,
  useRespondToHelpMutation,
  useGrantMoreTimeMutation,
  useDenyMoreTimeMutation,
} = tasksApi;




