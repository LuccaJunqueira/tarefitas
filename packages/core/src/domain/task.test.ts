import { DomainError } from './errors.js';
import { durationMs } from './duration.js';
import { id } from './ids.js';
import { everyNDaysRecurrence, weeklyRecurrence } from './recurrence.js';
import { essayStep, quizStep } from './steps.js';
import {
  createTaskTemplate,
  createTaskVersion,
  nextTaskVersion,
  rescheduledTaskVersion,
  versionStepOrder,
  type TaskVersionInput,
} from './task.js';
import { localDate, localTime } from './time.js';
import {
  AT,
  TODAY,
  childId,
  essayStepId,
  familyId,
  parentId,
  quizStepId,
  template,
  version,
} from './__fixtures__.js';

function input(overrides: Partial<TaskVersionInput> = {}): TaskVersionInput {
  return {
    id: id<'TaskVersionId'>('ver-1'),
    templateId: template().id,
    versionNumber: 1,
    title: 'Escovar os dentes',
    icon: 'brush',
    category: 'higiene',
    steps: [quizStep({ id: quizStepId, question: '2 + 2?', correctAnswer: '4', shieldEnabled: true })],
    stepOrderMode: 'child',
    recurrence: weeklyRecurrence(['mon']),
    startsOn: TODAY,
    requiresConfirmation: false,
    pointsBase: 10,
    timerLimitMs: durationMs(60_000),
    modifiedBy: parentId,
    createdAt: AT,
    ...overrides,
  };
}

describe('TaskTemplate', () => {
  it('congela o template e preserva archivedAt quando informado', () => {
    const created = createTaskTemplate({
      id: id<'TemplateId'>('tpl-1'),
      familyId,
      childId,
      responsibleId: parentId,
      createdAt: AT,
    });
    expect(Object.isFrozen(created)).toBe(true);
    expect(created.archivedAt).toBeUndefined();

    const archived = createTaskTemplate({
      id: id<'TemplateId'>('tpl-1'),
      familyId,
      childId,
      responsibleId: parentId,
      createdAt: AT,
      archivedAt: AT,
    });
    expect(archived.archivedAt).toBe(AT);
  });

  it('recusa identificador vazio', () => {
    expect(() =>
      createTaskTemplate({
        id: id<'TemplateId'>('   '),
        familyId,
        childId,
        responsibleId: parentId,
        createdAt: AT,
      }),
    ).toThrow(DomainError);
  });
});

describe('TaskVersion', () => {
  it('aceita hora marcada e tarefa sem timer', () => {
    const withTime = createTaskVersion(
      input({ scheduledTime: localTime('08:30'), timerLimitMs: undefined }),
    );
    expect(withTime.scheduledTime).toBe('08:30');
    expect(withTime.timerLimitMs).toBeUndefined();

    expect(versionStepOrder(withTime)).toEqual([quizStepId]);
  });

  it('recusa versao invalida e textos vazios', () => {
    expect(() => createTaskVersion(input({ versionNumber: 0 }))).toThrow(DomainError);
    expect(() => createTaskVersion(input({ versionNumber: 1.5 }))).toThrow(DomainError);
    expect(() => createTaskVersion(input({ title: ' ' }))).toThrow(DomainError);
    expect(() => createTaskVersion(input({ icon: ' ' }))).toThrow(DomainError);
    expect(() => createTaskVersion(input({ category: ' ' }))).toThrow(DomainError);
  });

  it('recusa modo de ordem, lista vazia e etapa repetida', () => {
    expect(() => createTaskVersion(input({ stepOrderMode: 'livre' as never }))).toThrow(DomainError);
    expect(() => createTaskVersion(input({ steps: [] }))).toThrow(DomainError);

    const step = quizStep({
      id: quizStepId,
      question: '2 + 2?',
      correctAnswer: '4',
      shieldEnabled: true,
    });
    expect(() => createTaskVersion(input({ steps: [step, step] }))).toThrow(DomainError);
  });

  it('recusa escudo sem gabarito e dissertativa sem confirmacao', () => {
    expect(() =>
      createTaskVersion(
        input({
          steps: [quizStep({ id: quizStepId, question: 'Livre', shieldEnabled: true })],
        }),
      ),
    ).toThrow(DomainError);

    expect(() =>
      createTaskVersion(
        input({
          steps: [essayStep({ id: essayStepId, prompt: 'Conte.' })],
          requiresConfirmation: false,
        }),
      ),
    ).toThrow(DomainError);
  });

  it('editar incrementa a versao e preserva a ancora startsOn', () => {
    const previous = version();
    const next = nextTaskVersion(
      previous,
      { title: 'Titulo novo', pointsBase: 20 },
      { id: id<'TaskVersionId'>('ver-2'), modifiedBy: parentId, at: AT },
    );

    expect(next.versionNumber).toBe(2);
    expect(next.title).toBe('Titulo novo');
    expect(next.pointsBase).toBe(20);
    expect(next.startsOn).toBe(previous.startsOn);
    expect(next.templateId).toBe(previous.templateId);
  });

  it('reagendar muda a ancora e aceita nova recorrencia', () => {
    const previous = version();
    const rescheduled = rescheduledTaskVersion(previous, {
      id: id<'TaskVersionId'>('ver-2'),
      modifiedBy: parentId,
      at: AT,
      startsOn: localDate('2026-04-01'),
      recurrence: everyNDaysRecurrence(15),
    });

    expect(rescheduled.startsOn).toBe('2026-04-01');
    expect(rescheduled.recurrence).toEqual(everyNDaysRecurrence(15));
    expect(rescheduled.versionNumber).toBe(2);

    const withoutRecurrence = rescheduledTaskVersion(previous, {
      id: id<'TaskVersionId'>('ver-3'),
      modifiedBy: parentId,
      at: AT,
      startsOn: localDate('2026-04-02'),
    });
    expect(withoutRecurrence.recurrence).toEqual(previous.recurrence);
    expect(withoutRecurrence.startsOn).toBe('2026-04-02');
  });

  it('propaga erro de data de inicio invalida', () => {
    expect(() =>
      createTaskVersion(input({ startsOn: '2026-02-30' as never })),
    ).toThrow(DomainError);
  });
});
