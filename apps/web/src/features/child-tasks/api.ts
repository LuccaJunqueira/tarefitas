import { createApi } from '@reduxjs/toolkit/query/react';
import { createClient } from '@/shared/supabase/browser';
import { supabaseBaseQuery } from '@/shared/store/base-query';
import { decodeChoiceOptions, decodeOccurrencePayload } from './adapters';
import { loadMyDay, loadOccurrence, loadProgress } from './loaders';
import type { ChildChoiceOption, ChildOccurrence, ChildProgress, MyDayView } from './types';

const TAGS = ['MyDay', 'Occurrence', 'Progress'] as const;

function decodeRpcResult(data: unknown): ChildOccurrence | null {
  return decodeOccurrencePayload(data);
}

export const childApi = createApi({
  reducerPath: 'childApi',
  baseQuery: supabaseBaseQuery,
  tagTypes: [...TAGS],
  endpoints: (builder) => ({
    getMyDay: builder.query<MyDayView, { localDate: string }>({
      query: ({ localDate }) => ({ query: () => loadMyDay(createClient(), localDate) }),
      providesTags: [{ type: 'MyDay', id: 'LIST' }],
    }),
    getOccurrence: builder.query<ChildOccurrence | null, { occurrenceId: string }>({
      query: ({ occurrenceId }) => ({ query: () => loadOccurrence(createClient(), occurrenceId) }),
      providesTags: (_result, _error, { occurrenceId }) => [{ type: 'Occurrence', id: occurrenceId }],
    }),
    getChoiceOptions: builder.query<readonly ChildChoiceOption[], { occurrenceId: string }>({
      query: ({ occurrenceId }) => ({
        query: async () => {
          const supabase = createClient();
          const { data, error } = await supabase.rpc('get_choice_group_options', {
            p_occurrence_id: occurrenceId,
          });
          return { data: decodeChoiceOptions(data), error };
        },
      }),
      providesTags: (_result, _error, { occurrenceId }) => [{ type: 'Occurrence', id: occurrenceId }],
    }),
    getProgress: builder.query<ChildProgress, { weekStart: string; weekEnd: string }>({
      query: ({ weekStart, weekEnd }) => ({
        query: () => loadProgress(createClient(), weekStart, weekEnd),
      }),
      providesTags: [{ type: 'Progress', id: 'LIST' }],
    }),

    start: builder.mutation<ChildOccurrence | null, { occurrenceId: string }>({
      query: ({ occurrenceId }) => ({
        query: async () => {
          const supabase = createClient();
          const { data, error } = await supabase.rpc('start_occurrence', {
            p_occurrence_id: occurrenceId,
          });
          return { data: decodeRpcResult(data), error };
        },
      }),
      invalidatesTags: [...TAGS],
    }),
    answerStep: builder.mutation<
      ChildOccurrence | null,
      { occurrenceId: string; stepId: string; answer: string; requestId: string }
    >({
      query: ({ occurrenceId, stepId, answer, requestId }) => ({
        query: async () => {
          const supabase = createClient();
          const { data, error } = await supabase.rpc('answer_step', {
            p_occurrence_id: occurrenceId,
            p_step_id: stepId,
            p_answer: answer,
            p_request_id: requestId,
          });
          return { data: decodeRpcResult(data), error };
        },
      }),
      invalidatesTags: [...TAGS],
    }),
    useShield: builder.mutation<
      ChildOccurrence | null,
      { occurrenceId: string; stepId: string; requestId: string }
    >({
      query: ({ occurrenceId, stepId, requestId }) => ({
        query: async () => {
          const supabase = createClient();
          const { data, error } = await supabase.rpc('use_shield', {
            p_occurrence_id: occurrenceId,
            p_step_id: stepId,
            p_request_id: requestId,
          });
          return { data: decodeRpcResult(data), error };
        },
      }),
      invalidatesTags: [...TAGS],
    }),
    chooseOption: builder.mutation<
      ChildOccurrence | null,
      { occurrenceId: string; templateId: string }
    >({
      query: ({ occurrenceId, templateId }) => ({
        query: async () => {
          const supabase = createClient();
          const { data, error } = await supabase.rpc('choose_option', {
            p_occurrence_id: occurrenceId,
            p_template_id: templateId,
          });
          return { data: decodeRpcResult(data), error };
        },
      }),
      invalidatesTags: [...TAGS],
    }),
    reorderSteps: builder.mutation<
      ChildOccurrence | null,
      { occurrenceId: string; stepOrder: readonly string[] }
    >({
      query: ({ occurrenceId, stepOrder }) => ({
        query: async () => {
          const supabase = createClient();
          const { data, error } = await supabase.rpc('reorder_steps', {
            p_occurrence_id: occurrenceId,
            p_step_order: [...stepOrder],
          });
          return { data: decodeRpcResult(data), error };
        },
      }),
      invalidatesTags: [...TAGS],
    }),
    pauseTimer: builder.mutation<ChildOccurrence | null, { occurrenceId: string; reason: string }>({
      query: ({ occurrenceId, reason }) => ({
        query: async () => {
          const supabase = createClient();
          const { data, error } = await supabase.rpc('pause_timer', {
            p_occurrence_id: occurrenceId,
            p_reason: reason,
          });
          return { data: decodeRpcResult(data), error };
        },
      }),
      invalidatesTags: [...TAGS],
    }),
    resumeTimer: builder.mutation<ChildOccurrence | null, { occurrenceId: string }>({
      query: ({ occurrenceId }) => ({
        query: async () => {
          const supabase = createClient();
          const { data, error } = await supabase.rpc('resume_timer', {
            p_occurrence_id: occurrenceId,
          });
          return { data: decodeRpcResult(data), error };
        },
      }),
      invalidatesTags: [...TAGS],
    }),
    submit: builder.mutation<ChildOccurrence | null, { occurrenceId: string }>({
      query: ({ occurrenceId }) => ({
        query: async () => {
          const supabase = createClient();
          const { data, error } = await supabase.rpc('submit_occurrence', {
            p_occurrence_id: occurrenceId,
          });
          return { data: decodeRpcResult(data), error };
        },
      }),
      invalidatesTags: [...TAGS],
    }),
    requestHelp: builder.mutation<ChildOccurrence | null, { occurrenceId: string }>({
      query: ({ occurrenceId }) => ({
        query: async () => {
          const supabase = createClient();
          const { data, error } = await supabase.rpc('request_help', {
            p_occurrence_id: occurrenceId,
          });
          return { data: decodeRpcResult(data), error };
        },
      }),
      invalidatesTags: [...TAGS],
    }),
    requestMoreTime: builder.mutation<ChildOccurrence | null, { occurrenceId: string }>({
      query: ({ occurrenceId }) => ({
        query: async () => {
          const supabase = createClient();
          const { data, error } = await supabase.rpc('request_more_time', {
            p_occurrence_id: occurrenceId,
          });
          return { data: decodeRpcResult(data), error };
        },
      }),
      invalidatesTags: [...TAGS],
    }),
  }),
});

export const {
  useGetMyDayQuery,
  useGetOccurrenceQuery,
  useGetChoiceOptionsQuery,
  useGetProgressQuery,
  useStartMutation,
  useAnswerStepMutation,
  useUseShieldMutation,
  useChooseOptionMutation,
  useReorderStepsMutation,
  usePauseTimerMutation,
  useResumeTimerMutation,
  useSubmitMutation,
  useRequestHelpMutation,
  useRequestMoreTimeMutation,
} = childApi;
