// Confere se o contrato de transicoes esta coberto pelo pgTAP.
//
// Uso:
//   node scripts/check-contract-coverage.mjs           varre e roda supabase test db
//   node scripts/check-contract-coverage.mjs --no-db   so a varredura estatica
//
// Fontes:
//   packages/core/contracts/occurrence-transitions.v1.json
//   packages/core/contracts/answer-vectors.v1.json
//   packages/core/contracts/recurrence-vectors.v1.json
//   supabase/tests/**/*.sql
//
// O id do contrato precisa aparecer na descricao da assercao pgTAP (nao em
// comentario). Por isso a varredura estatica e reforcada pela saida real do
// `supabase test db --debug`, que imprime as linhas TAP `ok N - descricao`.
// Casos marcados como `n/a` precisam ficar ausentes das duas fontes.

import { execFileSync, execSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const skipDb = process.argv.includes('--no-db');
const errors = [];

function readJson(path) {
  return JSON.parse(readFileSync(join(root, path), 'utf8'));
}

function walk(directory) {
  return readdirSync(join(root, directory), { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    return entry.isDirectory() ? walk(path) : [path];
  });
}

function countMarkers(items) {
  const counts = { mandatory: 0, retry: 0, 'n/a': 0 };

  for (const item of items) {
    counts[item.sql ?? 'mandatory'] += 1;
  }

  return counts;
}

function sameCounts(actual, expected) {
  return Object.keys(expected).every((key) => actual[key] === expected[key]);
}

function checkPrintedIds(label, text, cases, rules, answerCases) {
  for (const item of [...cases, ...rules]) {
    const mode = item.sql ?? 'mandatory';

    if (mode === 'n/a') {
      if (text.includes(item.id)) {
        errors.push(`${label}: ${item.id} esta marcado n/a mas aparece na saida`);
      }
    } else if (!text.includes(item.id)) {
      errors.push(`${label}: falta ${item.id} (${mode})`);
    }
  }

  for (const item of answerCases) {
    if (!text.includes(item.id)) {
      errors.push(`${label}: falta ${item.id} (resposta)`);
    }
  }
}

const transitions = readJson('packages/core/contracts/occurrence-transitions.v1.json');
const answers = readJson('packages/core/contracts/answer-vectors.v1.json');
const recurrence = readJson('packages/core/contracts/recurrence-vectors.v1.json');

const { cases, rules } = transitions;
const answerCases = answers.cases;
const recurrenceVectors = recurrence.vectors;
const caseCounts = countMarkers(cases);
const ruleCounts = countMarkers(rules);

if (
  JSON.stringify(transitions.sqlCoverage?.values) !== JSON.stringify(['mandatory', 'retry', 'n/a'])
) {
  errors.push('vocabulario de sqlCoverage diferente de mandatory/retry/n-a');
}

if (transitions.sqlCoverage?.default !== 'mandatory') {
  errors.push('sqlCoverage.default precisa ser mandatory');
}

if (cases.length !== 40 || !sameCounts(caseCounts, { mandatory: 37, retry: 2, 'n/a': 1 })) {
  errors.push(`casos fora do contrato: ${cases.length} (${JSON.stringify(caseCounts)})`);
}

if (rules.length !== 14 || !sameCounts(ruleCounts, { mandatory: 11, retry: 0, 'n/a': 3 })) {
  errors.push(`regras fora do contrato: ${rules.length} (${JSON.stringify(ruleCounts)})`);
}

if (answerCases.length !== 10) {
  errors.push(`vetores de resposta fora do contrato: ${answerCases.length}`);
}

if (recurrenceVectors.length !== 18) {
  errors.push(`vetores de recorrencia fora do contrato: ${recurrenceVectors.length}`);
}

for (const item of [...cases, ...rules, ...answerCases]) {
  if (typeof item.id !== 'string' || item.id.trim() === '') {
    errors.push('todo item do contrato precisa de id');
  }
}

try {
  execFileSync(
    process.execPath,
    [join(root, 'scripts/generate-recurrence-fixture.mjs'), '--check'],
    {
      cwd: root,
      stdio: 'inherit',
    },
  );
} catch {
  errors.push('fixture de recorrencia desatualizada; rode scripts/generate-recurrence-fixture.mjs');
}

const sqlFiles = walk('supabase/tests').filter((path) => path.endsWith('.sql'));
const sqlText = sqlFiles
  .map((path) => `\n-- ${relative(root, path)}\n${readFileSync(join(root, path), 'utf8')}`)
  .join('');

checkPrintedIds('varredura estatica', sqlText, cases, rules, answerCases);

let tapDescriptions = 0;

if (!skipDb) {
  let tap = '';

  try {
    tap = execSync('npx --no-install supabase test db --debug', {
      cwd: root,
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
  } catch (error) {
    tap = `${error.stdout ?? ''}`;
    errors.push('supabase test db falhou; veja a saida acima');
  }

  const descriptions = tap
    .split(/\r?\n/)
    .filter((line) => /^(not ok|ok) \d+ - /.test(line))
    .map((line) => line.replace(/^(not ok|ok) \d+ - /, ''));

  tapDescriptions = descriptions.length;
  checkPrintedIds('saida do pgTAP', descriptions.join('\n'), cases, rules, answerCases);
}

if (errors.length > 0) {
  for (const error of errors) {
    console.error(`erro: ${error}`);
  }

  process.exit(1);
}

console.log(
  `contrato ok: ${cases.length} casos (${caseCounts.mandatory} mandatory, ${caseCounts.retry} retry, ${caseCounts['n/a']} n/a)`,
);
console.log(
  `regras ok: ${rules.length} (${ruleCounts.mandatory} mandatory, ${ruleCounts.retry} retry, ${ruleCounts['n/a']} n/a)`,
);
console.log(`vetores ok: ${recurrenceVectors.length} recorrencia, ${answerCases.length} resposta`);
console.log(
  `arquivos SQL: ${sqlFiles.length}${skipDb ? '' : `; descricoes TAP: ${tapDescriptions}`}`,
);
