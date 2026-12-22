'use client';

import { useMemo, useRef, useState } from 'react';
import { Button, Card, EmptyState, Page, Stack, TextField } from '@tarefitas/ui';
import { messageFromError } from '@/shared/store/base-query';
import { encodeQueueCursor } from './adapters';
import {
  useApproveMutation,
  useCancelMutation,
  useDenyMoreTimeMutation,
  useGetQueueQuery,
  useGrantMoreTimeMutation,
  useRelaunchMutation,
  useRespondToHelpMutation,
} from './api';
import {
  MESSAGES,
  QUEUE_TITLE,
  WAIT_REASON_LABEL,
  approveAnnouncement,
  batchApproveAnnouncement,
  formatSpentTime,
} from './messages';
import type { QueueItem, WaitReason } from './types';

export type QueueButtons = {
  readonly approve: boolean;
  readonly batch: boolean;
  readonly relaunch: boolean;
  readonly cancel: boolean;
  readonly help: boolean;
  readonly time: boolean;
};

/** O motivo de espera — nao o status — decide os botoes disponiveis. */
export function buttonsFor(reason: WaitReason): QueueButtons {
  switch (reason) {
    case 'exigida':
      return { approve: true, batch: true, relaunch: true, cancel: true, help: false, time: false };
    case 'dissertativa':
      return { approve: true, batch: false, relaunch: true, cancel: true, help: false, time: false };
    case 'respostaIncorreta':
      return { approve: false, batch: false, relaunch: true, cancel: true, help: false, time: false };
    case 'pedidoDeAjuda':
      return { approve: false, batch: false, relaunch: false, cancel: false, help: true, time: false };
    case 'pedidoDeTempo':
      return { approve: false, batch: false, relaunch: false, cancel: false, help: false, time: true };
  }
}

function readOptionalPoints(value: string): number | null | 'invalid' {
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (!/^\d+$/.test(trimmed)) return 'invalid';
  const parsed = Number(trimmed);
  if (!Number.isInteger(parsed) || parsed < 0 || parsed > 10000) return 'invalid';
  return parsed;
}

function mergeItems(current: readonly QueueItem[], incoming: readonly QueueItem[]): QueueItem[] {
  const seen = new Set(current.map((item) => item.id));
  return [...current, ...incoming.filter((item) => !seen.has(item.id))];
}

