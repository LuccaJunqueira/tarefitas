-- Etapa 4, passo 6 (0014): RPCs server-only do login da crianca. Fixtures
-- como postgres; termina em rollback. Cobre catalogo, incremento atomico,
-- bloqueios de 15 min e 1 h, PIN certo durante bloqueio, reset no acerto,
-- aviso ao responsavel e revogacao de sessoes.

begin;
select plan(43);

-- ---------------------------------------------------------------------------
-- Catalogo: funcoes, dono, search_path e privilegios
-- ---------------------------------------------------------------------------

select ok(
  to_regprocedure('public.begin_child_login(uuid)') is not null,
  'public.begin_child_login existe'
);
select ok(
  to_regprocedure('public.finish_child_login(uuid,bytea)') is not null,
  'public.finish_child_login existe'
);
select ok(
  to_regprocedure('public.revoke_child_sessions(uuid)') is not null,
  'public.revoke_child_sessions existe'
);

select ok(
  (
    select bool_and(p.prosecdef)
    from pg_proc p
    where p.oid in (
      to_regprocedure('public.begin_child_login(uuid)'),
      to_regprocedure('public.finish_child_login(uuid,bytea)'),
      to_regprocedure('public.revoke_child_sessions(uuid)')
    )
  ),
  'as tres RPCs sao SECURITY DEFINER'
);

select ok(
  (
    select bool_and(
      coalesce(p.proconfig, '{}') @> array['search_path=""']::text[]
    )
    from pg_proc p
    where p.oid in (
      to_regprocedure('public.begin_child_login(uuid)'),
      to_regprocedure('public.finish_child_login(uuid,bytea)'),
      to_regprocedure('public.revoke_child_sessions(uuid)')
    )
  ),
  'as tres RPCs tem search_path vazio'
);

select ok(
  (
    select bool_and(pg_get_userbyid(p.proowner) = 'postgres')
    from pg_proc p
    where p.oid in (
      to_regprocedure('public.begin_child_login(uuid)'),
      to_regprocedure('public.finish_child_login(uuid,bytea)'),
      to_regprocedure('public.revoke_child_sessions(uuid)')
    )
  ),
  'as tres RPCs pertencem a postgres'
);

select ok(
  has_function_privilege('service_role', 'public.begin_child_login(uuid)', 'EXECUTE')
    and has_function_privilege('service_role', 'public.finish_child_login(uuid,bytea)', 'EXECUTE')
    and has_function_privilege('service_role', 'public.revoke_child_sessions(uuid)', 'EXECUTE'),
  'service_role executa as tres RPCs'
);

select ok(
  not has_function_privilege('anon', 'public.begin_child_login(uuid)', 'EXECUTE')
    and not has_function_privilege('anon', 'public.finish_child_login(uuid,bytea)', 'EXECUTE')
    and not has_function_privilege('anon', 'public.revoke_child_sessions(uuid)', 'EXECUTE')
    and not has_function_privilege('authenticated', 'public.begin_child_login(uuid)', 'EXECUTE')
    and not has_function_privilege('authenticated', 'public.finish_child_login(uuid,bytea)', 'EXECUTE')
    and not has_function_privilege('authenticated', 'public.revoke_child_sessions(uuid)', 'EXECUTE'),
  'anon e authenticated nao executam as RPCs'
);

select is_empty(
  $$
    select 1
    from pg_proc p
    cross join lateral aclexplode(
      coalesce(p.proacl, acldefault('f', p.proowner))
    ) a
    where p.oid in (
      to_regprocedure('public.begin_child_login(uuid)'),
      to_regprocedure('public.finish_child_login(uuid,bytea)'),
      to_regprocedure('public.revoke_child_sessions(uuid)')
    )
      and a.grantee = 0
      and a.privilege_type = 'EXECUTE'
  $$,
  'PUBLIC nao executa as RPCs'
);

select ok(
  (
    select pg_get_function_result(to_regprocedure('public.begin_child_login(uuid)'))
      not like '%pin_hash%'
  ),
  'begin nao expoe pin_hash'
);

select ok(
  not has_table_privilege('service_role', 'public.notifications', 'INSERT'),
  'service_role nao insere aviso direto na tabela'
);

-- ---------------------------------------------------------------------------
-- Fixtures: familia, duas criancas, dois responsaveis e a crianca com usuario
-- ---------------------------------------------------------------------------

