import { describe, expect, it } from '@jest/globals';
import { assertSupabaseEnvForBuild, getSupabaseBrowserEnv } from './env';

describe('supabase env', () => {
  it('retorna null quando env do browser ausente', () => {
    expect(getSupabaseBrowserEnv()).toBeNull();
  });

  it('falha no build de producao/CI quando env ausente', () => {
    expect(() => assertSupabaseEnvForBuild({ NODE_ENV: 'production', CI: 'true' } as NodeJS.ProcessEnv)).toThrow(/Supabase env ausente/);
  });

  it('nao falha em build local sem CI/VERCEL', () => {
    expect(() => assertSupabaseEnvForBuild({ NODE_ENV: 'production' } as NodeJS.ProcessEnv)).not.toThrow();
    expect(() => assertSupabaseEnvForBuild({ NODE_ENV: 'development' } as NodeJS.ProcessEnv)).not.toThrow();
  });
});
