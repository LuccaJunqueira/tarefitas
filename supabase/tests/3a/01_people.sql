-- A5 bloco 1 (0003): RLS, GRANT e isolamento de pessoas, preferencias e
-- notificacoes minimas. Fixtures como postgres; assercoes como anon e
-- authenticated. Termina em rollback.

begin;
select plan(46);

-- ---------------------------------------------------------------------------
-- Catalogo: RLS, politicas e GRANT
-- ---------------------------------------------------------------------------

select ok(
  (select c.relrowsecurity from pg_class c where c.oid = 'public.families'::regclass),
  'RLS ativa em families'
);
select ok(
  (select c.relrowsecurity from pg_class c where c.oid = 'public.children'::regclass),
  'RLS ativa em children'
);
select ok(
  (select c.relrowsecurity from pg_class c where c.oid = 'public.profiles'::regclass),
  'RLS ativa em profiles'
);
select ok(
  (select c.relrowsecurity from pg_class c where c.oid = 'public.preferences'::regclass),
  'RLS ativa em preferences'
);
select ok(
  (select c.relrowsecurity from pg_class c where c.oid = 'public.notifications'::regclass),
  'RLS ativa em notifications'
);
select ok(
  (select c.relrowsecurity from pg_class c where c.oid = 'private.child_invites'::regclass),
  'RLS ativa em private.child_invites'
);

select is(
  (select count(*) from pg_policies where schemaname = 'private' and tablename = 'child_invites'),
  0::bigint,
  'private.child_invites nao tem politica (nega tudo)'
);

select is_empty(
  $$
    select p.oid::regprocedure
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'app'
      and (
        not p.prosecdef
        or p.provolatile <> 's'
        or not (coalesce(p.proconfig, '{}') @> array['search_path=""']::text[])
      )
  $$,
  'todo helper de app e SECURITY DEFINER, STABLE e search_path vazio'
);

select is_empty(
  $$
    select p.oid::regprocedure
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'app'
      and has_function_privilege('anon', p.oid, 'EXECUTE')
  $$,
  'anon nao executa helpers de app'
);

select is_empty(
  $$
    select 1
    from information_schema.role_table_grants
    where table_schema = 'public'
      and table_name in ('families', 'children', 'profiles', 'preferences', 'notifications')
      and grantee = 'anon'
  $$,
  'anon nao tem privilegio de tabela nas tabelas de pessoas'
);

select is_empty(
  $$
    select 1
    from information_schema.role_table_grants
    where table_schema = 'public'
      and table_name in ('families', 'children', 'profiles', 'preferences', 'notifications')
      and grantee = 'authenticated'
      and privilege_type <> 'SELECT'
  $$,
  'authenticated nao tem escrita direta nas tabelas de pessoas'
);

select is_empty(
  $$
    select t
    from unnest(array['families', 'children', 'profiles', 'preferences', 'notifications']) as t
    where not has_table_privilege('authenticated', 'public.' || t, 'SELECT')
  $$,
  'authenticated tem SELECT nas tabelas de pessoas'
);

-- ---------------------------------------------------------------------------
-- Fixtures (como postgres)
-- ---------------------------------------------------------------------------

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, created_at, updated_at)
values
  ('11111111-1111-4111-8111-111111111111', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'parent-a1@example.test', '', now(), now()),
  ('22222222-2222-4222-8222-222222222222', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'parent-a2@example.test', '', now(), now()),
  ('33333333-3333-4333-8333-333333333333', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'child-a1@example.test', '', now(), now()),
  ('44444444-4444-4444-8444-444444444444', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'child-a2@example.test', '', now(), now()),
  ('55555555-5555-4555-8555-555555555555', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'parent-b@example.test', '', now(), now()),
  ('66666666-6666-4666-8666-666666666666', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'child-b@example.test', '', now(), now());

insert into public.families (id, name, time_zone)
values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Familia A', 'America/Sao_Paulo'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'Familia B', 'UTC');

