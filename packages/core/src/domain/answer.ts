/**
 * Comparacao de resposta do quiz, identica no TypeScript e no SQL.
 *
 * Semantica: normaliza para NFC, remove espacos ASCII nas pontas
 * (espaco, tab, LF, CR, FF, VT), converte para minusculas e compara
 * exatamente. Acento nao e removido; espaco interno nao e colapsado.
 *
 * Equivalente SQL:
 * lower(normalize(btrim(valor, E' \t\n\r\f\v'), NFC))
 */
const TRIMMABLE = new Set([' ', '\t', '\n', '\r', '\f', '\v']);

function trimAsciiWhitespace(value: string): string {
  let start = 0;
  let end = value.length;

  while (start < end && TRIMMABLE.has(value.charAt(start))) {
    start += 1;
  }

  while (end > start && TRIMMABLE.has(value.charAt(end - 1))) {
    end -= 1;
  }

  return value.slice(start, end);
}

export function normalizeAnswer(value: string): string {
  return trimAsciiWhitespace(value.normalize('NFC')).toLowerCase();
}

export function answerMatches(correctAnswer: string | undefined, answer: string): boolean {
  if (correctAnswer === undefined) {
    return false;
  }

  const expected = normalizeAnswer(correctAnswer);
  return expected !== '' && expected === normalizeAnswer(answer);
}
