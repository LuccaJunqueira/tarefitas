import { durationMs } from '../domain/duration.js';
import { DomainError } from '../domain/errors.js';
import { id } from '../domain/ids.js';
import { essayStep, quizStep } from '../domain/steps.js';
import { singleRecurrence, weeklyRecurrence } from '../domain/recurrence.js';
import { localDate, addMs } from '../domain/time.js';
import {
  AT,
  LATER,
  TODAY,
  childId,
  essayStepId,
  familyId,
  otherFamilyId,
  parentId,
  quizStepId,
} from '../domain/__fixtures__.js';
import { occurrenceFromTemplate, type Occurrence } from '../domain/occurrence.js';
import {
  childContext,
  createBasicTask,
  generate,
  parentContext,
  setup,
} from './__fixtures__.js';

function expectCode(result: { ok: boolean; error?: DomainError }, code: string): void {
  expect(result.ok).toBe(false);
  expect(result.error?.code).toBe(code);
}

function item(result: { ok: boolean; value?: { occurrence: Occurrence } }): Occurrence {
  if (!result.ok || result.value === undefined) {
    throw new Error('Esperava sucesso.');
  }
  return result.value.occurrence;
}

describe('CreateTask', () => {
  it('cria template e primeira versao com o responsavel do contexto', async () => {
    const { deps, app } = setup();
    const { templateId, version } = await createBasicTask(app);

    expect(await deps.tasks.getTemplate(templateId)).toMatchObject({
      responsibleId: parentId,
      childId,
    });
    expect(version.versionNumber).toBe(1);
    expect(version.modifiedBy).toBe(parentId);
    expect(await deps.tasks.listVersions(templateId)).toHaveLength(1);
  });

  it('recusa crianca criando tarefa e familia diferente', async () => {
    const { app } = setup();
    const base = {
      familyId,
      childId,
      title: 'Tarefa',
      icon: 'i',
      category: 'c',
      steps: [quizStep({ id: quizStepId, question: 'Pergunta', shieldEnabled: false })],
      stepOrderMode: 'child' as const,
      recurrence: weeklyRecurrence(['mon']),
      startsOn: TODAY,
      requiresConfirmation: false,
      pointsBase: 5,
    };

    const byChild = await app.CreateTask({ ...base, context: childContext });
    expectCode(byChild, 'ROLE_NOT_ALLOWED');

    const wrongFamily = await app.CreateTask({
      ...base,
      context: {
        actor: { role: 'parent', memberId: parentId, familyId: otherFamilyId },
        at: AT,
      },
    });
    expectCode(wrongFamily, 'FAMILY_MISMATCH');
  });

  it('recusa dissertativa sem confirmacao pela fabrica', async () => {
    const { app } = setup();
    const result = await app.CreateTask({
      context: parentContext,
      familyId,
      childId,
      title: 'Dissertativa',
      icon: 'i',
      category: 'c',
      steps: [essayStep({ id: essayStepId, prompt: 'Conte.' })],
      stepOrderMode: 'child',
      recurrence: weeklyRecurrence(['mon']),
      startsOn: TODAY,
      requiresConfirmation: false,
      pointsBase: 5,
    });

    expectCode(result, 'ESSAY_REQUIRES_CONFIRMATION');
  });
});

