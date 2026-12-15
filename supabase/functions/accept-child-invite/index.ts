import { withSupabase } from 'npm:@supabase/server@1.9.2';

// Etapa 4, passo 8: aceite do convite da crianca.
//
// O token vem do fragmento da URL e e lido pela pagina; a Edge nunca ve
// `window.location` e nunca recebe o PIN em texto no banco. Aqui o PIN e
// derivado com PBKDF2 e so salt/hash/iteracoes seguem para a RPC 0016.
//
// Todas as falhas de convite e todas as falhas internas respondem o mesmo
// 400/INVITE_INVALID. O status nao pode virar oraculo entre "token invalido"
// e "quebrou no meio". O diagnostico fica no log por request_id.

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const TOKEN_RE = /^[0-9a-f]{64}$/i;
const PIN_RE = /^[0-9]{4}$/;

const PIN_ITERATIONS = 600_000;
const SALT_BYTES = 16;
const DERIVED_BITS = 256;

type InviteBody = {
  child_id?: unknown;
  token?: unknown;
  pin?: unknown;
};

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return toHex(new Uint8Array(digest));
}

async function derivePin(pin: string) {
  const salt = crypto.getRandomValues(new Uint8Array(SALT_BYTES));
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(pin),
    'PBKDF2',
    false,
    ['deriveBits'],
  );
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: PIN_ITERATIONS },
    key,
    DERIVED_BITS,
  );

  // PostgREST aceita bytea em formato hex com o prefixo \x.
  return {
    salt: `\\x${toHex(salt)}`,
    hash: `\\x${toHex(new Uint8Array(bits))}`,
  };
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

// O auth-js 2.120 nao tem getUserByEmail. O endpoint admin aceita `filter`
// (substring); a igualdade exata e conferida aqui, no servidor.
function adminKey(): string {
  try {
    const keys = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}') as Record<string, string>;
    if (keys.default) return keys.default;
  } catch {
    // cai para as variaveis simples abaixo
  }
  return Deno.env.get('SUPABASE_SECRET_KEY') ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
}

type AdminUser = {
  id: string;
  email?: string;
  app_metadata?: Record<string, unknown>;
};

