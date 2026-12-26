import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Roda o Jest com `TZ` definido, sem `cross-env`.
 *
 * No Windows, `TZ=... comando` nao funciona no PowerShell; aqui o fuso entra
 * via `env` do processo filho, entao o mesmo script serve para Windows, Linux
 * e macOS.
 */
const root = fileURLToPath(new URL('..', import.meta.url));
const timeZone = process.argv[2] ?? 'UTC';
const extraArgs = process.argv.slice(3);

const jestBin = join(root, 'node_modules', 'jest', 'bin', 'jest.js');

if (!existsSync(jestBin)) {
  console.error('Jest nao encontrado. Rode `npm install` antes de `npm test`.');
  process.exit(1);
}

console.log(`Jest com TZ=${timeZone}`);

const result = spawnSync(process.execPath, [jestBin, ...extraArgs], {
  cwd: root,
  stdio: 'inherit',
  env: { ...process.env, TZ: timeZone },
});

if (result.error) {
  console.error(result.error.message);
  process.exit(1);
}

if (result.status !== 0) {
  process.exit(result.status ?? 1);
}

// Testes unitarios dos scripts Node (.mjs), fora dos roots do Jest.
const scriptTests = spawnSync(
  process.execPath,
  ['--test', join(root, 'scripts', 'health-check.test.mjs')],
  { cwd: root, stdio: 'inherit', env: { ...process.env, TZ: timeZone } },
);

if (scriptTests.error) {
  console.error(scriptTests.error.message);
  process.exit(1);
}

process.exit(scriptTests.status ?? 1);
