import type { Weekday } from '@tarefitas/core';

export type RecurrenceKind = 'single' | 'weekly' | 'every_n_days';

export type TaskFormStep =
  | {
      readonly key: string;
      readonly kind: 'checklist';
      readonly title: string;
      readonly items: readonly { readonly key: string; readonly label: string }[];
    }
  | {
      readonly key: string;
      readonly kind: 'quiz';
      readonly question: string;
      readonly correctAnswer: string;
      readonly shieldEnabled: boolean;
    }
  | {
      readonly key: string;
      readonly kind: 'essay';
      readonly prompt: string;
    };

export type TaskFormState = {
  readonly childId: string;
  readonly title: string;
  readonly icon: string;
  readonly category: string;
  readonly stepOrderMode: 'fixed' | 'child';
  readonly recurrenceKind: RecurrenceKind;
  readonly dueDate: string;
  readonly weekdays: readonly Weekday[];
  readonly intervalDays: 15 | 30;
  readonly startsOn: string;
  readonly scheduledTime: string;
  readonly requiresConfirmation: boolean;
  readonly pointsBase: number;
  readonly timerSeconds: string;
  readonly steps: readonly TaskFormStep[];
};

export type TaskCatalogItem = {
  readonly templateId: string;
  readonly childId: string;
  readonly archivedAt: string | null;
  readonly versionId: string;
  readonly versionNumber: number;
  readonly title: string;
  readonly icon: string;
  readonly category: string;
  readonly stepOrderMode: 'fixed' | 'child';
  readonly recurrenceKind: RecurrenceKind;
  readonly dueDate: string | null;
  readonly weekdays: readonly Weekday[];
  readonly intervalDays: number | null;
  readonly startsOn: string;
  readonly scheduledTime: string | null;
  readonly requiresConfirmation: boolean;
  readonly pointsBase: number;
  readonly timerLimitMs: number | null;
  readonly modifiedBy: string;
  readonly createdAt: string;
  /** Gabarito: so existe no retorno de `get_task_edit`, para o responsavel. */
  readonly steps: readonly TaskFormStep[];
};

export type TaskVersionSummary = {
  readonly versionId: string;
  readonly versionNumber: number;
  readonly title: string;
  readonly modifiedBy: string;
  readonly createdAt: string;
};

export type TaskEditPlan = {
  readonly create: readonly string[];
  readonly update: readonly string[];
  readonly remove: readonly string[];
  readonly keptTouched: number;
};

export type TaskCommandResult = {
  readonly templateId?: string;
  readonly versionId?: string;
  readonly versionNumber?: number;
  readonly created?: number;
  readonly updated?: number;
  readonly removed?: number;
  readonly keptTouched?: number;
  readonly archived?: boolean;
  readonly changed?: boolean;
};

export type CompletedOccurrence = {
  readonly id: string;
  readonly childId: string;
  readonly title: string;
  readonly localDate: string;
  readonly status: 'aprovada' | 'cancelada';
  readonly pointsBase: number;
  readonly pointsGranted: number;
  readonly submittedAt: string | null;
  readonly finishedAt: string | null;
  readonly feedback: string | null;
};

export type CompletedPage = {
  readonly items: readonly CompletedOccurrence[];
  readonly nextCursor: string | null;
};

/** Evento da linha do tempo: sem resposta do aluno nem gabarito. */
export type TimelineEvent = {
  readonly id: string;
  readonly type: string;
  readonly actorId: string;
  readonly actorName: string;
  readonly at: string;
  readonly feedback: string | null;
  readonly detail: string | null;
};

/** Ajuste de pontos auditado (original, concedido, quem e quando). */
export type TimelineAdjustment = {
  readonly id: string;
  readonly actorId: string;
  readonly actorName: string;
  readonly pointsBase: number;
  readonly pointsGranted: number;
  readonly at: string;
};

export type OccurrenceTimeline = {
  readonly occurrenceId: string;
  readonly events: readonly TimelineEvent[];
  readonly adjustments: readonly TimelineAdjustment[];
};
