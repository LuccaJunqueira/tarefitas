import {
  CollectingNotifier,
  FakeAnswerChecker,
  FakeClock,
  FakeShieldStock,
  InMemoryChoiceGroupRepository,
  InMemoryOccurrenceRepository,
  InMemoryTaskRepository,
  SequentialIdGenerator,
} from './fakes.js';
import { occurrenceFromChoiceGroup, occurrenceFromTemplate } from '../domain/occurrence.js';
import { id } from '../domain/ids.js';
import { occurrenceEvent } from '../domain/events.js';
import { quizStep } from '../domain/steps.js';
import {
  AT,
  TODAY,
  childId,
  group,
  groupOccurrence,
  occurrence,
  otherFamilyId,
  parentId,
  steps,
  template,
  version,
} from '../domain/__fixtures__.js';
import { localDate } from '../domain/time.js';

describe('FakeClock', () => {
  it('devolve, define e avanca o instante', () => {
    const clock = new FakeClock(AT);
    expect(clock.now()).toBe(AT);
    clock.advance(1_000);
    expect(clock.now()).toBe(AT + 1_000);
    clock.set(AT);
    expect(clock.now()).toBe(AT);
  });
});

describe('SequentialIdGenerator', () => {
  it('gera identificadores unicos e tipados', () => {
    const ids = new SequentialIdGenerator();
    expect(ids.nextId<'FamilyId'>()).toBe('id-1');
    expect(ids.nextId<'ChildId'>()).toBe('id-2');
  });
});

describe('InMemoryTaskRepository', () => {
  it('guarda template e versoes e devolve a ultima', async () => {
    const repo = new InMemoryTaskRepository();
    await repo.saveTemplate(template());
    await repo.saveVersion(version());
    await repo.saveVersion(version({ versionNumber: 2 }));

    expect(await repo.getTemplate(template().id)).toEqual(template());
    expect(await repo.listTemplatesByFamily(template().familyId)).toHaveLength(1);
    expect(await repo.listTemplatesByFamily(otherFamilyId)).toHaveLength(0);
    expect((await repo.getLatestVersion(template().id))?.versionNumber).toBe(2);
    expect((await repo.getVersion(template().id, 1))?.versionNumber).toBe(1);
    expect(await repo.listVersions(template().id)).toHaveLength(2);
    expect(await repo.getLatestVersion(id<'TemplateId'>('sem-versao'))).toBeUndefined();
  });

  it('substitui a versao de mesmo numero em vez de duplicar', async () => {
    const repo = new InMemoryTaskRepository();
    await repo.saveVersion(version());
    await repo.saveVersion(version({ title: 'Atualizada' }));

    const list = await repo.listVersions(template().id);
    expect(list).toHaveLength(1);
    expect(list[0]?.title).toBe('Atualizada');
  });
});

describe('InMemoryChoiceGroupRepository', () => {
  it('guarda e lista por familia', async () => {
    const repo = new InMemoryChoiceGroupRepository();
    await repo.save(group());
    expect(await repo.get(group().id)).toEqual(group());
    expect(await repo.listByFamily(group().familyId)).toHaveLength(1);
    expect(await repo.listByFamily(otherFamilyId)).toHaveLength(0);
  });
});

