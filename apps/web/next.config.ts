import type { NextConfig } from 'next';

const missing = !process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const productionBuild = process.env.NODE_ENV === 'production' && (!!process.env.CI || !!process.env.VERCEL);
if (missing && productionBuild) {
  throw new Error(
    'Supabase env ausente no build de producao (NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY).',
  );
}

const nextConfig: NextConfig = {
  reactStrictMode: true,
  transpilePackages: ['@tarefitas/core', '@tarefitas/ui'],
};

export default nextConfig;
