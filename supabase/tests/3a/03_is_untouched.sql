-- A6 (0005): app.is_untouched com os casos de contrato e trava global de
-- catalogo (RLS em public e GRANT fora da lista). Fixtures como postgres;
-- assercoes como authenticated e anon. Termina em rollback.

begin;
select plan(24);

-- ---------------------------------------------------------------------------
-- Catalogo global: RLS em public, GRANT de tabela e EXECUTE de app
-- ---------------------------------------------------------------------------

select is_empty(
  $$
    select c.relname
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relkind = 'r'
      and not c.relrowsecurity
  $$,
  'toda tabela de public tem RLS ativa'
);

select is_empty(
  $$
    (select table_name || ':' || privilege_type
     from information_schema.role_table_grants
     where table_schema = 'public'
       and grantee = 'authenticated')
    except
    select unnest(array[
      'families:SELECT', 'children:SELECT', 'profiles:SELECT',
      'preferences:SELECT', 'notifications:SELECT',
      'task_templates:SELECT', 'task_versions:SELECT', 'task_steps:SELECT',
      'choice_groups:SELECT', 'choice_group_options:SELECT',
      'occurrences:SELECT', 'occurrence_options:SELECT',
      'occurrence_steps:SELECT', 'occurrence_events:SELECT',
      'point_ledger:SELECT', 'child_balances:SELECT'
    ])
  $$,
  'authenticated nao tem GRANT de tabela fora da lista'
);

select is_empty(
  $$
    select unnest(array[
      'families:SELECT', 'children:SELECT', 'profiles:SELECT',
      'preferences:SELECT', 'notifications:SELECT',
      'task_templates:SELECT', 'task_versions:SELECT', 'task_steps:SELECT',
      'choice_groups:SELECT', 'choice_group_options:SELECT',
      'occurrences:SELECT', 'occurrence_options:SELECT',
      'occurrence_steps:SELECT', 'occurrence_events:SELECT',
      'point_ledger:SELECT', 'child_balances:SELECT'
    ])
    except
    (select table_name || ':' || privilege_type
     from information_schema.role_table_grants
     where table_schema = 'public'
       and grantee = 'authenticated')
  $$,
  'authenticated tem SELECT nas 16 relacoes publicas'
);

select is_empty(
  $$
    select 1
    from information_schema.role_table_grants
    where table_schema = 'public'
      and grantee = 'anon'
  $$,
  'anon nao tem privilegio de tabela em public'
);

select is_empty(
  $$
    select c.relname
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    cross join lateral aclexplode(
      coalesce(c.relacl, acldefault('r', c.relowner))
    ) a
    where n.nspname = 'public'
      and c.relkind = 'r'
      and a.grantee = 0
  $$,
  'PUBLIC nao tem privilegio em tabelas de public'
);

select is_empty(
  $$
    select p.proname
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'app'
      and has_function_privilege('authenticated', p.oid, 'EXECUTE')
      and p.proname not in (
        'current_role', 'current_profile_id', 'current_family_id',
        'current_child_id', 'is_parent', 'can_access_child',
        'can_access_choice_group', 'is_untouched'
      )
  $$,
  'authenticated nao executa funcao de app fora da lista'
);

select is_empty(
  $$
    select t
    from unnest(array[
      'current_role', 'current_profile_id', 'current_family_id',
      'current_child_id', 'is_parent', 'can_access_child',
      'can_access_choice_group', 'is_untouched'
    ]) as t
    where not exists (
      select 1
      from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'app'
        and p.proname = t
        and has_function_privilege('authenticated', p.oid, 'EXECUTE')
    )
  $$,
  'authenticated executa os oito helpers de app'
);

select is_empty(
  $$
    select p.proname
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'app'
      and has_function_privilege('anon', p.oid, 'EXECUTE')
  $$,
  'anon nao executa funcoes de app'
);

select is_empty(
  $$
    select p.proname
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    cross join lateral aclexplode(
      coalesce(p.proacl, acldefault('f', p.proowner))
    ) a
    where n.nspname = 'app'
      and a.grantee = 0
      and a.privilege_type = 'EXECUTE'
  $$,
  'PUBLIC nao executa funcoes de app'
);

select ok(
  (select p.prosecdef
      and p.provolatile = 's'
      and coalesce(p.proconfig, '{}') @> array['search_path=""']::text[]
   from pg_proc p
   join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'app'
     and p.proname = 'is_untouched'),
  'app.is_untouched e SECURITY DEFINER, STABLE e search_path vazio'
);

select ok(
  has_function_privilege('authenticated', 'app.is_untouched(uuid)', 'EXECUTE'),
  'authenticated executa app.is_untouched'
);

select ok(
  not has_function_privilege(
    'authenticated',
    'private.occurrence_is_untouched(uuid)',
    'EXECUTE'
  ),
  'authenticated nao executa o helper privado de intocada'
);