export function QueueScreen() {
  const [accumulated, setAccumulated] = useState<QueueItem[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [announcement, setAnnouncement] = useState('');
  const [errorText, setErrorText] = useState<string | null>(null);
  const [pointsInput, setPointsInput] = useState<Record<string, string>>({});
  const [feedbackInput, setFeedbackInput] = useState<Record<string, string>>({});
  const [minutesInput, setMinutesInput] = useState<Record<string, string>>({});
  const [batchBusy, setBatchBusy] = useState(false);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const alertRef = useRef<HTMLParagraphElement>(null);

  const query = useGetQueueQuery({ cursor });
  const pages = useMemo(
    () => mergeItems(accumulated, query.data?.items ?? []),
    [accumulated, query.data],
  );
  const [approve] = useApproveMutation();
  const [relaunch] = useRelaunchMutation();
  const [cancel] = useCancelMutation();
  const [respondToHelp] = useRespondToHelpMutation();
  const [grantMoreTime] = useGrantMoreTimeMutation();
  const [denyMoreTime] = useDenyMoreTimeMutation();

  function afterSuccess(message: string) {
    setErrorText(null);
    setAnnouncement(message);
    setSelected([]);
    setAccumulated([]);
    setCursor(null);
    titleRef.current?.focus();
  }

  function afterError(error: unknown) {
    setErrorText(messageFromError(error));
  }

  function startAction() {
    setErrorText(null);
    setAnnouncement('');
  }

  async function onApprove(item: QueueItem) {
    startAction();
    const points = readOptionalPoints(pointsInput[item.id] ?? '');
    if (points === 'invalid') {
      setErrorText('Pontos concedidos precisam ser um inteiro entre 0 e 10000.');
      return;
    }
    const result = await approve({
      occurrenceId: item.id,
      ...(points === null ? {} : { pointsGranted: points }),
    });
    if ('error' in result) afterError(result.error);
    else afterSuccess(approveAnnouncement(item.pointsBase));
  }

  async function onBatchApprove(items: readonly QueueItem[]) {
    const eligible = items.filter((item) => buttonsFor(item.waitReason).batch);
    if (eligible.length === 0) {
      setErrorText(MESSAGES.loteAjuda);
      return;
    }
    startAction();
    setBatchBusy(true);
    try {
      const bases: number[] = [];
      for (const item of eligible) {
        const result = await approve({ occurrenceId: item.id });
        if ('error' in result) {
          afterError(result.error);
          return;
        }
        bases.push(item.pointsBase);
      }
      afterSuccess(batchApproveAnnouncement(bases));
    } finally {
      setBatchBusy(false);
    }
  }

  async function onRelaunch(item: QueueItem) {
    startAction();
    const result = await relaunch({
      occurrenceId: item.id,
      stepIds: item.steps.length > 0 ? item.steps.map((step) => step.stepId) : undefined,
      feedback: feedbackInput[item.id]?.trim() || undefined,
    });
    if ('error' in result) afterError(result.error);
    else afterSuccess(MESSAGES.lancada);
  }

  async function onCancel(item: QueueItem) {
    startAction();
    const result = await cancel({
      occurrenceId: item.id,
    });
    if ('error' in result) afterError(result.error);
    else afterSuccess(MESSAGES.cancelada);
  }

  async function onRespondHelp(item: QueueItem) {
    startAction();
    const result = await respondToHelp({
      occurrenceId: item.id,
      feedback: feedbackInput[item.id]?.trim() ?? '',
    });
    if ('error' in result) afterError(result.error);
    else afterSuccess(MESSAGES.respondido);
  }

  async function onGrantTime(item: QueueItem) {
    startAction();
    const raw = (minutesInput[item.id] ?? '5').trim();
    if (!/^\d+$/.test(raw) || Number(raw) < 1 || Number(raw) > 120) {
      setErrorText('Informe minutos extras entre 1 e 120.');
      return;
    }
    const result = await grantMoreTime({
      occurrenceId: item.id,
      extraMs: Number(raw) * 60_000,
    });
    if ('error' in result) afterError(result.error);
    else afterSuccess(MESSAGES.tempoConcedido);
  }

  async function onDenyTime(item: QueueItem) {
    startAction();
    const result = await denyMoreTime({ occurrenceId: item.id });
    if ('error' in result) afterError(result.error);
    else afterSuccess(MESSAGES.tempoNegado);
  }

  const batchItems = pages.filter((item) => buttonsFor(item.waitReason).batch);
  const selectedBatchItems = batchItems.filter((item) => selected.includes(item.id));
  const nextCursor = query.data?.nextCursor ?? null;

  return (
    <Page>
      <Stack gap={6}>
        <header>
          <Stack gap={2}>
            <h1 ref={titleRef} tabIndex={-1} style={{ margin: 0, fontSize: '1.75rem' }}>
              {QUEUE_TITLE}
            </h1>
            <p style={{ margin: 0, color: 'var(--color-text-muted)' }}>
              Veja a resposta e o tempo gasto antes de aprovar. Sem atualização otimista: a fila
              reflete o que o banco confirmou.
            </p>
          </Stack>
        </header>

        <div aria-live="polite" role="status" style={{ minHeight: '1.5rem' }}>
          {announcement}
        </div>
        {errorText ? (
          <p ref={alertRef} role="alert" style={{ margin: 0, color: 'var(--color-error)' }}>
            {errorText}
          </p>
        ) : null}

        {batchItems.length > 0 ? (
          <Card>
            <Stack gap={3}>
              <p style={{ margin: 0 }}>
                {MESSAGES.loteAjuda} Selecione nos cartões de confirmação exigida.
              </p>
              <div>
                <Button
                  onClick={() => void onBatchApprove(selectedBatchItems)}
                  disabled={selectedBatchItems.length === 0 || batchBusy}
                >
                  {MESSAGES.aprovarSelecionadas} ({selectedBatchItems.length})
                </Button>
              </div>
            </Stack>
          </Card>
        ) : null}

        {query.isLoading ? <p role="status">{MESSAGES.loading}</p> : null}
        {query.isError ? (
          <p role="alert">
            {MESSAGES.loadError} {messageFromError(query.error)}
          </p>
        ) : null}

        {!query.isLoading && !query.isError && pages.length === 0 ? (
          <EmptyState
            imageSrc="/brand/empty-no-tasks.webp"
            imageAlt=""
            title="Tudo em dia por aqui"
            description={MESSAGES.empty}
          />
        ) : null}

        {pages.length > 0 ? (
          <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
            <Stack gap={4}>
              {pages.map((item) => {
                const buttons = buttonsFor(item.waitReason);
                return (
                  <li key={item.id}>
                    <Card>
                      <Stack gap={3}>
                        <Stack direction="row" gap={2} style={{ alignItems: 'center', flexWrap: 'wrap' }}>
                          {buttons.batch ? (
                            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                              <input
                                type="checkbox"
                                checked={selected.includes(item.id)}
                                onChange={(e) =>
                                  setSelected((current) =>
                                    e.target.checked
                                      ? [...current, item.id]
                                      : current.filter((id) => id !== item.id),
                                  )
                                }
                                aria-label={`${MESSAGES.selecionar}: ${item.title}`}
                              />
                            </label>
                          ) : null}
                          <h2 style={{ margin: 0, fontSize: '1.1rem' }}>{item.title}</h2>
                          <span style={{ color: 'var(--color-text-muted)' }}>
                            {WAIT_REASON_LABEL[item.waitReason]}
                          </span>
                        </Stack>

                        <p style={{ margin: 0, color: 'var(--color-text-muted)' }}>
                          {item.localDate}
                          {item.scheduledTime ? ` · ${item.scheduledTime.slice(0, 5)}` : ''}
                          {' · '}Rodada {item.round}
                          {' · '}Base {item.pointsBase} pontos
                          {' · '}
                          {MESSAGES.tempoGasto}: {formatSpentTime(item.spentMs)} (estimado)
                        </p>

                        <section aria-label={`${MESSAGES.resposta}: ${item.title}`}>
                          <p style={{ margin: 0, fontWeight: 700 }}>{MESSAGES.resposta}</p>
                          {item.responseTexts.length === 0 ? (
                            <p style={{ margin: 0, color: 'var(--color-text-muted)' }}>
                              Sem resposta escrita.
                            </p>
                          ) : (
                            <ul style={{ margin: '4px 0 0', paddingLeft: 20 }}>
                              {item.responseTexts.map((text, index) => (
                                <li key={`${item.id}-resp-${index}`}>{text}</li>
                              ))}
                            </ul>
                          )}
                        </section>

                        {buttons.approve ? (
                          <TextField
                            label={MESSAGES.pontosConcedidos}
                            type="number"
                            inputMode="numeric"
                            min={0}
                            max={10000}
                            value={pointsInput[item.id] ?? ''}
                            onChange={(e) =>
                              setPointsInput((current) => ({ ...current, [item.id]: e.target.value }))
                            }
                            hint="Deixe em branco para usar os pontos base."
                          />
                        ) : null}

                        {buttons.help || buttons.relaunch || buttons.cancel ? (
                          <TextField
                            label={MESSAGES.feedback}
                            value={feedbackInput[item.id] ?? ''}
                            onChange={(e) =>
                              setFeedbackInput((current) => ({ ...current, [item.id]: e.target.value }))
                            }
                          />
                        ) : null}

                        {buttons.time ? (
                          <TextField
                            label={MESSAGES.tempoExtra}
                            type="number"
                            inputMode="numeric"
                            min={1}
                            max={120}
                            value={minutesInput[item.id] ?? '5'}
                            onChange={(e) =>
                              setMinutesInput((current) => ({ ...current, [item.id]: e.target.value }))
                            }
                          />
                        ) : null}

                        <Stack direction="row" gap={2} style={{ flexWrap: 'wrap' }}>
                          {buttons.approve ? (
                            <Button onClick={() => void onApprove(item)}>{MESSAGES.aprovar}</Button>
                          ) : null}
                          {buttons.relaunch ? (
                            <Button variant="secondary" onClick={() => void onRelaunch(item)}>
                              {MESSAGES.lancarNovamente}
                            </Button>
                          ) : null}
                          {buttons.cancel ? (
                            <Button variant="ghost" onClick={() => void onCancel(item)}>
                              {MESSAGES.cancelar}
                            </Button>
                          ) : null}
                          {buttons.help ? (
                            <Button onClick={() => void onRespondHelp(item)}>
                              {MESSAGES.responder}
                            </Button>
                          ) : null}
                          {buttons.time ? (
                            <>
                              <Button onClick={() => void onGrantTime(item)}>
                                {MESSAGES.concederTempo}
                              </Button>
                              <Button variant="secondary" onClick={() => void onDenyTime(item)}>
                                {MESSAGES.negarTempo}
                              </Button>
                            </>
                          ) : null}
                        </Stack>
                      </Stack>
                    </Card>
                  </li>
                );
              })}
            </Stack>
          </ul>
        ) : null}

        {nextCursor ? (
          <div>
            <Button
              variant="secondary"
              disabled={query.isFetching}
              onClick={() => {
                setAccumulated((current) => mergeItems(current, pages));
                setCursor(encodeQueueCursor(nextCursor));
              }}
            >
              {MESSAGES.verMais}
            </Button>
          </div>
        ) : null}
      </Stack>
    </Page>
  );
}
