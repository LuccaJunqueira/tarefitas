"use client";

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button, Card, EmptyState, Page, Stack, type DayValue } from '@tarefitas/ui';
import { useGetWeeklyPanelQuery, useListChildrenQuery } from './api';
import { isLateInFamilyZone, OccurrenceRow } from './occurrence-row';
import { addDaysIso, formatWeekRange, panelPath, todayIsoInTimeZone } from './panel-route';
import { dayValueFor, WeekColumns } from './week-columns';
import { friendlyMessage } from '@/shared/store/base-query';
import type { PanelOccurrence } from './types';

function groupOccurrences(items: PanelOccurrence[]) {
  const done: PanelOccurrence[] = [];
  const awaiting: PanelOccurrence[] = [];
  const pending: PanelOccurrence[] = [];
  for (const item of items) {
    if (item.status === 'aprovada') done.push(item);
    else if (item.status === 'aguardandoResponsavel') awaiting.push(item);
    else if (item.status === 'pendente' || item.status === 'emAndamento') pending.push(item);
  }
  return { done, awaiting, pending };
}

function OccurrenceList({ title, items, empty, today }: { title: string; items: PanelOccurrence[]; empty: string; today: string | null }) {
  return (
    <section aria-label={title}>
      <Stack gap={3}>
        <h2 style={{ margin: 0, fontSize: '1.1rem' }}>
          {title} <span style={{ color: 'var(--color-text-muted)' }}>({items.length})</span>
        </h2>
        {items.length === 0 ? (
          <p style={{ margin: 0, color: 'var(--color-text-muted)' }}>{empty}</p>
        ) : (
          <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
            <Stack gap={2}>
              {items.map((item) => (
                <OccurrenceRow key={item.id} item={item} late={isLateInFamilyZone(item, today)} />
              ))}
            </Stack>
          </ul>
        )}
      </Stack>
    </section>
  );
}

export function PanelScreen({ childId, weekStart }: { childId: string; weekStart: string }) {
  const router = useRouter();
  const children = useListChildrenQuery();
  const panel = useGetWeeklyPanelQuery({ childId, weekStart });
  const [dayOverride, setDayOverride] = useState<DayValue | null>(null);

  const timeZone = panel.data?.timeZone ?? 'UTC';
  const today = useMemo(() => (panel.data ? todayIsoInTimeZone(timeZone) : null), [panel.data, timeZone]);
  const selectedDay = dayOverride ?? (today ? dayValueFor(today) : 'mon');

  const currentChild = useMemo(
    () => children.data?.find((c) => c.id === childId) ?? null,
    [children.data, childId],
  );
  const occurrences = useMemo(() => panel.data?.occurrences ?? [], [panel.data]);
  const groups = useMemo(() => groupOccurrences(occurrences), [occurrences]);

  const goWeek = (deltaDays: number) => {
    router.push(panelPath(childId, addDaysIso(weekStart, deltaDays)));
  };

  return (
    <Page>
      <Stack gap={6}>
        <header>
          <Stack gap={3}>
            <p style={{ margin: 0 }}><Link href="/painel">← Voltar para a família</Link></p>
            <h1 style={{ margin: 0, fontSize: '1.75rem' }}>
              Painel da semana{currentChild ? `: ${currentChild.displayName}` : ''}
            </h1>
            {currentChild?.archivedAt ? (
              <p role="status" style={{ margin: 0, color: 'var(--color-text-muted)' }}>
                Esta criança está arquivada. O histórico permanece disponível.
              </p>
            ) : null}
          </Stack>
        </header>

        <Card>
          <Stack gap={3}>
            <Stack direction="row" gap={3} style={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' }}>
              <div>
                <p style={{ margin: 0, fontWeight: 700 }}>Semana</p>
                <p aria-live="polite" style={{ margin: 0, color: 'var(--color-text-muted)' }}>
                  {panel.data ? formatWeekRange(panel.data.weekStart, panel.data.weekEnd) : weekStart}
                  {panel.data?.timeZone ? ` · fuso ${panel.data.timeZone}` : ''}
                </p>
              </div>
              <Stack direction="row" gap={2}>
                <Button variant="secondary" onClick={() => goWeek(-7)} aria-label="Semana anterior">Semana anterior</Button>
                <Button variant="secondary" onClick={() => goWeek(7)} aria-label="Próxima semana">Próxima semana</Button>
              </Stack>
            </Stack>
          </Stack>
        </Card>

        {children.isError ? <p role="alert">Não foi possível carregar as crianças. {friendlyMessage(children.error)}</p> : null}
        {panel.isError ? <p role="alert">Não foi possível carregar o painel. {friendlyMessage(panel.error)}</p> : null}

        {panel.isLoading ? (
          <p role="status">Carregando painel...</p>
        ) : panel.data ? (
          <>
            <Stack direction="row" gap={3} style={{ flexWrap: 'wrap' }}>
              <Card style={{ minWidth: 160 }}><Stack gap={2}><span style={{ color: 'var(--color-text-muted)' }}>Feitas</span><strong style={{ fontSize: '1.5rem' }}>{panel.data.counts.done}</strong></Stack></Card>
              <Card style={{ minWidth: 160 }}><Stack gap={2}><span style={{ color: 'var(--color-text-muted)' }}>Pendentes</span><strong style={{ fontSize: '1.5rem' }}>{panel.data.counts.pending}</strong></Stack></Card>
              <Card style={{ minWidth: 160 }}><Stack gap={2}><span style={{ color: 'var(--color-text-muted)' }}>Aguardando</span><strong style={{ fontSize: '1.5rem' }}>{panel.data.counts.awaiting}</strong></Stack></Card>
            </Stack>

            {occurrences.length === 0 ? (
              <EmptyState
                imageSrc="/brand/empty-no-tasks.webp"
                imageAlt=""
                title="Nada por aqui nesta semana"
                description="Quando houver tarefas para esta criança, elas aparecem aqui."
              />
            ) : (
              <>
                <Stack gap={6}>
                  <OccurrenceList title="Aguardando confirmação" items={groups.awaiting} empty="Nenhuma tarefa aguardando confirmação." today={today} />
                  <OccurrenceList title="Pendentes" items={groups.pending} empty="Nenhuma tarefa pendente." today={today} />
                  <OccurrenceList title="Feitas" items={groups.done} empty="Nenhuma tarefa concluída nesta semana." today={today} />
                </Stack>

                <section aria-label="Visão por dia">
                  <Stack gap={3}>
                    <h2 style={{ margin: 0, fontSize: '1.1rem' }}>Visão por dia</h2>
                    <WeekColumns
                      weekStart={panel.data.weekStart}
                      occurrences={occurrences}
                      selectedDay={selectedDay}
                      onSelectDay={setDayOverride}
                      todayInFamilyZone={today}
                    />
                  </Stack>
                </section>
              </>
            )}
          </>
        ) : !panel.isError ? (
          <p role="status">Nenhum dado do painel.</p>
        ) : null}
      </Stack>
    </Page>
  );
}
