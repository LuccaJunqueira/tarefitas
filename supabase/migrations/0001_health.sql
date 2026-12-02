-- Etapa 1: sonda de saude usada pelo keepalive.
--
-- Projetos Supabase novos nao expoem mais as tabelas/funcoes para a Data API
-- por padrao: o GRANT explicito e obrigatorio. A funcao nao le dado de negocio
-- (nao existe tabela ainda) e fica disponivel para as chaves publicaveis, que
-- mapeiam para os papeis `anon` e `authenticated`.
create or replace function public.health()
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select jsonb_build_object('status', 'ok', 'time', now());
$$;

revoke all on function public.health() from public;
grant execute on function public.health() to anon, authenticated;
