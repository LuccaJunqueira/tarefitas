// Gera a fixture SQL dos vetores de recorrencia a partir do contrato JSON.
//
// Fonte unica: packages/core/contracts/recurrence-vectors.v1.json.
// Destino: supabase/tests/3b/fixtures/recurrence-vectors.v1.psql (nao editar a mao).
//
// Uso:
//   node scripts/generate-recurrence-fixture.mjs          gera o arquivo
//   node scripts/generate-recurrence-fixture.mjs --check  falha se estiver velho
//
// Sem dependencias: o objetivo e o mesmo script rodar antes da suite SQL e, no
// futuro, no job de cobertura, comparando a fixture com o JSON.

import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const sourcePath = join(root, 'packages/core/contracts/recurrence-vectors.v1.json');
const targetPath = join(root, 'supabase/tests/3b/fixtures/recurrence-vectors.v1.psql');

function sqlText(value) {
  return `'${String(value).replaceAll("'", "''")}'`;
}

function sqlDate(value) {
  return value === null || value === undefined ? 'null' : `${sqlText(value)}::date`;
}

function sqlDateArray(values) {
  if (values.length === 0) {
    return "'{}'::date[]";
  }
  return `array[${values.map((value) => `${sqlText(value)}::date`).join(', ')}]`;
}

function sqlTextArray(values) {
  if (values === null || values === undefined) {
    return 'null';
  }
  if (values.length === 0) {
    return "'{}'::text[]";
  }
  return `array[${values.map(sqlText).join(', ')}]::text[]`;
}

function kindOf(recurrence) {
  switch (recurrence.kind) {
    case 'single':
      return 'single';
    case 'weekly':
      return 'weekly';
    case 'everyNDays':
      return 'every_n_days';
    default:
      throw new Error(`Tipo de recorrencia desconhecido: ${String(recurrence.kind)}`);
  }
}

function buildFixture(contract) {
  const rows = contract.vectors.map((vector) => {
    const recurrence = vector.recurrence;
    const dueDate = recurrence.kind === 'single' ? recurrence.dueDate : null;
    const weekdays = recurrence.kind === 'weekly' ? recurrence.days : null;
    const intervalDays = recurrence.kind === 'everyNDays' ? recurrence.days : null;

    return [
      sqlText(vector.id),
      sqlText(kindOf(recurrence)),
      sqlDate(dueDate),
      sqlTextArray(weekdays),
      intervalDays === null ? 'null' : String(intervalDays),
      sqlDate(vector.startsOn),
      sqlDate(vector.from),
      sqlDate(vector.to),
      sqlDateArray(vector.expected),
    ].join(', ');
  });

  return [
    '-- Arquivo gerado por scripts/generate-recurrence-fixture.mjs.',
    '-- Fonte: packages/core/contracts/recurrence-vectors.v1.json.',
    '-- Nao editar a mao: rode o script para regenerar.',
    '',
    'create temporary table if not exists recurrence_vectors (',
    '  id text primary key,',
    '  kind text not null,',
    '  due_date date,',
    '  weekdays text[],',
    '  interval_days integer,',
    '  starts_on date not null,',
    '  from_date date not null,',
    '  to_date date not null,',
    '  expected date[] not null',
    ') on commit drop;',
    '',
    'delete from recurrence_vectors;',
    '',
    'insert into recurrence_vectors (',
    '  id, kind, due_date, weekdays, interval_days, starts_on, from_date,',
    '  to_date, expected',
    ') values',
    rows.map((row) => `  (${row})`).join(',\n') + ';',
    '',
  ].join('\n');
}

const contract = JSON.parse(readFileSync(sourcePath, 'utf8'));

if (!Array.isArray(contract.vectors)) {
  throw new Error('Contrato sem array de vetores.');
}

const fixture = buildFixture(contract);

if (process.argv.includes('--check')) {
  if (!existsSync(targetPath)) {
    console.error(`Fixture ausente: ${targetPath}`);
    process.exit(1);
  }

  const current = readFileSync(targetPath, 'utf8');
  if (current !== fixture) {
    console.error('Fixture de recorrencia desatualizada. Rode o gerador.');
    process.exit(1);
  }

  console.log(`Fixture de recorrencia em dia (${contract.vectors.length} vetores).`);
} else {
  mkdirSync(dirname(targetPath), { recursive: true });
  writeFileSync(targetPath, fixture, 'utf8');
  console.log(`Fixture gerada: ${targetPath} (${contract.vectors.length} vetores).`);
}
