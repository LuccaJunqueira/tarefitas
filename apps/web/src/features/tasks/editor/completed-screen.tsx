'use client';

import { useMemo, useState } from 'react';
import { Button, Card, EmptyState, Stack } from '@tarefitas/ui';
import { useListChildrenQuery } from '@/features/children/api';
import { friendlyMessage } from '@/shared/store/base-query';
import { useGetCompletedHistoryQuery, useGetOccurrenceTimelineQuery } from './api';
import { messageFromTaskError } from './messages';
import type { CompletedFilters } from './api';
import type { CompletedOccurrence } from './types';

const EVENT_LABELS: Record<string, string> = {
  OccurrenceStarted: 'Iniciada',
  StepAnswered: 'Etapa respondida',
  ShieldUsed: 'Escudo usado',
  OptionChosen: 'Opção escolhida',
  StepsReordered: 'Etapas reordenadas',
  TimerPaused: 'Tempo pausado',
  TimerResumed: 'Tempo retomado',
  OccurrenceSubmitted: 'Enviada para revisão',
  HelpRequested: 'Pedido de ajuda',
  HelpAnswered: 'Ajuda respondida',
  MoreTimeRequested: 'Pedido de mais tempo',
  MoreTimeGranted: 'Mais tempo concedido',
  MoreTimeDenied: 'Mais tempo negado',
  OccurrenceRelaunched: 'Relançada',
  OccurrenceApproved: 'Aprovada',
  OccurrenceCancelled: 'Cancelada',
};

function mergeItems(
  current: readonly CompletedOccurrence[],
  incoming: readonly CompletedOccurrence[],
): CompletedOccurrence[] {
  const seen = new Set(current.map((item) => item.id));
  return [...current, ...incoming.filter((item) => !seen.has(item.id))];
}

function OccurrenceTimelineDetail({ occurrenceId }: { occurrenceId: string }) {
  const timelineQuery = useGetOccurrenceTimelineQuery({ occurrenceId });

  if (timelineQuery.isLoading) return <p role="status">Carregando detalhe...</p>;
  if (timelineQuery.isError) {
    return (
      <p role="alert">
        Não foi possível carregar o detalhe. {friendlyMessage(timelineQuery.error)}
      </p>
    );
  }
  const timeline = timelineQuery.data;
  if (!timeline) return null;

  return (
    <Stack gap={2} style={{ marginTop: 8, paddingTop: 8, borderTop: '1px solid var(--color-border)' }}>
      <strong>Linha do tempo</strong>
      {timeline.adjustments.length > 0 ? (
        <ul style={{ margin: 0, paddingLeft: 18 }}>
          {timeline.adjustments.map((adjustment) => (
            <li key={adjustment.id}>
              Pontos ajustados de {adjustment.pointsBase} para {adjustment.pointsGranted} por{' '}
              {adjustment.actorName} em {adjustment.at}
            </li>
          ))}
        </ul>
      ) : null}
      {timeline.events.length > 0 ? (
        <ul style={{ margin: 0, paddingLeft: 18 }}>
          {timeline.events.map((event) => (
            <li key={event.id}>
              {EVENT_LABELS[event.type] ?? event.type} · {event.actorName} · {event.at}
              {event.feedback ? ` · ${event.feedback}` : ''}
            </li>
          ))}
        </ul>
      ) : (
        <p style={{ margin: 0, color: 'var(--color-text-muted)' }}>Sem registros de atividade.</p>
      )}
    </Stack>
  );
}

