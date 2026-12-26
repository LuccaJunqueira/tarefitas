-- Keepalive A(b): public.health_db() e private.health_probe() (0024).
-- Roda como postgres nas asserções de catalogo e como anon nas chamadas;
-- a transacao termina em rollback.

begin;
select plan(14);

-- Uma familia sintetica para provar que nenhuma coluna vaza na resposta.
insert into public.families (id, name, time_zone)
values ('a4024000-0000-4000-8000-000000000024','Familia Sonda Secreta','America/Sao_Paulo');

-- ---------------------------------------------------------------------------
-- Comportamento como anon
-- ---------------------------------------------------------------------------

set local role anon;

select is(
  (select public.health_db()),
  '{"status": "ok"}'::jsonb,
  'anon recebe exatamente {"status":"ok"} de health_db()'
);

select ok(
  (select public.health_db()::text not like '%a4024000-0000-4000-8000-000000000024%'
      and public.health_db()::text not like '%Familia Sonda Secreta%'
      and public.health_db()::text not like '%America/Sao_Paulo%'),
  'resposta nao contem nenhuma coluna de families'
);

select throws_ok(
  $$select private.health_probe()$$,
  '42501',
  null,
  'anon nao chama private.health_probe() diretamente'
);

select is(
  (select array_agg(k) from (select jsonb_object_keys(public.health_db()) as k) t),
  array['status']::text[],
  'resposta de health_db() tem somente a chave status'
);

select is_empty(
  $$
    select c.relname
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relkind in ('r', 'v', 'm')
      and has_table_privilege('anon', c.oid, 'SELECT')
  $$,
  'anon continua sem SELECT em qualquer tabela ou view de public'
);

select is_empty(
  $$
    select proname
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and has_function_privilege('anon', p.oid, 'EXECUTE')
      and proname not in ('health', 'health_db')
  $$,
  'anon nao executa outra funcao de public alem de health e health_db'
);

select ok(
  (select v->>'status' from (select public.health() as v) t) = 'ok'
    and (select v->'time' from (select public.health() as v) t) is not null,
  'health() continua devolvendo status ok e time para anon'
);

reset role;

-- ---------------------------------------------------------------------------
-- Forma e permissoes dos objetos (postgres)
-- ---------------------------------------------------------------------------

select ok(
  (select f.prosecdef and f.proowner = 'postgres'::regrole and f.provolatile = 's'
      and coalesce(f.proconfig, '{}') @> array['search_path=""']::text[]
      and pg_get_function_result(f.oid) = 'jsonb'
      and pg_get_function_identity_arguments(f.oid) = ''
     from pg_proc f
     join pg_namespace n on n.oid = f.pronamespace
     where n.nspname = 'public' and f.proname = 'health_db'),
  'health_db e SECURITY DEFINER, dona postgres, STABLE, search_path vazio e sem argumentos'
);

select ok(
  (select not f.prosecdef and f.provolatile = 's'
      and coalesce(f.proconfig, '{}') @> array['search_path=""']::text[]
      and pg_get_function_result(f.oid) = 'jsonb'
     from pg_proc f
     join pg_namespace n on n.oid = f.pronamespace
     where n.nspname = 'public' and f.proname = 'health'),
  'health() permanece SECURITY INVOKER, STABLE, search_path vazio'
);

select ok(
  not has_function_privilege('anon', 'private.health_probe()', 'EXECUTE')
    and not has_function_privilege('authenticated', 'private.health_probe()', 'EXECUTE')
    and not has_function_privilege('service_role', 'private.health_probe()', 'EXECUTE')
    and not exists (
      select 1
      from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
      cross join lateral aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
      where n.nspname = 'private' and p.proname = 'health_probe'
        and a.grantee = 0 and a.privilege_type = 'EXECUTE'
    ),
  'private.health_probe sem EXECUTE para anon, authenticated, service_role e PUBLIC'
);

select ok(
  not has_schema_privilege('anon', 'private', 'USAGE')
    and not has_schema_privilege('authenticated', 'private', 'USAGE')
    and not has_schema_privilege('service_role', 'private', 'USAGE'),
  'private continua sem USAGE para anon, authenticated e service_role'
);

select ok(
  has_function_privilege('anon', 'public.health_db()', 'EXECUTE')
    and has_function_privilege('authenticated', 'public.health_db()', 'EXECUTE')
    and not has_function_privilege('service_role', 'public.health_db()', 'EXECUTE')
    and not exists (
      select 1
      from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
      cross join lateral aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
      where n.nspname = 'public' and p.proname = 'health_db'
        and a.grantee = 0 and a.privilege_type = 'EXECUTE'
    ),
  'health_db EXECUTE so para anon e authenticated, sem PUBLIC nem service_role'
);

select ok(
  (select f.prosecdef and f.proowner = 'postgres'::regrole and f.provolatile = 's'
      and coalesce(f.proconfig, '{}') @> array['search_path=""']::text[]
      and pg_get_function_result(f.oid) = 'boolean'
     from pg_proc f
     join pg_namespace n on n.oid = f.pronamespace
     where n.nspname = 'private' and f.proname = 'health_probe'),
  'private.health_probe e SECURITY DEFINER, dona postgres, STABLE e search_path vazio'
);

select is_empty(
  $$
    select c.relname
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relkind in ('r', 'v', 'm')
      and (
        has_table_privilege('anon', c.oid, 'SELECT')
        or has_table_privilege('anon', c.oid, 'INSERT')
        or has_table_privilege('anon', c.oid, 'UPDATE')
        or has_table_privilege('anon', c.oid, 'DELETE')
      )
  $$,
  'anon nao tem privilegio de tabela alguma em public (inclusive a recem-inserida)'
);

select * from finish();
rollback;
