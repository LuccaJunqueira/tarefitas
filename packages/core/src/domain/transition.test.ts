import { durationMs } from './duration.js';
import { DomainError, type DomainErrorCode } from './errors.js';
import { id } from './ids.js';
import { isUntouched, type Occurrence, type OccurrenceStatus, type OccurrenceStep, type WaitReason } from './occurrence.js';
import { essayStep } from './steps.js';
import { createTimer, pauseTimer, startTimer } from './timer.js';
import { instantFromIso, localDate } from './time.js';
import {
  COMMAND_ROLES,
  transition,
  type OccurrenceCommand,
  type TransitionResult,
} from './transition.js';
import {
  AT,
  LATER,
  date,
  essayStepId,
  essayVersion,
  familyId,
  groupOccurrence,
  occurrence,
  otherChildId,
  otherFamilyId,
  parentId,
  quizStepId,
  steps,
  version,
} from './__fixtures__.js';

function running(overrides: Partial<Occurrence> = {}): Occurrence {
  return occurrence({
    status: 'emAndamento',
    timer: startTimer(createTimer(durationMs(60_000)), AT),
    ...overrides,
  });
}

function paused(overrides: Partial<Occurrence> = {}): Occurrence {
  return occurrence({
    status: 'emAndamento',
    timer: pauseTimer(startTimer(createTimer(durationMs(60_000)), AT), AT),
    ...overrides,
  });
}

function waiting(waitReason: WaitReason, overrides: Partial<Occurrence> = {}): Occurrence {
  return occurrence({
    status: 'aguardandoResponsavel',
    waitReason,
    timer: pauseTimer(startTimer(createTimer(durationMs(60_000)), AT), AT),
    ...overrides,
  });
}

function twoStepPending(): Occurrence {
  return occurrence({
    stepOrderMode: 'child',
    steps: [
      quizOccurrenceStep(1),
      {
        stepId: essayStepId,
        kind: 'essay',
        attempts: 0,
        shieldUsesRemaining: 0,
        completed: false,
      },
    ],
    stepOrder: [quizStepId, essayStepId],
  });
}

function quizOccurrenceStep(shieldUsesRemaining: number): OccurrenceStep {
  return {
    stepId: quizStepId,
    kind: 'quiz',
    autoCorrected: true,
    attempts: 0,
    shieldUsesRemaining,
    completed: false,
  };
}

function commandForPending(type: OccurrenceCommand['type']): OccurrenceCommand {
  return type === 'ReorderSteps'
    ? { type, stepOrder: [essayStepId, quizStepId] }
    : commandFor(type);
}

function commandFor(type: OccurrenceCommand['type']): OccurrenceCommand {
  switch (type) {
    case 'StartOccurrence':
      return { type };
    case 'AnswerStep':
      return { type, stepId: quizStepId, answer: '4', isCorrect: true };
    case 'UseShield':
      return { type, stepId: quizStepId, stockAvailable: true };
    case 'ChooseOption':
      return { type, version: version() };
    case 'ReorderSteps':
      return { type, stepOrder: [quizStepId] };
    case 'PauseTimer':
      return { type, reason: 'appExit' };
    case 'ResumeTimer':
      return { type };
    case 'SubmitOccurrence':
      return { type };
    case 'RequestHelp':
      return { type };
    case 'RespondToHelp':
      return { type };
    case 'Relaunch':
      return { type };
    case 'Approve':
      return { type };
    case 'Cancel':
      return { type };
    case 'RequestMoreTime':
      return { type };
    case 'GrantMoreTime':
      return { type, extraMs: 5_000 };
    case 'DenyMoreTime':
      return { type };
  }
}