insert into public.families (id, name)
values ('e0000000-0000-4000-8000-000000000001', 'Familia E');

insert into public.children (id, family_id, display_name)
values
  (
    'e1000000-0000-4000-8000-000000000001',
    'e0000000-0000-4000-8000-000000000001',
    'Filha E1'
  ),
  (
    'e1000000-0000-4000-8000-000000000002',
    'e0000000-0000-4000-8000-000000000001',
    'Filho E2'
  );

insert into auth.users (
  id, instance_id, aud, role, email, encrypted_password, created_at, updated_at
)
values
  (
    'e2000000-0000-4000-8000-000000000001',
    '00000000-0000-0000-0000-000000000000',
    'authenticated', 'authenticated', 'parent-e1@example.test', '', now(), now()
  ),
  (
    'e2000000-0000-4000-8000-000000000002',
    '00000000-0000-0000-0000-000000000000',
    'authenticated', 'authenticated', 'parent-e2@example.test', '', now(), now()
  );

insert into auth.users (
  id, instance_id, aud, role, email, encrypted_password, created_at, updated_at,
  raw_app_meta_data
)
values (
  'e4000000-0000-4000-8000-000000000001',
  '00000000-0000-0000-0000-000000000000',
  'authenticated', 'authenticated', 'child-e1@example.test', '', now(), now(),
  '{"role":"child"}'::jsonb
);

insert into public.profiles (id, user_id, family_id, role, display_name)
values
  (
    'e3000000-0000-4000-8000-000000000001',
    'e2000000-0000-4000-8000-000000000001',
    'e0000000-0000-4000-8000-000000000001',
    'parent', 'Mae E'
  ),
  (
    'e3000000-0000-4000-8000-000000000002',
    'e2000000-0000-4000-8000-000000000002',
    'e0000000-0000-4000-8000-000000000001',
    'parent', 'Pai E'
  );

insert into public.profiles (id, user_id, family_id, role, display_name, child_id)
values (
  'e5000000-0000-4000-8000-000000000001',
  'e4000000-0000-4000-8000-000000000001',
  'e0000000-0000-4000-8000-000000000001',
  'child', 'Filha E1', 'e1000000-0000-4000-8000-000000000001'
);

insert into private.child_credentials (
  child_id, pin_salt, pin_hash, pin_iterations
)
values (
  'e1000000-0000-4000-8000-000000000001',
  decode(repeat('11', 16), 'hex'),
  decode(repeat('ab', 32), 'hex'),
  600000
);

-- ---------------------------------------------------------------------------
-- begin: uma unica escrita, sem hash e sem linha para crianca inexistente
-- ---------------------------------------------------------------------------

select is_empty(
  $$
    select 1
    from public.begin_child_login('e1000000-0000-4000-8000-0000000000ff'::uuid)
  $$,
  'begin de crianca sem credencial devolve zero linhas'
);

create temp table _begin1 as
select * from public.begin_child_login('e1000000-0000-4000-8000-000000000001');

select is(
  (
    select failed_attempts
    from private.child_credentials
    where child_id = 'e1000000-0000-4000-8000-000000000001'
  ),
  1,
  'begin incrementa a tentativa antes da comparacao'
);
select is(
  (select encode(pin_salt, 'hex') from _begin1),
  encode(decode(repeat('11', 16), 'hex'), 'hex'),
  'begin devolve o salt da credencial'
);
select is(
  (select pin_iterations from _begin1),
  600000,
  'begin devolve as iteracoes'
);
select ok(
  (select blocked_until is null from _begin1),
  'begin devolve bloqueio nulo quando esta liberado'
);

-- ---------------------------------------------------------------------------
-- finish: acerto zera; erro abaixo do limite nao bloqueia
-- ---------------------------------------------------------------------------

create temp table _finish_ok as
select * from public.finish_child_login(
  'e1000000-0000-4000-8000-000000000001',
  decode(repeat('ab', 32), 'hex')
);

select is(
  (select status from _finish_ok),
  'ok',
  'PIN correto devolve ok'
);
select is(
  (
    select failed_attempts
    from private.child_credentials
    where child_id = 'e1000000-0000-4000-8000-000000000001'
  ),
  0,
  'acerto zera as tentativas'
);
select ok(
  (
    select last_success_at is not null
    from private.child_credentials
    where child_id = 'e1000000-0000-4000-8000-000000000001'
  ),
  'acerto grava last_success_at'
);

