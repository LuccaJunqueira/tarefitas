import { dayKey, weekBoundsOf } from '@tarefitas/core';
import { loadProgress, type ChildDataClient } from '@/features/child-tasks/loaders';
import { ProgressScreen } from '@/features/child-tasks/progress-screen';
import { familyTimeZone } from '@/shared/family-time-zone';
import { createClient } from '@/shared/supabase/server';

export default async function ProgressoPage() {
  const [timeZone, supabase] = await Promise.all([familyTimeZone(), createClient()]);
  const localDate = dayKey(new Date(), timeZone);
  const { weekStart, weekEnd } = weekBoundsOf(localDate);
  const { data } = await loadProgress(supabase as unknown as ChildDataClient, weekStart, weekEnd);

  return (
    <ProgressScreen
      initialData={
        data ?? { weekStart, weekEnd, points: 0, spent: 0, balance: 0, weekApproved: 0, weekTotal: 0 }
      }
    />
  );
}