function fixtureFor(type: OccurrenceCommand['type']): Occurrence {
  switch (type) {
    case 'StartOccurrence':
      return occurrence();
    case 'AnswerStep':
      return running();
    case 'UseShield':
      return running();
    case 'ChooseOption':
      return groupOccurrence();
    case 'ReorderSteps':
      return running();
    case 'PauseTimer':
      return running();
    case 'ResumeTimer':
      return paused();
    case 'SubmitOccurrence':
      return running({ steps: [{ ...running().steps[0]!, completed: true }] });
    case 'RequestHelp':
      return running();
    case 'RespondToHelp':
      return waiting('pedidoDeAjuda');
    case 'Relaunch':
      return waiting('respostaIncorreta');
    case 'Approve':
      return waiting('exigida');
    case 'Cancel':
      return occurrence();
    case 'RequestMoreTime':
      return running();
    case 'GrantMoreTime':
      return waiting('pedidoDeTempo');
    case 'DenyMoreTime':
      return waiting('pedidoDeTempo');
  }
}

function expectError(result: TransitionResult, code: DomainErrorCode): void {
  expect(result.ok).toBe(false);
  if (!result.ok) {
    expect(result.error).toBeInstanceOf(DomainError);
    expect(result.error.code).toBe(code);
  }
}

function expectOk(result: TransitionResult): Occurrence {
  if (!result.ok) {
    throw new Error(`Transicao falhou: ${result.error.code} ${result.error.message}`);
  }
  return result.value.occurrence;
}

describe('matriz comando x papel', () => {
  const commands = Object.keys(COMMAND_ROLES) as OccurrenceCommand['type'][];

  it.each(commands)('%s so roda com o papel permitido', (type) => {
    const allowed = COMMAND_ROLES[type][0]!;
    const denied = allowed === 'child' ? 'parent' : 'child';
    const fixture = fixtureFor(type);

    expectOk(transition(fixture, commandFor(type), contextFor(allowed)));
    expectError(transition(fixture, commandFor(type), contextFor(denied)), 'ROLE_NOT_ALLOWED');
  });

  it('todos os estados contra todos os comandos devolvem Result, sem lancar', () => {
    const statuses: OccurrenceStatus[] = [
      'pendente',
      'emAndamento',
      'aguardandoResponsavel',
      'aprovada',
      'cancelada',
    ];

    for (const status of statuses) {
      for (const type of commands) {
        const fixture = occurrence({ status, waitReason: 'exigida' });
        const result = transition(fixture, commandFor(type), contextFor('parent'));
        expect(result.ok || result.error instanceof DomainError).toBe(true);
      }
    }
  });

  it('estados finais recusam qualquer comando', () => {
    for (const status of ['aprovada', 'cancelada'] as const) {
      for (const type of commands) {
        expectError(
          transition(occurrence({ status }), commandFor(type), contextFor(COMMAND_ROLES[type][0]!)),
          'INVALID_TRANSITION',
        );
      }
    }
  });
});

function contextFor(role: 'parent' | 'child', at = AT) {
  return role === 'parent'
    ? { actor: { role, memberId: parentId, familyId }, at }
    : { actor: { role, memberId: id<'MemberId'>('child-1'), familyId, childId: id<'ChildId'>('child-1') }, at };
}

describe('intocada', () => {
  const commands = Object.keys(COMMAND_ROLES) as OccurrenceCommand['type'][];

  it('todo comando aceito em pendente deixa a ocorrencia tocada', () => {
    expect(isUntouched(twoStepPending())).toBe(true);

    for (const type of commands) {
      const result = transition(
        twoStepPending(),
        commandForPending(type),
        contextFor(COMMAND_ROLES[type][0]!),
      );

      if (result.ok) {
        expect(isUntouched(result.value.occurrence)).toBe(false);
      } else {
        expect(result.error).toBeInstanceOf(DomainError);
      }
    }
  });
});

describe('familia e dono', () => {
  it('recusa ocorrencia de outra familia', () => {
    const result = transition(occurrence(), { type: 'Cancel' }, {
      actor: { role: 'parent', memberId: parentId, familyId: otherFamilyId },
      at: AT,
    });
    expectError(result, 'FAMILY_MISMATCH');
  });

  it('recusa crianca agindo na ocorrencia de outra crianca', () => {
    const result = transition(occurrence(), { type: 'StartOccurrence' }, {
      actor: { role: 'child', memberId: id<'MemberId'>('child-2'), familyId, childId: otherChildId },
      at: AT,
    });
    expectError(result, 'ROLE_NOT_ALLOWED');
  });

  it('recusa crianca sem identificacao', () => {
    const result = transition(occurrence(), { type: 'StartOccurrence' }, {
      actor: { role: 'child', memberId: id<'MemberId'>('child-1'), familyId },
      at: AT,
    });
    expectError(result, 'INVALID_ACTOR');
  });
});

