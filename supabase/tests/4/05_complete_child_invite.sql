-- Etapa 4, passo 8 (0016): RPC que conclui o convite da crianca.
-- Fixtures como postgres; chamadas de RPC como service_role; termina em rollback.

begin;
select plan(41);

-- ---------------------------------------------------------------------------
-- Tokens e hashes (a Edge reproduz exatamente este SHA-256 em UTF-8 + hex)
-- ---------------------------------------------------------------------------

select set_config('test.token_pending', 'tok-child-pending', true);
select set_config('test.token_used', 'tok-child-used', true);
select set_config('test.token_revoked', 'tok-child-revoked', true);
select set_config('test.token_expired', 'tok-child-expired', true);
select set_config('test.token_other', 'tok-child-other-family', true);
select set_config('test.token_reconvite', 'tok-child-reconvite', true);
select set_config('test.token_archived', 'tok-child-archived', true);
select set_config('test.token_race', 'tok-child-race', true);

select set_config('test.hash_pending', encode(extensions.digest(convert_to(current_setting('test.token_pending', true), 'utf8'), 'sha256'), 'hex'), true);
select set_config('test.hash_used', encode(extensions.digest(convert_to(current_setting('test.token_used', true), 'utf8'), 'sha256'), 'hex'), true);
select set_config('test.hash_revoked', encode(extensions.digest(convert_to(current_setting('test.token_revoked', true), 'utf8'), 'sha256'), 'hex'), true);
select set_config('test.hash_expired', encode(extensions.digest(convert_to(current_setting('test.token_expired', true), 'utf8'), 'sha256'), 'hex'), true);
select set_config('test.hash_other', encode(extensions.digest(convert_to(current_setting('test.token_other', true), 'utf8'), 'sha256'), 'hex'), true);
select set_config('test.hash_reconvite', encode(extensions.digest(convert_to(current_setting('test.token_reconvite', true), 'utf8'), 'sha256'), 'hex'), true);
select set_config('test.hash_archived', encode(extensions.digest(convert_to(current_setting('test.token_archived', true), 'utf8'), 'sha256'), 'hex'), true);
select set_config('test.hash_race', encode(extensions.digest(convert_to(current_setting('test.token_race', true), 'utf8'), 'sha256'), 'hex'), true);

-- ---------------------------------------------------------------------------
-- Catalogo: forma, dono e privilegios
-- ---------------------------------------------------------------------------

select ok(
  to_regprocedure('public.complete_child_invite(text,uuid,uuid,bytea,bytea,integer)') is not null,
  'public.complete_child_invite existe'
);

select ok(
  (select prosecdef from pg_proc where oid = to_regprocedure('public.complete_child_invite(text,uuid,uuid,bytea,bytea,integer)')),
  'a RPC e SECURITY DEFINER'
);

select ok(
  (select coalesce(proconfig, '{}') @> array['search_path=""']::text[]
   from pg_proc where oid = to_regprocedure('public.complete_child_invite(text,uuid,uuid,bytea,bytea,integer)')),
  'a RPC tem search_path vazio'
);

select ok(
  (select pg_get_userbyid(proowner) = 'postgres'
   from pg_proc where oid = to_regprocedure('public.complete_child_invite(text,uuid,uuid,bytea,bytea,integer)')),
  'a RPC pertence a postgres'
);

select ok(
  has_function_privilege('service_role', 'public.complete_child_invite(text,uuid,uuid,bytea,bytea,integer)', 'EXECUTE'),
  'service_role executa a RPC'
);

select ok(
  not has_function_privilege('anon', 'public.complete_child_invite(text,uuid,uuid,bytea,bytea,integer)', 'EXECUTE')
    and not has_function_privilege('authenticated', 'public.complete_child_invite(text,uuid,uuid,bytea,bytea,integer)', 'EXECUTE'),
  'anon e authenticated nao executam a RPC'
);

select is_empty(
  $$
    select 1
    from pg_proc p
    cross join lateral aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
    where p.oid = to_regprocedure('public.complete_child_invite(text,uuid,uuid,bytea,bytea,integer)')
      and a.grantee = 0
      and a.privilege_type = 'EXECUTE'
  $$,
  'PUBLIC nao executa a RPC'
);

