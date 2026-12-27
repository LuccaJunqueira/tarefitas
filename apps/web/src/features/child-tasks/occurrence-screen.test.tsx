import { fireEvent, render, screen, waitFor } from '@testing-library/react';

jest.mock('next/navigation', () => ({
  usePathname: () => '/meu-dia/o1',
}));

const ok = async (_args: Record<string, unknown>) => ({ data: null });

const mutations = {
  start: jest.fn(ok),
  answerStep: jest.fn(ok),
  useShield: jest.fn(ok),
  chooseOption: jest.fn(ok),
  reorderSteps: jest.fn(ok),
  pauseTimer: jest.fn(ok),
  resumeTimer: jest.fn(ok),
  submit: jest.fn(ok),
  requestHelp: jest.fn(ok),
  requestMoreTime: jest.fn(ok),
};

jest.mock('./api', () => ({
  useGetOccurrenceQuery: () => ({ data: null }),
  useStartMutation: () => [mutations.start, { isLoading: false }],
  useAnswerStepMutation: () => [mutations.answerStep, { isLoading: false }],
  useUseShieldMutation: () => [mutations.useShield, { isLoading: false }],
  useChooseOptionMutation: () => [mutations.chooseOption, { isLoading: false }],
  useReorderStepsMutation: () => [mutations.reorderSteps, { isLoading: false }],
  usePauseTimerMutation: () => [mutations.pauseTimer, { isLoading: false }],
  useResumeTimerMutation: () => [mutations.resumeTimer, { isLoading: false }],
  useSubmitMutation: () => [mutations.submit, { isLoading: false }],
  useRequestHelpMutation: () => [mutations.requestHelp, { isLoading: false }],
  useRequestMoreTimeMutation: () => [mutations.requestMoreTime, { isLoading: false }],
}));

import { FocusProvider } from '@/app/(crianca)/focus-context';
import { OccurrenceScreen } from './occurrence-screen';
import type { ChildOccurrence } from './types';

const occurrence: ChildOccurrence = {
  id: 'o1',
  childId: 'c1',
  localDate: '2026-12-26',
  title: 'Arrumar a mochila',
  scheduledTime: '08:00',
  pointsBase: 10,
  pointsGranted: null,
  status: 'emAndamento',
  waitReason: null,
  round: 1,
  stepOrderMode: 'fixed',
  requiresConfirmation: false,
  feedback: null,
  updatedAt: null,
  timer: { state: 'paused', limitMs: 120_000, accumulatedMs: 0, startedAt: null },
  steps: [
    {
      stepId: 's1',
      position: 1,
      kind: 'quiz',
      autoCorrected: true,
      attempts: 1,
      shieldUsesRemaining: 1,
      completed: false,
      lastAnswer: 'azul',
      lastResult: 'wrong',
    },
  ],
  stepContent: [
    { stepId: 's1', title: 'Qual cor da mochila?', question: null, prompt: null, checklistItems: [] },
  ],
  options: [],
};

function renderScreen(initial = occurrence) {
  return render(
    <FocusProvider>
      <OccurrenceScreen initialOccurrence={initial} />
    </FocusProvider>,
  );
}

describe('OccurrenceScreen', () => {
  it('nunca mostra gabarito e confirma antes de pedir ajuda', async () => {
    renderScreen();
    expect(screen.queryByText(/vermelho/i)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Preciso de ajuda' }));
    expect(screen.getByText(/A tarefa vai ficar aguardando/)).toBeTruthy();
    expect(mutations.requestHelp).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Sim, pedir ajuda' }));
    await waitFor(() => expect(mutations.requestHelp).toHaveBeenCalledWith({ occurrenceId: 'o1' }));
  });

  it('oferece escudo sem revelar alternativas e salva rascunho na sessao', async () => {
    sessionStorage.clear();
    renderScreen();
    expect(screen.getByRole('button', { name: 'Usar escudo' })).toBeTruthy();
    const input = screen.getByLabelText('Sua resposta');
    fireEvent.change(input, { target: { value: 'verde' } });
    expect(sessionStorage.getItem('tf-draft:o1')).toContain('verde');
    fireEvent.click(screen.getByRole('button', { name: 'Concluir etapa' }));
    await waitFor(() =>
      expect(mutations.answerStep).toHaveBeenCalledWith(
        expect.objectContaining({ occurrenceId: 'o1', stepId: 's1', answer: 'verde' }),
      ),
    );
    expect(mutations.answerStep.mock.calls[0]?.[0].requestId).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
    );
  });

  it('modo foco esconde acoes auxiliares', () => {
    renderScreen();
    fireEvent.click(screen.getByRole('button', { name: 'Modo foco' }));
    expect(screen.queryByRole('button', { name: 'Preciso de ajuda' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Usar escudo' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Sair do modo foco' })).toBeTruthy();
  });
});
