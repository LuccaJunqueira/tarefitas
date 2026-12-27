import { dayKey } from '@tarefitas/core';
import { loadMyDay, type ChildDataClient } from '@/features/child-tasks/loaders';
import { MyDayScreen } from '@/features/child-tasks/my-day-screen';
import { familyTimeZone } from '@/shared/family-time-zone';
import { createClient } from '@/shared/supabase/server';

export default async function MeuDiaPage() {
  const [timeZone, supabase] = await Promise.all([familyTimeZone(), createClient()]);
  const localDate = dayKey(new Date(), timeZone);
  const { data } = await loadMyDay(supabase as unknown as ChildDataClient, localDate);

  return (
    <MyDayScreen
      initialData={data ?? { localDate, items: [], overdue: [], highlightedId: null }}
    />
  );
}