describe('EditTask e conciliacao', () => {
  it('editar cria a proxima versao e preserva a ancora', async () => {
    const { app } = setup();
    const { templateId } = await createBasicTask(app);

    const result = await app.EditTask({
      context: parentContext,
      templateId,
      edits: { title: 'Novo titulo' },
      timeZone: 'UTC',
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.version.versionNumber).toBe(2);
      expect(result.value.version.startsOn).toBe(TODAY);
      expect(result.value.version.title).toBe('Novo titulo');
    }
  });

  it('editar atualiza ocorrencias futuras intocadas e preserva iniciada', async () => {
    const { app, deps } = setup();
    const { templateId } = await createBasicTask(app);
    const generated = await generate(app);
    const first = generated.created[0]!;

    const started = await app.StartOccurrence({
      context: childContext,
      occurrenceId: first.id,
    });
    expect(started.ok).toBe(true);

    const edited = await app.EditTask({
      context: parentContext,
      templateId,
      edits: { title: 'Atualizada', pointsBase: 20 },
      timeZone: 'UTC',
    });
    expect(edited.ok).toBe(true);

    const stored = await deps.occurrences.listByChild(childId);
    const startedStored = stored.find((occurrence) => occurrence.id === first.id);
    expect(startedStored?.versionNumber).toBe(1);

    const pending = stored.find(
      (occurrence) => occurrence.id !== first.id && occurrence.status === 'pendente',
    );
    expect(pending?.versionNumber).toBe(2);
    expect(pending?.pointsBase).toBe(20);
  });

  it('devolve TASK_NOT_FOUND e respeita papel', async () => {
    const { app } = setup();
    expectCode(
      await app.EditTask({
        context: parentContext,
        templateId: id<'TemplateId'>('nao-existe'),
        edits: {},
        timeZone: 'UTC',
      }),
      'TASK_NOT_FOUND',
    );

    const { templateId } = await createBasicTask(app);
    expectCode(
      await app.EditTask({
        context: childContext,
        templateId,
        edits: {},
        timeZone: 'UTC',
      }),
      'ROLE_NOT_ALLOWED',
    );
  });

  it('mudar ancora e recorrencia apaga intocadas que sairam e cria as novas datas', async () => {
    const { app, deps } = setup();
    const { templateId } = await createBasicTask(app, {
      recurrence: singleRecurrence(TODAY),
    });
    const generated = await generate(app);
    const original = generated.created[0]!;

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
      expect(result.value.reconciliation.removed).toEqual([original.id]);
      expect(result.value.reconciliation.created).toHaveLength(1);
      expect(result.value.reconciliation.created[0]?.localDate).toBe('2026-03-09');
    }

    expect(await deps.occurrences.get(original.id)).toBeUndefined();
  });

  it('mantem a ocorrencia tocada que deixou de ser desejada', async () => {
    const { app } = setup();
    const { templateId } = await createBasicTask(app, {
      recurrence: singleRecurrence(TODAY),
    });
    const generated = await generate(app);
    const touched = generated.created[0]!;
    await app.StartOccurrence({ context: childContext, occurrenceId: touched.id });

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
      expect(result.value.reconciliation.keptTouched.map((item) => item.id)).toEqual([
        touched.id,
      ]);
      expect(result.value.reconciliation.created[0]?.localDate).toBe('2026-03-09');
    }
  });

  it('remove intocada que saiu da recorrencia e atualiza a que ficou', async () => {
    const { app, deps } = setup();
    const { templateId } = await createBasicTask(app, {
      recurrence: weeklyRecurrence(['mon', 'wed']),
    });
    const generated = await generate(app);
    const monday = generated.created.find((item) => item.localDate === '2026-03-02')!;
    const wednesday = generated.created.find((item) => item.localDate === '2026-03-04')!;
    const nextMonday = generated.created.find((item) => item.localDate === '2026-03-09')!;
    const nextWednesday = generated.created.find((item) => item.localDate === '2026-03-11')!;

    const result = await app.EditTask({
      context: parentContext,
      templateId,
      edits: { recurrence: weeklyRecurrence(['mon']), pointsBase: 30 },
      timeZone: 'UTC',
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.reconciliation.removed).toEqual([wednesday.id, nextWednesday.id]);
      expect(result.value.reconciliation.updated.map((item) => item.id)).toEqual([
        monday.id,
        nextMonday.id,
      ]);
      expect(result.value.reconciliation.updated[0]?.versionNumber).toBe(2);
      expect(result.value.reconciliation.updated[0]?.pointsBase).toBe(30);
    }

    expect(await deps.occurrences.get(wednesday.id)).toBeUndefined();
    expect((await deps.occurrences.get(monday.id))?.versionNumber).toBe(2);
  });

  it('nunca alcanca datas passadas', async () => {
    const { app, deps } = setup();
    const { templateId, version } = await createBasicTask(app, {
      recurrence: singleRecurrence(localDate('2026-03-01')),
    });
    const past = occurrenceFromTemplate({
      id: id<'OccurrenceId'>('occ-past'),
      template: (await deps.tasks.getTemplate(templateId))!,
      version,
      localDate: localDate('2026-03-01'),
      createdAt: AT,
    });
    await deps.occurrences.save(past);

    const result = await app.EditTask({
      context: parentContext,
      templateId,
      edits: { recurrence: singleRecurrence(localDate('2026-03-09')) },
      timeZone: 'UTC',
    });

    expect(result.ok).toBe(true);
    expect(await deps.occurrences.get(past.id)).toBe(past);
  });

  it('previa calcula o plano sem gravar versao nem ocorrencias', async () => {
    const { app, deps } = setup();
    const { templateId } = await createBasicTask(app, {
      recurrence: singleRecurrence(TODAY),
    });
    const generated = await generate(app);
    const original = generated.created[0]!;

    const preview = await app.PreviewTaskEdit({
      context: parentContext,
      templateId,
      edits: {
        startsOn: localDate('2026-03-09'),
        recurrence: singleRecurrence(localDate('2026-03-09')),
      },
      timeZone: 'UTC',
    });

    expect(preview.ok).toBe(true);
    if (preview.ok) {
      expect(preview.value.version.versionNumber).toBe(2);
      expect(preview.value.reconciliation.remove).toEqual([original.id]);
      expect(preview.value.reconciliation.create).toEqual([localDate('2026-03-09')]);
    }

    expect(await deps.tasks.listVersions(templateId)).toHaveLength(1);
    expect(await deps.occurrences.get(original.id)).toBe(original);
  });
});

