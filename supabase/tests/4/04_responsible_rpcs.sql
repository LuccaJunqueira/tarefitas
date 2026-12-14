-- Etapa 4, passo 7 (0015): RPCs do responsavel.
-- Fixtures como postgres; termina em rollback.

begin;
select plan(36);

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

create or replace function test_as_parent_a()
returns void
language sql
as $$
  select set_config('request.jwt.claim.role', 'authenticated', true);
  select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
  select set_config('request.jwt.claims', jsonb_build_object(
    'role', 'authenticated',
    'sub', '11111111-1111-4111-8111-111111111111',
    'app_metadata', jsonb_build_object('role', 'parent')
  )::text, true);
  set local role authenticated;
$$;

create or replace function test_as_child_a()
returns void
language sql
as $$
  select set_config('request.jwt.claim.role', 'authenticated', true);
  select set_config('request.jwt.claim.sub', '33333333-3333-4333-8333-333333333333', true);
  select set_config('request.jwt.claims', jsonb_build_object(
    'role', 'authenticated',
    'sub', '33333333-3333-4333-8333-333333333333',
    'app_metadata', jsonb_build_object('role', 'child')
  )::text, true);
  set local role authenticated;
$$;

create or replace function test_as_parent_b()
returns void
language sql
as $$
  select set_config('request.jwt.claim.role', 'authenticated', true);
  select set_config('request.jwt.claim.sub', '55555555-5555-4555-8555-555555555555', true);
  select set_config('request.jwt.claims', jsonb_build_object(
    'role', 'authenticated',
    'sub', '55555555-5555-4555-8555-555555555555',
    'app_metadata', jsonb_build_object('role', 'parent')
  )::text, true);
  set local role authenticated;
$$;

-- usuario autenticado sem perfil (para create_family / accept_guardian_invite)
create or replace function test_as_new_user()
returns void
language sql
as $$
  select set_config('request.jwt.claim.role', 'authenticated', true);
  select set_config('request.jwt.claim.sub', '99999999-9999-4999-8999-999999999999', true);
  select set_config('request.jwt.claims', jsonb_build_object(
    'role', 'authenticated',
    'sub', '99999999-9999-4999-8999-999999999999',
    'app_metadata', jsonb_build_object('role', 'parent')
  )::text, true);
  set local role authenticated;
$$;

create or replace function test_as_new_user_2()
returns void
language sql
as $$
  select set_config('request.jwt.claim.role', 'authenticated', true);
  select set_config('request.jwt.claim.sub', '88888888-8888-4888-8888-888888888888', true);
  select set_config('request.jwt.claims', jsonb_build_object(
    'role', 'authenticated',
    'sub', '88888888-8888-4888-8888-888888888888',
    'app_metadata', jsonb_build_object('role', 'parent')
  )::text, true);
  set local role authenticated;
$$;

-- ---------------------------------------------------------------------------
-- Fixtures base (familias A e B, perfis)
-- ---------------------------------------------------------------------------

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, created_at, updated_at)
values
  ('11111111-1111-4111-8111-111111111111', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'mae-a@example.test', '', now(), now()),
  ('33333333-3333-4333-8333-333333333333', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'filha-a1@example.test', '', now(), now()),
  ('55555555-5555-4555-8555-555555555555', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'mae-b@example.test', '', now(), now()),
  ('88888888-8888-4888-8888-888888888888', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'novo-2@example.test', '', now(), now()),
  ('99999999-9999-4999-8999-999999999999', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'novo@example.test', '', now(), now());

insert into public.families (id, name, time_zone)
values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Familia A', 'America/Sao_Paulo'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'Familia B', 'America/Sao_Paulo');