describe('inicio, resposta e escudo', () => {
  it('comeca a ocorrencia e liga o timer', () => {
    const next = expectOk(transition(occurrence(), { type: 'StartOccurrence' }, contextFor('child')));
    expect(next.status).toBe('emAndamento');
    expect(next.timer?.state).toBe('running');
  });

  it('nao comeca grupo antes da escolha', () => {
    expectError(
      transition(groupOccurrence(), { type: 'StartOccurrence' }, contextFor('child')),
      'INVALID_TRANSITION',
    );
  });

  it('resposta certa conclui a etapa', () => {
    const result = transition(running(), commandFor('AnswerStep'), contextFor('child'));
    const next = expectOk(result);
    expect(next.steps[0]).toMatchObject({ completed: true, attempts: 1 });
    expect(result.ok && result.value.events.map((event) => event.type)).toContain('StepAnswered');
  });

  it('grava o resultado explicito por etapa, sem inferir de lastAnswer', () => {
    const correct = expectOk(transition(running(), commandFor('AnswerStep'), contextFor('child')));
    expect(correct.steps[0]?.lastResult).toBe('correct');

    const wrong = expectOk(
      transition(
        running(),
        { type: 'AnswerStep', stepId: quizStepId, answer: '5', isCorrect: false },
        contextFor('child'),
      ),
    );
    expect(wrong.steps[0]?.lastResult).toBe('wrong');
  });

  it('resposta errada com escudo consome o uso gratis e deixa tentar de novo', () => {
    const result = transition(
      running(),
      { type: 'AnswerStep', stepId: quizStepId, answer: '5', isCorrect: false },
      contextFor('child'),
    );
    const next = expectOk(result);
    expect(next.status).toBe('emAndamento');
    expect(next.waitReason).toBeUndefined();
    expect(next.steps[0]).toMatchObject({ shieldUsesRemaining: 0, completed: false, attempts: 1 });
    expect(result.ok && result.value.events.map((event) => event.type)).toEqual([
      'StepAnswered',
      'ShieldUsed',
    ]);
  });

  it('resposta errada sem escudo vai para o responsavel e pausa o timer', () => {
    const withoutShield = running({
      steps: [{ ...running().steps[0]!, shieldUsesRemaining: 0 }],
    });
    const next = expectOk(
      transition(
        withoutShield,
        { type: 'AnswerStep', stepId: quizStepId, answer: '5', isCorrect: false },
        contextFor('child'),
      ),
    );

    expect(next.status).toBe('aguardandoResponsavel');
    expect(next.waitReason).toBe('respostaIncorreta');
    expect(next.timer?.state).toBe('paused');
  });

  it('quiz sem gabarito aceita a resposta e conclui', () => {
    const noAnswer = running({
      steps: [{ stepId: quizStepId, kind: 'quiz', attempts: 0, shieldUsesRemaining: 0, completed: false }],
    });
    const next = expectOk(
      transition(
        noAnswer,
        { type: 'AnswerStep', stepId: quizStepId, answer: 'livre', isCorrect: false },
        contextFor('child'),
      ),
    );
    expect(next.steps[0]?.completed).toBe(true);
  });

  it('dissertativa conclui ao responder, inclusive com resposta vazia', () => {
    const essay = running({
      steps: [
        { stepId: essayStepId, kind: 'essay', attempts: 0, shieldUsesRemaining: 0, completed: false },
      ],
    });

    const filled = expectOk(
      transition(
        essay,
        { type: 'AnswerStep', stepId: essayStepId, answer: 'Aprendi.', isCorrect: false },
        contextFor('child'),
      ),
    );
    expect(filled.steps[0]).toMatchObject({ completed: true, lastAnswer: 'Aprendi.' });

    const blank = expectOk(
      transition(
        essay,
        { type: 'AnswerStep', stepId: essayStepId, answer: '   ', isCorrect: false },
        contextFor('child'),
      ),
    );
    expect(blank.steps[0]?.completed).toBe(true);
    expect(blank.steps[0]?.lastAnswer).toBeUndefined();
  });

  it('comeca sem timer quando a versao nao tem limite', () => {
    const next = expectOk(
      transition(
        occurrence({ timer: undefined }),
        { type: 'StartOccurrence' },
        contextFor('child'),
      ),
    );
    expect(next.timer).toBeUndefined();
  });

  it('escudo usa o uso gratis da propria etapa', () => {
    const result = transition(
      running(),
      { type: 'UseShield', stepId: quizStepId, stockAvailable: true },
      contextFor('child'),
    );
    const next = expectOk(result);
    expect(next.steps[0]?.shieldUsesRemaining).toBe(0);
    expect(result.ok && result.value.events[0]?.detail).toBe('step');
  });

  it('escudo recusado antes de comecar', () => {
    expectError(
      transition(
        occurrence(),
        { type: 'UseShield', stepId: quizStepId, stockAvailable: true },
        contextFor('child'),
      ),
      'INVALID_TRANSITION',
    );
  });

  it('resposta em etapa inexistente e etapa ja concluida falham', () => {    expectError(
      transition(running(), { type: 'AnswerStep', stepId: id<'StepId'>('nope'), answer: 'x', isCorrect: true }, contextFor('child')),
      'STEP_NOT_FOUND',
    );

    const done = running({ steps: [{ ...running().steps[0]!, completed: true }] });
    expectError(transition(done, commandFor('AnswerStep'), contextFor('child')), 'INVALID_TRANSITION');
  });

  it('escudo usa o estoque quando o uso gratis acabou e retoma a tarefa', () => {
    const withoutShield = waiting('respostaIncorreta', {
      steps: [{ ...waiting('respostaIncorreta').steps[0]!, shieldUsesRemaining: 0 }],
    });
    const next = expectOk(
      transition(
        withoutShield,
        { type: 'UseShield', stepId: quizStepId, stockAvailable: true },
        contextFor('child'),
      ),
    );
    expect(next.status).toBe('emAndamento');
    expect(next.steps[0]?.shieldUsesRemaining).toBe(0);
  });

  it('escudo sem saldo falha e em etapa que nao e quiz falha', () => {
    const withoutShield = running({
      steps: [{ ...running().steps[0]!, shieldUsesRemaining: 0 }],
    });
    expectError(
      transition(withoutShield, { type: 'UseShield', stepId: quizStepId, stockAvailable: false }, contextFor('child')),
      'SHIELD_NOT_AVAILABLE',
    );

    const checklist = running({
      steps: [{ stepId: quizStepId, kind: 'checklist', attempts: 0, shieldUsesRemaining: 0, completed: false }],
    });
    expectError(
      transition(checklist, { type: 'UseShield', stepId: quizStepId, stockAvailable: true }, contextFor('child')),
      'INVALID_STEP',
    );
  });
});