describe('CreateChoiceGroup', () => {
  it('cria grupo com duas opcoes do mesmo responsavel', async () => {
    const { app, deps } = setup();
    const first = await createBasicTask(app, { title: 'A' });
    const second = await createBasicTask(app, { title: 'B' });

    const result = await app.CreateChoiceGroup({
      context: parentContext,
      familyId,
      childId,
      templateIds: [first.templateId, second.templateId],
      recurrence: weeklyRecurrence(['mon']),
      startsOn: TODAY,
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.optionTemplateIds).toHaveLength(2);
      expect(await deps.choiceGroups.listByFamily(familyId)).toHaveLength(1);
    }
  });

  it('recusa opcao inexistente e criacao pela crianca', async () => {
    const { app } = setup();
    const first = await createBasicTask(app);

    expectCode(
      await app.CreateChoiceGroup({
        context: parentContext,
        familyId,
        childId,
        templateIds: [first.templateId, id<'TemplateId'>('nao-existe')],
        recurrence: weeklyRecurrence(['mon']),
        startsOn: TODAY,
      }),
      'TASK_NOT_FOUND',
    );

    expectCode(
      await app.CreateChoiceGroup({
        context: childContext,
        familyId,
        childId,
        templateIds: [first.templateId],
        recurrence: weeklyRecurrence(['mon']),
        startsOn: TODAY,
      }),
      'ROLE_NOT_ALLOWED',
    );
  });
});

describe('GenerateOccurrences', () => {
  it('gera a janela de duas semanas, uma vez por dia, sem duplicar', async () => {
    const { app } = setup();
    await createBasicTask(app);

    const first = await generate(app);
    expect(first.created).toHaveLength(14);
    expect(first.created.every((occurrence) => occurrence.status === 'pendente')).toBe(true);

    const second = await generate(app);
    expect(second.created).toHaveLength(0);
  });

  it('nao gera retroativa e respeita recorencia unica', async () => {
    const { app } = setup();
    await createBasicTask(app, {
      recurrence: singleRecurrence(localDate('2026-03-01')),
    });

    const result = await generate(app);
    expect(result.created).toHaveLength(0);
  });

  it('gera uma ocorrencia por data do grupo', async () => {
    const { app } = setup();
    const first = await createBasicTask(app, { title: 'A' });
    const second = await createBasicTask(app, { title: 'B' });
    await app.CreateChoiceGroup({
      context: parentContext,
      familyId,
      childId,
      templateIds: [first.templateId, second.templateId],
      recurrence: weeklyRecurrence(['mon']),
      startsOn: TODAY,
    });

    const result = await generate(app);
    const groups = result.created.filter((occurrence) => occurrence.source.type === 'choiceGroup');
    expect(groups).toHaveLength(2);
    expect(groups.every((occurrence) => occurrence.templateId === undefined)).toBe(true);
  });
});

async function startedQuiz(app: ReturnType<typeof setup>['app']) {
  await createBasicTask(app);
  const generated = await generate(app);
  const occurrence = generated.created[0]!;
  const started = await app.StartOccurrence({ context: childContext, occurrenceId: occurrence.id });
  return item(started);
}