describe('InMemoryOccurrenceRepository', () => {
  it('guarda, busca por id e por chave e lista por janela', async () => {
    const repo = new InMemoryOccurrenceRepository();
    const item = occurrence({ localDate: TODAY });
    const other = occurrence({
      id: id<'OccurrenceId'>('occ-2'),
      localDate: TODAY,
      source: { type: 'template', templateId: id<'TemplateId'>('outro') },
    });

    await repo.save(item);
    await repo.save(other);

    expect(await repo.get(item.id)).toEqual(item);
    expect(await repo.findByKey('template:tpl-1:child-1:2026-03-02')).toEqual(item);
    expect(await repo.findByKey('nada')).toBeUndefined();
    expect(await repo.listByChildBetween(childId, TODAY, TODAY)).toHaveLength(2);
    expect(await repo.listByFamilyBetween(group().familyId, TODAY, TODAY)).toHaveLength(2);
    expect(await repo.listByFamily(group().familyId)).toHaveLength(2);
    expect(await repo.listByChild(childId)).toHaveLength(2);
    expect(
      await repo.listByChildBetween(childId, TODAY, TODAY),
    ).toHaveLength(2);
  });

  it('ignora datas fora da janela', async () => {
    const repo = new InMemoryOccurrenceRepository();
    await repo.save(occurrence({ localDate: TODAY }));
    expect(
      await repo.listByChildBetween(childId, localDate('2026-03-03'), TODAY),
    ).toHaveLength(0);
  });

  it('registra a chave da ocorrencia de grupo', async () => {
    const repo = new InMemoryOccurrenceRepository();
    const item = occurrenceFromChoiceGroup({
      id: id<'OccurrenceId'>('occ-g'),
      group: group(),
      localDate: TODAY,
      createdAt: AT,
    });
    await repo.save(item);
    expect(await repo.findByKey('choiceGroup:group-1:child-1:2026-03-02')).toEqual(item);
  });

  it('mantem a ocorrencia de template enderecavel pela fabrica', async () => {
    const repo = new InMemoryOccurrenceRepository();
    const item = occurrenceFromTemplate({
      id: id<'OccurrenceId'>('occ-t'),
      template: template(),
      version: version(),
      localDate: TODAY,
      createdAt: AT,
    });
    await repo.save(item);
    expect(await repo.get(item.id)).toEqual(item);
    expect(groupOccurrence().source.type).toBe('choiceGroup');
  });
});

describe('FakeAnswerChecker', () => {
  const checker = new FakeAnswerChecker();
  const quiz = quizStep({
    id: id<'StepId'>('q'),
    question: 'Quanto e 2 + 2?',
    correctAnswer: '4',
    shieldEnabled: true,
  });

  it('compara sem diferenciar caixa e espacos', () => {
    expect(checker.isCorrect(quiz, ' 4 ')).toBe(true);
    expect(checker.isCorrect(quiz, '5')).toBe(false);
  });

  it('nao revela gabarito ao errar e recusa etapa sem gabarito', () => {
    expect(checker.isCorrect(quiz, 'cinco')).toBe(false);
    expect(
      checker.isCorrect(
        quizStep({ id: id<'StepId'>('q'), question: 'Livre', shieldEnabled: false }),
        'qualquer',
      ),
    ).toBe(false);
    expect(
      checker.isCorrect(
        { kind: 'essay', id: id<'StepId'>('e'), prompt: 'Conte.' },
        'texto',
      ),
    ).toBe(false);
  });
});

describe('FakeShieldStock', () => {
  it('comeca zerado e so fica disponivel com saldo', () => {
    const stock = new FakeShieldStock();
    expect(stock.available(childId)).toBe(false);
    stock.consume(childId);
    expect(stock.available(childId)).toBe(false);

    stock.setStock(childId, 1);
    expect(stock.available(childId)).toBe(true);
    stock.consume(childId);
    expect(stock.available(childId)).toBe(false);
  });

  it('recusa estoque inicial invalido', () => {
    expect(() => new FakeShieldStock(-1)).toThrow();
    expect(() => new FakeShieldStock(1.5)).toThrow();
  });
});

describe('CollectingNotifier', () => {
  it('acumula eventos', () => {
    const notifier = new CollectingNotifier();
    notifier.notify(
      occurrenceEvent({
        occurrenceId: occurrence().id,
        type: 'OccurrenceStarted',
        at: AT,
        actorId: parentId,
        stepId: steps()[0]!.id,
      }),
    );
    expect(notifier.events).toHaveLength(1);
  });
});
