import { createTaskTemplate, nextTaskVersion } from '../domain/task.js';
import { everyNDaysRecurrence, singleRecurrence } from '../domain/recurrence.js';
import { id } from '../domain/ids.js';
import { addMs, localDate, localTime } from '../domain/time.js';
import {
  AT,
  TODAY,
  childId,
  familyId,
  parentId,
  quizStepId,
  steps,
} from '../domain/__fixtures__.js';
import {
  childContext,
  createBasicTask,
  generate,
  parentContext,
  setup,
} from './__fixtures__.js';

function expectCode(result: { ok: boolean; error?: { code: string } }, code: string): void {
  expect(result.ok).toBe(false);
  expect(result.error?.code).toBe(code);
}

describe('CreateTask opcionais', () => {
  it('aceita hora marcada e tarefa sem timer', async () => {
    const { app } = setup();
    const result = await app.CreateTask({
      context: parentContext,
      familyId,
      childId,
      title: 'Sem timer',
      icon: 'i',
      category: 'c',
      steps: steps(),
      stepOrderMode: 'fixed',
      recurrence: singleRecurrence(TODAY),
      startsOn: TODAY,
      scheduledTime: localTime('08:00'),
      requiresConfirmation: false,
      pointsBase: 5,
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.version.scheduledTime).toBe('08:00');
      expect(result.value.version.timerLimitMs).toBeUndefined();
    }
  });
});

describe('EditTask em casos de borda', () => {
  it('editar com texto vazio devolve o erro do dominio', async () => {
    const { app } = setup();
    const { templateId } = await createBasicTask(app);

    expectCode(
      await app.EditTask({
        context: parentContext,
        templateId,
        edits: { title: '   ' },
        timeZone: 'UTC',
      }),
      'INVALID_STEP',
    );
  });

  it('editar tarefa sem versao devolve VERSION_NOT_FOUND', async () => {
    const { app, deps } = setup();
    const semVersao = id<'TemplateId'>('tpl-sem-versao');
    await deps.tasks.saveTemplate(
      createTaskTemplate({
        id: semVersao,
        familyId,
        childId,
        responsibleId: parentId,
        createdAt: AT,
      }),
    );

    expectCode(
      await app.EditTask({
        context: parentContext,
        templateId: semVersao,
        edits: {},
        timeZone: 'UTC',
      }),
      'VERSION_NOT_FOUND',
    );
  });

  it('editar aceita nova ancora e recorrencia', async () => {
    const { app } = setup();
    const { templateId } = await createBasicTask(app);

    const result = await app.EditTask({
      context: parentContext,
      templateId,
      edits: {
        startsOn: localDate('2026-04-01'),
        recurrence: everyNDaysRecurrence(15),
      },
      timeZone: 'UTC',
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.version.recurrence).toEqual(everyNDaysRecurrence(15));
      expect(result.value.version.startsOn).toBe('2026-04-01');
    }
  });

  it('reencontra a ocorrencia tocada na hora de apagar e a preserva', async () => {
    const { app, deps } = setup();
    const { templateId } = await createBasicTask(app, {
      recurrence: singleRecurrence(TODAY),
    });
    const generated = await generate(app);
    const original = generated.created[0]!;

    const occurrences = deps.occurrences;
    const deleteUntouched = occurrences.deleteUntouched.bind(occurrences);
    occurrences.deleteUntouched = async (ids) => {
      const stored = await occurrences.get(original.id);
      if (stored !== undefined) {
        await occurrences.save({ ...stored, status: 'emAndamento' });
      }
      return deleteUntouched(ids);
    };

    const result = await app.EditTask({
      context: parentContext,
      templateId,
      edits: {
        startsOn: localDate('2026-03-09'),
        recurrence: singleRecurrence(localDate('2026-03-09')),
      },
      timeZone: 'UTC',
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.reconciliation.removed).toEqual([]);
    }

    expect(await occurrences.get(original.id)).toBeDefined();
  });
});

describe('CreateChoiceGroup em casos de borda', () => {
  it('aceita hora marcada', async () => {
    const { app } = setup();
    const first = await createBasicTask(app);

    const result = await app.CreateChoiceGroup({
      context: parentContext,
      familyId,
      childId,
      templateIds: [first.templateId],
      recurrence: singleRecurrence(TODAY),
      startsOn: TODAY,
      scheduledTime: localTime('07:00'),
    });

    expect(result.ok && result.value.scheduledTime).toBe('07:00');
  });

  it('recusa grupo vazio ou com mais de tres opcoes', async () => {
    const { app } = setup();
    const first = await createBasicTask(app);
    const second = await createBasicTask(app);
    const third = await createBasicTask(app);
    const fourth = await createBasicTask(app);

    expectCode(
      await app.CreateChoiceGroup({
        context: parentContext,
        familyId,
        childId,
        templateIds: [],
        recurrence: singleRecurrence(TODAY),
        startsOn: TODAY,
      }),
      'INVALID_CHOICE_GROUP',
    );

    expectCode(
      await app.CreateChoiceGroup({
        context: parentContext,
        familyId,
        childId,
        templateIds: [
          first.templateId,
          second.templateId,
          third.templateId,
          fourth.templateId,
        ],
        recurrence: singleRecurrence(TODAY),
        startsOn: TODAY,
      }),
      'INVALID_CHOICE_GROUP',
    );
  });
});

