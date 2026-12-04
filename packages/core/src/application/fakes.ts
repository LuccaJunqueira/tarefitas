import type { ChoiceGroup } from '../domain/choice-group.js';
import { id, type ChildId, type ChoiceGroupId, type Id, type TemplateId } from '../domain/ids.js';
import type { Occurrence } from '../domain/occurrence.js';
import { isUntouched, occurrenceKey } from '../domain/occurrence.js';
import type { OccurrenceEvent } from '../domain/events.js';
import { daysBetween, type Instant, type LocalDate } from '../domain/time.js';
import type { TaskStep } from '../domain/steps.js';
import type { TaskTemplate, TaskVersion } from '../domain/task.js';
import type {
  AnswerChecker,
  ChoiceGroupRepository,
  Clock,
  IdGenerator,
  Notifier,
  OccurrenceRepository,
  ShieldStock,
  TaskRepository,
} from './ports.js';

function inWindow(date: LocalDate, from: LocalDate, to: LocalDate): boolean {
  return daysBetween(from, date) >= 0 && daysBetween(date, to) >= 0;
}

export class FakeClock implements Clock {
  constructor(private current: Instant) {}

  now(): Instant {
    return this.current;
  }

  set(value: Instant): void {
    this.current = value;
  }

  advance(milliseconds: number): void {
    this.current = (this.current + milliseconds) as Instant;
  }
}

export class SequentialIdGenerator implements IdGenerator {
  private counter = 0;

  nextId<Kind extends string>(): Id<Kind> {
    this.counter += 1;
    return id<Kind>(`id-${this.counter}`);
  }
}

export class InMemoryTaskRepository implements TaskRepository {
  private readonly templates = new Map<TemplateId, TaskTemplate>();
  private readonly versions = new Map<string, TaskVersion[]>();

  async saveTemplate(template: TaskTemplate): Promise<void> {
    this.templates.set(template.id, template);
  }

  async getTemplate(templateId: TemplateId): Promise<TaskTemplate | undefined> {
    return this.templates.get(templateId);
  }

  async listTemplatesByFamily(familyId: TaskTemplate['familyId']): Promise<readonly TaskTemplate[]> {
    return [...this.templates.values()].filter((template) => template.familyId === familyId);
  }

  async saveVersion(version: TaskVersion): Promise<void> {
    const list = this.versions.get(version.templateId) ?? [];
    const index = list.findIndex((item) => item.versionNumber === version.versionNumber);
    if (index >= 0) {
      list[index] = version;
    } else {
      list.push(version);
    }
    list.sort((left, right) => left.versionNumber - right.versionNumber);
    this.versions.set(version.templateId, list);
  }

  async getVersion(
    templateId: TemplateId,
    versionNumber: number,
  ): Promise<TaskVersion | undefined> {
    return this.versions.get(templateId)?.find((item) => item.versionNumber === versionNumber);
  }

  async getLatestVersion(templateId: TemplateId): Promise<TaskVersion | undefined> {
    const list = this.versions.get(templateId);
    return list === undefined || list.length === 0 ? undefined : list[list.length - 1];
  }

  async listVersions(templateId: TemplateId): Promise<readonly TaskVersion[]> {
    return this.versions.get(templateId) ?? [];
  }
}

export class InMemoryChoiceGroupRepository implements ChoiceGroupRepository {
  private readonly groups = new Map<ChoiceGroupId, ChoiceGroup>();

  async save(group: ChoiceGroup): Promise<void> {
    this.groups.set(group.id, group);
  }

  async get(groupId: ChoiceGroupId): Promise<ChoiceGroup | undefined> {
    return this.groups.get(groupId);
  }

  async listByFamily(familyId: ChoiceGroup['familyId']): Promise<readonly ChoiceGroup[]> {
    return [...this.groups.values()].filter((group) => group.familyId === familyId);
  }
}

export class InMemoryOccurrenceRepository implements OccurrenceRepository {
  private readonly items = new Map<Occurrence['id'], Occurrence>();
  private readonly keys = new Map<string, Occurrence['id']>();

  async save(occurrence: Occurrence): Promise<void> {
    this.items.set(occurrence.id, occurrence);
    this.keys.set(
      occurrenceKey(occurrence.source, occurrence.childId, occurrence.localDate),
      occurrence.id,
    );
  }

