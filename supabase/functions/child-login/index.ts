import { withSupabase } from 'npm:@supabase/server@1.9.2';

// Etapa 4, passo 9: login da crianca por PIN.
//
// O PIN nao e senha do Auth: a Edge confere o PIN via RPC server-only e so
// entao gera um magiclink de uso unico. O cliente troca o hashed_token por
// sessao com verifyOtp. Nenhuma resposta distingue "nao existe", "PIN errado",
// "bloqueado" ou "falha interna" (sem oraculo).

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const PIN_RE = /^[0-9]{4}$/;
const DERIVED_BITS = 256;
// Equalizacao aproximada de tempo (canal lateral): caminhos que retornam antes
// da derivacao real (inexistente/bloqueado) pagam o mesmo custo de PBKDF2.
// Salt/iteracoes constantes; resultado descartado.
const DUMMY_SALT = new Uint8Array(16);
const DUMMY_ITERATIONS = 600_000;

type LoginBody = {
  child_id?: unknown;
  pin?: unknown;
};

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

async function derivePin(pin: string, salt: Uint8Array, iterations: number): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(pin),
    'PBKDF2',
    false,
    ['deriveBits'],
  );
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations },
    key,
    DERIVED_BITS,
  );
  return `\\x${toHex(new Uint8Array(bits))}`;
}

async function burnPin(pin: string): Promise<void> {
  try {
    await derivePin(pin, DUMMY_SALT, DUMMY_ITERATIONS);
  } catch {
    // custo best-effort; resposta segue generica
  }
}

function logInternal(requestId: string, stage: string, error: unknown): void {
  let code: string | undefined;
  let status: number | undefined;
  if (error && typeof error === 'object') {
    const candidate = error as { code?: unknown; status?: unknown };
    if (typeof candidate.code === 'string') code = candidate.code;
    if (typeof candidate.status === 'number') status = candidate.status;
  }
  // Sem mensagem, corpo, token, PIN ou e-mail no log.
  console.error(JSON.stringify({ request_id: requestId, stage, code, status }));
}

function respond(
  body: unknown,
  status: number,
  requestId: string,
  extra: Record<string, string> = {},
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'x-request-id': requestId,
      ...extra,
    },
  });
}

function invalidCredentials(requestId: string): Response {
  return respond({ error: 'INVALID_CREDENTIALS' }, 400, requestId);
}

// Request.headers e imutavel no runtime; o id viaja por WeakMap, nao por header.
const requestIds = new WeakMap<Request, string>();