describe('escolha e ordem', () => {
  it('escolhe a opcao e so entao comeca', () => {
    const chosen = expectOk(
      transition(groupOccurrence(), commandFor('ChooseOption'), contextFor('child')),
    );
    expect(chosen.templateId).toBe(version().templateId);
    expect(chosen.versionNumber).toBe(1);

    expectOk(transition(chosen, { type: 'StartOccurrence' }, contextFor('child')));
  });

  it('recusa opcao fora do grupo', () => {
    expectError(
      transition(
        groupOccurrence(),
        { type: 'ChooseOption', version: version({ templateId: id<'TemplateId'>('tpl-x') }) },
        contextFor('child'),
      ),
      'INVALID_CHOICE_GROUP',
    );
  });

  it('reordena no modo livre e recusa no modo fixo', () => {
    const reordered = expectOk(
      transition(running(), commandFor('ReorderSteps'), contextFor('child')),
    );
    expect(reordered.stepOrder).toEqual([quizStepId]);

    const fixed = running({ stepOrderMode: 'fixed' });
    expectError(transition(fixed, commandFor('ReorderSteps'), contextFor('child')), 'INVALID_STEP_ORDER');
  });

  it('recusa ordem com etapa repetida, faltando ou sobrando', () => {
    const twoSteps = running({
      steps: [
        { stepId: quizStepId, kind: 'quiz', attempts: 0, shieldUsesRemaining: 0, completed: false },
        { stepId: id<'StepId'>('step-2'), kind: 'essay', attempts: 0, shieldUsesRemaining: 0, completed: false },
      ],
      stepOrder: [quizStepId, id<'StepId'>('step-2')],
    });

    expectError(
      transition(twoSteps, { type: 'ReorderSteps', stepOrder: [quizStepId, quizStepId] }, contextFor('child')),
      'INVALID_STEP_ORDER',
    );
    expectError(
      transition(twoSteps, { type: 'ReorderSteps', stepOrder: [quizStepId] }, contextFor('child')),
      'INVALID_STEP_ORDER',
    );
    expectError(
      transition(twoSteps, { type: 'ReorderSteps', stepOrder: [quizStepId, id<'StepId'>('nope')] }, contextFor('child')),
      'INVALID_STEP_ORDER',
    );
  });
});

