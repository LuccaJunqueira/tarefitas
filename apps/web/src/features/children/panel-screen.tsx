"use client";

import Link from 'next/link';
import { useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { Button, Card, EmptyState, Page, Stack, StatusBadge } from '@tarefitas/ui';
import type { TaskStatus } from '@tarefitas/ui';
import { useGetWeeklyPanelQuery, useListChildrenQuery } from './api';
import { addDaysIso, formatDateBR, formatWeekRange, panelPath } from './panel-route';
import { messageFromError } from '@/shared/store/base-query';
import type { PanelOccurrence } from './types';

const STATUS_LABEL: Record<string, { label: string; tone: TaskStatus }> = {
  aprovada: { label: 'Feita', tone: 'approved' },
  aguardandoResponsavel: { label: 'Aguardando', tone: 'submitted' },
  pendente: { label: 'Pendente', tone: 'pending' },
  emAndamento: { label: 'Em andamento', tone: 'in_progress' },
  cancelada: { label: 'Cancelada', tone: 'missed' },
};

function statusInfo(status: string): { label: string; tone: TaskStatus } {
  return STATUS_LABEL[status] ?? { label: 'Pendente', tone: 'pending' };
}

function groupOccurrences(items: PanelOccurrence[]) {
  const done: PanelOccurrence[] = [];
  const awaiting: PanelOccurrence[] = [];
  const pending: PanelOccurrence[] = [];
  for (const it of items) {
    if (it.status === 'aprovada') done.push(it);
    else if (it.status === 'aguardandoResponsavel') awaiting.push(it);
    else if (it.status === 'pendente' || it.status === 'emAndamento') pending.push(it);
  }
  return { done, awaiting, pending };
}

function OccurrenceRow({ item }: { item: PanelOccurrence }) {
  const info = statusInfo(item.status);
  return (
    <li style={{ listStyle: 'none' }}>
      <Card style={{ padding: 12 }}>
        <Stack gap={2}>
          <Stack direction="row" gap={2} style={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' }}>
            <strong>{item.title}</strong>
            <StatusBadge status={info.tone}>{info.label}</StatusBadge>
          </Stack>
          <p style={{ margin: 0, color: 'var(--color-text-muted)', fontSize: '0.95rem' }}>
            {formatDateBR(item.localDate)}
            {item.scheduledTime ? ` ? ${item.scheduledTime.slice(0, 5)}` : ''}
            {item.pointsGranted != null ? ` ? ${item.pointsGranted} pts` : ` ? ${item.pointsBase} pts`}
          </p>
        </Stack>
      </Card>
    </li>
  );
}

function OccurrenceList({ title, items, empty }: { title: string; items: PanelOccurrence[]; empty: string }) {
  return (
    <section aria-label={title}>
      <Stack gap={3}>
        <h2 style={{ margin: 0, fontSize: '1.1rem' }}>{title} <span style={{ color: 'var(--color-text-muted)' }}>({items.length})</span></h2>
        {items.length === 0 ? (
          <p style={{ margin: 0, color: 'var(--color-text-muted)' }}>{empty}</p>
        ) : (
          <ul style={{ padding: 0, margin: 0 }}>
            <Stack gap={2}>
              {items.map((item) => <OccurrenceRow key={item.id} item={item} />)}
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

  const currentChild = useMemo(
    () => children.data?.find((c) => c.id === childId) ?? null,
    [children.data, childId],
  );

  const groups = useMemo(() => groupOccurrences(panel.data?.occurrences ?? []), [panel.data]);

  const goWeek = (deltaDays: number) => {
    router.push(panelPath(childId, addDaysIso(weekStart, deltaDays)));
  };

  return (
    <Page>
      <Stack gap={6}>
        <header>
          <Stack gap={3}>
            <p style={{ margin: 0 }}><Link href="/painel">? Voltar para a familia</Link></p>
            <h1 style={{ margin: 0, fontSize: '1.75rem' }}>
              Painel da semana{currentChild ? `: ${currentChild.displayName}` : ''}
            </h1>
            {currentChild?.archivedAt ? (
              <p role="status" style={{ margin: 0, color: 'var(--color-text-muted)' }}>Esta crianca esta arquivada. O historico permanece disponivel.</p>
            ) : null}
          </Stack>
        </header>

        <Card>
          <Stack gap={3}>
            <Stack direction="row" gap={3} style={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' }}>
              <div>
                <p style={{ margin: 0, fontWeight: 700 }}>Semana</p>
                <p style={{ margin: 0, color: 'var(--color-text-muted)' }}>
                  {panel.data ? formatWeekRange(panel.data.weekStart, panel.data.weekEnd) : formatDateBR(weekStart)}
                  {panel.data?.timeZone ? ` ? fuso ${panel.data.timeZone}` : ''}
                </p>
              </div>
              <Stack direction="row" gap={2}>
                <Button variant="secondary" onClick={() => goWeek(-7)} aria-label="Semana anterior">Semana anterior</Button>
                <Button variant="secondary" onClick={() => goWeek(7)} aria-label="Proxima semana">Proxima semana</Button>
              </Stack>
            </Stack>
          </Stack>
        </Card>

        {children.isError ? <p role="alert">Nao foi possivel carregar as criancas. {messageFromError(children.error)}</p> : null}
        {panel.isError ? <p role="alert">Nao foi possivel carregar o painel. {messageFromError(panel.error)}</p> : null}

        {panel.isLoading ? (
          <p role="status">Carregando painel...</p>
        ) : panel.data ? (
          <>
            <Stack direction="row" gap={3} style={{ flexWrap: 'wrap' }}>
              <Card style={{ minWidth: 160 }}><Stack gap={2}><span style={{ color: 'var(--color-text-muted)' }}>Feitas</span><strong style={{ fontSize: '1.5rem' }}>{panel.data.counts.done}</strong></Stack></Card>
              <Card style={{ minWidth: 160 }}><Stack gap={2}><span style={{ color: 'var(--color-text-muted)' }}>Pendentes</span><strong style={{ fontSize: '1.5rem' }}>{panel.data.counts.pending}</strong></Stack></Card>
              <Card style={{ minWidth: 160 }}><Stack gap={2}><span style={{ color: 'var(--color-text-muted)' }}>Aguardando</span><strong style={{ fontSize: '1.5rem' }}>{panel.data.counts.awaiting}</strong></Stack></Card>
            </Stack>

            {panel.data.occurrences.length === 0 ? (
              <EmptyState
                  imageSrc="/brand/empty-no-tasks.webp"
                  imageAlt=""
                  title="Nada por aqui nesta semana"
                  description="Quando houver tarefas para esta crianca, elas aparecem aqui."
                />
            ) : (
              <Stack gap={6}>
                <OccurrenceList title="Aguardando confirmacao" items={groups.awaiting} empty="Nenhuma tarefa aguardando confirmacao." />
                <OccurrenceList title="Pendentes" items={groups.pending} empty="Nenhuma tarefa pendente." />
                <OccurrenceList title="Feitas" items={groups.done} empty="Nenhuma tarefa concluida nesta semana." />
              </Stack>
            )}
          </>
        ) : !panel.isError ? (
          <p role="status">Nenhum dado do painel.</p>
        ) : null}

        <p style={{ margin: 0, color: 'var(--color-text-muted)', fontSize: '0.9rem' }}>
          Painel de acompanhamento. Confirmacoes e tarefas completas entram nos proximos passos da Etapa 6.
        </p>
      </Stack>
    </Page>
  );
}
