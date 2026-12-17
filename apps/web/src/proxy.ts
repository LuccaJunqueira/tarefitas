import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import {
  CHILD_HOME_PATH,
  CHILD_LOGIN_PATH,
  GUARDIAN_INVITE_PATH,
  LOGIN_PATH,
  PARENT_HOME_PATH,
  SIGNUP_PATH,
  isChildPath,
  isParentPath,
} from '@/shared/routes';

type Role = 'parent' | 'child' | null;

function roleFromClaims(claims: unknown): Role {
  if (!claims || typeof claims !== 'object') return null;
  const meta = (claims as { app_metadata?: unknown }).app_metadata;
  if (!meta || typeof meta !== 'object') return null;
  const role = (meta as { role?: unknown }).role;
  return role === 'parent' || role === 'child' ? role : null;
}

function homeFor(role: Role) {
  if (role === 'child') return CHILD_HOME_PATH;
  return PARENT_HOME_PATH;
}

function isInvitePage(pathname: string) {
  return (
    pathname === GUARDIAN_INVITE_PATH ||
    pathname.startsWith('/convite/') ||
    /^\/crianca\/[^/]+\/convite$/.test(pathname)
  );
}

function withNoReferrer(res: NextResponse, pathname: string) {
  if (isInvitePage(pathname)) {
    res.headers.set('Referrer-Policy', 'no-referrer');
  }
  return res;
}

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  // Sem env (ex.: build local sem .env) nao bloqueia rotas publicas.
  if (!url || !key) return withNoReferrer(response, request.nextUrl.pathname);

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => {
          response.cookies.set(name, value, options);
        });
        Object.entries(headers).forEach(([name, value]) => {
          response.headers.set(name, value);
        });
      },
    },
  });

  // IMPORTANTE: getClaims() (nao getSession) para autorizar rota.
  const { data } = await supabase.auth.getClaims();
  const role = roleFromClaims(data?.claims);
  const { pathname } = request.nextUrl;

  const authPages = pathname === LOGIN_PATH || pathname === SIGNUP_PATH || pathname === CHILD_LOGIN_PATH;
  const invitePages = isInvitePage(pathname);
  const protectedRoute = isParentPath(pathname) || isChildPath(pathname);

  if (!role && protectedRoute) {
    const login = new URL(pathname.startsWith('/meu-dia') ? CHILD_LOGIN_PATH : LOGIN_PATH, request.url);
    login.searchParams.set('next', pathname);
    const redirect = NextResponse.redirect(login);
    response.cookies.getAll().forEach((c) => redirect.cookies.set(c));
    return withNoReferrer(redirect, pathname);
  }

  if (role && authPages) {
    const redirect = NextResponse.redirect(new URL(homeFor(role), request.url));
    response.cookies.getAll().forEach((c) => redirect.cookies.set(c));
    return withNoReferrer(redirect, pathname);
  }

  // /convite e /crianca/[id]/convite sao publicos para ler o token do fragmento no cliente.
  // O aceite em si exige auth/RPC no lado cliente.

  if (role === 'child' && (isParentPath(pathname) || /^\/crianca\/[^/]+\/convite$/.test(pathname))) {
    const redirect = NextResponse.redirect(new URL(CHILD_HOME_PATH, request.url));
    response.cookies.getAll().forEach((c) => redirect.cookies.set(c));
    return withNoReferrer(redirect, pathname);
  }

  if (role === 'parent' && isChildPath(pathname)) {
    const redirect = NextResponse.redirect(new URL(PARENT_HOME_PATH, request.url));
    response.cookies.getAll().forEach((c) => redirect.cookies.set(c));
    return withNoReferrer(redirect, pathname);
  }

  // Dado sensivel real deve usar getUser() no server component/action.
  // Aqui o proxy so faz gate por claim + refresh de cookie.
  if (invitePages) {
    // Pagina de convite permanece acessivel para leitura do #fragment no cliente.
  }

  return withNoReferrer(response, pathname);
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)'],
};
