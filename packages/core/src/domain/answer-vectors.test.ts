import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { answerMatches, normalizeAnswer } from './answer.js';

type AnswerVector = {
  readonly id: string;
  readonly correctAnswer?: string;
  readonly answer: string;
  readonly expected: boolean;
};

type VectorsFile = {
  readonly version: number;
  readonly cases: readonly AnswerVector[];
};

const file = JSON.parse(
  readFileSync(join(process.cwd(), 'packages/core/contracts/answer-vectors.v1.json'), 'utf8'),
) as VectorsFile;

describe('contrato answer-vectors.v1.json', () => {
  it('tem versao 1 e ids unicos', () => {
    expect(file.version).toBe(1);
    expect(new Set(file.cases.map((item) => item.id)).size).toBe(file.cases.length);
  });

  it.each(file.cases.map((item) => [item.id, item] as const))('caso %s', (_id, item) => {
    expect(answerMatches(item.correctAnswer, item.answer)).toBe(item.expected);
  });

  it('normaliza NFC e preserva acento e espaco interno', () => {
    expect(normalizeAnswer('  CAFÉ  ')).toBe('café');
    expect(normalizeAnswer('cafe\u0301')).toBe('café');
    expect(normalizeAnswer('2 + 2')).toBe('2 + 2');
  });
});
