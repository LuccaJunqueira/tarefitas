import { createChoiceGroup } from './choice-group.js';
import { DomainError } from './errors.js';
import { id } from './ids.js';
import { weeklyRecurrence } from './recurrence.js';
import { localTime } from './time.js';
import {
  AT,
  TODAY,
  childId,
  familyId,
  otherChildId,
  otherFamilyId,
  otherParentId,
  otherTemplateId,
  parentId,
  template,
} from './__fixtures__.js';

function groupInput(overrides: Partial<Parameters<typeof createChoiceGroup>[0]> = {}) {
  return {
    id: id<'ChoiceGroupId'>('group-1'),
    familyId,
    childId,
    responsibleId: parentId,
    templates: [template(), template({ id: otherTemplateId })],
    recurrence: weeklyRecurrence(['mon']),
    startsOn: TODAY,
    createdAt: AT,
    ...overrides,
  };
}

describe('ChoiceGroup', () => {
  it('aceita de 1 a 3 opcoes e congela a lista', () => {
    const single = createChoiceGroup(groupInput({ templates: [template()] }));
    expect(single.optionTemplateIds).toEqual([template().id]);
    expect(Object.isFrozen(single.optionTemplateIds)).toBe(true);

    const triple = createChoiceGroup(
      groupInput({
        templates: [
          template(),
          template({ id: otherTemplateId }),
          template({ id: id<'TemplateId'>('tpl-3') }),
        ],
      }),
    );
    expect(triple.optionTemplateIds).toHaveLength(3);
  });

  it('preserva hora marcada quando informada', () => {
    const created = createChoiceGroup(groupInput({ scheduledTime: localTime('07:15') }));
    expect(created.scheduledTime).toBe('07:15');
  });

  it('recusa zero, quatro ou opcoes repetidas', () => {
    expect(() => createChoiceGroup(groupInput({ templates: [] }))).toThrow(DomainError);

    const four = [
      template(),
      template({ id: otherTemplateId }),
      template({ id: id<'TemplateId'>('tpl-3') }),
      template({ id: id<'TemplateId'>('tpl-4') }),
    ];
    expect(() => createChoiceGroup(groupInput({ templates: four }))).toThrow(DomainError);

    expect(() =>
      createChoiceGroup(groupInput({ templates: [template(), template()] })),
    ).toThrow(DomainError);
  });

  it('recusa familia, crianca ou responsavel divergente', () => {
    expect(() =>
      createChoiceGroup(
        groupInput({ templates: [template({ familyId: otherFamilyId })] }),
      ),
    ).toThrow(DomainError);
    expect(() =>
      createChoiceGroup(groupInput({ templates: [template({ childId: otherChildId })] })),
    ).toThrow(DomainError);
    expect(() =>
      createChoiceGroup(groupInput({ templates: [template({ responsibleId: otherParentId })] })),
    ).toThrow(DomainError);
  });

  it('valida recorrencia e data de inicio', () => {
    expect(() =>
      createChoiceGroup(groupInput({ recurrence: { kind: 'weekly', days: [] } as never })),
    ).toThrow(DomainError);
    expect(() =>
      createChoiceGroup(groupInput({ startsOn: '2026-02-30' as never })),
    ).toThrow(DomainError);
  });
});
