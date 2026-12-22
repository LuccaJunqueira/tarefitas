import { spawnSync } from 'child_process';
import fs from 'fs';
import path from 'path';

const repo = process.cwd();
const outPath = path.join(repo, 'apps/web/src/shared/database.types.ts');

function run(cmd, args) {
  const r = spawnSync(cmd, args, {
    cwd: repo,
    encoding: 'buffer',
    maxBuffer: 40 * 1024 * 1024,
    shell: false,
    windowsHide: true,
  });
  if (r.error) {
    // Fallback for Windows .cmd resolution when shell=false fails.
    const r2 = spawnSync(process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', cmd, ...args], {
      cwd: repo,
      encoding: 'buffer',
      maxBuffer: 40 * 1024 * 1024,
      windowsHide: true,
    });
    return r2;
  }
  return r;
}

const gen = run('npx', ['supabase', 'gen', 'types', 'typescript', '--local']);
if (gen.status !== 0) {
  process.stderr.write(Buffer.concat([gen.stderr || Buffer.alloc(0), gen.stdout || Buffer.alloc(0)]).toString('utf8').slice(0, 800));
  process.exit(gen.status || 1);
}

let out = (gen.stdout || Buffer.alloc(0)).toString('utf8');
if (out.charCodeAt(0) === 0xFEFF) out = out.slice(1);
out = out.replace(/\r\n/g, '\n');
if (out.startsWith('\n')) out = out.slice(1);
if (!out.endsWith('\n')) out += '\n';
fs.writeFileSync(outPath, out, 'utf8');

const fmt = run('npx', ['prettier', '--write', 'apps/web/src/shared/database.types.ts']);
process.stdout.write((fmt.stdout || Buffer.alloc(0)).toString('utf8'));
process.stderr.write((fmt.stderr || Buffer.alloc(0)).toString('utf8'));
if (fmt.status !== 0) process.exit(fmt.status || 1);
