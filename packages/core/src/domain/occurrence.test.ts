import { DomainError } from './errors.js';
import { id } from './ids.js';
import {
  applyChosenVersion,
  isLate,
  isUntouched,
  occurrenceFromChoiceGroup,
  occurrenceFromTemplate,
  occurrenceKey,
  occurrenceStepOf,
  reversionPendingOccurrence,
  reversionPendingOccurrences,
} from './occurrence.js';
import { essayStep, quizStep, type QuizStep } from './steps.js';
import { durationMs } from './duration.js';
import { localDate, localTime } from './time.js';
import {
  AT,
  date,
  essayStepId,
  group,
  groupOccurrence,
  occurrence,
  occurrenceId,
  otherTemplateId,
  quizStepId,
  steps,
  template,
  version,
  versionId,
} from './__fixtures__.js';

describe('Occurrence a partir de template', () => {
  it('copia dados da versao e inicia o escudo da etapa', () => {
    const value = occurrenceFromTemplate({
      id: occurrenceId,
      template: template(),
      version: version(),
      localDate: date('2026-03-02'),
      createdAt: AT,
    });

    expect(value.status).toBe('pendente');
    expect(value.source).toEqual({ type: 'template', templateId: template().id });
    expect(value.versionNumber).toBe(1);
    expect(value.steps).toHaveLength(1);
    expect(value.steps[0]).toMatchObject({
      stepId: quizStepId,
      shieldUsesRemaining: 1,
      completed: false,
      attempts: 0,
    });
    expect(value.timer?.state).toBe('notStarted');
    expect(value.stepOrder).toEqual([quizStepId]);
  });

  it('sem escudo no quiz, o contador comeca zerado', () => {
    const noShield = quizStep({
      id: quizStepId,
      question: 'Pergunta',
      correctAnswer: 'certa',
      shieldEnabled: false,
    });
    expect(occurrenceStepOf(noShield).shieldUsesRemaining).toBe(0);
  });

  it('sem gabarito tambem nao inicia escudo', () => {
    const noAnswer: QuizStep = {
      kind: 'quiz',
      id: quizStepId,
      question: 'Pergunta',
      shieldEnabled: false,
    };
    expect(occurrenceStepOf(noAnswer).shieldUsesRemaining).toBe(0);
  });

  it('recusa versao que nao pertence ao template', () => {
    expect(() =>
      occurrenceFromTemplate({
        id: occurrenceId,
        template: template(),
        version: version({ templateId: otherTemplateId }),
        localDate: date('2026-03-02'),
        createdAt: AT,
      }),
    ).toThrow(DomainError);
  });
});

describe('Occurrence de grupo de escolha', () => {
  it('nasce sem template e sem versao, com as opcoes', () => {
    const value = occurrenceFromChoiceGroup({
      id: occurrenceId,
      group: group(),
      localDate: date('2026-03-02'),
      createdAt: AT,
    });

    expect(value.source).toEqual({ type: 'choiceGroup', choiceGroupId: group().id });
    expect(value.templateId).toBeUndefined();
    expect(value.versionNumber).toBeUndefined();
    expect(value.optionTemplateIds).toEqual(group().optionTemplateIds);
    expect(value.steps).toHaveLength(0);
    expect(value.title).toBe('Escolha uma atividade');
  });

  it('escolher fixa template e versao no instante da escolha', () => {
    const chosen = applyChosenVersion(groupOccurrence(), version());
    expect(chosen.templateId).toBe(version().templateId);
    expect(chosen.versionNumber).toBe(1);
    expect(chosen.steps).toHaveLength(1);
    expect(chosen.pointsBase).toBe(10);
    expect(chosen.status).toBe('pendente');
  });

  it('recusa escolher duas vezes, fora do grupo ou depois de comecar', () => {
    const already = applyChosenVersion(groupOccurrence(), version());
    expect(() => applyChosenVersion(already, version())).toThrow(DomainError);

    expect(() =>
      applyChosenVersion(groupOccurrence(), version({ templateId: id<'TemplateId'>('tpl-outside') })),
    ).toThrow(DomainError);

    expect(() =>
      applyChosenVersion(groupOccurrence({ status: 'emAndamento' }), version()),
    ).toThrow(DomainError);
  });

  it('recusa aplicar escolha em ocorrencia de template', () => {
    expect(() => applyChosenVersion(occurrence(), version())).toThrow(DomainError);
  });
});

describe('chave de idempotencia', () => {
  it('usa o grupo, nunca o template vazio', () => {
    expect(
      occurrenceKey({ type: 'choiceGroup', choiceGroupId: group().id }, group().childId, date('2026-03-02')),
    ).toBe('choiceGroup:group-1:child-1:2026-03-02');
  });

  it('distingue template e grupo', () => {
    expect(occurrenceKey({ type: 'template', templateId: template().id }, group().childId, date('2026-03-02'))).toBe(
      'template:tpl-1:child-1:2026-03-02',
    );
  });
});

describe('isUntouched', () => {
  it('reconhece pendente sem escolha e com a ordem original', () => {
    expect(isUntouched(occurrence())).toBe(true);
    expect(isUntouched(groupOccurrence())).toBe(true);
  });

  it('marca como tocada depois de escolher, iniciar ou reordenar', () => {
    expect(isUntouched(applyChosenVersion(groupOccurrence(), version()))).toBe(false);
    expect(isUntouched(occurrence({ status: 'emAndamento' }))).toBe(false);

    const reordered = occurrence({
      stepOrder: [id<'StepId'>('step-2'), quizStepId],
      steps: [
        { stepId: quizStepId, kind: 'quiz', attempts: 0, shieldUsesRemaining: 0, completed: false },
        {
          stepId: id<'StepId'>('step-2'),
          kind: 'essay',
          attempts: 0,
          shieldUsesRemaining: 0,
          completed: false,
        },
      ],
    });
    expect(isUntouched(reordered)).toBe(false);
  });

  it('marca como tocada qualquer espera ou estado final', () => {
    for (const status of ['aguardandoResponsavel', 'aprovada', 'cancelada'] as const) {
      expect(isUntouched(occurrence({ status }))).toBe(false);
    }
  });
});