describe('GenerateOccurrences em casos de borda', () => {
  it('respeita janela customizada e ignora template arquivado', async () => {
    const { app, deps } = setup();
    const { templateId } = await createBasicTask(app);

    const short = await generate(app, 3);
    expect(short.created).toHaveLength(3);

    const stored = await deps.tasks.getTemplate(templateId);
    await deps.tasks.saveTemplate({ ...stored!, archivedAt: AT });
    const archived = await generate(app, 3);
    expect(archived.created).toHaveLength(0);
  });

  it('ignora template sem versao', async () => {
    const { app, deps } = setup();
    await deps.tasks.saveTemplate(
      createTaskTemplate({
        id: id<'TemplateId'>('tpl-sem-versao'),
        familyId,
        childId,
        responsibleId: parentId,
        createdAt: AT,
      }),
    );

    expect((await generate(app)).created).toHaveLength(0);
  });

  it('atualiza pendentes quando a versao muda sem reverter antes', async () => {
    const { app, deps } = setup();
    const { templateId } = await createBasicTask(app);
    const first = await generate(app);
    expect(first.created).toHaveLength(14);

    const previous = await deps.tasks.getLatestVersion(templateId);
    const newer = nextTaskVersion(
      previous!,
      { title: 'Versao nova' },
      { id: id<'TaskVersionId'>('ver-2'), modifiedBy: parentId, at: AT },
    );
    await deps.tasks.saveVersion(newer);

    const second = await generate(app);
    expect(second.created).toHaveLength(0);
    expect(second.updated).toHaveLength(14);
    expect(second.updated.every((occurrence) => occurrence.versionNumber === 2)).toBe(true);
  });
});

describe('consultas em casos de borda', () => {
  it('ordena por hora e depois por titulo, inclusive sem hora', async () => {
    const { app } = setup();
    await createBasicTask(app, {
      title: 'B',
      scheduledTime: localTime('09:00'),
      recurrence: singleRecurrence(TODAY),
    });
    await createBasicTask(app, {
      title: 'A',
      scheduledTime: localTime('08:00'),
      recurrence: singleRecurrence(TODAY),
    });
    await createBasicTask(app, {
      title: 'Z',
      scheduledTime: localTime('07:00'),
      recurrence: singleRecurrence(TODAY),
    });
    await createBasicTask(app, {
      title: 'C',
      scheduledTime: localTime('07:00'),
      recurrence: singleRecurrence(TODAY),
    });
    await createBasicTask(app, {
      title: 'Sem hora',
      recurrence: singleRecurrence(TODAY),
    });
    await generate(app);

    const day = await app.GetMyDay({ context: childContext, timeZone: 'UTC' });
    expect(day.ok && day.value.items.map((view) => view.occurrence.title)).toEqual([
      'Sem hora',
      'C',
      'Z',
      'A',
      'B',
    ]);
  });

  it('marca expirado pelo relogio e aceita saldo gasto', async () => {
    const { app, deps } = setup();
    await createBasicTask(app, { recurrence: singleRecurrence(TODAY) });
    const generated = await generate(app);
    const occurrence = generated.created[0]!;

    await app.StartOccurrence({ context: childContext, occurrenceId: occurrence.id });
    await app.AnswerStep({
      context: childContext,
      occurrenceId: occurrence.id,
      stepId: quizStepId,
      answer: '4',
    });
    deps.clock.set(addMs(AT, 61_000));

    const day = await app.GetMyDay({
      context: { ...childContext, at: addMs(AT, 61_000) },
      timeZone: 'UTC',
    });
    expect(day.ok && day.value.items[0]?.isExpired).toBe(true);

    await app.SubmitOccurrence({ context: childContext, occurrenceId: occurrence.id });

    const spent = await app.ComputeBalance({
      context: parentContext,
      childId,
      spent: 3,
    });
    expect(spent.ok && spent.value).toBe(7);

    const fresh = await app.ComputeBalance({ context: parentContext, childId });
    expect(fresh.ok && fresh.value).toBe(10);
  });

  it('meu dia recusa crianca sem identificador', async () => {
    const { app } = setup();
    expectCode(
      await app.GetMyDay({
        context: {
          actor: { role: 'child', memberId: parentId, familyId },
          at: AT,
        },
        timeZone: 'UTC',
      }),
      'INVALID_ACTOR',
    );
  });
});

describe('comandos em casos de borda', () => {
  it('responder ocorrencia de grupo antes de escolher nao encontra etapa', async () => {
    const { app } = setup();
    const first = await createBasicTask(app, { title: 'A' });
    await app.CreateChoiceGroup({
      context: parentContext,
      familyId,
      childId,
      templateIds: [first.templateId],
      recurrence: singleRecurrence(TODAY),
      startsOn: TODAY,
    });
    const generated = await generate(app);
    const group = generated.created.find((occurrence) => occurrence.source.type === 'choiceGroup')!;

    const result = await app.AnswerStep({
      context: childContext,
      occurrenceId: group.id,
      stepId: quizStepId,
      answer: '4',
    });
    expect(result.ok).toBe(false);
  });

  it('relancar escolhe etapas e guarda o feedback', async () => {
    const { app } = setup();
    await createBasicTask(app, {
      recurrence: singleRecurrence(TODAY),
      requiresConfirmation: true,
    });
    const generated = await generate(app);
    const occurrence = generated.created[0]!;
    await app.StartOccurrence({ context: childContext, occurrenceId: occurrence.id });
    await app.AnswerStep({
      context: childContext,
      occurrenceId: occurrence.id,
      stepId: quizStepId,
      answer: '4',
    });
    await app.SubmitOccurrence({ context: childContext, occurrenceId: occurrence.id });

    const result = await app.Relaunch({
      context: parentContext,
      occurrenceId: occurrence.id,
      stepIdsToRedo: [quizStepId],
      feedback: 'Refaca com calma.',
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.occurrence.status).toBe('emAndamento');
      expect(result.value.occurrence.round).toBe(2);
      expect(result.value.occurrence.steps[0]?.completed).toBe(false);
      expect(result.value.occurrence.feedback).toBe('Refaca com calma.');
    }
  });
});