  async get(occurrenceId: Occurrence['id']): Promise<Occurrence | undefined> {
    return this.items.get(occurrenceId);
  }

  async findByKey(key: string): Promise<Occurrence | undefined> {
    const occurrenceId = this.keys.get(key);
    return occurrenceId === undefined ? undefined : this.items.get(occurrenceId);
  }

  async deleteUntouched(
    occurrenceIds: readonly Occurrence['id'][],
  ): Promise<readonly Occurrence['id'][]> {
    const removed: Occurrence['id'][] = [];

    for (const occurrenceId of occurrenceIds) {
      const occurrence = this.items.get(occurrenceId);
      if (occurrence === undefined || !isUntouched(occurrence)) {
        continue;
      }

      this.items.delete(occurrenceId);
      this.keys.delete(
        occurrenceKey(occurrence.source, occurrence.childId, occurrence.localDate),
      );
      removed.push(occurrenceId);
    }

    return Object.freeze(removed);
  }

  async listByChildBetween(
    childId: ChildId,
    from: LocalDate,
    to: LocalDate,
  ): Promise<readonly Occurrence[]> {
    return [...this.items.values()]
      .filter((item) => item.childId === childId && inWindow(item.localDate, from, to))
      .sort((left, right) => String(left.localDate).localeCompare(String(right.localDate)));
  }

  async listByFamilyBetween(
    familyId: Occurrence['familyId'],
    from: LocalDate,
    to: LocalDate,
  ): Promise<readonly Occurrence[]> {
    return [...this.items.values()].filter(
      (item) => item.familyId === familyId && inWindow(item.localDate, from, to),
    );
  }

  async listByFamily(familyId: Occurrence['familyId']): Promise<readonly Occurrence[]> {
    return [...this.items.values()].filter((item) => item.familyId === familyId);
  }

  async listByChild(childId: ChildId): Promise<readonly Occurrence[]> {
    return [...this.items.values()].filter((item) => item.childId === childId);
  }
}

export class FakeAnswerChecker implements AnswerChecker {
  isCorrect(step: TaskStep, answer: string): boolean {
    if (
      step.kind !== 'quiz' ||
      step.correctAnswer === undefined ||
      step.correctAnswer.trim() === ''
    ) {
      return false;
    }

    return step.correctAnswer.trim().toLowerCase() === answer.trim().toLowerCase();
  }
}

/**
 * Estoque zerado por padrao. A Etapa 8 injeta a implementacao real.
 */
export class FakeShieldStock implements ShieldStock {
  private readonly stock = new Map<ChildId, number>();

  constructor(initial = 0) {
    if (!Number.isInteger(initial) || initial < 0) {
      throw new Error('Estoque inicial precisa ser inteiro nao negativo.');
    }
  }

  setStock(childId: ChildId, quantity: number): void {
    this.stock.set(childId, quantity);
  }

  available(childId: ChildId): boolean {
    return (this.stock.get(childId) ?? 0) > 0;
  }

  consume(childId: ChildId): void {
    const current = this.stock.get(childId) ?? 0;
    this.stock.set(childId, Math.max(0, current - 1));
  }
}

export class CollectingNotifier implements Notifier {
  readonly events: OccurrenceEvent[] = [];

  notify(event: OccurrenceEvent): void {
    this.events.push(event);
  }
}

export function createFakeDeps(options: {
  readonly now: Instant;
  readonly shieldInitial?: number;
}): {
  clock: FakeClock;
  ids: SequentialIdGenerator;
  tasks: InMemoryTaskRepository;
  choiceGroups: InMemoryChoiceGroupRepository;
  occurrences: InMemoryOccurrenceRepository;
  answerChecker: FakeAnswerChecker;
  shieldStock: FakeShieldStock;
  notifier: CollectingNotifier;
} {
  return {
    clock: new FakeClock(options.now),
    ids: new SequentialIdGenerator(),
    tasks: new InMemoryTaskRepository(),
    choiceGroups: new InMemoryChoiceGroupRepository(),
    occurrences: new InMemoryOccurrenceRepository(),
    answerChecker: new FakeAnswerChecker(),
    shieldStock: new FakeShieldStock(options.shieldInitial ?? 0),
    notifier: new CollectingNotifier(),
  };
}