-- ---------------------------------------------------------------------------
-- Fixtures: familias, criancas, usuarios sinteticos e convites
-- ---------------------------------------------------------------------------

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, created_at, updated_at)
values
  ('11111111-1111-4111-8111-111111111111', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'mae-a@example.test', '', now(), now()),
  ('22222222-2222-4222-8222-222222222222', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'crianca-1@example.test', '', now(), now()),
  ('44444444-4444-4444-8444-444444444444', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'crianca-2@example.test', '', now(), now()),
  ('66666666-6666-4666-8666-666666666666', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'race-1@example.test', '', now(), now()),
  ('77777777-7777-4777-8777-777777777777', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'race-2@example.test', '', now(), now());

insert into public.families (id, name, time_zone)
values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Familia A', 'America/Sao_Paulo'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'Familia B', 'America/Sao_Paulo');

insert into public.children (id, family_id, display_name, archived_at)
values
  ('c1111111-1111-4111-8111-111111111111', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Crianca 1', null),
  ('c2222222-2222-4222-8222-222222222222', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Crianca 2', null),
  ('c3333333-3333-4333-8333-333333333333', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'Crianca B', null),
  ('c4444444-4444-4444-8444-444444444444', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Arquivada', now()),
  ('c5555555-5555-4555-8555-555555555555', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Crianca Race', null),
  ('c6666666-6666-4666-8666-666666666666', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Expirada', null);

insert into public.profiles (id, user_id, family_id, role, display_name, child_id)
values
  ('11111111-1111-4111-8111-111111111111', '11111111-1111-4111-8111-111111111111',
   'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'parent', 'Mae A', null),
  ('22222222-2222-4222-8222-222222222222', null,
   'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'child', 'Crianca 1',
   'c1111111-1111-4111-8111-111111111111'),
  ('44444444-4444-4444-8444-444444444444', '44444444-4444-4444-8444-444444444444',
   'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'child', 'Crianca 2',
   'c2222222-2222-4222-8222-222222222222'),
  ('33333333-3333-4333-8333-333333333333', null,
   'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'child', 'Crianca B',
   'c3333333-3333-4333-8333-333333333333'),
  ('55555555-5555-4555-8555-555555555555', null,
   'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'child', 'Arquivada',
   'c4444444-4444-4444-8444-444444444444'),
  ('66666666-6666-4666-8666-666666666666', null,
   'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'child', 'Crianca Race',
   'c5555555-5555-4555-8555-555555555555'),
  ('bb000000-0000-4000-8000-000000000001', null,
   'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'child', 'Expirada',
   'c6666666-6666-4666-8666-666666666666');

insert into private.child_invites (id, family_id, child_id, token_hash, expires_at, used_at, revoked_at, created_at)
values
  ('ab000000-0000-4000-8000-000000000001', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
   'c1111111-1111-4111-8111-111111111111', current_setting('test.hash_pending', true),
   now() + interval '48 hours', null, null, now()),
  ('ab000000-0000-4000-8000-000000000002', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
   'c1111111-1111-4111-8111-111111111111', current_setting('test.hash_used', true),
   now() + interval '48 hours', now() - interval '1 hour', null, now() - interval '2 hours'),
  ('ab000000-0000-4000-8000-000000000003', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
   'c1111111-1111-4111-8111-111111111111', current_setting('test.hash_revoked', true),
   now() + interval '48 hours', null, now() - interval '1 hour', now() - interval '2 hours'),
  ('ab000000-0000-4000-8000-000000000004', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
   'c6666666-6666-4666-8666-666666666666', current_setting('test.hash_expired', true),
   now() - interval '1 hour', null, null, now() - interval '49 hours'),
  ('ab000000-0000-4000-8000-000000000005', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
   'c3333333-3333-4333-8333-333333333333', current_setting('test.hash_other', true),
   now() + interval '48 hours', null, null, now()),
  ('ab000000-0000-4000-8000-000000000006', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
   'c2222222-2222-4222-8222-222222222222', current_setting('test.hash_reconvite', true),
   now() + interval '48 hours', null, null, now()),
  ('ab000000-0000-4000-8000-000000000007', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
   'c4444444-4444-4444-8444-444444444444', current_setting('test.hash_archived', true),
   now() + interval '48 hours', null, null, now()),
  ('ab000000-0000-4000-8000-000000000008', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
   'c5555555-5555-4555-8555-555555555555', current_setting('test.hash_race', true),
   now() + interval '48 hours', null, null, now());

-- Credencial antiga da crianca 2 (reconvite) e sessoes a revogar
insert into private.child_credentials (
  child_id, pin_salt, pin_hash, pin_iterations, failed_attempts, blocked_until, created_at, updated_at
) values (
  'c2222222-2222-4222-8222-222222222222',
  decode(repeat('99', 16), 'hex'), decode(repeat('88', 32), 'hex'), 600000,
  4, now() + interval '10 minutes', now() - interval '1 hour', now() - interval '1 hour'
);

insert into auth.sessions (id, user_id, created_at, updated_at)
values
  ('ab100000-0000-4000-8000-000000000001', '22222222-2222-4222-8222-222222222222', now(), now()),
  ('ab100000-0000-4000-8000-000000000002', '44444444-4444-4444-8444-444444444444', now(), now());

-- ---------------------------------------------------------------------------
-- 1) primeiro aceite
-- ---------------------------------------------------------------------------

set local role service_role;
select lives_ok(
  $$
    do $d$
    declare v jsonb;
    begin
      v := public.complete_child_invite(
        current_setting('test.hash_pending', true),
        'c1111111-1111-4111-8111-111111111111',
        '22222222-2222-4222-8222-222222222222',
        decode(repeat('aa', 16), 'hex'), decode(repeat('bb', 32), 'hex'), 600000
      );
      perform set_config('test.ret1', v::text, true);
    end $d$;
  $$,
  'convite pendente e consumido com sucesso'
);
reset role;

select ok(
  (select used_at is not null from private.child_invites where id = 'ab000000-0000-4000-8000-000000000001'),
  'convite fica marcado como usado'
);

select ok(
  (select user_id = '22222222-2222-4222-8222-222222222222'
   from public.profiles where child_id = 'c1111111-1111-4111-8111-111111111111' and role = 'child'),
  'usuario sintetico e ligado ao perfil da crianca'
);

select ok(
  (
    select pin_salt = decode(repeat('aa', 16), 'hex')
       and pin_hash = decode(repeat('bb', 32), 'hex')
       and pin_iterations = 600000
       and failed_attempts = 0
       and blocked_until is null
    from private.child_credentials where child_id = 'c1111111-1111-4111-8111-111111111111'
  ),
  'credencial gravada sem tentativas e sem bloqueio'
);

select ok(
  not exists (
    select 1 from private.child_invites
    where token_hash = current_setting('test.token_pending', true)
  )
  and exists (
    select 1 from private.child_invites
    where id = 'ab000000-0000-4000-8000-000000000001'
      and token_hash = current_setting('test.hash_pending', true)
      and token_hash <> current_setting('test.token_pending', true)
  ),
  'token em texto nao e gravado; so o hash SHA-256'
);

select ok(
  current_setting('test.ret1', true)::jsonb ->> 'reused_user' = 'false'
    and current_setting('test.ret1', true)::jsonb ->> 'idempotent' = 'false'
    and current_setting('test.ret1', true)::jsonb ->> 'used_at' is not null,
  'retorno marca primeiro uso, nao reutilizacao'
);

select ok(
  not exists (select 1 from auth.sessions where user_id = '22222222-2222-4222-8222-222222222222'),
  'sessoes antigas do usuario da crianca sao apagadas'
);

-- ---------------------------------------------------------------------------
-- 2) retry idempotente com o mesmo par (token, usuario)
-- ---------------------------------------------------------------------------

set local role service_role;
select lives_ok(
  $$
    do $d$
    declare v jsonb;
    begin
      v := public.complete_child_invite(
        current_setting('test.hash_pending', true),
        'c1111111-1111-4111-8111-111111111111',
        '22222222-2222-4222-8222-222222222222',
        decode(repeat('cc', 16), 'hex'), decode(repeat('dd', 32), 'hex'), 600000
      );
      perform set_config('test.ret2', v::text, true);
    end $d$;
  $$,
  'retry com mesmo token e usuario sucede sem reconsumir'
);
reset role;

select ok(
  current_setting('test.ret2', true)::jsonb ->> 'idempotent' = 'true'
    and current_setting('test.ret2', true)::jsonb ->> 'reused_user' = 'true',
  'retorno do retry e marcado como idempotente'
);

select ok(
  (select pin_salt = decode(repeat('aa', 16), 'hex')
   from private.child_credentials where child_id = 'c1111111-1111-4111-8111-111111111111'),
  'retry nao reescreve a credencial com o material novo'
);

select ok(
  current_setting('test.ret2', true)::jsonb ->> 'used_at'
    = current_setting('test.ret1', true)::jsonb ->> 'used_at',
  'retry nao altera used_at'
);

set local role service_role;
select throws_ok(
  $$select public.complete_child_invite(
    current_setting('test.hash_pending', true),
    'c1111111-1111-4111-8111-111111111111',
    '66666666-6666-4666-8666-666666666666',
    decode(repeat('ee', 16), 'hex'), decode(repeat('ff', 32), 'hex'), 600000
  )$$,
  'P0001', 'INVITE_INVALID',
  'convite ja usado recusa usuario diferente'
);
reset role;

select ok(
  (select user_id = '22222222-2222-4222-8222-222222222222'
   from public.profiles where child_id = 'c1111111-1111-4111-8111-111111111111'),
  'perfil continua ligado ao primeiro usuario'
);

-- ---------------------------------------------------------------------------
-- 3) estados invalidos: mesma mensagem generica
-- ---------------------------------------------------------------------------

set local role service_role;
select throws_ok(
  $$select public.complete_child_invite('nao-existe', 'c1111111-1111-4111-8111-111111111111', '66666666-6666-4666-8666-666666666666', decode(repeat('aa', 16), 'hex'), decode(repeat('bb', 32), 'hex'), 600000)$$,
  'P0001', 'INVITE_INVALID', 'hash inexistente d INVITE_INVALID'
);
select throws_ok(
  $$select public.complete_child_invite(current_setting('test.hash_used', true), 'c1111111-1111-4111-8111-111111111111', '66666666-6666-4666-8666-666666666666', decode(repeat('aa', 16), 'hex'), decode(repeat('bb', 32), 'hex'), 600000)$$,
  'P0001', 'INVITE_INVALID', 'convite usado d INVITE_INVALID'
);
select throws_ok(
  $$select public.complete_child_invite(current_setting('test.hash_revoked', true), 'c1111111-1111-4111-8111-111111111111', '66666666-6666-4666-8666-666666666666', decode(repeat('aa', 16), 'hex'), decode(repeat('bb', 32), 'hex'), 600000)$$,
  'P0001', 'INVITE_INVALID', 'convite revogado d INVITE_INVALID'
);
select throws_ok(
  $$select public.complete_child_invite(current_setting('test.hash_expired', true), 'c6666666-6666-4666-8666-666666666666', '66666666-6666-4666-8666-666666666666', decode(repeat('aa', 16), 'hex'), decode(repeat('bb', 32), 'hex'), 600000)$$,
  'P0001', 'INVITE_INVALID', 'convite expirado d INVITE_INVALID'
);
select throws_ok(
  $$select public.complete_child_invite(current_setting('test.hash_other', true), 'c1111111-1111-4111-8111-111111111111', '66666666-6666-4666-8666-666666666666', decode(repeat('aa', 16), 'hex'), decode(repeat('bb', 32), 'hex'), 600000)$$,
  'P0001', 'INVITE_INVALID', 'convite de outra crianca d INVITE_INVALID'
);
select throws_ok(
  $$select public.complete_child_invite(current_setting('test.hash_archived', true), 'c4444444-4444-4444-8444-444444444444', '66666666-6666-4666-8666-666666666666', decode(repeat('aa', 16), 'hex'), decode(repeat('bb', 32), 'hex'), 600000)$$,
  'P0001', 'INVITE_INVALID', 'crianca arquivada d INVITE_INVALID'
);
select throws_ok(
  $$select public.complete_child_invite(current_setting('test.hash_reconvite', true), 'c2222222-2222-4222-8222-222222222222', '22222222-2222-4222-8222-222222222222', decode(repeat('aa', 16), 'hex'), decode(repeat('bb', 32), 'hex'), 600000)$$,
  'P0001', 'INVITE_INVALID', 'perfil ja com outro usuario d INVITE_INVALID'
);
select throws_ok(
  $$select public.complete_child_invite(current_setting('test.hash_other', true), 'c3333333-3333-4333-8333-333333333333', '44444444-4444-4444-8444-444444444444', decode(repeat('aa', 16), 'hex'), decode(repeat('bb', 32), 'hex'), 600000)$$,
  'P0001', 'INVITE_INVALID', 'usuario ja ligado a outro perfil d INVITE_INVALID'
);
reset role;

-- ---------------------------------------------------------------------------
-- 4) material de PIN invalido: erro de servidor, convite intacto
-- ---------------------------------------------------------------------------

set local role service_role;
select throws_ok(
  $$select public.complete_child_invite(current_setting('test.hash_race', true), 'c5555555-5555-4555-8555-555555555555', '66666666-6666-4666-8666-666666666666', decode(repeat('aa', 8), 'hex'), decode(repeat('bb', 32), 'hex'), 600000)$$,
  'P0001', 'INVALID_PIN_MATERIAL', 'salt curto e recusado'
);
select throws_ok(
  $$select public.complete_child_invite(current_setting('test.hash_race', true), 'c5555555-5555-4555-8555-555555555555', '66666666-6666-4666-8666-666666666666', decode(repeat('aa', 16), 'hex'), decode(repeat('bb', 16), 'hex'), 600000)$$,
  'P0001', 'INVALID_PIN_MATERIAL', 'hash curto e recusado'
);
select throws_ok(
  $$select public.complete_child_invite(current_setting('test.hash_race', true), 'c5555555-5555-4555-8555-555555555555', '66666666-6666-4666-8666-666666666666', decode(repeat('aa', 16), 'hex'), decode(repeat('bb', 32), 'hex'), 99999)$$,
  'P0001', 'INVALID_PIN_MATERIAL', 'iteracoes fora da faixa sao recusadas'
);
reset role;

select ok(
  (select used_at is null from private.child_invites where id = 'ab000000-0000-4000-8000-000000000008'),
  'material invalido nao consome o convite'
);

-- ---------------------------------------------------------------------------
-- 5) reconvite: mesmo usuario sintetico, PIN novo e tentativas zeradas
-- ---------------------------------------------------------------------------

set local role service_role;
select lives_ok(
  $$
    do $d$
    declare v jsonb;
    begin
      v := public.complete_child_invite(
        current_setting('test.hash_reconvite', true),
        'c2222222-2222-4222-8222-222222222222',
        '44444444-4444-4444-8444-444444444444',
        decode(repeat('11', 16), 'hex'), decode(repeat('22', 32), 'hex'), 600000
      );
      perform set_config('test.ret3', v::text, true);
    end $d$;
  $$,
  'reconvite sucede reutilizando o usuario'
);
reset role;

select ok(
  current_setting('test.ret3', true)::jsonb ->> 'reused_user' = 'true'
    and current_setting('test.ret3', true)::jsonb ->> 'idempotent' = 'false',
  'retorno do reconvite marca usuario reutilizado'
);

select ok(
  (
    select pin_salt = decode(repeat('11', 16), 'hex')
       and pin_hash = decode(repeat('22', 32), 'hex')
       and failed_attempts = 0
       and blocked_until is null
    from private.child_credentials where child_id = 'c2222222-2222-4222-8222-222222222222'
  ),
  'reconvite troca a credencial e zera tentativas e bloqueio'
);

select ok(
  not exists (select 1 from auth.sessions where user_id = '44444444-4444-4444-8444-444444444444'),
  'reconvite encerra as sessoes antigas'
);

select ok(
  (select used_at is not null from private.child_invites where id = 'ab000000-0000-4000-8000-000000000006'),
  'convite do reconvite fica usado'
);

-- ---------------------------------------------------------------------------
-- 6) uso unico com usuarios diferentes
-- ---------------------------------------------------------------------------

set local role service_role;
select lives_ok(
  $$select public.complete_child_invite(current_setting('test.hash_race', true), 'c5555555-5555-4555-8555-555555555555', '66666666-6666-4666-8666-666666666666', decode(repeat('aa', 16), 'hex'), decode(repeat('bb', 32), 'hex'), 600000)$$,
  'primeiro usuario vence o convite'
);
select throws_ok(
  $$select public.complete_child_invite(current_setting('test.hash_race', true), 'c5555555-5555-4555-8555-555555555555', '77777777-7777-4777-8777-777777777777', decode(repeat('aa', 16), 'hex'), decode(repeat('bb', 32), 'hex'), 600000)$$,
  'P0001', 'INVITE_INVALID', 'segundo usuario recebe INVITE_INVALID'
);
reset role;

select ok(
  (select user_id = '66666666-6666-4666-8666-666666666666'
   from public.profiles where child_id = 'c5555555-5555-4555-8555-555555555555'),
  'perfil fica ligado ao primeiro usuario'
);

select ok(
  (select count(*) = 1 from private.child_invites
   where id = 'ab000000-0000-4000-8000-000000000008' and used_at is not null),
  'convite de corrida foi consumido uma vez'
);

select * from finish();
rollback;
