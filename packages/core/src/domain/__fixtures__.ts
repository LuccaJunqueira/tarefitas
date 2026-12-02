import { createChoiceGroup, type ChoiceGroup } from './choice-group.js';
import { durationMs } from './duration.js';
import { id } from './ids.js';
import {
  occurrenceFromChoiceGroup,
  occurrenceFromTemplate,
  type Occurrence,
  type OccurrenceStatus,
  type WaitReason,
} from './occurrence.js';
import { weeklyRecurrence } from './recurrence.js';
import { essayStep, quizStep, type TaskStep } from './steps.js';
import { createTaskTemplate, createTaskVersion, type TaskTemplate, type TaskVersion } from './task.js';
import { instantFromIso, localDate, type Instant, type LocalDate } from './time.js';
import type { ActorRole, CommandContext } from './transition.js';

export const familyId = id<'FamilyId'>('fam-1');
export const otherFamilyId = id<'FamilyId'>('fam-2');
export const parentId = id<'MemberId'>('parent-1');
export const otherParentId = id<'MemberId'>('parent-2');
export const childId = id<'ChildId'>('child-1');
export const otherChildId = id<'ChildId'>('child-2');
export const childMemberId = id<'MemberId'>('member-child-1');
export const templateId = id<'TemplateId'>('tpl-1');
export const otherTemplateId = id<'TemplateId'>('tpl-2');
export const versionId = id<'TaskVersionId'>('ver-1');
export const occurrenceId = id<'OccurrenceId'>('occ-1');
export const quizStepId = id<'StepId'>('step-quiz');
export const essayStepId = id<'StepId'>('step-essay');

export const AT = instantFromIso('2026-03-02T12:00:00.000Z');
export const LATER = instantFromIso('2026-03-02T12:01:00.000Z');
export const TODAY = localDate('2026-03-02');

export function context(role: ActorRole, overrides: Partial<CommandContext> = {}): CommandContext {
  return {
    actor:
      role === 'parent'
        ? { role, memberId: parentId, familyId }
        : { role, memberId: childMemberId, familyId, childId },
    at: AT,
    ...overrides,
  };
}

export function steps(): readonly TaskStep[] {
  return [
    quizStep({
      id: quizStepId,
      question: 'Quanto e 2 + 2?',
      correctAnswer: '4',
      shieldEnabled: true,
    }),
  ];
}

export function version(overrides: Partial<TaskVersion> = {}): TaskVersion {
  return createTaskVersion({
    id: versionId,
    templateId,
    versionNumber: 1,
    title: 'Escovar os dentes',
    icon: 'brush',
    category: 'higiene',
    steps: steps(),
    stepOrderMode: 'child',
    recurrence: weeklyRecurrence(['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']),
    startsOn: TODAY,
    scheduledTime: undefined,
    requiresConfirmation: false,
    pointsBase: 10,
    timerLimitMs: durationMs(60_000),
    modifiedBy: parentId,
    createdAt: AT,
    ...overrides,
  });
}

export function template(overrides: Partial<TaskTemplate> = {}): TaskTemplate {
  return createTaskTemplate({
    id: templateId,
    familyId,
    childId,
    responsibleId: parentId,
    createdAt: AT,
    ...overrides,
  });
}

export function group(overrides: Partial<ChoiceGroup> = {}): ChoiceGroup {
  return createChoiceGroup({
    id: id<'ChoiceGroupId'>('group-1'),
    familyId,
    childId,
    responsibleId: parentId,
    templates: [
      template(),
      template({ id: otherTemplateId, createdAt: AT }),
    ],
    recurrence: weeklyRecurrence(['mon']),
    startsOn: TODAY,
    createdAt: AT,
    ...overrides,
  });
}

export function occurrence(
  overrides: Partial<Occurrence> & {
    status?: OccurrenceStatus;
    waitReason?: WaitReason;
  } = {},
): Occurrence {
  const base = occurrenceFromTemplate({
    id: occurrenceId,
    template: template(),
    version: version(),
    localDate: TODAY,
    createdAt: AT,
  });

  return Object.freeze({ ...base, ...overrides });
}

export function groupOccurrence(overrides: Partial<Occurrence> = {}): Occurrence {
  const base = occurrenceFromChoiceGroup({
    id: occurrenceId,
    group: group(),
    localDate: TODAY,
    createdAt: AT,
  });

  return Object.freeze({ ...base, ...overrides });
}

export function essayVersion(): TaskVersion {
  return version({
    steps: [essayStep({ id: essayStepId, prompt: 'Conte o que aprendeu.' })],
    requiresConfirmation: true,
  });
}

export function instant(value: string): Instant {
  return instantFromIso(value);
}

export function date(value: string): LocalDate {
  return localDate(value);
}
