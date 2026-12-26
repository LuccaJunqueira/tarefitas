import assert from 'node:assert/strict';
import test from 'node:test';

import { classifyHttpError, resolveHealthRpc, runHealthCheck } from './health-check.mjs';

const env = {
  SUPABASE_URL: 'http://127.0.0.1:54321/',
  SUPABASE_PUBLISHABLE_KEY: 'publishable-test-key',
};

function capture() {
  const logs = [];
  const errors = [];
  return {
    logs,
    errors,
    log: (m) => logs.push(m),
    error: (m) => errors.push(m),
  };
}

function fakeFetch(status = 200, body = '{"status":"ok"}') {
  const calls = [];
  const fn = async (url, init) => {
    calls.push({ url, init });
    return { ok: status >= 200 && status < 300, status, text: async () => body };
  };
  return { fn, calls };
}

test('alvo da RPC e validado por allowlist', () => {
  assert.equal(resolveHealthRpc('health'), 'health');
  assert.equal(resolveHealthRpc('health_db'), 'health_db');
  assert.equal(resolveHealthRpc(), 'health');
  assert.throws(() => resolveHealthRpc('health_db/../families'), /HEALTH_RPC invalida/);
  assert.throws(() => resolveHealthRpc(''), /HEALTH_RPC invalida/);
});

test('health_db e chamado no endpoint allowlisted com a chave no header', async () => {
  const { fn, calls } = fakeFetch();
  const out = capture();
  const code = await runHealthCheck({
    env: { ...env, HEALTH_RPC: 'health_db' },
    fetchImpl: fn,
    ...out,
  });

  assert.equal(code, 0);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'http://127.0.0.1:54321/rest/v1/rpc/health_db');
  assert.equal(calls[0].init.method, 'POST');
  assert.equal(calls[0].init.headers.apikey, 'publishable-test-key');
  assert.equal(calls[0].init.body, '{}');
  assert.match(out.logs.join('\n'), /health_db\(\) ok/);
  assert.equal(out.errors.length, 0);
});

test('alvo invalido e rejeitado antes de qualquer requisicao', async () => {
  const { fn, calls } = fakeFetch();
  const out = capture();
  const code = await runHealthCheck({
    env: { ...env, HEALTH_RPC: 'rpc/anything' },
    fetchImpl: fn,
    ...out,
  });

  assert.equal(code, 1);
  assert.equal(calls.length, 0);
  assert.match(out.errors.join('\n'), /Valores permitidos: health, health_db/);
});

test('erro de rede tem mensagem propria', async () => {
  const out = capture();
  const code = await runHealthCheck({
    env,
    fetchImpl: async () => {
      throw new Error('fetch failed');
    },
    ...out,
  });

  assert.equal(code, 1);
  assert.match(out.errors.join('\n'), /Falha de rede ao chamar health\(\).*fetch failed/);
});

test('401/403 e 5xx tem mensagens distintas e nao imprimem corpo nem chave', async () => {
  assert.match(classifyHttpError(401), /chave publishable invalida/);
  assert.match(classifyHttpError(403), /chave publishable invalida/);
  assert.match(classifyHttpError(503), /projeto pausado/);

  for (const status of [401, 403, 503]) {
    const { fn } = fakeFetch(status, `erro interno com ${env.SUPABASE_PUBLISHABLE_KEY}`);
    const out = capture();
    const code = await runHealthCheck({ env, fetchImpl: fn, ...out });
    const message = out.errors.join('\n');

    assert.equal(code, 1);
    assert.ok(!message.includes(env.SUPABASE_PUBLISHABLE_KEY));
    assert.ok(!message.includes('erro interno'));
    if (status === 503) {
      assert.match(message, /HTTP 503: servico Supabase indisponivel/);
    } else {
      assert.match(message, new RegExp(`HTTP ${status}: chave publishable invalida`));
    }
  }
});

test('chave privilegiada e recusada antes de qualquer requisicao', async () => {
  const { fn, calls } = fakeFetch();
  const out = capture();
  const code = await runHealthCheck({
    env: { ...env, SUPABASE_PUBLISHABLE_KEY: 'sb_secret_example' },
    fetchImpl: fn,
    ...out,
  });

  assert.equal(code, 1);
  assert.equal(calls.length, 0);
  assert.match(out.errors.join('\n'), /A chave informada e privilegiada/);
});
