import { createApi } from '@reduxjs/toolkit/query/react';
import { createClient } from '@/shared/supabase/browser';
import { supabaseBaseQuery } from '@/shared/store/base-query';
import { mapArchiveResult, mapChildRow, mapWeeklyPanel, sortChildren } from './adapters';
import type { ArchiveChildResult, ChildSummary, WeeklyPanel } from './types';

export const childrenApi = createApi({
  reducerPath: 'childrenApi',
  baseQuery: supabaseBaseQuery,
  tagTypes: ['Children', 'WeeklyPanel'],
  endpoints: (builder) => ({
    listChildren: builder.query<ChildSummary[], void>({
      query: () => ({
        query: async () => {
          const supabase = createClient();
          const { data, error } = await supabase
            .from('children')
            .select('id, display_name, avatar_key, archived_at, created_at, is_demo').eq('is_demo', false)
            .order('created_at', { ascending: true });
          return { data: data ? sortChildren(data.map(mapChildRow)) : null, error };
        },
      }),
      providesTags: (result) =>
        result
          ? [
              { type: 'Children' as const, id: 'LIST' },
              ...result.map((c) => ({ type: 'Children' as const, id: c.id })),
            ]
          : [{ type: 'Children' as const, id: 'LIST' }],
    }),

    getWeeklyPanel: builder.query<WeeklyPanel, { childId: string; weekStart: string }>({
      query: ({ childId, weekStart }) => ({
        query: async () => {
          const supabase = createClient();
          const { data, error } = await supabase.rpc('get_weekly_panel', {
            p_child_id: childId,
            p_week_start: weekStart,
          });
          return { data: data ? mapWeeklyPanel(data) : null, error };
        },
      }),
      providesTags: (_result, _err, arg) => [
        { type: 'WeeklyPanel', id: `${arg.childId}:${arg.weekStart}` },
      ],
    }),

    archiveChild: builder.mutation<ArchiveChildResult | null, { childId: string }>({
      query: ({ childId }) => ({
        query: async () => {
          const supabase = createClient();
          const { data, error } = await supabase.rpc('archive_child', { p_child_id: childId });
          return { data: data ? mapArchiveResult(data) : null, error };
        },
      }),
      invalidatesTags: (_result, _err, arg) => [
        { type: 'Children', id: 'LIST' },
        { type: 'Children', id: arg.childId },
        { type: 'WeeklyPanel', id: arg.childId },
      ],
    }),

    restoreChild: builder.mutation<ArchiveChildResult | null, { childId: string }>({
      query: ({ childId }) => ({
        query: async () => {
          const supabase = createClient();
          const { data, error } = await supabase.rpc('restore_child', { p_child_id: childId });
          return { data: data ? mapArchiveResult(data) : null, error };
        },
      }),
      invalidatesTags: (_result, _err, arg) => [
        { type: 'Children', id: 'LIST' },
        { type: 'Children', id: arg.childId },
        { type: 'WeeklyPanel', id: arg.childId },
      ],
    }),
  }),
});

export const {
  useListChildrenQuery,
  useGetWeeklyPanelQuery,
  useArchiveChildMutation,
  useRestoreChildMutation,
} = childrenApi;

