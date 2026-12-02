import { createChoiceGroup } from './choice-group.js';
import { durationMs } from './duration.js';
import { DomainError } from './errors.js';
import { id } from './ids.js';
import { weeklyRecurrence } from './recurrence.js';
import {
  checklistStep,
  essayStep,
  quizStep,
  toChildVisibleStep,
  type QuizStep,
} from './steps.js';
import { createTaskVersion, nextTaskVersion, rescheduledTaskVersion } from './task.js';
import {
  childId,
  date,
  familyId,
  otherChildId,
  otherParentId,
  otherTemplateId,
  parentId,
  steps,
  template,
  templateId,
  version,
  versionId,
} from './__fixtures__.js';

describe('etapas', () => {
  it('checklist exige itens unicos e nao vazios', () => {
    const step = checklistStep({
      id: id<'StepId'>('check'),
      title: 'Mochila',
      items: [
        { id: id<'StepId'>('item-1'), label: 'Caderno' },
        { id: id<'StepId'>('item-2'), label: 'Lapis' },
      ],
    });
    expect(step.items).toHaveLength(2);

    expect(() => checklistStep({ id: id<'StepId'>('check'), title: 'X', items: [] })).toThrow(
      DomainError,
    );
    expect(() =>
      checklistStep({
        id: id<'StepId'>('check'),
        title: 'X',
        items: [
          { id: id<'StepId'>('item-1'), label: 'A' },
          { id: id<'StepId'>('item-1'), label: 'B' },
        ],
      }),
    ).toThrow(DomainError);
  });

  it('quiz com escudo exige gabarito', () => {
    expect(() =>
      quizStep({ id: id<'StepId'>('q'), question: 'Pergunta', shieldEnabled: true }),
    ).toThrow(DomainError);
    expect(() =>
      quizStep({ id: id<'StepId'>('q'), question: 'Pergunta', shieldEnabled: false }),
    ).not.toThrow();
  });

  it('dissertativa exige enunciado', () => {
    expect(() => essayStep({ id: id<'StepId'>('e'), prompt: '   ' })).toThrow(DomainError);
  });
});

describe('visao da crianca', () => {
  const quiz: QuizStep = quizStep({
    id: id<'StepId'>('q'),
    question: 'Quanto e 2 + 2?',
    correctAnswer: '4',
    shieldEnabled: true,
  });

  it('nao expoe o gabarito no tipo', () => {
    const visible = toChildVisibleStep(quiz);
    // @ts-expect-error ChildVisibleStep.nao tem correctAnswer
    const leaked = visible.correctAnswer;
    expect(leaked).toBeUndefined();
  });

  it('nao expoe o gabarito na serializacao', () => {
    const serialized = JSON.stringify(toChildVisibleStep(quiz));
    expect(serialized).not.toContain('correctAnswer');
    expect(serialized).not.toContain('"4"');
    expect(serialized).toContain('hasShield');
  });

  it('sem gabarito nao oferece escudo', () => {
    const visible = toChildVisibleStep(
      quizStep({ id: id<'StepId'>('q2'), question: 'Livre', shieldEnabled: false }),
    );
    expect(visible).toMatchObject({ kind: 'quiz', hasShield: false });
  });
});