describe('AnswerStep, SubmitOccurrence e Approve', () => {
  it('resposta certa, envio e pontos, com eventos notificados', async () => {
    const { app, deps } = setup();
    const running = await startedQuiz(app);

    const answered = await app.AnswerStep({
      context: childContext,
      occurrenceId: running.id,
      stepId: quizStepId,
      answer: '4',
    });
    expect(answered.ok).toBe(true);
    expect(item(answered).steps[0]?.completed).toBe(true);

    const submitted = await app.SubmitOccurrence({
      context: childContext,
      occurrenceId: running.id,
    });
    expect(item(submitted).status).toBe('aprovada');
    expect(item(submitted).pointsGranted).toBe(10);
    expect(deps.notifier.events.map((event) => event.type)).toContain('OccurrenceApproved');
    expect(deps.notifier.events.every((event) => event.id !== undefined)).toBe(true);
  });

  it('recusa enviar com etapa pendente', async () => {
    const { app } = setup();
    const running = await startedQuiz(app);
    expectCode(
      await app.SubmitOccurrence({ context: childContext, occurrenceId: running.id }),
      'INCOMPLETE_STEPS',
    );
  });

  it('tempo esgotado permite enviar o que fez', async () => {
    const { app, deps } = setup();
    const running = await startedQuiz(app);
    deps.clock.set(addMs(AT, 61_000));

    const submitted = await app.SubmitOccurrence({
      context: { ...childContext, at: addMs(AT, 61_000) },
      occurrenceId: running.id,
    });
    expect(item(submitted).status).toBe('aprovada');
  });

  it('erro desconhecido de etapa e ocorrencia inexistente', async () => {
    const { app } = setup();
    const running = await startedQuiz(app);

    expectCode(
      await app.AnswerStep({
        context: childContext,
        occurrenceId: running.id,
        stepId: id<'StepId'>('nope'),
        answer: 'x',
      }),
      'STEP_NOT_FOUND',
    );

    expectCode(
      await app.StartOccurrence({
        context: childContext,
        occurrenceId: id<'OccurrenceId'>('nope'),
      }),
      'OCCURRENCE_NOT_FOUND',
    );
  });

  it('dissertativa espera o responsavel e so entao aprova', async () => {
    const { app } = setup();
    await createBasicTask(app, {
      steps: [essayStep({ id: essayStepId, prompt: 'Conte.' })],
      requiresConfirmation: true,
    });
    const generated = await generate(app);
    const occurrence = generated.created[0]!;

    await app.StartOccurrence({ context: childContext, occurrenceId: occurrence.id });
    await app.AnswerStep({
      context: childContext,
      occurrenceId: occurrence.id,
      stepId: essayStepId,
      answer: 'Aprendi muita coisa.',
    });

    const submitted = await app.SubmitOccurrence({
      context: childContext,
      occurrenceId: occurrence.id,
    });
    expect(item(submitted).status).toBe('aguardandoResponsavel');
    expect(item(submitted).waitReason).toBe('dissertativa');

    const approved = await app.Approve({
      context: parentContext,
      occurrenceId: occurrence.id,
    });
    expect(item(approved).status).toBe('aprovada');
  });
});

describe('escudo', () => {
  it('gasta o uso gratis, depois vai para o responsavel e recusa sem saldo', async () => {
    const { app } = setup();
    const running = await startedQuiz(app);

    const first = await app.AnswerStep({
      context: childContext,
      occurrenceId: running.id,
      stepId: quizStepId,
      answer: '5',
    });
    expect(item(first).status).toBe('emAndamento');
    expect(item(first).steps[0]?.shieldUsesRemaining).toBe(0);

    const second = await app.AnswerStep({
      context: childContext,
      occurrenceId: running.id,
      stepId: quizStepId,
      answer: '5',
    });
    expect(item(second).status).toBe('aguardandoResponsavel');
    expect(item(second).waitReason).toBe('respostaIncorreta');

    expectCode(
      await app.UseShield({
        context: childContext,
        occurrenceId: running.id,
        stepId: quizStepId,
      }),
      'SHIELD_NOT_AVAILABLE',
    );

    expectCode(
      await app.Approve({ context: parentContext, occurrenceId: running.id }),
      'INVALID_TRANSITION',
    );
  });

  it('usa o estoque comprado quando existe', async () => {
    const { app, deps } = setup({ shieldInitial: 1 });
    const running = await startedQuiz(app);
    deps.shieldStock.setStock(childId, 1);

    await app.AnswerStep({
      context: childContext,
      occurrenceId: running.id,
      stepId: quizStepId,
      answer: '5',
    });
    await app.AnswerStep({
      context: childContext,
      occurrenceId: running.id,
      stepId: quizStepId,
      answer: '5',
    });

    const used = await app.UseShield({
      context: childContext,
      occurrenceId: running.id,
      stepId: quizStepId,
    });
    expect(item(used).status).toBe('emAndamento');
    expect(deps.shieldStock.available(childId)).toBe(false);
  });
});