insert into public.children (id, family_id, display_name)
values
  ('c1111111-1111-4111-8111-111111111111', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Filha A1'),
  ('c3333333-3333-4333-8333-333333333333', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'Filha B');

insert into public.profiles (id, user_id, family_id, role, display_name, child_id)
values
  ('11111111-1111-4111-8111-111111111111', '11111111-1111-4111-8111-111111111111',
   'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'parent', 'Mae A', null),
  ('55555555-5555-4555-8555-555555555555', '55555555-5555-4555-8555-555555555555',
   'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'parent', 'Mae B', null),
  ('33333333-3333-4333-8333-333333333333', '33333333-3333-4333-8333-333333333333',
   'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'child', 'Filha A1',
   'c1111111-1111-4111-8111-111111111111');

insert into public.preferences (id, family_id, profile_id, updated_by)
values
  ('d1000000-0000-4000-8000-000000000001', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', null,
   '11111111-1111-4111-8111-111111111111'),
  ('d1000000-0000-4000-8000-000000000002', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
   '33333333-3333-4333-8333-333333333333', '11111111-1111-4111-8111-111111111111'),
  ('d1000000-0000-4000-8000-000000000003', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', null,
   '55555555-5555-4555-8555-555555555555');
-- rest of tests

-- ---------------------------------------------------------------------------
-- 4) create_child_invite: caminho feliz, revogacao do pendente, validacoes
-- ---------------------------------------------------------------------------

select test_as_parent_a();

select lives_ok(
  $$
    do $d$
    declare v jsonb;
    begin
      v := public.create_child_invite('c1111111-1111-4111-8111-111111111111');
      if (v->>'token') is null or length(v->>'token') <> 64 then
        raise exception 'token ausente ou tamanho errado';
      end if;
      if (v->>'expires_at') is null then
        raise exception 'expires_at ausente';
      end if;
      perform set_config('test.invite1', v->>'token', true);
    end $d$;
  $$,
  'create_child_invite devolve token e expires_at'
);

reset role;

select ok(
  (
    select count(*) = 1
    from private.child_invites
    where child_id = 'c1111111-1111-4111-8111-111111111111'
      and used_at is null and revoked_at is null
  ),
  'um convite pendente criado para a crianca'
);

select ok(
  (
    select token_hash = encode(extensions.digest(convert_to(current_setting('test.invite1', true), 'utf8'), 'sha256'), 'hex')
    from private.child_invites
    where child_id = 'c1111111-1111-4111-8111-111111111111'
      and used_at is null and revoked_at is null
  ),
  'somente o hash SHA-256 do token foi gravado'
);

select ok(
  (
    select token_hash <> current_setting('test.invite1', true)
    from private.child_invites
    where child_id = 'c1111111-1111-4111-8111-111111111111'
      and used_at is null and revoked_at is null
  ),
  'token em texto nao e gravado'
);

select ok(
  (
    select expires_at > now() + interval '47 hours'
       and expires_at < now() + interval '49 hours'
    from private.child_invites
    where child_id = 'c1111111-1111-4111-8111-111111111111'
      and used_at is null and revoked_at is null
  ),
  'expiracao do convite da crianca e ~48h'
);

-- segundo convite revoga o primeiro
select test_as_parent_a();
select lives_ok(
  $$
    do $d$
    declare v jsonb;
    begin
      v := public.create_child_invite('c1111111-1111-4111-8111-111111111111');
      perform set_config('test.invite2', v->>'token', true);
    end $d$;
  $$,
  'segundo create_child_invite sucede'
);
reset role;

select ok(
  (
    select count(*) = 1
    from private.child_invites
    where child_id = 'c1111111-1111-4111-8111-111111111111'
      and used_at is null and revoked_at is null
  ),
  'so um convite pendente por crianca apos reconvite'
);

select ok(
  (
    select count(*) = 1
    from private.child_invites
    where child_id = 'c1111111-1111-4111-8111-111111111111'
      and revoked_at is not null and used_at is null
  ),
  'convite anterior ficou revogado'
);

select ok(
  (
    select current_setting('test.invite1', true) <> current_setting('test.invite2', true)
  ),
  'tokens sao diferentes'
);

-- outra familia nao cria convite para filho alheio
select test_as_parent_b();
select throws_ok(
  $$select public.create_child_invite('c1111111-1111-4111-8111-111111111111')$$,
  'P0001', 'FAMILY_MISMATCH',
  'responsavel de outra familia nao cria convite para filho alheio'
);
reset role;

-- crianca nao cria convite
select test_as_child_a();
select throws_ok(
  $$select public.create_child_invite('c1111111-1111-4111-8111-111111111111')$$,
  'P0001', 'ROLE_NOT_ALLOWED',
  'crianca nao executa create_child_invite'
);
reset role;

-- crianca arquivada
update public.children set archived_at = now() where id = 'c3333333-3333-4333-8333-333333333333';
select test_as_parent_b();
select throws_ok(
  $$select public.create_child_invite('c3333333-3333-4333-8333-333333333333')$$,
  'P0001', 'INVALID_ID',
  'nao cria convite para crianca arquivada'
);
reset role;

-- ---------------------------------------------------------------------------
-- 5) create_guardian_invite: caminho feliz e isolamento
-- ---------------------------------------------------------------------------

select test_as_parent_a();
select lives_ok(
  $$
    do $d$
    declare v jsonb;
    begin
      v := public.create_guardian_invite();
      if (v->>'token') is null or length(v->>'token') <> 64 then
        raise exception 'token ausente ou tamanho errado';
      end if;
      perform set_config('test.ginvite1', v->>'token', true);
    end $d$;
  $$,
  'create_guardian_invite devolve token'
);

select lives_ok(
  $$
    do $d$
    declare v jsonb;
    begin
      v := public.create_guardian_invite();
      perform set_config('test.ginvite2', v->>'token', true);
    end $d$;
  $$,
  'segundo convite de responsavel tambem e criado (varios pendentes)'
);
reset role;

select ok(
  (
    select count(*) = 2
    from private.guardian_invites
    where family_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
      and used_at is null and revoked_at is null
  ),
  'dois convites de responsavel pendentes coexistem na familia'
);

select ok(
  (
    select bool_and(token_hash <> token)
    from (
      select token_hash, current_setting('test.ginvite1', true) as token
      from private.guardian_invites
      where token_hash = encode(extensions.digest(convert_to(current_setting('test.ginvite1', true), 'utf8'), 'sha256'), 'hex')
      union all
      select token_hash, current_setting('test.ginvite2', true) as token
      from private.guardian_invites
      where token_hash = encode(extensions.digest(convert_to(current_setting('test.ginvite2', true), 'utf8'), 'sha256'), 'hex')
    ) s
  ),
  'tokens de responsavel nao sao gravados em texto'
);

select test_as_child_a();
select throws_ok(
  $$select public.create_guardian_invite()$$,
  'P0001', 'ROLE_NOT_ALLOWED',
  'crianca nao executa create_guardian_invite'
);
reset role;

-- ---------------------------------------------------------------------------
-- 6) accept_guardian_invite: caminho feliz
-- ---------------------------------------------------------------------------

