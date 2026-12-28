'use client';

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { CHILD_COPY, childStatusCopy } from '@tarefitas/core';
import { useFocusMode } from '@/app/(crianca)/focus-context';
import { CHILD_HOME_PATH } from '@/shared/routes';
import { friendlyMessage } from '@/shared/store/base-query';
import { playFeedbackSound, type FeedbackSound } from '@/shared/preferences/sounds';
import {
  useAnswerStepMutation,
  useChooseOptionMutation,
  useGetOccurrenceQuery,
  usePauseTimerMutation,
  useReorderStepsMutation,
  useRequestHelpMutation,
  useRequestMoreTimeMutation,
  useResumeTimerMutation,
  useStartMutation,
  useSubmitMutation,
  useUseShieldMutation,
} from './api';
import { TimerDisplay } from './timer-display';
import type { ChildOccurrence, ChildStepContent, ChildOccurrenceStep } from './types';

type Draft = Record<string, string>;

function newRequestId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  // Fallback com formato UUID v4 (p_request_id e uuid no banco).
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = Math.floor(Math.random() * 16);
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

function draftKey(occurrenceId: string): string {
  return `tf-draft:${occurrenceId}`;
}

function readDraft(occurrenceId: string): Draft {
  try {
    const raw = sessionStorage.getItem(draftKey(occurrenceId));
    const parsed = raw ? JSON.parse(raw) : null;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return Object.fromEntries(
      Object.entries(parsed).filter(([, value]) => typeof value === 'string'),
    ) as Draft;
  } catch {
    return {};
  }
}

function writeDraft(occurrenceId: string, draft: Draft): void {
  try {
    sessionStorage.setItem(draftKey(occurrenceId), JSON.stringify(draft));
  } catch {
    // Sessao indisponivel: o rascunho e apenas comodidade, nunca bloqueia a tarefa.
  }
}

function stepLabel(content: ChildStepContent | undefined, fallback: ChildOccurrenceStep): string {
  if (!content) return `Etapa ${fallback.position}`;
  return content.title ?? content.question ?? content.prompt ?? `Etapa ${fallback.position}`;
}

