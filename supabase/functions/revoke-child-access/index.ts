import { withSupabase } from 'npm:@supabase/server@1.9.2';

// Etapa 4, passo 10: reset de PIN / revogacao de convite pendente.
// Requer JWT de usuario (responsavel). A autorizacao real fica na RPC
// (actor user_id + mesma familia). Respostas nao distinguem anonimo,
// papel errado, outra familia ou inexistente.

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const PIN_RE = /^[0-9]{4}$/;
const DERIVED_BITS = 256;
const PIN_ITERATIONS = 600_000;
const SALT_BYTES = 16;
// Salt constante para burn em caminhos curtos (equalizacao aproximada de tempo).
const FAKE_SALT = new Uint8Array(SALT_BYTES);

type Body = { child_id?: unknown; action?: unknown; pin?: unknown };

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

async function derivePin(pin: string) {
  const salt = crypto.getRandomValues(new Uint8Array(SALT_BYTES));
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: PIN_ITERATIONS }, key, DERIVED_BITS);
  return { salt: `\\x${toHex(salt)}`, hash: `\\x${toHex(new Uint8Array(bits))}` };
}

// Hash falso para caminhos que nao derivam o PIN real. O resultado e descartado;
// o custo (PBKDF2 600k, salt zero 16B) aproxima o tempo dos caminhos curtos.
async function burnPin(): Promise<void> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode('0000'), 'PBKDF2', false, ['deriveBits']);
  await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: FAKE_SALT, iterations: PIN_ITERATIONS }, key, DERIVED_BITS);
}

function logInternal(requestId: string, stage: string, error: unknown): void {
  let code: string | undefined;
  let status: number | undefined;
  if (error && typeof error === 'object') {
    const candidate = error as { code?: unknown; status?: unknown };
    if (typeof candidate.code === 'string') code = candidate.code;
    if (typeof candidate.status === 'number') status = candidate.status;
  }
  console.error(JSON.stringify({ request_id: requestId, stage, code, status }));
}

function respond(body: unknown, status: number, requestId: string, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-request-id': requestId, ...extra },
  });
}

function notAllowed(requestId: string): Response {
  return respond({ error: 'NOT_ALLOWED' }, 400, requestId);
}

const requestIds = new WeakMap<Request, string>();

const core = withSupabase(
  { auth: 'user', errors: { detailed: false } },
  async (req, ctx) => {
    const requestId = requestIds.get(req) ?? crypto.randomUUID();

    if (req.method !== 'POST') {
      return respond({ error: 'METHOD_NOT_ALLOWED' }, 405, requestId, { allow: 'POST' });
    }

    let body: Body;
    try {
      body = (await req.json()) as Body;
    } catch {
      await burnPin();
      return respond({ error: 'INVALID_REQUEST' }, 400, requestId);
    }

    if (!body || typeof body !== 'object' || Array.isArray(body) || typeof body.child_id !== 'string' || typeof body.action !== 'string') {
      await burnPin();
      return respond({ error: 'INVALID_REQUEST' }, 400, requestId);
    }
    if (!UUID_RE.test(body.child_id) || (body.action !== 'reset_pin' && body.action !== 'revoke_invite')) {
      await burnPin();
      return notAllowed(requestId);
    }

    const { data: userData, error: userError } = await ctx.supabase.auth.getUser();
    const actorId = userData?.user?.id;
    if (userError || typeof actorId !== 'string' || !UUID_RE.test(actorId)) {
      await burnPin();
      return notAllowed(requestId);
    }

    const childId = body.child_id.toLowerCase();
    const admin = ctx.supabaseAdmin;

    try {
      if (body.action === 'reset_pin') {
        if (typeof body.pin !== 'string' || !PIN_RE.test(body.pin)) {
          await burnPin();
          return respond({ error: 'INVALID_PIN' }, 400, requestId);
        }
        const pin = await derivePin(body.pin);
        const { error } = await admin.rpc('reset_child_pin', {
          p_actor_user_id: actorId,
          p_child_id: childId,
          p_pin_salt: pin.salt,
          p_pin_hash: pin.hash,
          p_pin_iterations: PIN_ITERATIONS,
        });
        if (error) throw error;
        return respond({ ok: true }, 200, requestId);
      }

      // revoke_invite nao deriva PIN real; burn aproxima o custo do reset_pin.
      await burnPin();
      const { error } = await admin.rpc('revoke_child_pending_invite', {
        p_actor_user_id: actorId,
        p_child_id: childId,
      });
      if (error) throw error;
      return respond({ ok: true }, 200, requestId);
    } catch (error) {
      logInternal(requestId, 'action', error);
      return notAllowed(requestId);
    }
  },
);

const handler = {
  async fetch(req: Request, ctx?: unknown): Promise<Response> {
    const requestId = crypto.randomUUID();
    try {
      requestIds.set(req, requestId);
      const response = await core(req, ctx as never);
      // 401 (anon/sem JWT) e qualquer falha interna => mesma resposta generica.
      if (response.status >= 400 && response.status !== 400 && response.status !== 405) {
        return notAllowed(requestId);
      }
      response.headers.set('x-request-id', requestId);
      return response;
    } catch (error) {
      logInternal(requestId, 'unhandled', error);
      return notAllowed(requestId);
    }
  },
};

export default handler;
