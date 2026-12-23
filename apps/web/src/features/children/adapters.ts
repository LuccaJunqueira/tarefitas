import type { ArchiveChildResult, ChildSummary, PanelOccurrence, WeeklyPanel } from './types';

type ChildRow = {
  id: string;
  display_name: string;
  avatar_key: string | null;
  archived_at: string | null;
  created_at: string;
  is_demo?: boolean;
};

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}
function asString(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}
function asNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}
function asBoolean(value: unknown): boolean | null {
  return typeof value === 'boolean' ? value : null;
}

export function mapChildRow(row: ChildRow): ChildSummary {
  return {
    id: row.id,
    displayName: row.display_name,
    avatarKey: row.avatar_key,
    archivedAt: row.archived_at,
    createdAt: row.created_at,
  };
}

export function sortChildren(children: ChildSummary[]): ChildSummary[] {
  return [...children].sort((a, b) => {
    const aArchived = a.archivedAt ? 1 : 0;
    const bArchived = b.archivedAt ? 1 : 0;
    if (aArchived !== bArchived) return aArchived - bArchived;
    return a.displayName.localeCompare(b.displayName, 'pt-BR') || a.createdAt.localeCompare(b.createdAt);
  });
}

function mapOccurrence(value: unknown): PanelOccurrence | null {
  const r = asRecord(value);
  if (!r) return null;
  const id = asString(r.id);
  const localDate = asString(r.localDate);
  const status = asString(r.status);
  const title = asString(r.title);
  const sourceType = asString(r.sourceType);
  const requiresConfirmation = asBoolean(r.requiresConfirmation);
  const pointsBase = asNumber(r.pointsBase);
  if (!id || !localDate || !status || !title || !sourceType || requiresConfirmation === null || pointsBase === null) return null;
  return {
    id,
    localDate,
    status,
    waitReason: asString(r.waitReason),
    title,
    scheduledTime: asString(r.scheduledTime),
    pointsBase,
    pointsGranted: asNumber(r.pointsGranted),
    sourceType,
    requiresConfirmation,
  };
}

export function mapWeeklyPanel(value: unknown): WeeklyPanel | null {
  const r = asRecord(value);
  if (!r) return null;
  const childId = asString(r.childId);
  const timeZone = asString(r.timeZone);
  const weekStart = asString(r.weekStart);
  const weekEnd = asString(r.weekEnd);
  const counts = asRecord(r.counts);
  if (!childId || !timeZone || !weekStart || !weekEnd || !counts) return null;
  const occRaw = Array.isArray(r.occurrences) ? r.occurrences : [];
  const occurrences = occRaw.map(mapOccurrence).filter((o): o is PanelOccurrence => o !== null);
  return {
    childId,
    timeZone,
    weekStart,
    weekEnd,
    counts: {
      done: asNumber(counts.done) ?? 0,
      pending: asNumber(counts.pending) ?? 0,
      awaiting: asNumber(counts.awaiting) ?? 0,
    },
    occurrences,
  };
}

export function mapArchiveResult(value: unknown): ArchiveChildResult | null {
  const r = asRecord(value);
  if (!r) return null;
  const childId = asString(r.childId);
  const archived = asBoolean(r.archived);
  if (!childId || archived === null) return null;
  return { childId, archived };
}