async function findUserByEmail(email: string): Promise<AdminUser | null> {
  const base = Deno.env.get('SUPABASE_URL') ?? 'http://localhost:54321';
  const url = new URL('/auth/v1/admin/users', base);
  url.searchParams.set('filter', email.toLowerCase());
  url.searchParams.set('per_page', '100');

  const key = adminKey();
  const response = await fetch(url, {
    headers: {
      apikey: key,
      authorization: `Bearer ${key}`,
      'content-type': 'application/json',
    },
  });
  if (!response.ok) throw new Error(`ADMIN_LIST_${response.status}`);

  const payload = (await response.json()) as { users?: AdminUser[] };
  return payload.users?.find((user) => user.email?.toLowerCase() === email.toLowerCase()) ?? null;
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

function inviteInvalid(requestId: string): Response {
  return respond({ error: 'INVITE_INVALID' }, 400, requestId);
}

// Request.headers e imutavel no runtime; o id viaja por WeakMap, nao por header.
const requestIds = new WeakMap<Request, string>();

const core = withSupabase(
  { auth: 'publishable', errors: { detailed: false } },
  async (req, ctx) => {
    const requestId = requestIds.get(req) ?? crypto.randomUUID();

    if (req.method !== 'POST') {
      return respond({ error: 'METHOD_NOT_ALLOWED' }, 405, requestId, { allow: 'POST' });
    }

    let body: InviteBody;
    try {
      body = (await req.json()) as InviteBody;
    } catch {
      return respond({ error: 'INVALID_REQUEST' }, 400, requestId);
    }

    if (
      !body ||
      typeof body !== 'object' ||
      Array.isArray(body) ||
      typeof body.child_id !== 'string' ||
      typeof body.token !== 'string' ||
      typeof body.pin !== 'string'
    ) {
      return respond({ error: 'INVALID_REQUEST' }, 400, requestId);
    }

    if (!PIN_RE.test(body.pin)) {
      return respond({ error: 'INVALID_PIN' }, 400, requestId);
    }

    // Formato de child_id/token ruins entra na mesma resposta das falhas do
    // convite: nao ha porque distinguir "mal formatado" de "inexistente".
    if (!UUID_RE.test(body.child_id) || !TOKEN_RE.test(body.token)) {
      return inviteInvalid(requestId);
    }

    const childId = body.child_id.toLowerCase();
    // O hash precisa ser dos bytes exatos do token, como no 0015. Nao ha
    // normalizacao: token com outra caixa simplesmente nao acha o convite.
    const tokenHashInput = body.token;
    const email = `crianca-${childId}@invite.invalid`;

    let tokenHash: string;
    let pinMaterial: { salt: string; hash: string };
    try {
      tokenHash = await sha256Hex(tokenHashInput);
      pinMaterial = await derivePin(body.pin);
    } catch (error) {
      logInternal(requestId, 'derive', error);
      return inviteInvalid(requestId);
    }

    const admin = ctx.supabaseAdmin.auth.admin;
    let userId: string | undefined;
    let createdHere = false;

    try {
      const existing = await findUserByEmail(email);

      if (existing) {
        const role = existing.app_metadata?.role;
        if (role !== 'child') return inviteInvalid(requestId);
        userId = existing.id;
      } else {
        const created = await admin.createUser({
          id: crypto.randomUUID(),
          email,
          email_confirm: true,
          app_metadata: { role: 'child' },
        });

        if (created.error) {
          // Corrida: outro request criou o mesmo e-mail determinstico.
          // "Usuario ja existe" e reaproveitamento, nao erro.
          if (created.error.status !== 409) throw created.error;
          const raced = await findUserByEmail(email);
          if (!raced) throw new Error('RACE_USER_ABSENT');
          const role = raced.app_metadata?.role;
          if (role !== 'child') return inviteInvalid(requestId);
          userId = raced.id;
        } else {
          if (!created.data.user) throw new Error('CREATE_USER_EMPTY');
          userId = created.data.user.id;
          createdHere = true;
        }
      }
    } catch (error) {
      logInternal(requestId, 'auth', error);
      if (createdHere && userId) {
        try {
          await admin.deleteUser(userId);
        } catch (deleteError) {
          logInternal(requestId, 'compensation', deleteError);
        }
      }
      return inviteInvalid(requestId);
    }

    if (!userId) return inviteInvalid(requestId);

    try {
      const { data, error } = await ctx.supabaseAdmin.rpc('complete_child_invite', {
        p_token_hash: tokenHash,
        p_child_id: childId,
        p_user_id: userId,
        p_pin_salt: pinMaterial.salt,
        p_pin_hash: pinMaterial.hash,
        p_pin_iterations: PIN_ITERATIONS,
      });
      if (error) throw error;
      if (!data) throw new Error('RPC_EMPTY');
    } catch (error) {
      logInternal(requestId, 'rpc', error);
      // Compensacao: o convite nao foi consumido, entao o usuario criado
      // nesta tentativa pode ser apagado sem perder estado util.
      if (createdHere) {
        try {
          await admin.deleteUser(userId);
        } catch (deleteError) {
          logInternal(requestId, 'compensation', deleteError);
        }
      }
      return inviteInvalid(requestId);
    }

    try {
      const { data, error } = await admin.generateLink({ type: 'magiclink', email });
      if (error) throw error;
      const hashedToken = data?.properties?.hashed_token;
      if (typeof hashedToken !== 'string' || hashedToken.length === 0) {
        throw new Error('LINK_EMPTY');
      }
      return respond({ hashed_token: hashedToken }, 200, requestId);
    } catch (error) {
      // O convite ja foi consumido na RPC: nao apagar o usuario aqui. O retry
      // reaproveita o usuario e a RPC devolve sucesso de forma idempotente.
      logInternal(requestId, 'link', error);
      return inviteInvalid(requestId);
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
      // a mesma resposta do convite invalido. Nenhum status sirva de oraculo.
      if (response.status >= 400 && response.status !== 400 && response.status !== 405) {
        return inviteInvalid(requestId);
      }
      response.headers.set('x-request-id', requestId);
      return response;
    } catch (error) {
      logInternal(requestId, 'unhandled', error);
      return inviteInvalid(requestId);
    }
  },
};

export default handler;
