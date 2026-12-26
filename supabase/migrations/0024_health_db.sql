-- Keepalive A(b): sonda de atividade real no banco, sem expor dado ao chamador.
--
-- `private.health_probe()` executa uma leitura leve em tabela (`public.families`)
-- como `postgres`, com search_path vazio, e devolve apenas booleano. Nenhum
-- GRANT a PUBLIC, anon, authenticated ou service_role; `private` continua sem
-- USAGE para os tres papeis da Data API.
-- `public.health_db()` e a unica excecao documentada de SECURITY DEFINER
-- executavel por `anon`: chama o helper e devolve somente {"status":"ok"}, sem
-- nenhuma coluna da tabela. `public.health()` permanece INTACTA.

create function private.health_probe()
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform 1 from public.families limit 1;
  return true;
end;
$$;

alter function private.health_probe() owner to postgres;
revoke all on function private.health_probe() from public, anon, authenticated, service_role;

create function public.health_db()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select case when private.health_probe() then jsonb_build_object('status', 'ok') end;
$$;

comment on function public.health_db() is
  'Sonda do keepalive: leitura real e leve em public.families via private.health_probe(), devolvendo somente {"status":"ok"}.';

alter function public.health_db() owner to postgres;
revoke all on function public.health_db() from public, anon, authenticated, service_role;
grant execute on function public.health_db() to anon, authenticated;