describe('ChooseOption, ReorderSteps e timer', () => {
  it('escolhe antes de comecar e fixa a versao', async () => {
    const { app } = setup();
    const first = await createBasicTask(app, { title: 'A' });
    const second = await createBasicTask(app, { title: 'B' });
    await app.CreateChoiceGroup({
      context: parentContext,
      familyId,
      childId,
      templateIds: [first.templateId, second.templateId],
      recurrence: weeklyRecurrence(['mon']),
      startsOn: TODAY,
    });
    const generated = await generate(app);
    const group = generated.created.find((occurrence) => occurrence.source.type === 'choiceGroup')!;

    expectCode(
      await app.StartOccurrence({ context: childContext, occurrenceId: group.id }),
      'INVALID_TRANSITION',
    );

    const chosen = await app.ChooseOption({
      context: childContext,
      occurrenceId: group.id,
      templateId: second.templateId,
    });
    expect(item(chosen).templateId).toBe(second.templateId);
    expect(item(chosen).versionNumber).toBe(1);

    const started = await app.StartOccurrence({
      context: childContext,
      occurrenceId: group.id,
    });
    expect(item(started).status).toBe('emAndamento');
  });

  it('escolher opcao sem versao devolve VERSION_NOT_FOUND', async () => {
    const { app } = setup();
    const first = await createBasicTask(app);
    await app.CreateChoiceGroup({
      context: parentContext,
      familyId,
      childId,
      templateIds: [first.templateId],
      recurrence: weeklyRecurrence(['mon']),
      startsOn: TODAY,
    });
    const generated = await generate(app);
    const group = generated.created.find((occurrence) => occurrence.source.type === 'choiceGroup')!;

    expectCode(
      await app.ChooseOption({
        context: childContext,
        occurrenceId: group.id,
        templateId: id<'TemplateId'>('sem-versao'),
      }),
      'VERSION_NOT_FOUND',
    );
  });

  it('reordena so no modo livre', async () => {
    const { app } = setup();
    const running = await startedQuiz(app);
    const ok = await app.ReorderSteps({
      context: childContext,
      occurrenceId: running.id,
      stepOrder: [quizStepId],
    });
    expect(ok.ok).toBe(true);

    const fixed = await createBasicTask(app, {
      stepOrderMode: 'fixed',
      recurrence: singleRecurrence(TODAY),
    });
    const generated = await generate(app);
    const fixedOccurrence = generated.created.find(
      (occurrence) =>
        occurrence.source.type === 'template' &&
        occurrence.source.templateId === fixed.templateId,
    )!;
    expectCode(
      await app.ReorderSteps({
        context: childContext,
        occurrenceId: fixedOccurrence.id,
        stepOrder: [quizStepId],
      }),
      'INVALID_STEP_ORDER',
    );
  });

  it('pausa e retoma sem cobrar o tempo fora', async () => {
    const { app, deps } = setup();
    const running = await startedQuiz(app);

    const paused = await app.PauseTimer({
      context: { ...childContext, at: addMs(AT, 10_000) },
      occurrenceId: running.id,
      reason: 'appExit',
    });
    expect(item(paused).timer?.state).toBe('paused');

    deps.clock.set(addMs(AT, 50_000));
    const resumed = await app.ResumeTimer({
      context: { ...childContext, at: addMs(AT, 50_000) },
      occurrenceId: running.id,
    });
    expect(item(resumed).timer?.state).toBe('running');
    expect(item(resumed).timer?.accumulatedMs).toBe(10_000);
  });
});