-- ---------------------------------------------------------------------------
-- Fixtures (como postgres)
-- ---------------------------------------------------------------------------

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, created_at, updated_at)
values
  ('11111111-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'parent-a@example.test', '', now(), now()),
  ('33333333-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'child-a1@example.test', '', now(), now()),
  ('44444444-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'child-a2@example.test', '', now(), now()),
  ('55555555-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'parent-b@example.test', '', now(), now());

insert into public.families (id, name, time_zone)
values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'Familia A', 'America/Sao_Paulo'),
  ('bbbbbbbb-0000-4000-8000-000000000001', 'Familia B', 'UTC');

insert into public.children (id, family_id, display_name)
values
  ('c1111111-0000-4000-8000-000000000001',
   'aaaaaaaa-0000-4000-8000-000000000001', 'Filha A1'),
  ('c2222222-0000-4000-8000-000000000001',
   'aaaaaaaa-0000-4000-8000-000000000001', 'Filho A2');

insert into public.profiles (id, user_id, family_id, role, display_name, child_id)
values
  ('11111111-0000-4000-8000-000000000001', '11111111-0000-4000-8000-000000000001',
   'aaaaaaaa-0000-4000-8000-000000000001', 'parent', 'Mae A', null),
  ('33333333-0000-4000-8000-000000000001', '33333333-0000-4000-8000-000000000001',
   'aaaaaaaa-0000-4000-8000-000000000001', 'child', 'Filha A1',
   'c1111111-0000-4000-8000-000000000001'),
  ('44444444-0000-4000-8000-000000000001', '44444444-0000-4000-8000-000000000001',
   'aaaaaaaa-0000-4000-8000-000000000001', 'child', 'Filho A2',
   'c2222222-0000-4000-8000-000000000001'),
  ('55555555-0000-4000-8000-000000000001', '55555555-0000-4000-8000-000000000001',
   'bbbbbbbb-0000-4000-8000-000000000001', 'parent', 'Mae B', null);

insert into public.task_templates (id, family_id, child_id, responsible_id)
values (
  '7a000000-0000-4000-8000-000000000001',
  'aaaaaaaa-0000-4000-8000-000000000001',
  'c1111111-0000-4000-8000-000000000001',
  '11111111-0000-4000-8000-000000000001'
);

insert into public.task_versions (
  id, family_id, template_id, child_id, version_number, title, icon, category,
  step_order_mode, recurrence_kind, recurrence_due_date, starts_on,
  requires_confirmation, points_base, modified_by
)
values (
  '8a000000-0000-4000-8000-000000000001',
  'aaaaaaaa-0000-4000-8000-000000000001',
  '7a000000-0000-4000-8000-000000000001',
  'c1111111-0000-4000-8000-000000000001',
  1, 'Arrumar a cama', 'bed', 'rotina', 'fixed', 'single', '2026-03-02',
  '2026-03-01', false, 10, '11111111-0000-4000-8000-000000000001'
);

insert into public.task_steps (
  id, family_id, child_id, version_id, position, kind, title, question,
  checklist_items, shield_enabled
)
values
  ('91000000-0000-4000-8000-000000000001',
   'aaaaaaaa-0000-4000-8000-000000000001',
   'c1111111-0000-4000-8000-000000000001',
   '8a000000-0000-4000-8000-000000000001',
   1, 'checklist', 'Escolher o item', null,
   '[{"id":"i1","label":"Travesseiro"}]'::jsonb, false),
  ('91000000-0000-4000-8000-000000000002',
   'aaaaaaaa-0000-4000-8000-000000000001',
   'c1111111-0000-4000-8000-000000000001',
   '8a000000-0000-4000-8000-000000000001',
   2, 'quiz', null, 'Quantas patas tem um gato?', null, true);

insert into private.step_answer_keys (step_id, correct_answer)
values ('91000000-0000-4000-8000-000000000002', '4');

insert into public.choice_groups (
  id, family_id, child_id, responsible_id, recurrence_kind,
  recurrence_due_date, starts_on
)
values (
  '9a000000-0000-4000-8000-000000000001',
  'aaaaaaaa-0000-4000-8000-000000000001',
  'c1111111-0000-4000-8000-000000000001',
  '11111111-0000-4000-8000-000000000001',
  'single', '2026-03-04', '2026-03-01'
);

insert into public.choice_group_options (group_id, template_id, position)
values (
  '9a000000-0000-4000-8000-000000000001',
  '7a000000-0000-4000-8000-000000000001',
  1
);

insert into public.occurrences (
  id, family_id, child_id, source_type, template_id, choice_group_id,
  version_id, local_date, title, points_base, step_order_mode, status,
  started_at
)
values
  ('a1000000-0000-4000-8000-000000000001',
   'aaaaaaaa-0000-4000-8000-000000000001',
   'c1111111-0000-4000-8000-000000000001', 'template',
   '7a000000-0000-4000-8000-000000000001', null,
   '8a000000-0000-4000-8000-000000000001', '2026-03-02',
   'Arrumar a cama', 10, 'fixed', 'pendente', null),
  ('a1000000-0000-4000-8000-000000000002',
   'aaaaaaaa-0000-4000-8000-000000000001',
   'c1111111-0000-4000-8000-000000000001', 'template',
   '7a000000-0000-4000-8000-000000000001', null,
   '8a000000-0000-4000-8000-000000000001', '2026-03-03',
   'Arrumar a cama', 10, 'fixed', 'emAndamento', now()),
  ('a1000000-0000-4000-8000-000000000003',
   'aaaaaaaa-0000-4000-8000-000000000001',
   'c1111111-0000-4000-8000-000000000001', 'choice_group',
   null, '9a000000-0000-4000-8000-000000000001',
   null, '2026-03-04', 'Escolha do dia', 0, 'fixed', 'pendente', null),
  ('a1000000-0000-4000-8000-000000000004',
   'aaaaaaaa-0000-4000-8000-000000000001',
   'c1111111-0000-4000-8000-000000000001', 'choice_group',
   null, '9a000000-0000-4000-8000-000000000001',
   null, '2026-03-05', 'Escolha do dia', 0, 'fixed', 'pendente', null),
  ('a1000000-0000-4000-8000-000000000005',
   'aaaaaaaa-0000-4000-8000-000000000001',
   'c1111111-0000-4000-8000-000000000001', 'template',
   '7a000000-0000-4000-8000-000000000001', null,
   '8a000000-0000-4000-8000-000000000001', '2026-03-06',
   'Arrumar a cama', 10, 'fixed', 'pendente', null);

insert into public.occurrence_options (
  family_id, child_id, occurrence_id, template_id, position
)
values
  ('aaaaaaaa-0000-4000-8000-000000000001',
   'c1111111-0000-4000-8000-000000000001',
   'a1000000-0000-4000-8000-000000000003',
   '7a000000-0000-4000-8000-000000000001', 1),
  ('aaaaaaaa-0000-4000-8000-000000000001',
   'c1111111-0000-4000-8000-000000000001',
   'a1000000-0000-4000-8000-000000000004',
   '7a000000-0000-4000-8000-000000000001', 1);

update public.occurrences
set version_id = '8a000000-0000-4000-8000-000000000001',
    title = 'Arrumar a cama',
    points_base = 10
where id = 'a1000000-0000-4000-8000-000000000004';

insert into public.occurrence_steps (
  family_id, child_id, occurrence_id, step_id, version_id, position,
  original_position, kind, auto_corrected
)
values
  ('aaaaaaaa-0000-4000-8000-000000000001',
   'c1111111-0000-4000-8000-000000000001',
   'a1000000-0000-4000-8000-000000000001',
   '91000000-0000-4000-8000-000000000001',
   '8a000000-0000-4000-8000-000000000001', 1, 1, 'checklist', false),
  ('aaaaaaaa-0000-4000-8000-000000000001',
   'c1111111-0000-4000-8000-000000000001',
   'a1000000-0000-4000-8000-000000000001',
   '91000000-0000-4000-8000-000000000002',
   '8a000000-0000-4000-8000-000000000001', 2, 2, 'quiz', true),
  ('aaaaaaaa-0000-4000-8000-000000000001',
   'c1111111-0000-4000-8000-000000000001',
   'a1000000-0000-4000-8000-000000000002',
   '91000000-0000-4000-8000-000000000001',
   '8a000000-0000-4000-8000-000000000001', 1, 1, 'checklist', false),
  ('aaaaaaaa-0000-4000-8000-000000000001',
   'c1111111-0000-4000-8000-000000000001',
   'a1000000-0000-4000-8000-000000000002',
   '91000000-0000-4000-8000-000000000002',
   '8a000000-0000-4000-8000-000000000001', 2, 2, 'quiz', true),
  ('aaaaaaaa-0000-4000-8000-000000000001',
   'c1111111-0000-4000-8000-000000000001',
   'a1000000-0000-4000-8000-000000000004',
   '91000000-0000-4000-8000-000000000001',
   '8a000000-0000-4000-8000-000000000001', 1, 1, 'checklist', false),
  ('aaaaaaaa-0000-4000-8000-000000000001',
   'c1111111-0000-4000-8000-000000000001',
   'a1000000-0000-4000-8000-000000000004',
   '91000000-0000-4000-8000-000000000002',
   '8a000000-0000-4000-8000-000000000001', 2, 2, 'quiz', true),
  ('aaaaaaaa-0000-4000-8000-000000000001',
   'c1111111-0000-4000-8000-000000000001',
   'a1000000-0000-4000-8000-000000000005',
   '91000000-0000-4000-8000-000000000001',
   '8a000000-0000-4000-8000-000000000001', 2, 1, 'checklist', false),
  ('aaaaaaaa-0000-4000-8000-000000000001',
   'c1111111-0000-4000-8000-000000000001',
   'a1000000-0000-4000-8000-000000000005',
   '91000000-0000-4000-8000-000000000002',
   '8a000000-0000-4000-8000-000000000001', 1, 2, 'quiz', true);

set constraints all immediate;

-- ---------------------------------------------------------------------------
-- Responsavel A1: casos do contrato (pending, running, group, groupChosen)
-- e a ordem alterada
-- ---------------------------------------------------------------------------

select set_config('request.jwt.claim', '', true);
select set_config(
  'request.jwt.claims',
  jsonb_build_object(
    'sub', '11111111-0000-4000-8000-000000000001',
    'role', 'authenticated',
    'app_metadata', jsonb_build_object('role', 'parent')
  )::text,
  true
);
set local role authenticated;

select is(
  app.is_untouched('a1000000-0000-4000-8000-000000000001'),
  true,
  'intocada/pendente: responsavel A1 ve a ocorrencia intocada'
);
select is(
  app.is_untouched('a1000000-0000-4000-8000-000000000002'),
  false,
  'intocada/iniciada: ocorrencia em andamento nao esta intocada'
);
select is(
  app.is_untouched('a1000000-0000-4000-8000-000000000003'),
  true,
  'intocada/grupo-sem-escolha: grupo pendente sem versao esta intocado'
);
select is(
  app.is_untouched('a1000000-0000-4000-8000-000000000004'),
  false,
  'intocada/grupo-escolhido: grupo com versao escolhida nao esta intocado'
);
select is(
  app.is_untouched('a1000000-0000-4000-8000-000000000005'),
  false,
  'ordem alterada nao esta intocada mesmo pendente'
);
select is(
  app.is_untouched('a1000000-0000-4000-8000-000000000099'),
  false,
  'ocorrencia inexistente responde false'
);

-- ---------------------------------------------------------------------------
-- Crianca A1: so a propria ocorrencia
-- ---------------------------------------------------------------------------

select set_config('request.jwt.claim', '', true);
select set_config(
  'request.jwt.claims',
  jsonb_build_object(
    'sub', '33333333-0000-4000-8000-000000000001',
    'role', 'authenticated',
    'app_metadata', jsonb_build_object('role', 'child')
  )::text,
  true
);
set local role authenticated;

select is(
  app.is_untouched('a1000000-0000-4000-8000-000000000001'),
  true,
  'crianca A1 ve a propria ocorrencia intocada'
);
select is(
  app.is_untouched('a1000000-0000-4000-8000-000000000003'),
  true,
  'crianca A1 ve o proprio grupo sem escolha como intocado'
);
select is(
  app.is_untouched('a1000000-0000-4000-8000-000000000004'),
  false,
  'crianca A1 nao ve o grupo escolhido como intocado'
);

-- ---------------------------------------------------------------------------
-- Outra familia e irmao: sempre false, sem revelar a ocorrencia
-- ---------------------------------------------------------------------------

select set_config('request.jwt.claim', '', true);
select set_config(
  'request.jwt.claims',
  jsonb_build_object(
    'sub', '55555555-0000-4000-8000-000000000001',
    'role', 'authenticated',
    'app_metadata', jsonb_build_object('role', 'parent')
  )::text,
  true
);
set local role authenticated;

select is(
  app.is_untouched('a1000000-0000-4000-8000-000000000001'),
  false,
  'responsavel de outra familia nao sonda ocorrencia intocada'
);

select set_config('request.jwt.claim', '', true);
select set_config(
  'request.jwt.claims',
  jsonb_build_object(
    'sub', '44444444-0000-4000-8000-000000000001',
    'role', 'authenticated',
    'app_metadata', jsonb_build_object('role', 'child')
  )::text,
  true
);
set local role authenticated;

select is(
  app.is_untouched('a1000000-0000-4000-8000-000000000001'),
  false,
  'crianca A2 nao sonda a ocorrencia intocada do irmao'
);

-- ---------------------------------------------------------------------------
-- Anonimo: sem EXECUTE, nem enxerga o schema app
-- ---------------------------------------------------------------------------

select set_config('request.jwt.claim', '', true);
select set_config(
  'request.jwt.claims',
  jsonb_build_object('role', 'anon')::text,
  true
);
set local role anon;

select throws_ok(
  $$select app.is_untouched('a1000000-0000-4000-8000-000000000001')$$,
  '42501', null,
  'anon nao executa app.is_untouched'
);

reset role;

select * from finish();
rollback;