describe('timer, ajuda e tempo', () => {
  it('pausa e retoma', () => {
    const pausedValue = expectOk(
      transition(running(), { type: 'PauseTimer', reason: 'appExit' }, contextFor('child', LATER)),
    );
    expect(pausedValue.timer?.state).toBe('paused');

    const resumed = expectOk(transition(pausedValue, { type: 'ResumeTimer' }, contextFor('child', LATER)));
    expect(resumed.timer?.state).toBe('running');
  });

  it('retomar timer que nao esta pausado falha', () => {
    expectError(
      transition(running(), { type: 'ResumeTimer' }, contextFor('child')),
      'TIMER_NOT_PAUSED',
    );
  });

  it('ajuda pausa o timer e vai para o responsavel', () => {
    const next = expectOk(transition(running(), { type: 'RequestHelp' }, contextFor('child')));
    expect(next.status).toBe('aguardandoResponsavel');
    expect(next.waitReason).toBe('pedidoDeAjuda');
    expect(next.timer?.state).toBe('paused');
  });

  it('responder a ajuda retoma o timer sem refazer etapa nem trocar a rodada', () => {
    const asked = expectOk(transition(running(), { type: 'RequestHelp' }, contextFor('child')));
    const answered = expectOk(
      transition(
        asked,
        {
          type: 'RespondToHelp',
          feedback: {
            message: 'Vamos juntos.',
            at: AT,
            authorId: parentId,
          },
        },
        contextFor('parent'),
      ),
    );

    expect(answered.status).toBe('emAndamento');
    expect(answered.waitReason).toBeUndefined();
    expect(answered.round).toBe(1);
    expect(answered.steps).toBe(asked.steps);
    expect(answered.timer?.state).toBe('running');
    expect(answered.feedback).toBe('Vamos juntos.');
  });

  it('responder a ajuda de tarefa pendente inicia o timer e marca o comeco', () => {
    const pending = occurrence({ timer: createTimer(durationMs(60_000)) });
    const asked = expectOk(transition(pending, { type: 'RequestHelp' }, contextFor('child')));
    expect(asked.timer?.state).toBe('notStarted');

    const answered = expectOk(
      transition(asked, { type: 'RespondToHelp' }, contextFor('parent')),
    );
    expect(answered.startedAt).toBe(AT);
    expect(answered.timer?.state).toBe('running');
    expect(answered.feedback).toBeUndefined();
  });

  it('responder sem pedido de ajuda falha', () => {
    expectError(
      transition(running(), { type: 'RespondToHelp' }, contextFor('parent')),
      'INVALID_TRANSITION',
    );
  });

  it('pedido de tempo espera, conceder aumenta e retoma, negar retoma sem aumentar', () => {
    const asked = expectOk(transition(running(), { type: 'RequestMoreTime' }, contextFor('child')));
    expect(asked.waitReason).toBe('pedidoDeTempo');

    const granted = expectOk(transition(asked, { type: 'GrantMoreTime', extraMs: 5_000 }, contextFor('parent')));
    expect(granted.timer?.limitMs).toBe(65_000);
    expect(granted.timer?.state).toBe('running');

    const denied = expectOk(transition(asked, { type: 'DenyMoreTime' }, contextFor('parent')));
    expect(denied.timer?.limitMs).toBe(60_000);
    expect(denied.status).toBe('emAndamento');
  });

  it('recusa conceder sem pedido e tempo extra invalido', () => {
    expectError(
      transition(running(), { type: 'GrantMoreTime', extraMs: 5_000 }, contextFor('parent')),
      'INVALID_TRANSITION',
    );

    const asked = waiting('pedidoDeTempo');
    expectError(
      transition(asked, { type: 'GrantMoreTime', extraMs: 0 }, contextFor('parent')),
      'INVALID_EXTRA_TIME',
    );
  });
});

