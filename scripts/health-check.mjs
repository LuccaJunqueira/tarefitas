/**
 * Chama `public.health()` pela Data API usando apenas a chave publica.
 *
 * Nunca imprime a chave. Serve para `npm run health` e para o keepalive.
 */
const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
const key =
  process.env.SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

if (!url || !key) {
  console.error(
    'Defina SUPABASE_URL e SUPABASE_PUBLISHABLE_KEY (ou NEXT_PUBLIC_SUPABASE_URL/NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY).',
  );
  process.exit(1);
}

if (/service_role|sb_secret_/.test(key)) {
  console.error('A chave informada e privilegiada. Use a chave publishable.');
  process.exit(1);
}

const endpoint = `${url.replace(/\/+$/, '')}/rest/v1/rpc/health`;

let response;
try {
  response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      apikey: key,
      'Content-Type': 'application/json',
    },
    body: '{}',
  });
} catch (error) {
  console.error(`Falha de rede ao chamar health() (${endpoint}): ${error.message}. Verifique se o projeto Supabase esta ativo (nao pausado) e se SUPABASE_URL esta correta.`);
  process.exit(1);
}

const body = await response.text();

if (!response.ok) {
  console.error(`health() respondeu HTTP ${response.status} em ${endpoint}: ${body.slice(0, 200)}. Verifique se o projeto esta ativo (nao pausado) e se URL/chave publishable estao corretas.`);
  process.exit(1);
}

if (/service_role|sb_secret_/.test(body)) {
  console.error('A resposta de health() contem material sensivel.');
  process.exit(1);
}

console.log(`health() ok (HTTP ${response.status}): ${body.slice(0, 200)}`);
