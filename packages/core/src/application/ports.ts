import type { ChoiceGroup } from '../domain/choice-group.js';
import type { Occurrence } from '../domain/occurrence.js';
import type {
  ChildId,
  ChoiceGroupId,
  FamilyId,
  Id,
  TemplateId,
} from '../domain/ids.js';
import type { Result } from '../domain/result.js';
import type { TaskStep } from '../domain/steps.js';
import type { TaskTemplate, TaskVersion } from '../domain/task.js';
import type { Instant, LocalDate } from '../domain/time.js';
import type { CommandContext } from '../domain/transition.js';

/**
 * Relogio injetado: o dominio nunca le `Date.now()` nem o fuso do processo.
 */
export interface Clock {
  now(): Instant;
}

/**
 * Gerador de identificadores. O caso de uso nao conhece o formato final.
 */
export interface IdGenerator {
  nextId<Kind extends string>(): Id<Kind>;
}

export interface TaskRepository {
  saveTemplate(template: TaskTemplate): Promise<void>;
  getTemplate(id: TemplateId): Promise<TaskTemplate | undefined>;
  listTemplatesByFamily(familyId: FamilyId): Promise<readonly TaskTemplate[]>;
  saveVersion(version: TaskVersion): Promise<void>;
  getVersion(templateId: TemplateId, versionNumber: number): Promise<TaskVersion | undefined>;
  getLatestVersion(templateId: TemplateId): Promise<TaskVersion | undefined>;
  listVersions(templateId: TemplateId): Promise<readonly TaskVersion[]>;
}

export interface ChoiceGroupRepository {
  save(group: ChoiceGroup): Promise<void>;
  get(id: ChoiceGroupId): Promise<ChoiceGroup | undefined>;
  listByFamily(familyId: FamilyId): Promise<readonly ChoiceGroup[]>;
}

export interface OccurrenceRepository {
  save(occurrence: Occurrence): Promise<void>;
  get(id: Occurrence['id']): Promise<Occurrence | undefined>;
  findByKey(key: string): Promise<Occurrence | undefined>;
  /**
   * Remove apenas as ocorrencias que continuam intocadas no momento da
   * operacao e devolve os ids realmente removidos. A implementacao reaplica a
   * regra; nao confie no predicado de quem chamou.
   */
  deleteUntouched(ids: readonly Occurrence['id'][]): Promise<readonly Occurrence['id'][]>;
  listByChildBetween(
    childId: ChildId,
    from: LocalDate,
    to: LocalDate,
  ): Promise<readonly Occurrence[]>;
  listByFamilyBetween(
    familyId: FamilyId,
    from: LocalDate,
    to: LocalDate,
  ): Promise<readonly Occurrence[]>;
  listByFamily(familyId: FamilyId): Promise<readonly Occurrence[]>;
  listByChild(childId: ChildId): Promise<readonly Occurrence[]>;
}

/**
 * Correcao automatica. Devolve so acertou/errou, nunca o gabarito nem mensagem
 * que o revele.
 */
export interface AnswerChecker {
  isCorrect(step: TaskStep, answer: string): boolean;
}

/**
 * Estoque de escudos comprados. O fake fica zerado ate a Etapa 8.
 */
export interface ShieldStock {
  available(childId: ChildId): boolean;
  consume(childId: ChildId): void;
}

export interface Notifier {
  notify(event: import('../domain/events.js').OccurrenceEvent): void;
}

export type ApplicationDeps = {
  readonly clock: Clock;
  readonly ids: IdGenerator;
  readonly tasks: TaskRepository;
  readonly choiceGroups: ChoiceGroupRepository;
  readonly occurrences: OccurrenceRepository;
  readonly answerChecker: AnswerChecker;
  readonly shieldStock: ShieldStock;
  readonly notifier: Notifier;
};

/**
 * Entrada comum de todo comando: ator, instante e o alvo.
 */
export type CommandInput = {
  readonly context: CommandContext;
};

export type OccurrenceResult = Result<{
  readonly occurrence: Occurrence;
  readonly events: readonly import('../domain/events.js').OccurrenceEvent[];
}>;
