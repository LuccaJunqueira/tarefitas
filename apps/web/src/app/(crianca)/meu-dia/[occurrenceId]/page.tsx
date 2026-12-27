import { loadOccurrence, type ChildDataClient } from '@/features/child-tasks/loaders';
import { OccurrenceScreen } from '@/features/child-tasks/occurrence-screen';
import { createClient } from '@/shared/supabase/server';

export default async function OccurrencePage({
  params,
}: {
  readonly params: Promise<{ occurrenceId: string }>;
}) {
  const [{ occurrenceId }, supabase] = await Promise.all([params, createClient()]);
  const { data } = await loadOccurrence(supabase as unknown as ChildDataClient, occurrenceId);
  return <OccurrenceScreen initialOccurrence={data} />;
}