export function CompletedScreen() {
  const [status, setStatus] = useState<CompletedFilters['status']>('todas');
  const [childId, setChildId] = useState('');
  const [cursor, setCursor] = useState<string | null>(null);
  const [accumulated, setAccumulated] = useState<CompletedOccurrence[]>([]);
  const [openOccurrenceId, setOpenOccurrenceId] = useState<string | null>(null);

  const childrenQuery = useListChildrenQuery();
  const historyQuery = useGetCompletedHistoryQuery({
    cursor,
    status,
    ...(childId ? { childId } : {}),
  });

  const children = (childrenQuery.data ?? []).filter((child) => !child.archivedAt);
  const childName = (id: string) => children.find((child) => child.id === id)?.displayName ?? 'Crianca';
  const items = useMemo(
    () => mergeItems(accumulated, historyQuery.data?.items ?? []),
    [accumulated, historyQuery.data],
  );

  function changeStatus(next: CompletedFilters['status']) {
    setStatus(next);
    setCursor(null);
    setAccumulated([]);
    setOpenOccurrenceId(null);
  }

  function changeChild(next: string) {
    setChildId(next);
    setCursor(null);
    setAccumulated([]);
    setOpenOccurrenceId(null);
  }

  return (
    <Stack gap={4}>
      <Card>
        <Stack gap={3}>
          <Stack direction="row" gap={3} style={{ flexWrap: 'wrap' }}>
            <label className="tf-field">
              <span className="tf-field__label">Estado</span>
              <select
                className="tf-input"
                value={status}
                onChange={(e) => changeStatus(e.target.value as CompletedFilters['status'])}
              >
                <option value="todas">Aprovadas e canceladas</option>
                <option value="aprovada">Aprovadas</option>
                <option value="cancelada">Canceladas</option>
              </select>
            </label>
            <label className="tf-field">
              <span className="tf-field__label">Crianca</span>
              <select className="tf-input" value={childId} onChange={(e) => changeChild(e.target.value)}>
                <option value="">Todas as criancas</option>
                {children.map((child) => (
                  <option key={child.id} value={child.id}>{child.displayName}</option>
                ))}
              </select>
            </label>
          </Stack>
          {historyQuery.isLoading ? <p role="status">Carregando historico...</p> : null}
          {historyQuery.isError ? (
            <p role="alert">Nao foi possivel carregar o historico. {messageFromTaskError(historyQuery.error)}</p>
          ) : null}
          {!historyQuery.isLoading && !historyQuery.isError && items.length === 0 ? (
            <EmptyState
              imageSrc="/brand/hero-family.webp"
              imageAlt=""
              title="Nada concluido por aqui ainda"
              description="As tarefas aprovadas e canceladas aparecem nesta aba."
            />
          ) : null}
          {items.length > 0 ? (
            <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
              <Stack gap={3}>
                {items.map((item) => (
                  <li key={item.id}>
                    <Card style={{ padding: 14 }}>
                      <Stack gap={2}>
                        <div>
                          <strong>{item.title}</strong>
                          <span style={{ marginLeft: 8, color: 'var(--color-text-muted)' }}>
                            {item.status === 'aprovada' ? 'Aprovada' : 'Cancelada'}
                          </span>
                        </div>
                        <p style={{ margin: 0, color: 'var(--color-text-muted)' }}>
                          {childName(item.childId)} · {item.localDate} · {item.pointsGranted} de{' '}
                          {item.pointsBase} pontos
                        </p>
                        {item.feedback ? <p style={{ margin: 0 }}>{item.feedback}</p> : null}
                        <div>
                          <Button
                            variant="secondary"
                            aria-expanded={openOccurrenceId === item.id}
                            onClick={() =>
                              setOpenOccurrenceId((current) => (current === item.id ? null : item.id))
                            }
                          >
                            {openOccurrenceId === item.id ? 'Ocultar detalhe' : 'Ver detalhe'}
                          </Button>
                        </div>
                        {openOccurrenceId === item.id ? (
                          <OccurrenceTimelineDetail occurrenceId={item.id} />
                        ) : null}
                      </Stack>
                    </Card>
                  </li>
                ))}
              </Stack>
            </ul>
          ) : null}
          {historyQuery.data?.nextCursor ? (
            <div>
              <Button
                variant="secondary"
                disabled={historyQuery.isFetching}
                onClick={() => {
                  setAccumulated((current) => mergeItems(current, items));
                  setCursor(historyQuery.data?.nextCursor ?? null);
                }}
              >
                Ver mais
              </Button>
            </div>
          ) : null}
        </Stack>
      </Card>
    </Stack>
  );
}