describe('ajuda, tempo extra e cancelamento', () => {
  it('pedido de ajuda espera e responder volta com feedback', async () => {
    const { app } = setup();
    const running = await startedQuiz(app);

    const help = await app.RequestHelp({ context: childContext, occurrenceId: running.id });
    expect(item(help).waitReason).toBe('pedidoDeAjuda');

    const answered = await app.RespondToHelp({
      context: parentContext,
      occurrenceId: running.id,
      feedback: 'Tente de novo.',
    });
    expect(item(answered).status).toBe('emAndamento');
    expect(item(answered).feedback).toBe('Tente de novo.');
    expect(item(answered).round).toBe(1);
    expect(item(answered).steps).toEqual(item(help).steps);
  });

  it('pedido de tempo concede ou nega', async () => {
    const { app } = setup();
    const running = await startedQuiz(app);

    const asked = await app.RequestMoreTime({
      context: childContext,
      occurrenceId: running.id,
    });
    expect(item(asked).waitReason).toBe('pedidoDeTempo');

    const granted = await app.GrantMoreTime({
      context: parentContext,
      occurrenceId: running.id,
      extraMs: 5_000,
    });
    expect(item(granted).timer?.limitMs).toBe(65_000);
    expect(item(granted).status).toBe('emAndamento');

    const running2 = await startedQuiz(app);
    await app.RequestMoreTime({ context: childContext, occurrenceId: running2.id });
    const denied = await app.DenyMoreTime({
      context: parentContext,
      occurrenceId: running2.id,
    });
    expect(item(denied).status).toBe('emAndamento');
  });

  it('cancelar encerra sem pontos', async () => {
    const { app } = setup();
    const running = await startedQuiz(app);
    const cancelled = await app.Cancel({
      context: parentContext,
      occurrenceId: running.id,
    });
    expect(item(cancelled).status).toBe('cancelada');
    expect(item(cancelled).pointsGranted).toBe(0);
  });
});

describe('consultas', () => {
  it('meu dia exige crianca e devolve o dia', async () => {
    const { app } = setup();
    await createBasicTask(app, { recurrence: singleRecurrence(TODAY) });
    await generate(app);

    expectCode(
      await app.GetMyDay({ context: parentContext, timeZone: 'UTC' }),
      'INVALID_ACTOR',
    );

    const day = await app.GetMyDay({ context: childContext, timeZone: 'UTC' });
    expect(day.ok).toBe(true);
    if (day.ok) {
      expect(day.value.date).toBe(TODAY);
      expect(day.value.items).toHaveLength(1);
      expect(day.value.items[0]?.isLate).toBe(false);
    }
  });

  it('painel semanal cobre sete dias para pai e crianca', async () => {
    const { app } = setup();
    await createBasicTask(app, { recurrence: singleRecurrence(TODAY) });
    await generate(app);

    const parent = await app.GetWeeklyPanel({ context: parentContext, timeZone: 'UTC' });
    expect(parent.ok && parent.value.days).toHaveLength(7);
    expect(parent.ok && parent.value.days[0]?.items).toHaveLength(1);

    const child = await app.GetWeeklyPanel({ context: childContext, timeZone: 'UTC' });
    expect(child.ok && child.value.days[0]?.items).toHaveLength(1);
  });

  it('ranking e saldo consideram so aprovadas', async () => {
    const { app } = setup();
    const running = await startedQuiz(app);

    await app.AnswerStep({
      context: childContext,
      occurrenceId: running.id,
      stepId: quizStepId,
      answer: '4',
    });
    await app.SubmitOccurrence({ context: childContext, occurrenceId: running.id });

    const ranking = await app.ComputeRanking({ context: parentContext });
    expect(ranking.ok).toBe(true);
    if (ranking.ok) {
      expect(ranking.value).toEqual([{ childId, points: 10 }]);
    }

    const balance = await app.ComputeBalance({
      context: childContext,
      childId,
      spent: 0,
    });
    expect(balance.ok && balance.value).toBe(10);

    expectCode(
      await app.ComputeBalance({
        context: childContext,
        childId: id<'ChildId'>('outra-crianca'),
      }),
      'ROLE_NOT_ALLOWED',
    );
  });
});

describe('contexto', () => {
  it('mantem o instante da fixture', () => {
    expect(LATER).toBeGreaterThan(AT);
    expect(childId).toBe('child-1');
    expect(durationMs(10_000)).toBe(10_000);
  });
});
