import { id } from './ids.js';
import { applyChosenVersion, occurrenceFromChoiceGroup } from './occurrence.js';
import { planReconciliation } from './reconciliation.js';
import { date, group, groupOccurrence, occurrence, template, version } from './__fixtures__.js';

const window = { from: date('2026-03-02'), to: date('2026-03-15') };

describe('planReconciliation', () => {
  it('cria, atualiza, remove e preserva tocada na mesma janela', () => {
    const newer = version({ versionNumber: 2, pointsBase: 20 });
    const monday = occurrence({ id: id<'OccurrenceId'>('occ-mon'), localDate: date('2026-03-02') });
    const tuesday = occurrence({ id: id<'OccurrenceId'>('occ-tue'), localDate: date('2026-03-03') });
    const touched = occurrence({
      id: id<'OccurrenceId'>('occ-touched'),
      localDate: date('2026-03-04'),
      status: 'emAndamento',
    });

    const plan = planReconciliation({
      source: { type: 'template', templateId: template().id },
      childId: monday.childId,
      desiredDates: [date('2026-03-02'), date('2026-03-05')],
      existing: [monday, tuesday, touched],
      window,
      version: newer,
    });

    expect(plan.create).toEqual([date('2026-03-05')]);
    expect(plan.update.map((item) => item.id)).toEqual([monday.id]);
    expect(plan.update[0]?.versionNumber).toBe(2);
    expect(plan.remove).toEqual([tuesday.id]);
    expect(plan.keptTouched.map((item) => item.id)).toEqual([touched.id]);
  });

  it('ignora o passado e ocorrencias de outra origem', () => {
    const past = occurrence({
      id: id<'OccurrenceId'>('occ-past'),
      localDate: date('2026-03-01'),
    });
    const other = occurrence({
      id: id<'OccurrenceId'>('occ-other'),
      localDate: date('2026-03-05'),
      source: { type: 'template', templateId: id<'TemplateId'>('tpl-outro') },
    });

    const plan = planReconciliation({
      source: { type: 'template', templateId: template().id },
      childId: past.childId,
      desiredDates: [date('2026-03-02')],
      existing: [past, other],
      window,
      version: version({ versionNumber: 2 }),
    });

    expect(plan.remove).toEqual([]);
    expect(plan.keptTouched).toEqual([]);
    expect(plan.create).toEqual([date('2026-03-02')]);
  });

  it('nao atualiza versao quando a ocorrencia ja esta na versao desejada', () => {
    const current = occurrence({ versionNumber: 2, localDate: date('2026-03-02') });

    const plan = planReconciliation({
      source: { type: 'template', templateId: template().id },
      childId: current.childId,
      desiredDates: [current.localDate],
      existing: [current],
      window,
      version: version({ versionNumber: 2 }),
    });

    expect(plan.update).toEqual([]);
  });

  it('serve para grupo de escolha, sem versao', () => {
    const groupWindow = { from: date('2026-03-02'), to: date('2026-03-15') };
    const chosen = applyChosenVersion(groupOccurrence(), version());
    const future = occurrenceFromChoiceGroup({
      id: id<'OccurrenceId'>('occ-group-future'),
      group: group(),
      localDate: date('2026-03-09'),
      createdAt: chosen.createdAt,
    });

    const plan = planReconciliation({
      source: { type: 'choiceGroup', choiceGroupId: group().id },
      childId: chosen.childId,
      desiredDates: [chosen.localDate],
      existing: [chosen, future],
      window: groupWindow,
    });

    expect(plan.update).toEqual([]);
    expect(plan.remove).toEqual([future.id]);
    expect(plan.keptTouched).toEqual([]);
  });

  it('ignora data desejada fora da janela', () => {
    const plan = planReconciliation({
      source: { type: 'template', templateId: template().id },
      childId: occurrence().childId,
      desiredDates: [date('2026-02-01')],
      existing: [],
      window,
      version: version({ versionNumber: 2 }),
    });

    expect(plan.create).toEqual([]);
  });
});
