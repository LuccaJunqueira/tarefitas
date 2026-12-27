export type ChildStepKind = 'checklist' | 'quiz' | 'essay';

export type ChildTimer = {
  readonly state: 'notStarted' | 'running' | 'paused';
  readonly limitMs: number;
  readonly accumulatedMs: number;
  readonly startedAt: string | null;
};

export type ChildOccurrenceStep = {
  readonly stepId: string;
  readonly position: number;
  readonly kind: ChildStepKind;
  readonly autoCorrected: boolean;
  readonly attempts: number;
  readonly shieldUsesRemaining: number;
  readonly completed: boolean;
  readonly lastAnswer: string | null;
  readonly lastResult: 'correct' | 'wrong' | null;
};

export type ChildStepContent = {
  readonly stepId: string;
  readonly title: string | null;
  readonly question: string | null;
  readonly prompt: string | null;
  readonly checklistItems: readonly string[];
};

export type ChildChoiceOption = {
  readonly templateId: string;
  readonly position: number;
  readonly title: string;
};

export type ChildOccurrence = {
  readonly id: string;
  readonly childId: string;
  readonly localDate: string;
  readonly title: string;
  readonly scheduledTime: string | null;
  readonly pointsBase: number;
  readonly pointsGranted: number | null;
  readonly status: string;
  readonly waitReason: string | null;
  readonly round: number;
  readonly stepOrderMode: 'fixed' | 'child';
  readonly requiresConfirmation: boolean;
  readonly feedback: string | null;
  readonly updatedAt: string | null;
  readonly timer: ChildTimer | null;
  readonly steps: readonly ChildOccurrenceStep[];
  readonly stepContent: readonly ChildStepContent[];
  readonly options: readonly ChildChoiceOption[];
};

export type MyDayItem = {
  readonly id: string;
  readonly localDate: string;
  readonly title: string;
  readonly scheduledTime: string | null;
  readonly status: string;
  readonly waitReason: string | null;
  readonly feedback: string | null;
  readonly pointsBase: number;
};

export type MyDayView = {
  readonly localDate: string;
  readonly items: readonly MyDayItem[];
  readonly overdue: readonly MyDayItem[];
  readonly highlightedId: string | null;
};

export type ChildProgress = {
  readonly weekStart: string;
  readonly weekEnd: string;
  readonly points: number;
  readonly spent: number;
  readonly balance: number;
  readonly weekApproved: number;
  readonly weekTotal: number;
};