update private.child_credentials
set failed_attempts = 1, blocked_until = null, last_success_at = null
where child_id = 'e1000000-0000-4000-8000-000000000001';

select * from public.begin_child_login('e1000000-0000-4000-8000-000000000001');

create temp table _finish_invalid as
select * from public.finish_child_login(
  'e1000000-0000-4000-8000-000000000001',
  decode(repeat('cd', 32), 'hex')
);

select is(
  (select status from _finish_invalid),
  'invalid',
  'PIN errado abaixo do limite devolve invalid'
);
select ok(
  (
    select blocked_until is null
    from private.child_credentials
    where child_id = 'e1000000-0000-4000-8000-000000000001'
  ),
  'erro abaixo do limite nao bloqueia'
);
select is(
  (
    select failed_attempts
    from private.child_credentials
    where child_id = 'e1000000-0000-4000-8000-000000000001'
  ),
  2,
  'erro abaixo do limite mantem o contador incrementado'
);

-- ---------------------------------------------------------------------------
-- 5o erro: 15 minutos; durante o bloqueio nao incrementa e nega ate o PIN certo
-- ---------------------------------------------------------------------------

update private.child_credentials
set failed_attempts = 4, blocked_until = null
where child_id = 'e1000000-0000-4000-8000-000000000001';

select * from public.begin_child_login('e1000000-0000-4000-8000-000000000001');

create temp table _finish_5 as
select * from public.finish_child_login(
  'e1000000-0000-4000-8000-000000000001',
  decode(repeat('cd', 32), 'hex')
);

select is(
  (select status from _finish_5),
  'blocked',
  '5o erro devolve blocked'
);
select ok(
  (select blocked_until from _finish_5)
    between now() + interval '14 minutes' and now() + interval '16 minutes',
  '5o erro bloqueia por 15 minutos'
);
select is(
  (
    select failed_attempts
    from private.child_credentials
    where child_id = 'e1000000-0000-4000-8000-000000000001'
  ),
  5,
  '5o erro fica registrado no contador'
);

create temp table _begin_blocked as
select * from public.begin_child_login('e1000000-0000-4000-8000-000000000001');

select is(
  (
    select failed_attempts
    from private.child_credentials
    where child_id = 'e1000000-0000-4000-8000-000000000001'
  ),
  5,
  'begin durante bloqueio nao incrementa'
);
select is(
  (select blocked_until from _begin_blocked),
  (
    select blocked_until
    from private.child_credentials
    where child_id = 'e1000000-0000-4000-8000-000000000001'
  ),
  'begin durante bloqueio devolve o bloqueio vigente'
);

create temp table _finish_blocked as
select * from public.finish_child_login(
  'e1000000-0000-4000-8000-000000000001',
  decode(repeat('ab', 32), 'hex')
);

select is(
  (select status from _finish_blocked),
  'blocked',
  'PIN certo durante o bloqueio continua recusado'
);
select is(
  (
    select failed_attempts
    from private.child_credentials
    where child_id = 'e1000000-0000-4000-8000-000000000001'
  ),
  5,
  'PIN certo durante o bloqueio nao zera o contador'
);

-- ---------------------------------------------------------------------------
-- Aviso ao responsavel: um por responsavel ativo no bloqueio
-- ---------------------------------------------------------------------------

select is(
  (
    select count(*)
    from public.notifications
    where child_id = 'e1000000-0000-4000-8000-000000000001'
      and kind = 'pin_blocked'
  ),
  2::bigint,
  'bloqueio gera um aviso por responsavel'
);
select is(
  (
    select count(*)
    from public.notifications
    where child_id = 'e1000000-0000-4000-8000-000000000001'
      and kind = 'pin_blocked'
      and recipient_id in (
        'e3000000-0000-4000-8000-000000000001',
        'e3000000-0000-4000-8000-000000000002'
      )
  ),
  2::bigint,
  'aviso vai para os dois perfis de responsavel'
);

update public.notifications
set read_at = now()
where child_id = 'e1000000-0000-4000-8000-000000000001';

-- ---------------------------------------------------------------------------
-- 10o erro: 1 hora
-- ---------------------------------------------------------------------------

update private.child_credentials
set failed_attempts = 9, blocked_until = null
where child_id = 'e1000000-0000-4000-8000-000000000001';

