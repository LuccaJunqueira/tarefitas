import { PanelScreen } from '@/features/children/panel-screen';
import { normalizeWeekStart } from '@/features/children/panel-route';
import { familyTimeZone } from '@/shared/family-time-zone';

export default async function ChildPanelPage({
  params,
  searchParams,
}: {
  params: Promise<{ childId: string }>;
  searchParams: Promise<{ semana?: string | string[] | undefined }>;
}) {
  const [{ childId }, query, timeZone] = await Promise.all([
    params,
    searchParams,
    familyTimeZone(),
  ]);
  const requested = Array.isArray(query.semana) ? query.semana[0] : query.semana;
  const weekStart = normalizeWeekStart(requested, timeZone);

  return <PanelScreen childId={childId} weekStart={weekStart} />;
}
