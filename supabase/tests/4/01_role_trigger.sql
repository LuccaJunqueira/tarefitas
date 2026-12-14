-- Etapa 4, passo 5 (0013): papel padrao no primeiro login. Fixtures em
-- auth.users como postgres e uma prova como supabase_auth_admin; rollback.

begin;
select plan(20);

-- ---------------------------------------------------------------------------
-- Catalogo: funcao, trigger e privilegios
-- ---------------------------------------------------------------------------

select ok(
  exists (
    select 1
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'private'
      and p.proname = 'set_default_role'
      and p.prokind = 'f'
  ),
  'private.set_default_role existe'
);

select ok(
  not (
    select p.prosecdef
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'private'
      and p.proname = 'set_default_role'
  ),
  'a funcao e SECURITY INVOKER'
);

select ok(
  (
    select coalesce(p.proconfig, '{}') @> array['search_path=""']::text[]
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'private'
      and p.proname = 'set_default_role'
  ),
  'a funcao tem search_path vazio'
);

select ok(
  (
    select pg_get_userbyid(p.proowner) = 'postgres'
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'private'
      and p.proname = 'set_default_role'
  ),
  'a funcao pertence a postgres'
);

select ok(
  (
    select (t.tgtype & 2) = 2
      and (t.tgtype & 4) = 4
      and not t.tgisinternal
    from pg_trigger t
    join pg_class c on c.oid = t.tgrelid
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'auth'
      and c.relname = 'users'
      and t.tgname = 'set_default_role'
  ),
  'set_default_role e um trigger BEFORE INSERT em auth.users'
);

select ok(
  (
    select p.proname = 'set_default_role'
      and n2.nspname = 'private'
    from pg_trigger t
    join pg_class c on c.oid = t.tgrelid
    join pg_namespace n on n.oid = c.relnamespace
    join pg_proc p on p.oid = t.tgfoid
    join pg_namespace n2 on n2.oid = p.pronamespace
    where n.nspname = 'auth'
      and c.relname = 'users'
      and t.tgname = 'set_default_role'
  ),
  'o trigger chama a funcao de private'
);

select ok(
  not has_table_privilege('service_role', 'auth.users', 'TRIGGER'),
  'service_role nao tem TRIGGER em auth.users'
);

select ok(
  has_table_privilege('postgres', 'auth.users', 'TRIGGER'),
  'postgres tem TRIGGER em auth.users'
);

select ok(
  not has_function_privilege('anon', 'private.set_default_role()', 'EXECUTE')
    and not has_function_privilege('authenticated', 'private.set_default_role()', 'EXECUTE')
    and not has_function_privilege('service_role', 'private.set_default_role()', 'EXECUTE'),
  'anon, authenticated e service_role nao executam a funcao'
);

select is_empty(
  $$
    select 1
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    cross join lateral aclexplode(
      coalesce(p.proacl, acldefault('f', p.proowner))
    ) a
    where n.nspname = 'private'
      and p.proname = 'set_default_role'
      and a.grantee = 0
      and a.privilege_type = 'EXECUTE'
  $$,
  'PUBLIC nao executa a funcao'
);

-- ---------------------------------------------------------------------------
-- Papel no insert (como postgres)
-- ---------------------------------------------------------------------------

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, created_at, updated_at)
values (
  'a0000001-0000-4000-8000-000000000001',
  '00000000-0000-0000-0000-000000000000',
  'authenticated', 'authenticated', 'role-trigger-1@example.test', '', now(), now()
);

select is(
  (select raw_app_meta_data ->> 'role'
   from auth.users where id = 'a0000001-0000-4000-8000-000000000001'),
  'parent',
  'sem app_metadata o papel vira parent'
);

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, created_at, updated_at, raw_app_meta_data)
values (
  'a0000001-0000-4000-8000-000000000002',
  '00000000-0000-0000-0000-000000000000',
  'authenticated', 'authenticated', 'role-trigger-2@example.test', '', now(), now(),
  '{"role":"child","provider":"email"}'::jsonb
);

select is(
  (select raw_app_meta_data ->> 'role'
   from auth.users where id = 'a0000001-0000-4000-8000-000000000002'),
  'child',
  'papel child vindo do servidor nao e sobrescrito'
);

select ok(
  (
    select raw_app_meta_data ->> 'role' = 'child'
      and raw_app_meta_data ->> 'provider' = 'email'
    from auth.users where id = 'a0000001-0000-4000-8000-000000000002'
  ),
  'chaves vizinhas do app_metadata sao preservadas'
);

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, created_at, updated_at, raw_user_meta_data)
values (
  'a0000001-0000-4000-8000-000000000003',
  '00000000-0000-0000-0000-000000000000',
  'authenticated', 'authenticated', 'role-trigger-3@example.test', '', now(), now(),
  '{"role":"parent"}'::jsonb
);

select is(
  (select raw_app_meta_data ->> 'role'
   from auth.users where id = 'a0000001-0000-4000-8000-000000000003'),
  'parent',
  'role em user_metadata nao serve de fonte, mas o trigger grava parent'
);

select is(
  (select raw_user_meta_data ->> 'role'
   from auth.users where id = 'a0000001-0000-4000-8000-000000000003'),
  'parent',
  'user_metadata fica intacto depois do trigger'
);

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, created_at, updated_at, raw_app_meta_data)
values (
  'a0000001-0000-4000-8000-000000000004',
  '00000000-0000-0000-0000-000000000000',
  'authenticated', 'authenticated', 'role-trigger-4@example.test', '', now(), now(),
  '{"provider":"email","providers":["email"]}'::jsonb
);

select ok(
  (
    select raw_app_meta_data ->> 'role' = 'parent'
      and raw_app_meta_data ->> 'provider' = 'email'
      and raw_app_meta_data -> 'providers' = '["email"]'::jsonb
    from auth.users where id = 'a0000001-0000-4000-8000-000000000004'
  ),
  'app_metadata do GoTrue ganha role parent e preserva provider/providers'
);

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, created_at, updated_at, raw_app_meta_data)
values (
  'a0000001-0000-4000-8000-000000000005',
  '00000000-0000-0000-0000-000000000000',
  'authenticated', 'authenticated', 'role-trigger-5@example.test', '', now(), now(),
  '{"role":"parent"}'::jsonb
);

select is(
  (select raw_app_meta_data ->> 'role'
   from auth.users where id = 'a0000001-0000-4000-8000-000000000005'),
  'parent',
  'papel parent explicito continua parent'
);

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, created_at, updated_at, raw_app_meta_data)
values (
  'a0000001-0000-4000-8000-000000000006',
  '00000000-0000-0000-0000-000000000000',
  'authenticated', 'authenticated', 'role-trigger-6@example.test', '', now(), now(),
  '{"role":""}'::jsonb
);

select is(
  (select raw_app_meta_data ->> 'role'
   from auth.users where id = 'a0000001-0000-4000-8000-000000000006'),
  'parent',
  'papel vazio tambem vira parent'
);

-- ---------------------------------------------------------------------------
-- Prova sob o papel do GoTrue: ele insere em auth.users, mas nao tem EXECUTE
-- na funcao. O disparo real e provado fora do pgTAP, com signup no GoTrue.
-- ---------------------------------------------------------------------------

select ok(
  has_table_privilege('supabase_auth_admin', 'auth.users', 'INSERT'),
  'supabase_auth_admin pode inserir em auth.users'
);

select ok(
  not has_function_privilege('supabase_auth_admin', 'private.set_default_role()', 'EXECUTE'),
  'supabase_auth_admin nao recebe EXECUTE na funcao'
);

select * from finish();
rollback;