select test_as_new_user();
select lives_ok(
  $$
    select public.accept_guardian_invite(current_setting('test.ginvite1', true), 'Tia Nova')
  $$,
  'accept_guardian_invite aceita convite valido para usuario sem familia'
);
reset role;

select ok(
  exists (
    select 1 from public.profiles p
    where p.user_id = '99999999-9999-4999-8999-999999999999'
      and p.family_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
      and p.role = 'parent'
      and p.display_name = 'Tia Nova'
  ),
  'perfil do novo responsavel criado na familia do convite'
);

select ok(
  (
    select used_at is not null
    from private.guardian_invites
    where token_hash = encode(extensions.digest(convert_to(current_setting('test.ginvite1', true), 'utf8'), 'sha256'), 'hex')
  ),
  'convite de responsavel marcado como usado'
);

-- ---------------------------------------------------------------------------
-- 7) accept_guardian_invite: falhas com mensagem unica / estados
-- ---------------------------------------------------------------------------

-- ja tem familia
select test_as_parent_a();
select throws_ok(
  $$select public.accept_guardian_invite(current_setting('test.ginvite2', true), 'Mae A')$$,
  'P0001', 'ALREADY_HAS_FAMILY',
  'usuario com familia nao aceita convite de responsavel'
);
reset role;

-- token usado (ginvite1)
select test_as_new_user_2();
select throws_ok(
  $$select public.accept_guardian_invite(current_setting('test.ginvite1', true), 'Outra')$$,
  'P0001', 'INVITE_INVALID',
  'convite ja usado e rejeitado (INVITE_INVALID)'
);

-- token inexistente/alterado
select throws_ok(
  $$select public.accept_guardian_invite('token-que-nao-existe', 'Outra')$$,
  'P0001', 'INVITE_INVALID',
  'token inexistente e rejeitado (INVITE_INVALID)'
);

-- token vazio
select throws_ok(
  $$select public.accept_guardian_invite('   ', 'Outra')$$,
  'P0001', 'INVITE_INVALID',
  'token vazio e rejeitado (INVITE_INVALID)'
);

-- display_name invalido
select throws_ok(
  $$select public.accept_guardian_invite(current_setting('test.ginvite2', true), '   ')$$,
  'P0001', 'INVALID_NAME',
  'accept_guardian_invite rejeita display_name vazio'
);
reset role;

-- convite expirado (created_at no passado para satisfazer o CHECK, expires_at tambem)
insert into private.guardian_invites (id, family_id, created_by, token_hash, created_at, expires_at)
values (
  'ab000000-0000-4000-8000-000000000001',
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  '11111111-1111-4111-8111-111111111111',
  encode(extensions.digest(convert_to('tok-expirado', 'utf8'), 'sha256'), 'hex'),
  now() - interval '2 hours',
  now() - interval '1 hour'
);

select test_as_new_user_2();
select throws_ok(
  $$select public.accept_guardian_invite('tok-expirado', 'Outra')$$,
  'P0001', 'INVITE_INVALID',
  'convite expirado e rejeitado (INVITE_INVALID)'
);
reset role;

