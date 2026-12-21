import { durationMs, MAX_DURATION_MS, MIN_DURATION_MS } from './duration.js';
import { DomainError } from './errors.js';
import { id } from './ids.js';
import {
  computeBalance,
  computeRanking,
  parentPointsFor,
  points,
  RANKING_RULE,
  rankingLegend,
} from './points.js';

describe('TaskDuration', () => {
  it('aceita os limites de 10 s e 2 h', () => {
    expect(durationMs(MIN_DURATION_MS)).toBe(10_000);
    expect(durationMs(MAX_DURATION_MS)).toBe(7_200_000);
  });

  it('recusa fora do limite e valor nao inteiro', () => {
    expect(() => durationMs(9_999)).toThrow(DomainError);
    expect(() => durationMs(7_200_001)).toThrow(DomainError);
    expect(() => durationMs(10_000.5)).toThrow(DomainError);
  });
});

describe('Points', () => {
  it('recusa ponto negativo ou fracionado', () => {
    expect(points(0)).toBe(0);
    expect(() => points(-1)).toThrow(DomainError);
    expect(() => points(1.5)).toThrow(DomainError);
  });

  it('responsavel ganha 50% ao corrigir e 25% ao criar, com piso de 1', () => {
    expect(parentPointsFor(10, 'approve')).toBe(5);
    expect(parentPointsFor(10, 'create')).toBe(2);
    expect(parentPointsFor(1, 'approve')).toBe(1);
    expect(parentPointsFor(1, 'create')).toBe(1);
    expect(parentPointsFor(3, 'create')).toBe(1);
  });
});

describe('Ranking e saldo', () => {
  const childA = id<'ChildId'>('child-a');
  const childB = id<'ChildId'>('child-b');

  const entries = [
    { childId: childA, status: 'aprovada', pointsBase: 10, pointsGranted: 10 },
    { childId: childA, status: 'aprovada', pointsBase: 5, pointsGranted: 50 },
    { childId: childA, status: 'cancelada', pointsBase: 100, pointsGranted: 100 },
    { childId: childB, status: 'aprovada', pointsBase: 20, pointsGranted: 0 },
    { childId: childB, status: 'aguardandoResponsavel', pointsBase: 99, pointsGranted: 99 },
  ];

  it('soma apenas pointsBase das aprovadas', () => {
    expect(computeRanking(entries)).toEqual([
      { childId: childB, points: 20 },
      { childId: childA, points: 15 },
    ]);
  });

  it('desempata por identificador', () => {
    expect(
      computeRanking([
        { childId: childB, status: 'aprovada', pointsBase: 10, pointsGranted: 0 },
        { childId: childA, status: 'aprovada', pointsBase: 10, pointsGranted: 0 },
      ]).map((entry) => entry.childId),
    ).toEqual([childA, childB]);
  });

  it('saldo usa pointsGranted das aprovadas e desconta o gasto', () => {
    expect(computeBalance(entries)).toBe(60);
    expect(computeBalance(entries, 50)).toBe(10);
    expect(computeBalance(entries, 500)).toBe(0);
    expect(() => computeBalance(entries, -1)).toThrow(DomainError);
  });

  it('ajuste ao aprovar: ranking segue base e saldo segue concedido', () => {
    const adjusted = [
      { childId: childA, status: 'aprovada', pointsBase: 24, pointsGranted: 12 },
      { childId: childB, status: 'aprovada', pointsBase: 24, pointsGranted: 24 },
    ];

    expect(computeRanking(adjusted)).toEqual([
      { childId: childA, points: 24 },
      { childId: childB, points: 24 },
    ]);
    const adjustedA = adjusted[0]!;
    expect(computeBalance([adjustedA], 0)).toBe(12);
    expect(computeBalance([adjustedA], 24)).toBe(0);
  });

  it('legenda nasce da mesma regra', () => {
    expect(rankingLegend()).toContain(RANKING_RULE.countedStatus);
    expect(rankingLegend()).toContain('responsaveis nao entram');
  });
});