describe('isLate', () => {
  const today = localDate('2026-03-02');

  it('marca atraso so para pendente e em andamento com dia anterior', () => {
    expect(isLate(occurrence({ status: 'pendente', localDate: date('2026-03-01') }), today)).toBe(true);
    expect(isLate(occurrence({ status: 'emAndamento', localDate: date('2026-03-01') }), today)).toBe(
      true,
    );
  });

  it('nao atrasa no mesmo dia, em espera ou em estado final', () => {
    expect(isLate(occurrence({ status: 'pendente', localDate: today }), today)).toBe(false);
    expect(isLate(occurrence({ status: 'aguardandoResponsavel', localDate: date('2026-03-01') }), today)).toBe(
      false,
    );
    expect(isLate(occurrence({ status: 'aprovada', localDate: date('2026-03-01') }), today)).toBe(false);
    expect(isLate(occurrence({ status: 'cancelada', localDate: date('2026-03-01') }), today)).toBe(false);
  });
});

describe('reversao de versao em ocorrencias futuras', () => {
  const newer = version({ versionNumber: 2, title: 'Novo titulo', pointsBase: 20 });

  it('atualiza apenas pendentes do mesmo template', () => {
    const updated = reversionPendingOccurrence(occurrence(), newer);
    expect(updated.title).toBe('Novo titulo');
    expect(updated.versionNumber).toBe(2);
    expect(updated.pointsBase).toBe(20);

    const started = occurrence({ status: 'emAndamento' });
    expect(reversionPendingOccurrence(started, newer)).toBe(started);
  });

  it('nao atualiza ocorrencia de outro template', () => {
    const other = occurrence({ source: { type: 'template', templateId: otherTemplateId } });
    expect(reversionPendingOccurrence(other, newer)).toBe(other);
  });

  it('nao atualiza pendente que ja foi tocada pela crianca', () => {
    const reordered = occurrence({
      stepOrder: [id<'StepId'>('step-2'), quizStepId],
      steps: [
        { stepId: quizStepId, kind: 'quiz', attempts: 0, shieldUsesRemaining: 0, completed: false },
        {
          stepId: id<'StepId'>('step-2'),
          kind: 'essay',
          attempts: 0,
          shieldUsesRemaining: 0,
          completed: false,
        },
      ],
    });
    expect(reversionPendingOccurrence(reordered, newer)).toBe(reordered);
  });

  it('preserva o passado e atualiza hoje e o futuro', () => {
    const today = localDate('2026-03-02');
    const past = occurrence({ id: occurrenceId, localDate: date('2026-03-01') });
    const present = occurrence({ localDate: today });
    const updated = reversionPendingOccurrences([past, present], newer, today);

    expect(updated[0]?.versionNumber).toBe(1);
    expect(updated[1]?.versionNumber).toBe(2);
  });
});

describe('detalhes opcionais', () => {
  it('copia hora marcada do template e da escolha', () => {
    const scheduled = occurrenceFromTemplate({
      id: occurrenceId,
      template: template(),
      version: version({ scheduledTime: undefined }),
      localDate: date('2026-03-02'),
      createdAt: AT,
    });
    expect(scheduled.scheduledTime).toBeUndefined();

    const timed = occurrenceFromTemplate({
      id: occurrenceId,
      template: template(),
      version: version({ scheduledTime: localTime('08:00') }),
      localDate: date('2026-03-02'),
      createdAt: AT,
    });
    expect(timed.scheduledTime).toBe('08:00');

    const groupTimed = occurrenceFromChoiceGroup({
      id: occurrenceId,
      group: group({ scheduledTime: localTime('09:00') }),
      localDate: date('2026-03-02'),
      createdAt: AT,
    });
    expect(groupTimed.scheduledTime).toBe('09:00');

    const chosen = applyChosenVersion(
      groupOccurrence(),
      version({ scheduledTime: localTime('10:00') }),
    );
    expect(chosen.scheduledTime).toBe('10:00');
  });

  it('etapa dissertativa nao recebe flag de correcao automatica', () => {
    const step = occurrenceStepOf(essayStep({ id: essayStepId, prompt: 'Conte.' }));
    expect(step.autoCorrected).toBeUndefined();
    expect(step.shieldUsesRemaining).toBe(0);
  });

  it('reversao ignora ocorrencia de grupo', () => {
    const grouped = groupOccurrence();
    expect(reversionPendingOccurrence(grouped, version({ versionNumber: 2 }))).toBe(grouped);
  });

  it('escolha sem opcoes declaradas recusa qualquer template', () => {
    const noOptions = groupOccurrence({ optionTemplateIds: undefined });
    expect(() => applyChosenVersion(noOptions, version())).toThrow(DomainError);
  });
});

describe('timer inicial', () => {
  it('segue a duracao da versao', () => {
    const value = occurrenceFromTemplate({
      id: occurrenceId,
      template: template(),
      version: version({ timerLimitMs: undefined }),
      localDate: date('2026-03-02'),
      createdAt: AT,
    });
    expect(value.timer).toBeUndefined();
    expect(durationMs(60_000)).toBe(60_000);
  });

  it('mantem a versao usada na fixture', () => {
    expect(version().id).toBe(versionId);
    expect(steps()).toHaveLength(1);
  });
});