-- convite revogado
insert into private.guardian_invites (id, family_id, created_by, token_hash, expires_at, revoked_at)
values (
  'ab000000-0000-4000-8000-000000000002',
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  '11111111-1111-4111-8111-111111111111',
  encode(extensions.digest(convert_to('tok-revogado', 'utf8'), 'sha256'), 'hex'),
  now() + interval '48 hours',
  now()
);

select test_as_new_user_2();
select throws_ok(
  $$select public.accept_guardian_invite('tok-revogado', 'Outra')$$,
  'P0001', 'INVITE_INVALID',
  'convite revogado e rejeitado (INVITE_INVALID)'
);
reset role;

-- new_user_2 aceita o ginvite2 (ainda pendente) -> vira da familia A
select test_as_new_user_2();
select lives_ok(
  $$select public.accept_guardian_invite(current_setting('test.ginvite2', true), 'Tio Novo')$$,
  'accept_guardian_invite aceita segundo convite pendente para outro usuario'
);
reset role;

select ok(
  exists (
    select 1 from public.profiles p
    where p.user_id = '88888888-8888-4888-8888-888888888888'
      and p.family_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
      and p.role = 'parent'
  ),
  'segundo usuario entrou na mesma familia'
);

-- mesmo usuario tenta aceitar outro convite valido -> ALREADY_HAS_FAMILY (so 1 vence)
insert into private.guardian_invites (id, family_id, created_by, token_hash, expires_at)
values (
  'ab000000-0000-4000-8000-000000000003',
  'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
  '55555555-5555-4555-8555-555555555555',
  encode(extensions.digest(convert_to('tok-outro-valido', 'utf8'), 'sha256'), 'hex'),
  now() + interval '48 hours'
);

select test_as_new_user_2();
select throws_ok(
  $$select public.accept_guardian_invite('tok-outro-valido', 'Tio Novo')$$,
  'P0001', 'ALREADY_HAS_FAMILY',
  'mesmo usuario nao aceita segundo convite de outra familia (so um vence)'
);
reset role;

select ok(
  (
    select count(*) = 1 from public.profiles where user_id = '88888888-8888-4888-8888-888888888888'
  ),
  'usuario continua com um unico perfil'
);

select ok(
  (
    select used_at is null
    from private.guardian_invites
    where id = 'ab000000-0000-4000-8000-000000000003'
  ),
  'convite da outra familia permaneceu pendente'
);

-- mesmo token nao pode ser aceito duas vezes (ginvite2 ja usado)
-- cria um terceiro usuario sem perfil
insert into auth.users (id, instance_id, aud, role, email, encrypted_password, created_at, updated_at)
values ('77777777-7777-4777-8777-777777777777', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'novo-3@example.test', '', now(), now());

select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config('request.jwt.claim.sub', '77777777-7777-4777-8777-777777777777', true);
select set_config('request.jwt.claims', jsonb_build_object(
  'role', 'authenticated', 'sub', '77777777-7777-4777-8777-777777777777',
  'app_metadata', jsonb_build_object('role', 'parent')
)::text, true);
set local role authenticated;

select throws_ok(
  $$select public.accept_guardian_invite(current_setting('test.ginvite2', true), 'Terceiro')$$,
  'P0001', 'INVITE_INVALID',
  'mesmo token nao e aceito duas vezes (INVITE_INVALID)'
);
reset role;

select ok(
  not exists (select 1 from public.profiles where user_id = '77777777-7777-4777-8777-777777777777'),
  'usuario que tentou reutilizar token nao ganhou perfil'
);

-- ---------------------------------------------------------------------------
-- ---------------------------------------------------------------------------
-- 8) NOT_AUTHENTICATED sem uid (sessao autenticada mas sub vazio)
-- ---------------------------------------------------------------------------

select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config('request.jwt.claim.sub', '', true);
select set_config('request.jwt.claims', jsonb_build_object(
  'role', 'authenticated',
  'sub', '',
  'app_metadata', jsonb_build_object('role', 'parent')
)::text, true);
set local role authenticated;

select throws_ok(
  $$select public.create_family('X', 'America/Sao_Paulo', 'X')$$,
  'P0001', 'NOT_AUTHENTICATED',
  'create_family sem auth.uid() rejeita'
);

select throws_ok(
  $$select public.accept_guardian_invite('qualquer', 'X')$$,
  'P0001', 'NOT_AUTHENTICATED',
  'accept_guardian_invite sem auth.uid() rejeita'
);

reset role;

select * from finish();
rollback;
