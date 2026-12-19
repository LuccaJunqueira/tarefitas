export type SupabaseBrowserEnv = { url: string; key: string };

export function getSupabaseBrowserEnv(): SupabaseBrowserEnv | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return null;
  return { url, key };
}

/**
 * Falha no build (nao em runtime) quando env obrigatoria falta em build de producao/CI.
 * Build local sem CI/VERCEL continua permitido (proxy/guard degradam).
 */
export function assertSupabaseEnvForBuild(env: NodeJS.ProcessEnv = process.env): void {
  const missing = !env.NEXT_PUBLIC_SUPABASE_URL || !env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const productionBuild = env.NODE_ENV === 'production' && (!!env.CI || !!env.VERCEL);
  if (missing && productionBuild) {
    throw new Error(
      'Supabase env ausente no build de producao (NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY).',
    );
  }
}