export function OccurrenceScreen({
  initialOccurrence,
}: {
  readonly initialOccurrence: ChildOccurrence | null;
}) {
  const occurrenceId = initialOccurrence?.id ?? '';
  const { data: occurrenceData } = useGetOccurrenceQuery(
    { occurrenceId },
    { skip: !occurrenceId, refetchOnFocus: true },
  );
  const occurrence = occurrenceData ?? initialOccurrence;
  const { focus, setFocus } = useFocusMode();
  const [draft, setDraft] = useState<Draft>(() => readDraft(occurrenceId));
  const [helpConfirm, setHelpConfirm] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);

  const [startOccurrence, startState] = useStartMutation();
  const [answerStep, answerState] = useAnswerStepMutation();
  const [triggerUseShield, shieldState] = useUseShieldMutation();
  const [chooseOption, chooseState] = useChooseOptionMutation();
  const [reorderSteps, reorderState] = useReorderStepsMutation();
  const [pauseTimer, pauseState] = usePauseTimerMutation();
  const [resumeTimer, resumeState] = useResumeTimerMutation();
  const [submit, submitState] = useSubmitMutation();
  const [requestHelp, helpState] = useRequestHelpMutation();
  const [requestMoreTime, moreTimeState] = useRequestMoreTimeMutation();

  const busy =
    startState.isLoading ||
    answerState.isLoading ||
    shieldState.isLoading ||
    chooseState.isLoading ||
    reorderState.isLoading ||
    pauseState.isLoading ||
    resumeState.isLoading ||
    submitState.isLoading ||
    helpState.isLoading ||
    moreTimeState.isLoading;

  const current = useMemo(() => {
    if (!occurrence) return undefined;
    return [...occurrence.steps].sort((a, b) => a.position - b.position).find((s) => !s.completed);
  }, [occurrence]);
  const content = occurrence?.stepContent.find((c) => c.stepId === current?.stepId);
  const copy = occurrence
    ? childStatusCopy(occurrence.status, occurrence.waitReason, occurrence.feedback)
    : null;

  useEffect(() => {
    if (current?.stepId) titleRef.current?.focus();
  }, [current?.stepId]);

  useEffect(() => {
    if (!occurrence || occurrence.timer?.state !== 'running' || occurrence.status !== 'emAndamento') {
      return;
    }
    const pauseOnHide = () => {
      if (document.visibilityState === 'hidden') {
        void pauseTimer({ occurrenceId, reason: 'appExit' });
      }
    };
    document.addEventListener('visibilitychange', pauseOnHide);
    return () => document.removeEventListener('visibilitychange', pauseOnHide);
  }, [occurrence, occurrenceId, pauseTimer]);

  function updateDraft(stepId: string, value: string) {
    setDraft((prev) => {
      const next = { ...prev, [stepId]: value };
      writeDraft(occurrenceId, next);
      return next;
    });
  }

  async function run(
    action: () => Promise<{ error?: unknown }>,
    successMessage?: string,
    sound?: FeedbackSound,
  ) {
    setFeedback(null);
    const result = await action();
    if ('error' in result && result.error) {
      setFeedback(friendlyMessage(result.error));
      return;
    }
    if (successMessage) setFeedback(successMessage);
    if (sound) void playFeedbackSound(sound);
  }

  if (!occurrence) {
    return (
      <main className="tf-child-main">
        <h1>Esta tarefa nao foi encontrada</h1>
        <Link href={CHILD_HOME_PATH}>Voltar para Meu dia</Link>
      </main>
    );
  }

  const waiting = occurrence.status === 'aguardandoResponsavel';
  const showChoice = occurrence.options.length > 0 && occurrence.steps.length === 0;

  return (
    <div>
      <div className="tf-child-row" style={{ justifyContent: 'space-between', marginBottom: 'var(--space-4)' }}>
        <Link href={CHILD_HOME_PATH}>Voltar</Link>
        {!focus ? (
          <button type="button" className="tf-child-btn tf-child-btn--soft" onClick={() => setFocus(true)}>
            Modo foco
          </button>
        ) : (
          <button type="button" className="tf-child-btn tf-child-btn--soft" onClick={() => setFocus(false)}>
            Sair do modo foco
          </button>
        )}
      </div>

      <h1 ref={titleRef} tabIndex={-1} style={{ marginTop: 0 }}>
        {showChoice ? 'Escolha uma atividade' : occurrence.title}
      </h1>
      <p aria-live="polite">{copy?.message}</p>
      {feedback ? <p role="alert">{feedback}</p> : null}

      {occurrence.timer ? (
        <TimerDisplay
          timer={occurrence.timer}
          onExpire={() => setFeedback(CHILD_COPY.timeUp)}
        />
      ) : null}

      {!focus ? (
        <div className="tf-child-row" style={{ margin: 'var(--space-4) 0' }}>
          {occurrence.status === 'pendente' ? (
            <button
              type="button"
              className="tf-child-btn"
              disabled={busy}
              onClick={() => run(() => startOccurrence({ occurrenceId }))}
            >
              ComeÃ§ar
            </button>
          ) : null}
          {occurrence.timer?.state === 'running' ? (
            <button
              type="button"
              className="tf-child-btn tf-child-btn--soft"
              disabled={busy}
              onClick={() => run(() => pauseTimer({ occurrenceId, reason: 'appExit' }))}
            >
              Pausar tempo
            </button>
          ) : null}
          {occurrence.timer?.state === 'paused' && !waiting ? (
            <button
              type="button"
              className="tf-child-btn tf-child-btn--soft"
              disabled={busy}
              onClick={() => run(() => resumeTimer({ occurrenceId }))}
            >
              Retomar tempo
            </button>
          ) : null}
        </div>
      ) : null}

      {showChoice ? (
        <section aria-label="Opcoes da atividade" className="tf-child-options">
          {occurrence.options.map((option) => (
            <button
              key={option.templateId}
              type="button"
              className="tf-child-btn tf-child-card"
              disabled={busy}
              onClick={() => run(() => chooseOption({ occurrenceId, templateId: option.templateId }))}
            >
              {option.title}
            </button>
          ))}
        </section>
      ) : null}

      {!showChoice && current ? (
        <section className="tf-child-card" aria-labelledby="etapa-titulo">
          <p>Etapa {current.position} de {occurrence.steps.length}</p>
          <h2 id="etapa-titulo" style={{ fontSize: 'var(--text-xl)' }}>
            {stepLabel(content, current)}
          </h2>

          {current.kind === 'checklist' && content ? (
            <ul className="tf-child-list">
              {content.checklistItems.map((item, index) => (
                <li key={`${current.stepId}-${index}`}>
                  <label className="tf-child-row">
                    <input
                      type="checkbox"
                      checked={draft[current.stepId]?.split('|').includes(String(index)) ?? false}
                      onChange={(e) => {
                        const selected = new Set((draft[current.stepId] ?? '').split('|').filter(Boolean));
                        if (e.target.checked) selected.add(String(index));
                        else selected.delete(String(index));
                        updateDraft(current.stepId, [...selected].join('|'));
                      }}
                    />
                    {item}
                  </label>
                </li>
              ))}
            </ul>
          ) : null}

          {current.kind === 'quiz' ? (
            <label style={{ display: 'block', marginTop: 'var(--space-4)' }}>
              Sua resposta
              <input
                type="text"
                value={draft[current.stepId] ?? ''}
                onChange={(e) => updateDraft(current.stepId, e.target.value)}
                className="tf-child-card"
                style={{ display: 'block', width: '100%', marginTop: 'var(--space-2)' }}
              />
            </label>
          ) : null}

          {current.kind === 'essay' ? (
            <label style={{ display: 'block', marginTop: 'var(--space-4)' }}>
              O que vocÃª fez?
              <textarea
                value={draft[current.stepId] ?? ''}
                onChange={(e) => updateDraft(current.stepId, e.target.value)}
                rows={4}
                className="tf-child-card"
                style={{ display: 'block', width: '100%', marginTop: 'var(--space-2)' }}
              />
            </label>
          ) : null}

          {current.lastResult === 'wrong' && current.shieldUsesRemaining > 0 ? (
            <div role="status" style={{ marginTop: 'var(--space-4)' }}>
              <p>{CHILD_COPY.shieldReady}</p>
              {!focus ? (
                <button
                  type="button"
                  className="tf-child-btn tf-child-btn--soft"
                  disabled={busy}
                  onClick={() =>
                    run(
                      () =>
                        triggerUseShield({
                          occurrenceId,
                          stepId: current.stepId,
                          requestId: newRequestId(),
                        }),
                      CHILD_COPY.shieldUsed,
                    )
                  }
                >
                  Usar escudo
                </button>
              ) : null}
            </div>
          ) : null}

          {!focus && !waiting ? (
            <div className="tf-child-row" style={{ marginTop: 'var(--space-6)' }}>
              <button
                type="button"
                className="tf-child-btn"
                disabled={busy || occurrence.status === 'pendente' || (draft[current.stepId] ?? '').trim() === ''}
                onClick={() =>
                  run(() =>
                    answerStep({
                      occurrenceId,
                      stepId: current.stepId,
                      answer: draft[current.stepId] ?? '',
                      requestId: newRequestId(),
                    }),
                  )
                }
              >
                Concluir etapa
              </button>
            </div>
          ) : null}
        </section>
      ) : null}

      {!focus && !showChoice && current && occurrence.stepOrderMode === 'child' ? (
        <section style={{ marginTop: 'var(--space-4)' }} aria-label="Ordem das etapas">
          <p>VocÃª escolhe a ordem:</p>
          <div className="tf-child-row">
            {occurrence.steps
              .filter((s) => !s.completed && s.stepId !== current.stepId)
              .map((step) => (
                <button
                  key={step.stepId}
                  type="button"
                  className="tf-child-btn tf-child-btn--soft"
                  disabled={busy}
                  onClick={() => {
                    const order = [
                      step.stepId,
                      ...occurrence.steps
                        .filter((s) => s.stepId !== step.stepId)
                        .sort((a, b) => a.position - b.position)
                        .map((s) => s.stepId),
                    ];
                    return run(() => reorderSteps({ occurrenceId, stepOrder: order }));
                  }}
                >
                  Fazer antes: etapa {step.position}
                </button>
              ))}
          </div>
        </section>
      ) : null}

      {!focus && !waiting && !showChoice && !current && occurrence.status === 'emAndamento' ? (
        <button
          type="button"
          className="tf-child-btn"
          style={{ marginTop: 'var(--space-6)' }}
          disabled={busy}
          onClick={() => run(() => submit({ occurrenceId }), CHILD_COPY.waiting)}
        >
          Enviar tarefa
        </button>
      ) : null}

      {!focus && !waiting && occurrence.status !== 'aprovada' && occurrence.status !== 'cancelada' ? (
        <section style={{ marginTop: 'var(--space-8)' }} aria-label="Ajuda">
          {helpConfirm ? (
            <div className="tf-child-card tf-child-card--waiting" role="group" aria-label="Confirmar pedido de ajuda">
              <p>{CHILD_COPY.helpConfirm}</p>
              <div className="tf-child-row">
                <button
                  type="button"
                  className="tf-child-btn"
                  disabled={busy}
                  onClick={() =>
                    run(
                      () => requestHelp({ occurrenceId }),
                      CHILD_COPY.helpSent,
                    ).then(() => setHelpConfirm(false))
                  }
                >
                  Sim, pedir ajuda
                </button>
                <button
                  type="button"
                  className="tf-child-btn tf-child-btn--soft"
                  onClick={() => setHelpConfirm(false)}
                >
                  Continuar tentando
                </button>
              </div>
            </div>
          ) : (
            <div className="tf-child-row">
              <button
                type="button"
                className="tf-child-btn tf-child-btn--soft"
                disabled={busy}
                onClick={() => setHelpConfirm(true)}
              >
                Preciso de ajuda
              </button>
              <button
                type="button"
                className="tf-child-btn tf-child-btn--soft"
                disabled={busy}
                onClick={() => run(() => requestMoreTime({ occurrenceId }), CHILD_COPY.moreTimeSent)}
              >
                Pedir mais tempo
              </button>
            </div>
          )}
        </section>
      ) : null}

      {copy?.tone === 'returned' && occurrence.feedback ? (
        <section className="tf-child-card tf-child-card--returned" style={{ marginTop: 'var(--space-6)' }}>
          <h2>{CHILD_COPY.returned}</h2>
          <p>{occurrence.feedback}</p>
        </section>
      ) : null}
    </div>
  );
}





