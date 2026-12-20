"use client";

import { useParams, useSearchParams } from 'next/navigation';
import { PanelScreen } from '@/features/children/panel-screen';
import { isIsoDate, mondayOf } from '@/features/children/panel-route';

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export default function ChildPanelPage() {
  const params = useParams<{ childId: string }>();
  const search = useSearchParams();
  const childId = params.childId;
  const semana = search.get('semana');
  const weekStart = isIsoDate(semana) ? mondayOf(semana) : mondayOf(todayIso());

  return <PanelScreen childId={childId} weekStart={weekStart} />;
}
