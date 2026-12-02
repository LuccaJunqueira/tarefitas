import { DomainError } from './errors.js';
import type { ChildId } from './ids.js';

export function points(value: number): number {
  if (!Number.isInteger(value) || value < 0) {
    throw new DomainError('INVALID_POINTS', 'Pontos precisam ser um inteiro maior ou igual a zero.');
  }

  return value;
}

export type ParentPointAction = 'create' | 'approve';

/**
 * Pontos do responsavel: 50% ao corrigir e 25% ao criar, sempre para baixo,
 * com minimo de 1.
 */
export function parentPointsFor(base: number, action: ParentPointAction): number {
  const validBase = points(base);
  const ratio = action === 'approve' ? 0.5 : 0.25;
  return Math.max(1, Math.floor(validBase * ratio));
}

export type RankableOccurrence = {
  readonly childId: ChildId;
  readonly status: string;
  readonly pointsBase: number;
  readonly pointsGranted: number;
};

export type RankingEntry = {
  readonly childId: ChildId;
  readonly points: number;
};

export const RANKING_RULE = {
  countedStatus: 'aprovada',
  countsParents: false,
} as const;

/**
 * Ranking: soma de `pointsBase` das ocorrencias aprovadas.
 * `pointsGranted` (loja) nao entra, e pontos de responsaveis nao existem aqui.
 */
export function computeRanking(occurrences: readonly RankableOccurrence[]): RankingEntry[] {
  const totals = new Map<ChildId, number>();

  for (const occurrence of occurrences) {
    if (occurrence.status !== RANKING_RULE.countedStatus) {
      continue;
    }

    totals.set(occurrence.childId, (totals.get(occurrence.childId) ?? 0) + occurrence.pointsBase);
  }

  return [...totals.entries()]
    .map(([childId, value]) => ({ childId, points: value }))
    .sort(
      (left, right) =>
        right.points - left.points || String(left.childId).localeCompare(String(right.childId)),
    );
}

/**
 * Saldo: pontos concedidos nas aprovadas, menos o que ja foi gasto na loja.
 */
export function computeBalance(occurrences: readonly RankableOccurrence[], spent = 0): number {
  if (!Number.isInteger(spent) || spent < 0) {
    throw new DomainError('INVALID_POINTS', 'Pontos gastos precisam ser um inteiro nao negativo.');
  }

  const earned = occurrences
    .filter((occurrence) => occurrence.status === RANKING_RULE.countedStatus)
    .reduce((total, occurrence) => total + occurrence.pointsGranted, 0);

  return Math.max(0, earned - spent);
}

export function rankingLegend(): string {
  return `Soma dos pontos base das tarefas ${RANKING_RULE.countedStatus}s; pontos dos responsaveis nao entram.`;
}
