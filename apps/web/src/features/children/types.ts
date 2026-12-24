export type ChildSummary = {
  id: string;
  displayName: string;
  avatarKey: string | null;
  archivedAt: string | null;
  createdAt: string;
};

export type PanelOccurrence = {
  id: string;
  localDate: string;
  status: string;
  waitReason: string | null;
  title: string;
  scheduledTime: string | null;
  pointsBase: number;
  pointsGranted: number | null;
  sourceType: string;
  requiresConfirmation: boolean;
};

export type WeeklyPanel = {
  childId: string;
  timeZone: string;
  weekStart: string;
  weekEnd: string;
  counts: { done: number; pending: number; awaiting: number };
  occurrences: PanelOccurrence[];
};

export type ArchiveChildResult = { childId: string; archived: boolean };

export type DemoSeedResult = { ok: boolean; seeded?: boolean; cleared?: boolean };