describe('TaskVersion', () => {
  it('cria versao valida e congela as etapas', () => {
    const task = version();
    expect(task.versionNumber).toBe(1);
    expect(Object.isFrozen(task)).toBe(true);
    expect(Object.isFrozen(task.steps)).toBe(true);
  });

  it('recusa dissertativa sem confirmacao', () => {
    expect(() =>
      createTaskVersion({
        ...version(),
        steps: [essayStep({ id: id<'StepId'>('essay'), prompt: 'Conte.' })],
        requiresConfirmation: false,
      }),
    ).toThrow(DomainError);
  });

  it('recusa escudo sem gabarito mesmo em objeto montado na mao', () => {
    expect(() =>
      createTaskVersion({
        ...version(),
        steps: [
          {
            kind: 'quiz',
            id: id<'StepId'>('q'),
            question: 'Pergunta',
            shieldEnabled: true,
          },
        ],
      }),
    ).toThrow(DomainError);
  });

  it('recusa etapas repetidas, versao invalida e duracao fora do limite', () => {
    const step = steps()[0]!;
    expect(() => createTaskVersion({ ...version(), steps: [step, step] })).toThrow(DomainError);
    expect(() => createTaskVersion({ ...version(), versionNumber: 0 })).toThrow(DomainError);
    expect(() => createTaskVersion({ ...version(), timerLimitMs: 1 as never })).toThrow(DomainError);
  });

  it('edicao cria a proxima versao e preserva startsOn', () => {
    const previous = version({ startsOn: date('2026-03-02') });
    const next = nextTaskVersion(
      previous,
      { title: 'Novo titulo', steps: steps() },
      { id: id<'TaskVersionId'>('ver-2'), modifiedBy: parentId, at: previous.createdAt },
    );

    expect(next.versionNumber).toBe(2);
    expect(next.startsOn).toBe(previous.startsOn);
    expect(next.title).toBe('Novo titulo');
  });

  it('reschedule muda a ancora e cria nova versao', () => {
    const previous = version();
    const next = rescheduledTaskVersion(previous, {
      id: id<'TaskVersionId'>('ver-2'),
      modifiedBy: parentId,
      at: previous.createdAt,
      startsOn: date('2026-04-01'),
    });

    expect(next.versionNumber).toBe(2);
    expect(next.startsOn).toBe('2026-04-01');
  });

  it('recusa titulo vazio', () => {
    expect(() => createTaskVersion({ ...version(), title: '  ' })).toThrow(DomainError);
  });
});

describe('ChoiceGroup', () => {
  it('aceita de 1 a 3 opcoes distintas', () => {
    const one = createChoiceGroup({
      id: id<'ChoiceGroupId'>('g1'),
      familyId,
      childId,
      responsibleId: parentId,
      templates: [template()],
      recurrence: weeklyRecurrence(['mon']),
      startsOn: date('2026-03-02'),
      createdAt: template().createdAt,
    });
    expect(one.optionTemplateIds).toEqual([templateId]);

    expect(() =>
      createChoiceGroup({
        id: id<'ChoiceGroupId'>('g0'),
        familyId,
        childId,
        responsibleId: parentId,
        templates: [],
        recurrence: weeklyRecurrence(['mon']),
        startsOn: date('2026-03-02'),
        createdAt: template().createdAt,
      }),
    ).toThrow(DomainError);
  });

  it('recusa 4 opcoes, repetidas e de outra crianca', () => {
    const base = {
      id: id<'ChoiceGroupId'>('g'),
      familyId,
      childId,
      responsibleId: parentId,
      recurrence: weeklyRecurrence(['mon']),
      startsOn: date('2026-03-02'),
      createdAt: template().createdAt,
    };

    const four = [
      template({ id: id<'TemplateId'>('t1') }),
      template({ id: id<'TemplateId'>('t2') }),
      template({ id: id<'TemplateId'>('t3') }),
      template({ id: id<'TemplateId'>('t4') }),
    ];
    expect(() => createChoiceGroup({ ...base, templates: four })).toThrow(DomainError);

    const repeated = [template(), template()];
    expect(() => createChoiceGroup({ ...base, templates: repeated })).toThrow(DomainError);

    expect(() =>
      createChoiceGroup({
        ...base,
        templates: [template({ id: otherTemplateId, childId: otherChildId })],
      }),
    ).toThrow(DomainError);

    expect(() =>
      createChoiceGroup({
        ...base,
        templates: [template({ id: otherTemplateId, responsibleId: otherParentId })],
      }),
    ).toThrow(DomainError);
  });
});

describe('TaskTemplate', () => {
  it('recusa identificador vazio', () => {
    expect(() =>
      createTaskVersion({ ...version(), id: id<'TaskVersionId'>('') }),
    ).toThrow(DomainError);
  });

  it('mantem versao e duracao validas', () => {
    const task = version({ timerLimitMs: durationMs(10_000) });
    expect(task.timerLimitMs).toBe(10_000);
    expect(task.id).toBe(versionId);
  });
});