function asUint8Array(value: unknown): Uint8Array | null {
  if (value instanceof Uint8Array) return value;
  if (value instanceof ArrayBuffer) return new Uint8Array(value);
  if (Array.isArray(value) && value.every((n) => typeof n === 'number')) {
    return new Uint8Array(value);
  }
  if (typeof value === 'string') {
    const hex = value.startsWith('\\x') ? value.slice(2) : value;
    if (!/^[0-9a-f]*$/i.test(hex) || hex.length % 2 !== 0) return null;
    const out = new Uint8Array(hex.length / 2);
    for (let i = 0; i < out.length; i += 1) {
      out[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
    }
    return out;
  }
  return null;
}

const core = withSupabase(
  { auth: 'publishable', errors: { detailed: false } },
  async (req, ctx) => {
    const requestId = requestIds.get(req) ?? crypto.randomUUID();

    if (req.method !== 'POST') {
      return respond({ error: 'METHOD_NOT_ALLOWED' }, 405, requestId, { allow: 'POST' });
    }

    let body: LoginBody;
    try {
      body = (await req.json()) as LoginBody;
    } catch {
      return respond({ error: 'INVALID_REQUEST' }, 400, requestId);
    }

    if (
      !body ||
      typeof body !== 'object' ||
      Array.isArray(body) ||
      typeof body.child_id !== 'string' ||
      typeof body.pin !== 'string'
    ) {
      return respond({ error: 'INVALID_REQUEST' }, 400, requestId);
    }

    // Formato invalido nao revela existencia; mesma resposta generica.
    if (!UUID_RE.test(body.child_id) || !PIN_RE.test(body.pin)) {
      await burnPin(typeof body.pin === 'string' ? body.pin : '0000');
      return invalidCredentials(requestId);
    }

    const childId = body.child_id.toLowerCase();
    const email = `crianca-${childId}@invite.invalid`;
    const admin = ctx.supabaseAdmin;

    let salt: Uint8Array;
    let iterations: number;
    try {
      const { data, error } = await admin.rpc('begin_child_login', { p_child_id: childId });
      if (error) throw error;
      const row = Array.isArray(data) ? data[0] : data;
      if (!row) {
        await burnPin(body.pin);
        return invalidCredentials(requestId);
      }

      const saltBytes = asUint8Array((row as { pin_salt?: unknown }).pin_salt);
      const iter = (row as { pin_iterations?: unknown }).pin_iterations;
      const blockedUntil = ((row as { blocked_until?: unknown }).blocked_until as string | null) ?? null;
      if (
        !saltBytes ||
        saltBytes.length < 16 ||
        typeof iter !== 'number' ||
        !Number.isFinite(iter) ||
        iter < 100_000 ||
        iter > 2_000_000
      ) {
        await burnPin(body.pin);
        return invalidCredentials(requestId);
      }
      // Ja bloqueado: nao compara, nao gera link. Resposta generica.
      if (blockedUntil && new Date(blockedUntil).getTime() > Date.now()) {
        await burnPin(body.pin);
        return invalidCredentials(requestId);
      }
      salt = saltBytes;
      iterations = iter;
    } catch (error) {
      logInternal(requestId, 'begin', error);
      await burnPin(body.pin);
      return invalidCredentials(requestId);
    }

    let derived: string;
    try {
      derived = await derivePin(body.pin, salt, iterations);
    } catch (error) {
      logInternal(requestId, 'derive', error);
      return invalidCredentials(requestId);
    }

    try {
      const { data, error } = await admin.rpc('finish_child_login', {
        p_child_id: childId,
        p_derived: derived,
      });
      if (error) throw error;
      const row = Array.isArray(data) ? data[0] : data;
      const status = (row as { status?: unknown } | null)?.status;
      if (status !== 'ok') {
        // invalid | blocked | missing | qualquer outra coisa: generico.
        return invalidCredentials(requestId);
      }
    } catch (error) {
      logInternal(requestId, 'finish', error);
      return invalidCredentials(requestId);
    }

    try {
      const { data, error } = await admin.auth.admin.generateLink({ type: 'magiclink', email });
      if (error) throw error;
      const hashedToken = data?.properties?.hashed_token;
      if (typeof hashedToken !== 'string' || hashedToken.length === 0) {
        throw new Error('LINK_EMPTY');
      }
      return respond({ hashed_token: hashedToken }, 200, requestId);
    } catch (error) {
      // PIN ja foi aceito/contador zerado pela RPC; falha so na emissao do link.
      // Nao da para desfazer o acerto sem reintroduzir tentativa. Resposta generica.
      logInternal(requestId, 'link', error);
      return invalidCredentials(requestId);
    }
  },
);

const handler = {
  async fetch(req: Request, ctx?: unknown): Promise<Response> {
    const requestId = crypto.randomUUID();
    try {
      requestIds.set(req, requestId);
      const response = await core(req, ctx as never);
      // 401 de apikey, 500 de config e qualquer outra saida inesperada viram
      // a mesma resposta generica. Nenhum status sirva de oraculo.
      if (response.status >= 400 && response.status !== 400 && response.status !== 405) {
        return invalidCredentials(requestId);
      }
      response.headers.set('x-request-id', requestId);
      return response;
    } catch (error) {
      logInternal(requestId, 'unhandled', error);
      return invalidCredentials(requestId);
    }
  },
};

export default handler;