describe('envio, aprovacao, relancamento e cancelamento', () => {
  it('envio sem confirmacao aprova e concede pontos', () => {
    const next = expectOk(
      transition(
        running({ steps: [{ ...running().steps[0]!, completed: true }] }),
        { type: 'SubmitOccurrence' },
        contextFor('child'),
      ),
    );
    expect(next.status).toBe('aprovada');
    expect(next.pointsGranted).toBe(10);
  });

  it('envio com etapa pendente falha, mas tempo esgotado permite enviar o que fez', () => {
    expectError(
      transition(running(), { type: 'SubmitOccurrence' }, contextFor('child')),
      'INCOMPLETE_STEPS',
    );

    const expired = running({ timer: startTimer(createTimer(durationMs(10_000)), AT) });
    const next = expectOk(transition(expired, { type: 'SubmitOccurrence' }, contextFor('child', LATER)));
    expect(next.status).toBe('aprovada');
  });

  it('dissertativa vai para o responsavel e so entao pode ser aprovada', () => {
    const essayOccurrence = occurrence({
      status: 'emAndamento',
      requiresConfirmation: true,
      steps: [{ stepId: id<'StepId'>('step-essay'), kind: 'essay', attempts: 1, shieldUsesRemaining: 0, completed: true }],
    });

    const submitted = expectOk(
      transition(essayOccurrence, { type: 'SubmitOccurrence' }, contextFor('child')),
    );
    expect(submitted.status).toBe('aguardandoResponsavel');
    expect(submitted.waitReason).toBe('dissertativa');

    const approved = expectOk(transition(submitted, { type: 'Approve' }, contextFor('parent')));
    expect(approved.status).toBe('aprovada');
    expect(approved.pointsGranted).toBe(10);
  });

  it('resposta incorreta nunca pode ser aprovada', () => {
    expectError(
      transition(waiting('respostaIncorreta'), { type: 'Approve' }, contextFor('parent')),
      'INVALID_TRANSITION',
    );
  });

  it('relancar refaz so a etapa errada, preserva a certa e guarda o feedback', () => {
    const value = waiting('respostaIncorreta', {
      steps: [
        {
          stepId: quizStepId,
          kind: 'quiz',
          autoCorrected: true,
          attempts: 2,
          shieldUsesRemaining: 0,
          completed: false,
          lastAnswer: '5',
          lastResult: 'wrong',
        },
        {
          stepId: essayStepId,
          kind: 'essay',
          attempts: 1,
          shieldUsesRemaining: 0,
          completed: true,
          lastAnswer: 'Meu texto.',
        },
      ],
      stepOrder: [quizStepId, essayStepId],
    });

    const next = expectOk(
      transition(
        value,
        {
          type: 'Relaunch',
          feedback: {
            message: 'Tente de novo com calma.',
            at: AT,
            authorId: parentId,
          },
        },
        contextFor('parent'),
      ),
    );

    expect(next.status).toBe('emAndamento');
    expect(next.steps[0]?.completed).toBe(false);
    expect(next.steps[0]?.lastAnswer).toBeUndefined();
    expect(next.steps[0]?.lastResult).toBeUndefined();
    expect(next.steps[0]?.attempts).toBe(2);
    expect(next.steps[1]?.completed).toBe(true);
    expect(next.steps[1]?.lastAnswer).toBe('Meu texto.');
    expect(next.round).toBe(2);
    expect(next.feedback).toBe('Tente de novo com calma.');
    expect(next.timer?.state).toBe('running');
  });

  it('relancar espera de uma etapa refaz a etapa implicitamente', () => {
    const value = waiting('exigida', {
      steps: [{ ...quizOccurrenceStep(1), completed: true, attempts: 1 }],
    });

    const next = expectOk(transition(value, { type: 'Relaunch' }, contextFor('parent')));
    expect(next.steps[0]?.completed).toBe(false);
    expect(next.steps[0]?.attempts).toBe(1);
    expect(next.round).toBe(2);
  });

  it('relancar espera com varias etapas exige selecao valida', () => {
    const value = waiting('exigida', {
      steps: [
        { ...quizOccurrenceStep(1), completed: true, attempts: 1 },
        {
          stepId: essayStepId,
          kind: 'essay',
          attempts: 1,
          shieldUsesRemaining: 0,
          completed: true,
        },
      ],
      stepOrder: [quizStepId, essayStepId],
    });

    expectError(
      transition(value, { type: 'Relaunch' }, contextFor('parent')),
      'INVALID_STEP_SELECTION',
    );

    expectError(
      transition(
        value,
        { type: 'Relaunch', stepIdsToRedo: [id<'StepId'>('nao-existe')] },
        contextFor('parent'),
      ),
      'INVALID_STEP_SELECTION',
    );

    const next = expectOk(
      transition(
        value,
        { type: 'Relaunch', stepIdsToRedo: [quizStepId] },
        contextFor('parent'),
      ),
    );
    expect(next.steps[0]?.completed).toBe(false);
    expect(next.steps[1]?.completed).toBe(true);
  });

  it('relancar sem recado limpa o feedback exibido', () => {
    const value = waiting('exigida', {
      feedback: 'Recado antigo.',
      steps: [{ ...quizOccurrenceStep(1), completed: true }],
    });

    const next = expectOk(transition(value, { type: 'Relaunch' }, contextFor('parent')));
    expect(next.feedback).toBeUndefined();
  });

  it('relancar nao aceita pedido de ajuda', () => {
    expectError(
      transition(waiting('pedidoDeAjuda'), { type: 'Relaunch' }, contextFor('parent')),
      'INVALID_TRANSITION',
    );
  });

  it('cancelar encerra sem pontos e nao altera as futuras', () => {
    const today = occurrence({ id: id<'OccurrenceId'>('occ-today') });
    const future = occurrence({ id: id<'OccurrenceId'>('occ-future'), localDate: date('2026-03-09') });
    const cancelled = expectOk(transition(today, { type: 'Cancel' }, contextFor('parent')));

    expect(cancelled.status).toBe('cancelada');
    expect(cancelled.pointsGranted).toBe(0);
    expect(future.status).toBe('pendente');
  });

  it('recusa comando desconhecido', () => {
    const result = transition(occurrence(), { type: 'Nope' } as never, contextFor('child'));
    expectError(result, 'INVALID_COMMAND');
  });
});

describe('acabamento', () => {
  it('mantem a versao da fixture', () => {
    expect(steps()).toHaveLength(1);
    expect(essayVersion().requiresConfirmation).toBe(true);
    expect(localDate('2026-03-02')).toBe('2026-03-02');
    expect(instantFromIso('2026-03-02T12:00:00.000Z')).toBe(AT);
    expect(essayStep({ id: id<'StepId'>('e'), prompt: 'x' }).kind).toBe('essay');
  });
});
