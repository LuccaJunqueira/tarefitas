import { createApi } from '@reduxjs/toolkit/query/react';
import { createClient } from '@/shared/supabase/browser';
import { supabaseBaseQuery } from '@/shared/store/base-query';
import { mapArchiveResult, mapChildRow, mapWeeklyPanel, sortChildren } from './adapters';
import type { ArchiveChildResult, ChildSummary, DemoSeedResult, WeeklyPanel } from './types';

export const CHILDREN_INVALIDATION_TAGS = [
  'Children',
  'WeeklyPanel',
  'DemoSeed',
  'Queue',
  'History',
  'TaskCatalog',
] as const;

export const childrenApi = createApi({
  reducerPath: 'childrenApi',
  baseQuery: supabaseBaseQuery,
  tagTypes: [...CHILDREN_INVALIDATION_TAGS],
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

    /** Exemplos ativos na familia, detectados por RLS sem id de familia no cliente. */
    hasActiveDemoSeed: builder.query<boolean, void>({
      query: () => ({
        query: async () => {
          const supabase = createClient();
          const { data, error } = await supabase
            .from('children')
            .select('id')
            .eq('is_demo', true)
            .is('archived_at', null)
            .limit(1);
          return { data: (data?.length ?? 0) > 0, error };
        },
      }),
      providesTags: ['DemoSeed'],
    }),

    loadDemoSeed: builder.mutation<DemoSeedResult | null, void>({
      query: () => ({
        query: async () => {
          const supabase = createClient();
          const { data, error } = await supabase.rpc('load_demo_seed');
          return { data: data as DemoSeedResult | null, error };
        },
      }),
      invalidatesTags: [...CHILDREN_INVALIDATION_TAGS],
    }),

    clearDemoSeed: builder.mutation<DemoSeedResult | null, void>({
      query: () => ({
        query: async () => {
          const supabase = createClient();
          const { data, error } = await supabase.rpc('clear_demo_seed');
          return { data: data as DemoSeedResult | null, error };
        },
      }),
      invalidatesTags: [...CHILDREN_INVALIDATION_TAGS],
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
        ...CHILDREN_INVALIDATION_TAGS.filter((tag) => tag !== 'Children' && tag !== 'WeeklyPanel'),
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
        ...CHILDREN_INVALIDATION_TAGS.filter((tag) => tag !== 'Children' && tag !== 'WeeklyPanel'),
      ],
    }),
  }),
});

export const {
  useListChildrenQuery,
  useGetWeeklyPanelQuery,
  useHasActiveDemoSeedQuery,
  useLoadDemoSeedMutation,
  useClearDemoSeedMutation,
  useArchiveChildMutation,
  useRestoreChildMutation,
} = childrenApi;

