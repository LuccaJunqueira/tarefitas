/**
 * Chama a RPC de saude (`health` ou `health_db`) pela Data API usando apenas
 * a chave publica. Nunca imprime a chave nem corpo longo. Serve para
 * `npm run health` e para o keepalive.
 */
import { pathToFileURL } from 'node:url';

export const ALLOWED_RPCS = new Set(['health', 'health_db']);

export function resolveHealthRpc(name = 'health') {
  const rpc = String(name ?? '').trim();
  if (!ALLOWED_RPCS.has(rpc)) {
    throw new Error(
      `HEALTH_RPC invalida: ${rpc || '(vazia)'}. Valores permitidos: health, health_db.`,
    );
  }
  return rpc;
}

export function classifyHttpError(status) {
  if (status === 401 || status === 403) {
    return `HTTP ${status}: chave publishable invalida ou projeto inacessivel/nao autorizado`;
  }
  if (status >= 500) {
    return `HTTP ${status}: servico Supabase indisponivel ou projeto pausado`;
  }
  return `HTTP ${status}: resposta inesperada da Data API`;
}

export async function runHealthCheck({
  env = process.env,
  fetchImpl = globalThis.fetch,
  log = console.log,
  error = console.error,
} = {}) {
  const url = env.SUPABASE_URL ?? env.NEXT_PUBLIC_SUPABASE_URL;
  const key = env.SUPABASE_PUBLISHABLE_KEY ?? env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!url || !key) {
    error(
      'Defina SUPABASE_URL e SUPABASE_PUBLISHABLE_KEY (ou NEXT_PUBLIC_SUPABASE_URL/NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY).',
    );
    return 1;
  }

  if (/service_role|sb_secret_/.test(key)) {
    error('A chave informada e privilegiada. Use a chave publishable.');
    return 1;
  }

  let rpc;
  try {
    rpc = resolveHealthRpc(env.HEALTH_RPC ?? 'health');
  } catch (e) {
    error(e.message);
    return 1;
  }

  const endpoint = `${url.replace(/\/+$/, '')}/rest/v1/rpc/${rpc}`;

  let response;
  try {
    response = await fetchImpl(endpoint, {
      method: 'POST',
      headers: {
        apikey: key,
        'Content-Type': 'application/json',
      },
      body: '{}',
    });
  } catch (e) {
    error(
      `Falha de rede ao chamar ${rpc}() (${endpoint}): ${e.message}. Verifique se o projeto Supabase esta ativo (nao pausado) e se SUPABASE_URL esta correta.`,
    );
    return 1;
  }

  const body = await response.text();

  if (!response.ok) {
    error(
      `${rpc}() falhou — ${classifyHttpError(response.status)}. Verifique se o projeto esta ativo (nao pausado), se a chave publishable e valida e se HEALTH_RPC existe no banco.`,
    );
    return 1;
  }

  if (/service_role|sb_secret_/.test(body)) {
    error(`A resposta de ${rpc}() contem material sensivel.`);
    return 1;
  }

  log(`${rpc}() ok (HTTP ${response.status}): ${body.slice(0, 120)}`);
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = await runHealthCheck();
}