insert into public.children (id, family_id, display_name)
values
  ('c1111111-1111-4111-8111-111111111111', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Filha A1'),
  ('c2222222-2222-4222-8222-222222222222', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Filho A2'),
  ('c3333333-3333-4333-8333-333333333333', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'Filha B');

insert into public.profiles (id, user_id, family_id, role, display_name, child_id)
values
  ('11111111-1111-4111-8111-111111111111', '11111111-1111-4111-8111-111111111111',
   'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'parent', 'Mae A', null),
  ('22222222-2222-4222-8222-222222222222', '22222222-2222-4222-8222-222222222222',
   'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'parent', 'Pai A', null),
  ('33333333-3333-4333-8333-333333333333', '33333333-3333-4333-8333-333333333333',
   'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'child', 'Filha A1',
   'c1111111-1111-4111-8111-111111111111'),
  ('44444444-4444-4444-8444-444444444444', '44444444-4444-4444-8444-444444444444',
   'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'child', 'Filho A2',
   'c2222222-2222-4222-8222-222222222222'),
  ('55555555-5555-4555-8555-555555555555', '55555555-5555-4555-8555-555555555555',
   'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'parent', 'Mae B', null),
  ('66666666-6666-4666-8666-666666666666', '66666666-6666-4666-8666-666666666666',
   'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'child', 'Filha B',
   'c3333333-3333-4333-8333-333333333333');

insert into public.preferences (id, family_id, profile_id, updated_by)
values
  ('d1111111-1111-4111-8111-111111111111', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', null,
   '11111111-1111-4111-8111-111111111111'),
  ('d2222222-2222-4222-8222-222222222222', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
   '11111111-1111-4111-8111-111111111111', '11111111-1111-4111-8111-111111111111'),
  ('d3333333-3333-4333-8333-333333333333', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
   '33333333-3333-4333-8333-333333333333', '11111111-1111-4111-8111-111111111111'),
  ('d4444444-4444-4444-8444-444444444444', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', null,
   '55555555-5555-4555-8555-555555555555');

insert into public.notifications (id, family_id, recipient_id, child_id, kind)
values
  ('e1111111-1111-4111-8111-111111111111', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
   '11111111-1111-4111-8111-111111111111', 'c1111111-1111-4111-8111-111111111111',
   'pin_blocked'),
  ('e2222222-2222-4222-8222-222222222222', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
   '22222222-2222-4222-8222-222222222222', 'c1111111-1111-4111-8111-111111111111',
   'pin_blocked'),
  ('e3333333-3333-4333-8333-333333333333', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
   '55555555-5555-4555-8555-555555555555', 'c3333333-3333-4333-8333-333333333333',
   'pin_blocked');

insert into private.child_invites (id, family_id, child_id, token_hash, expires_at)
values
  ('f1111111-1111-4111-8111-111111111111', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
   'c1111111-1111-4111-8111-111111111111', 'hash-a1', now() + interval '1 day');

-- ---------------------------------------------------------------------------
-- Responsavel A1
-- ---------------------------------------------------------------------------

select set_config('request.jwt.claim', '', true);
select set_config(
  'request.jwt.claims',
  jsonb_build_object(
    'sub', '11111111-1111-4111-8111-111111111111',
    'role', 'authenticated',
    'app_metadata', jsonb_build_object('role', 'parent'),
    'user_metadata', jsonb_build_object('role', 'parent')
  )::text,
  true
);
set local role authenticated;

select is((select count(*) from public.families), 1::bigint,
  'responsavel A1 le apenas a propria familia');
select is((select count(*) from public.profiles), 4::bigint,
  'responsavel A1 le os quatro perfis da familia');
select is((select count(*) from public.children), 2::bigint,
  'responsavel A1 le as duas criancas da familia');
select is((select count(*) from public.preferences), 3::bigint,
  'responsavel A1 le as preferencias da familia');
select is((select count(*) from public.notifications), 1::bigint,
  'responsavel A1 le apenas o proprio aviso');
select is(app.is_parent(), true, 'responsavel A1 e reconhecido como pai');
select is(app.can_access_child('c1111111-1111-4111-8111-111111111111'), true,
  'responsavel A1 acessa a propria crianca');
select is(app.can_access_child('c3333333-3333-4333-8333-333333333333'), false,
  'responsavel A1 nao acessa crianca de outra familia');
select is(
  (select count(*) from public.families where id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'),
  0::bigint,
  'responsavel A1 nao le a familia B'
);
select is(
  (select count(*) from public.profiles where id = '55555555-5555-4555-8555-555555555555'),
  0::bigint,
  'responsavel A1 nao le perfil da familia B'
);
select is(
  (select count(*) from public.children where id = 'c3333333-3333-4333-8333-333333333333'),
  0::bigint,
  'responsavel A1 nao le crianca da familia B'
);
select is(
  (select count(*) from public.notifications where id = 'e3333333-3333-4333-8333-333333333333'),
  0::bigint,
  'responsavel A1 nao le aviso da familia B'
);
select throws_ok(
  $$insert into public.families (name) values ('X')$$,
  '42501',
  null,
  'responsavel A1 nao insere familia direto'
);
select throws_ok(
  $$update public.profiles set display_name = 'X'$$,
  '42501',
  null,
  'responsavel A1 nao altera perfil direto'
);
select throws_ok(
  $$delete from public.children$$,
  '42501',
  null,
  'responsavel A1 nao apaga crianca direto'
);

reset role;

-- ---------------------------------------------------------------------------
-- Crianca A1
-- ---------------------------------------------------------------------------

select set_config('request.jwt.claim', '', true);
select set_config(
  'request.jwt.claims',
  jsonb_build_object(
    'sub', '33333333-3333-4333-8333-333333333333',
    'role', 'authenticated',
    'app_metadata', jsonb_build_object('role', 'child'),
    'user_metadata', jsonb_build_object('role', 'child')
  )::text,
  true
);
set local role authenticated;

select is((select count(*) from public.families), 1::bigint,
  'crianca A1 le a propria familia');
select is((select count(*) from public.profiles), 1::bigint,
  'crianca A1 le apenas o proprio perfil');
select is((select count(*) from public.children), 1::bigint,
  'crianca A1 le apenas o proprio cadastro');
select ok(
  (select count(*) = 2 and bool_and(profile_id is null or profile_id = '33333333-3333-4333-8333-333333333333')
   from public.preferences),
  'crianca A1 le a propria preferencia e o padrao da familia, nada mais'
);
select is(
  (select count(*) from public.preferences where profile_id = '44444444-4444-4444-8444-444444444444'),
  0::bigint,
  'crianca A1 nao le a linha de preferencias do irmao'
);
select is(
  (select count(*) from public.preferences where profile_id = '66666666-6666-4666-8666-666666666666'),
  0::bigint,
  'crianca A1 nao le a linha de preferencias de responsavel'
);
select ok(
  (select bool_and(profile_id is null and family_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa')
   from public.preferences where profile_id is null),
  'linha padrao visivel a crianca e so da propria familia e sem dono de perfil'
);
select is((select count(*) from public.notifications), 0::bigint,
  'crianca A1 nao le avisos dos responsaveis');
select is(app.is_parent(), false, 'crianca A1 nao e reconhecida como pai');
select is(app.current_role(), 'child'::text, 'papel da crianca vem de app_metadata');
select is(
  (select count(*) from public.profiles where id = '44444444-4444-4444-8444-444444444444'),
  0::bigint,
  'crianca A1 nao le o irmao'
);
select is(
  (select count(*) from public.profiles where id = '11111111-1111-4111-8111-111111111111'),
  0::bigint,
  'crianca A1 nao le o perfil do responsavel'
);
select throws_ok(
  $$insert into public.notifications (family_id, recipient_id, kind)
    values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
            '11111111-1111-4111-8111-111111111111', 'pin_blocked')$$,
  '42501',
  null,
  'crianca A1 nao insere notificacao direto'
);
select throws_ok(
  'select count(*) from private.child_invites',
  '42501',
  null,
  'crianca A1 nao acessa private.child_invites'
);

reset role;

-- ---------------------------------------------------------------------------
-- Claim forjada em user_metadata nao muda o papel
-- ---------------------------------------------------------------------------

select set_config('request.jwt.claim', '', true);
select set_config(
  'request.jwt.claims',
  jsonb_build_object(
    'sub', '33333333-3333-4333-8333-333333333333',
    'role', 'authenticated',
    'app_metadata', jsonb_build_object('role', 'child'),
    'user_metadata', jsonb_build_object('role', 'parent')
  )::text,
  true
);
set local role authenticated;

select is(app.is_parent(), false,
  'user_metadata com role parent nao promove a crianca');
select is(app.current_role(), 'child'::text,
  'papel continua vindo de app_metadata');
select is((select count(*) from public.profiles), 1::bigint,
  'claim forjada nao amplia a leitura de perfis');

reset role;

-- ---------------------------------------------------------------------------
-- Anonimo
-- ---------------------------------------------------------------------------

select set_config('request.jwt.claim', '', true);
select set_config(
  'request.jwt.claims',
  jsonb_build_object('role', 'anon')::text,
  true
);
set local role anon;

select throws_ok(
  'select count(*) from public.families',
  '42501',
  null,
  'anon nao le families'
);
select throws_ok(
  'select count(*) from public.notifications',
  '42501',
  null,
  'anon nao le notifications'
);

reset role;

select * from finish();
rollback;