select * from public.begin_child_login('e1000000-0000-4000-8000-000000000001');

create temp table _finish_10 as
select * from public.finish_child_login(
  'e1000000-0000-4000-8000-000000000001',
  decode(repeat('cd', 32), 'hex')
);

select is(
  (select status from _finish_10),
  'blocked',
  '10o erro devolve blocked'
);
select ok(
  (select blocked_until from _finish_10)
    between now() + interval '59 minutes' and now() + interval '61 minutes',
  '10o erro bloqueia por 1 hora'
);
select is(
  (
    select count(*)
    from public.notifications
    where child_id = 'e1000000-0000-4000-8000-000000000001'
      and kind = 'pin_blocked'
  ),
  4::bigint,
  'novo bloqueio avisa de novo'
);

-- ---------------------------------------------------------------------------
-- Deduplicacao: aviso nao lido do mesmo tipo/crianca nao se repete
-- ---------------------------------------------------------------------------

update public.notifications
set read_at = now()
where child_id = 'e1000000-0000-4000-8000-000000000001'
  and recipient_id = 'e3000000-0000-4000-8000-000000000002'
  and read_at is null;

update private.child_credentials
set failed_attempts = 9, blocked_until = null
where child_id = 'e1000000-0000-4000-8000-000000000001';

select * from public.begin_child_login('e1000000-0000-4000-8000-000000000001');
select * from public.finish_child_login(
  'e1000000-0000-4000-8000-000000000001',
  decode(repeat('cd', 32), 'hex')
);

select is(
  (
    select count(*)
    from public.notifications
    where child_id = 'e1000000-0000-4000-8000-000000000001'
      and recipient_id = 'e3000000-0000-4000-8000-000000000001'
  ),
  2::bigint,
  'responsavel com aviso nao lido nao recebe duplicata'
);
select is(
  (
    select count(*)
    from public.notifications
    where child_id = 'e1000000-0000-4000-8000-000000000001'
      and recipient_id = 'e3000000-0000-4000-8000-000000000002'
  ),
  3::bigint,
  'responsavel que leu o aviso recebe um novo'
);

-- ---------------------------------------------------------------------------
-- Credencial inexistente e hash de comprimento errado
-- ---------------------------------------------------------------------------

select is(
  (
    select status
    from public.finish_child_login(
      'e1000000-0000-4000-8000-000000000002',
      decode(repeat('ab', 32), 'hex')
    )
  ),
  'missing',
  'finish sem credencial devolve missing'
);

update private.child_credentials
set failed_attempts = 1, blocked_until = null
where child_id = 'e1000000-0000-4000-8000-000000000001';

select * from public.begin_child_login('e1000000-0000-4000-8000-000000000001');

create temp table _finish_short as
select * from public.finish_child_login(
  'e1000000-0000-4000-8000-000000000001',
  decode(repeat('ab', 16), 'hex')
);

select is(
  (select status from _finish_short),
  'invalid',
  'prefixo de 16 bytes nao passa como PIN de 32 bytes'
);
select ok(
  (
    select blocked_until is null
    from private.child_credentials
    where child_id = 'e1000000-0000-4000-8000-000000000001'
  ),
  'hash curto abaixo do limite nao bloqueia'
);

-- ---------------------------------------------------------------------------
-- Revogacao de sessoes: so o usuario sintetico da crianca
-- ---------------------------------------------------------------------------

insert into auth.sessions (id, user_id)
values
  ('e6000000-0000-4000-8000-000000000001', 'e4000000-0000-4000-8000-000000000001'),
  ('e6000000-0000-4000-8000-000000000002', 'e2000000-0000-4000-8000-000000000001');

select is(
  public.revoke_child_sessions('e1000000-0000-4000-8000-000000000001'),
  1,
  'revoke_child_sessions apaga uma sessao'
);
select is(
  (
    select count(*)
    from auth.sessions
    where user_id = 'e4000000-0000-4000-8000-000000000001'
  ),
  0::bigint,
  'sessao da crianca foi apagada'
);
select is(
  (
    select count(*)
    from auth.sessions
    where user_id = 'e2000000-0000-4000-8000-000000000001'
  ),
  1::bigint,
  'sessao do responsavel permanece'
);
select is(
  public.revoke_child_sessions('e1000000-0000-4000-8000-000000000002'),
  0,
  'crianca sem usuario devolve zero'
);

select * from finish();
rollback;
