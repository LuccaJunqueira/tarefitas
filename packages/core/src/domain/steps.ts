import { DomainError } from './errors.js';
import type { StepId } from './ids.js';

export type StepKind = 'checklist' | 'quiz' | 'essay';

export type ChecklistItem = {
  readonly id: StepId;
  readonly label: string;
};

export type ChecklistStep = {
  readonly kind: 'checklist';
  readonly id: StepId;
  readonly title: string;
  readonly items: readonly ChecklistItem[];
};

export type QuizStep = {
  readonly kind: 'quiz';
  readonly id: StepId;
  readonly question: string;
  /** Opcional: sem gabarito nao ha dica, escudo nem correcao automatica. */
  readonly correctAnswer?: string;
  readonly shieldEnabled: boolean;
};

export type EssayStep = {
  readonly kind: 'essay';
  readonly id: StepId;
  readonly prompt: string;
};

export type TaskStep = ChecklistStep | QuizStep | EssayStep;

export type ChildVisibleStep =
  | {
      readonly kind: 'checklist';
      readonly id: StepId;
      readonly title: string;
      readonly items: readonly ChecklistItem[];
    }
  | {
      readonly kind: 'quiz';
      readonly id: StepId;
      readonly question: string;
      readonly hasShield: boolean;
    }
  | {
      readonly kind: 'essay';
      readonly id: StepId;
      readonly prompt: string;
    };

function assertNonEmpty(value: string, field: string): void {
  if (value.trim() === '') {
    throw new DomainError('INVALID_STEP', `${field} nao pode ficar vazio.`);
  }
}

export function checklistStep(input: {
  id: StepId;
  title: string;
  items: readonly ChecklistItem[];
}): ChecklistStep {
  assertNonEmpty(String(input.id), 'Identificador da etapa');
  assertNonEmpty(input.title, 'Titulo da etapa');

  if (input.items.length === 0) {
    throw new DomainError('INVALID_STEP', 'Checklist precisa de pelo menos um item.');
  }

  const ids = new Set(input.items.map((item) => item.id));
  if (ids.size !== input.items.length) {
    throw new DomainError('INVALID_STEP', 'Itens do checklist precisam ter identificadores unicos.');
  }

  for (const item of input.items) {
    assertNonEmpty(String(item.id), 'Identificador do item');
    assertNonEmpty(item.label, 'Texto do item');
  }

  return Object.freeze({
    kind: 'checklist' as const,
    id: input.id,
    title: input.title,
    items: Object.freeze(input.items.map((item) => Object.freeze({ ...item }))),
  });
}

export function quizStep(input: {
  id: StepId;
  question: string;
  correctAnswer?: string;
  shieldEnabled: boolean;
}): QuizStep {
  assertNonEmpty(String(input.id), 'Identificador da etapa');
  assertNonEmpty(input.question, 'Pergunta');

  const answer = input.correctAnswer?.trim();
  if (input.shieldEnabled && (answer === undefined || answer === '')) {
    throw new DomainError('SHIELD_WITHOUT_ANSWER', 'Escudo exige gabarito no passo de quiz.');
  }

  return Object.freeze({
    kind: 'quiz' as const,
    id: input.id,
    question: input.question,
    ...(answer === undefined || answer === '' ? {} : { correctAnswer: answer }),
    shieldEnabled: input.shieldEnabled,
  });
}

export function essayStep(input: { id: StepId; prompt: string }): EssayStep {
  assertNonEmpty(String(input.id), 'Identificador da etapa');
  assertNonEmpty(input.prompt, 'Enunciado da dissertativa');

  return Object.freeze({
    kind: 'essay' as const,
    id: input.id,
    prompt: input.prompt,
  });
}

export function hasCorrectAnswer(step: QuizStep): boolean {
  return step.correctAnswer !== undefined && step.correctAnswer !== '';
}

export function shieldStartsEnabled(step: QuizStep): boolean {
  return step.shieldEnabled && hasCorrectAnswer(step);
}

export function toChildVisibleStep(step: TaskStep): ChildVisibleStep {
  switch (step.kind) {
    case 'checklist':
      return Object.freeze({
        kind: 'checklist' as const,
        id: step.id,
        title: step.title,
        items: step.items,
      });
    case 'quiz':
      return Object.freeze({
        kind: 'quiz' as const,
        id: step.id,
        question: step.question,
        hasShield: shieldStartsEnabled(step),
      });
    case 'essay':
      return Object.freeze({
        kind: 'essay' as const,
        id: step.id,
        prompt: step.prompt,
      });
  }
}
