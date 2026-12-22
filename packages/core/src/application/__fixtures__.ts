import { createApplication, type Application } from './index';
import { createFakeDeps } from './fakes';
import { durationMs } from '../domain/duration';
import { weeklyRecurrence } from '../domain/recurrence';
import type { TaskStep } from '../domain/steps';
import type { Recurrence } from '../domain/recurrence';
import type { TaskDuration } from '../domain/duration';
import type { TaskVersion } from '../domain/task';
import type { LocalTime } from '../domain/time';
import {
  AT,
  TODAY,
  childId,
  familyId,
  parentId,
  steps,
  childMemberId,
} from '../domain/__fixtures__';
import type { CommandContext } from '../domain/transition';

export const parentContext: CommandContext = {
  actor: { role: 'parent', memberId: parentId, familyId },
  at: AT,
};

export const childContext: CommandContext = {
  actor: { role: 'child', memberId: childMemberId, familyId, childId },
  at: AT,
};

export type TestDeps = ReturnType<typeof createFakeDeps>;

export function setup(options: { shieldInitial?: number } = {}): {
  deps: TestDeps;
  app: Application;
} {
  const deps = createFakeDeps({
    now: AT,
    ...(options.shieldInitial === undefined ? {} : { shieldInitial: options.shieldInitial }),
  });
  return { deps, app: createApplication(deps) };
}

export type TaskInput = {
  title?: string;
  steps?: readonly TaskStep[];
  stepOrderMode?: 'fixed' | 'child';
  recurrence?: Recurrence;
  requiresConfirmation?: boolean;
  pointsBase?: number;
  timerLimitMs?: TaskDuration | null;
  scheduledTime?: LocalTime;
  context?: CommandContext;
};

export async function createBasicTask(
  app: Application,
  overrides: TaskInput = {},
): Promise<{ templateId: TaskVersion['templateId']; version: TaskVersion }> {
  const result = await app.CreateTask({
    context: overrides.context ?? parentContext,
    familyId,
    childId,
    title: overrides.title ?? 'Escovar os dentes',
    icon: 'brush',
    category: 'higiene',
    steps: overrides.steps ?? steps(),
    stepOrderMode: overrides.stepOrderMode ?? 'child',
    recurrence:
      overrides.recurrence ??
      weeklyRecurrence(['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']),
    startsOn: TODAY,
    ...(overrides.scheduledTime === undefined
      ? {}
      : { scheduledTime: overrides.scheduledTime }),
    requiresConfirmation: overrides.requiresConfirmation ?? false,
    pointsBase: overrides.pointsBase ?? 10,
    ...(overrides.timerLimitMs === null
      ? {}
      : { timerLimitMs: overrides.timerLimitMs ?? durationMs(60_000) }),
  });

  if (!result.ok) {
    throw new Error(`CreateTask falhou: ${result.error.code} ${result.error.message}`);
  }

  return { templateId: result.value.template.id, version: result.value.version };
}

export async function generate(app: Application, windowDays = 14) {
  const result = await app.GenerateOccurrences({
    context: parentContext,
    timeZone: 'UTC',
    windowDays,
  });
  if (!result.ok) {
    throw new Error('GenerateOccurrences falhou');
  }
  return result.value;
}
