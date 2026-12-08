-- A5 bloco 2 (0004): tarefas, ocorrencias, opcoes, eventos, pontos e gabarito.
-- Fixtures como postgres; RLS como anon/authenticated; imutabilidade e
-- coerencia como postgres (dono da tabela). Termina em rollback.

begin;
select plan(104);

-- ---------------------------------------------------------------------------
-- Catalogo: RLS, politicas, GRANT e gabarito fora da Data API
-- ---------------------------------------------------------------------------

select is_empty(
  $$
    select t
    from unnest(array[
      'public.task_templates', 'public.task_versions', 'public.task_steps',
      'private.step_answer_keys', 'public.choice_groups',
      'public.choice_group_options', 'public.occurrences',
      'public.occurrence_options', 'public.occurrence_steps',
      'public.occurrence_events', 'public.point_ledger'
    ]) as t
    where not (select c.relrowsecurity from pg_class c where c.oid = t::regclass)
  $$,
  'RLS ativa nas onze tabelas da 0004'
);

-- TRUNCATE de tabela referenciada por FK e recusado pelo PostgreSQL antes do
-- trigger; o catalogo cobre as sete e a execucao cobre as nao referenciadas.
select is(
  (select count(*)
   from pg_trigger t
   join pg_class c on c.oid = t.tgrelid
   join pg_namespace n on n.oid = c.relnamespace
   join pg_proc p on p.oid = t.tgfoid
   where not t.tgisinternal
     and (t.tgtype & 32) = 32
     and (t.tgtype & 2) = 2
     and p.proname = 'reject_truncate'
     and format('%I.%I', n.nspname, c.relname) in (
       'public.task_versions', 'public.task_steps', 'private.step_answer_keys',
       'public.occurrence_options', 'public.occurrence_events',
       'public.point_ledger', 'public.choice_group_options'
     )),
  7::bigint,
  'as sete tabelas imutaveis tem trigger BEFORE TRUNCATE'
);

select is(
  (select count(*) from pg_policies
    where schemaname = 'private' and tablename = 'step_answer_keys'),
  0::bigint,
  'private.step_answer_keys nao tem politica (nega tudo)'
);

select is_empty(
  $$
    select 1
    from information_schema.role_table_grants
    where table_schema = 'private'
      and grantee in ('anon', 'authenticated')
  $$,
  'nem anon nem authenticated tem privilegio em private'
);

select is_empty(
  $$
    select 1
    from information_schema.role_table_grants
    where table_schema = 'public'
      and table_name in (
        'task_templates', 'task_versions', 'task_steps', 'choice_groups',
        'choice_group_options', 'occurrences', 'occurrence_options',
        'occurrence_steps', 'occurrence_events', 'point_ledger'
      )
      and grantee = 'anon'
  $$,
  'anon nao tem privilegio nas tabelas de tarefas'
);

select is_empty(
  $$
    select 1
    from information_schema.role_table_grants
    where table_schema = 'public'
      and table_name in (
        'task_templates', 'task_versions', 'task_steps', 'choice_groups',
        'choice_group_options', 'occurrences', 'occurrence_options',
        'occurrence_steps', 'occurrence_events', 'point_ledger'
      )
      and grantee = 'authenticated'
      and privilege_type <> 'SELECT'
  $$,
  'authenticated so tem SELECT nas tabelas de tarefas'
);

select is_empty(
  $$
    select t
    from unnest(array[
      'task_templates', 'task_versions', 'task_steps', 'choice_groups',
      'choice_group_options', 'occurrences', 'occurrence_options',
      'occurrence_steps', 'occurrence_events', 'point_ledger'
    ]) as t
    where not has_table_privilege('authenticated', 'public.' || t, 'SELECT')
  $$,
  'authenticated tem SELECT nas dez tabelas publicas da 0004'
);

select is_empty(
  $$
    select schemaname || '.' || viewname
    from pg_views
    where definition ilike '%step_answer_keys%'
    union all
    select schemaname || '.' || matviewname
    from pg_matviews
    where definition ilike '%step_answer_keys%'
  $$,
  'nenhuma VIEW vaza private.step_answer_keys'
);

select is_empty(
  $$
    select table_schema || '.' || table_name
    from information_schema.columns
    where table_schema in ('public', 'app')
      and column_name = 'correct_answer'
  $$,
  'correct_answer nao existe em schema exposto'
);

select is_empty(
  $$
    select 1
    from information_schema.tables
    where table_schema = 'public' and table_name = 'step_answer_keys'
  $$,
  'step_answer_keys nao existe em public'
);

select ok(
  has_function_privilege(
    'authenticated', 'app.can_access_choice_group(uuid)', 'EXECUTE'
  ),
  'authenticated executa o helper de politica do grupo'
);

select ok(
  not has_function_privilege(
    'authenticated',
    'app.recurrence_fields_valid(text, date, text[], integer, date)',
    'EXECUTE'
  ),
  'authenticated nao executa o helper de CHECK de recorrencia'
);

select is_empty(
  $$
    select conname
    from pg_constraint
    where contype = 'f'
      and confrelid = 'public.occurrences'::regclass
      and confdeltype <> 'r'
  $$,
  'todas as FKs para occurrences continuam RESTRICT'
);

select is(
  (select count(*)
   from pg_trigger t
   join pg_class c on c.oid = t.tgrelid
   join pg_proc p on p.oid = t.tgfoid
   where not t.tgisinternal
     and (t.tgtype & 2) = 2
     and (t.tgtype & 8) = 8
     and p.proname = 'guard_occurrence_delete'
     and c.oid in (
       'public.occurrences'::regclass,
       'public.occurrence_options'::regclass,
       'public.occurrence_steps'::regclass
     )),
  3::bigint,
  'occurrences, occurrence_options e occurrence_steps tem o guard de exclusao controlada'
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

insert into public.task_templates (id, family_id, child_id, responsible_id)
values
  ('7a000000-0000-4000-8000-000000000001', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
   'c1111111-1111-4111-8111-111111111111', '11111111-1111-4111-8111-111111111111'),
  ('7a000000-0000-4000-8000-000000000002', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
   'c2222222-2222-4222-8222-222222222222', '11111111-1111-4111-8111-111111111111'),
  ('7a000000-0000-4000-8000-000000000003', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
   'c1111111-1111-4111-8111-111111111111', '11111111-1111-4111-8111-111111111111'),
  ('7b000000-0000-4000-8000-000000000001', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
   'c3333333-3333-4333-8333-333333333333', '55555555-5555-4555-8555-555555555555');

insert into public.task_versions (
  id, family_id, template_id, child_id, version_number, title, icon, category,
  step_order_mode, recurrence_kind, recurrence_due_date, starts_on,
  requires_confirmation, points_base, modified_by
)
values
  ('8a000000-0000-4000-8000-000000000001', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
   '7a000000-0000-4000-8000-000000000001', 'c1111111-1111-4111-8111-111111111111',
   1, 'Arrumar a cama', 'bed', 'rotina', 'fixed', 'single', '2026-12-10', '2026-12-01',
   false, 10, '11111111-1111-4111-8111-111111111111'),
  ('8a000000-0000-4000-8000-000000000002', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
   '7a000000-0000-4000-8000-000000000002', 'c2222222-2222-4222-8222-222222222222',
   1, 'Escovar os dentes', 'tooth', 'higiene', 'fixed', 'single', '2026-12-10',
   '2026-12-01', false, 10, '11111111-1111-4111-8111-111111111111'),
  ('8a000000-0000-4000-8000-000000000003', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
   '7a000000-0000-4000-8000-000000000003', 'c1111111-1111-4111-8111-111111111111',
   1, 'Ler um livro', 'book', 'estudo', 'fixed', 'single', '2026-12-10', '2026-12-01',
   false, 10, '11111111-1111-4111-8111-111111111111'),
  ('8b000000-0000-4000-8000-000000000001', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
   '7b000000-0000-4000-8000-000000000001', 'c3333333-3333-4333-8333-333333333333',
   1, 'Guardar brinquedos', 'toy', 'rotina', 'fixed', 'single', '2026-12-10',
   '2026-12-01', false, 10, '55555555-5555-4555-8555-555555555555');

insert into public.task_steps (
  id, family_id, child_id, version_id, position, kind, title, question,
  checklist_items, shield_enabled
)
values
  ('91000000-0000-4000-8000-000000000001', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
   'c1111111-1111-4111-8111-111111111111', '8a000000-0000-4000-8000-000000000001',
   1, 'checklist', 'Escolher o item', null,
   '[{"id":"i1","label":"Travesseiro"}]'::jsonb, false),
  ('91000000-0000-4000-8000-000000000002', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
   'c1111111-1111-4111-8111-111111111111', '8a000000-0000-4000-8000-000000000001',
   2, 'quiz', null, 'Quantas patas tem um gato?', null, true),
  ('91000000-0000-4000-8000-000000000003', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
   'c2222222-2222-4222-8222-222222222222', '8a000000-0000-4000-8000-000000000002',
   1, 'checklist', 'Item', null,
   '[{"id":"i1","label":"Escova"}]'::jsonb, false),
  ('91000000-0000-4000-8000-000000000004', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
   'c1111111-1111-4111-8111-111111111111', '8a000000-0000-4000-8000-000000000003',
   1, 'checklist', 'Item', null,
   '[{"id":"i1","label":"Livro"}]'::jsonb, false),
  ('91000000-0000-4000-8000-000000000005', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
   'c3333333-3333-4333-8333-333333333333', '8b000000-0000-4000-8000-000000000001',
   1, 'checklist', 'Item', null,
   '[{"id":"i1","label":"Brinquedo"}]'::jsonb, false);

insert into private.step_answer_keys (step_id, correct_answer)
values ('91000000-0000-4000-8000-000000000002', '4');

insert into public.choice_groups (
  id, family_id, child_id, responsible_id, recurrence_kind, recurrence_due_date, starts_on
)
values
  ('9a000000-0000-4000-8000-000000000001', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
   'c1111111-1111-4111-8111-111111111111', '11111111-1111-4111-8111-111111111111',
   'single', '2026-12-11', '2026-12-01'),
  ('9a000000-0000-4000-8000-000000000002', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
   'c2222222-2222-4222-8222-222222222222', '11111111-1111-4111-8111-111111111111',
   'single', '2026-12-11', '2026-12-01');

insert into public.choice_group_options (group_id, template_id, position)
values
  ('9a000000-0000-4000-8000-000000000001', '7a000000-0000-4000-8000-000000000001', 1),
  ('9a000000-0000-4000-8000-000000000001', '7a000000-0000-4000-8000-000000000003', 2),
  ('9a000000-0000-4000-8000-000000000002', '7a000000-0000-4000-8000-000000000002', 1);

insert into public.occurrences (
  id, family_id, child_id, source_type, template_id, version_id, local_date,
  title, points_base, step_order_mode
)
values
  ('a1000000-0000-4000-8000-000000000001', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
   'c1111111-1111-4111-8111-111111111111', 'template',
   '7a000000-0000-4000-8000-000000000001', '8a000000-0000-4000-8000-000000000001',
   '2026-12-10', 'Arrumar a cama', 10, 'fixed'),
  ('a1000000-0000-4000-8000-000000000002', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
   'c2222222-2222-4222-8222-222222222222', 'template',
   '7a000000-0000-4000-8000-000000000002', '8a000000-0000-4000-8000-000000000002',
   '2026-12-10', 'Escovar os dentes', 10, 'fixed'),
  ('a1000000-0000-4000-8000-000000000003', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
   'c3333333-3333-4333-8333-333333333333', 'template',
   '7b000000-0000-4000-8000-000000000001', '8b000000-0000-4000-8000-000000000001',
   '2026-12-10', 'Guardar brinquedos', 10, 'fixed');

insert into public.occurrences (
  id, family_id, child_id, source_type, choice_group_id, local_date,
  title, points_base, step_order_mode
)
values (
  'a1000000-0000-4000-8000-000000000004', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  'c1111111-1111-4111-8111-111111111111', 'choice_group',
  '9a000000-0000-4000-8000-000000000001', '2026-12-11', 'Escolha do dia', 0, 'fixed'
);

insert into public.occurrence_options (family_id, child_id, occurrence_id, template_id, position)
values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'c1111111-1111-4111-8111-111111111111',
   'a1000000-0000-4000-8000-000000000004', '7a000000-0000-4000-8000-000000000001', 1),
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'c1111111-1111-4111-8111-111111111111',
   'a1000000-0000-4000-8000-000000000004', '7a000000-0000-4000-8000-000000000003', 2);

update public.occurrences
set version_id = '8a000000-0000-4000-8000-000000000003',
    title = 'Ler um livro',
    points_base = 10
where id = 'a1000000-0000-4000-8000-000000000004';

insert into public.occurrence_steps (
  family_id, child_id, occurrence_id, step_id, version_id, position,
  original_position, kind, auto_corrected
)
values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'c1111111-1111-4111-8111-111111111111',
   'a1000000-0000-4000-8000-000000000001', '91000000-0000-4000-8000-000000000001',
   '8a000000-0000-4000-8000-000000000001', 1, 1, 'checklist', false),
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'c1111111-1111-4111-8111-111111111111',
   'a1000000-0000-4000-8000-000000000001', '91000000-0000-4000-8000-000000000002',
   '8a000000-0000-4000-8000-000000000001', 2, 2, 'quiz', true),
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'c2222222-2222-4222-8222-222222222222',
   'a1000000-0000-4000-8000-000000000002', '91000000-0000-4000-8000-000000000003',
   '8a000000-0000-4000-8000-000000000002', 1, 1, 'checklist', false),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'c3333333-3333-4333-8333-333333333333',
   'a1000000-0000-4000-8000-000000000003', '91000000-0000-4000-8000-000000000005',
   '8b000000-0000-4000-8000-000000000001', 1, 1, 'checklist', false),
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'c1111111-1111-4111-8111-111111111111',
   'a1000000-0000-4000-8000-000000000004', '91000000-0000-4000-8000-000000000004',
   '8a000000-0000-4000-8000-000000000003', 1, 1, 'checklist', false);

update public.occurrence_steps
set last_answer = 'resposta secreta do irmao'
where occurrence_id = 'a1000000-0000-4000-8000-000000000002'
  and step_id = '91000000-0000-4000-8000-000000000003';

insert into public.occurrence_events (id, family_id, child_id, occurrence_id, type, actor_id)
values
  ('b1000000-0000-4000-8000-000000000001', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
   'c1111111-1111-4111-8111-111111111111', 'a1000000-0000-4000-8000-000000000001',
   'OccurrenceStarted', '11111111-1111-4111-8111-111111111111');

insert into public.point_ledger (
  id, family_id, child_id, occurrence_id, kind, amount, entry_key, created_by
)
values
  ('d1000000-0000-4000-8000-000000000001', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
   'c1111111-1111-4111-8111-111111111111', 'a1000000-0000-4000-8000-000000000001',
   'child_base', 10, 'child_base:a1000000-0000-4000-8000-000000000001',
   '11111111-1111-4111-8111-111111111111'),
  ('d1000000-0000-4000-8000-000000000002', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
   'c2222222-2222-4222-8222-222222222222', 'a1000000-0000-4000-8000-000000000002',
   'child_base', 10, 'child_base:a1000000-0000-4000-8000-000000000002',
   '11111111-1111-4111-8111-111111111111');

insert into public.point_ledger (
  id, family_id, profile_id, kind, amount, entry_key, created_by
)
values (
  'd1000000-0000-4000-8000-000000000003', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  '11111111-1111-4111-8111-111111111111', 'parent_create', 5,
  'parent_create:d1000000-0000-4000-8000-000000000003',
  '11111111-1111-4111-8111-111111111111'
);

-- ---------------------------------------------------------------------------
-- Responsavel A1: familia A inteira
-- ---------------------------------------------------------------------------

select set_config('request.jwt.claim', '', true);
select set_config(
  'request.jwt.claims',
  jsonb_build_object(
    'sub', '11111111-1111-4111-8111-111111111111',
    'role', 'authenticated',
    'app_metadata', jsonb_build_object('role', 'parent')
  )::text,
  true
);
set local role authenticated;

select is((select count(*) from public.task_templates), 3::bigint,
  'responsavel A1 le as tres tarefas da familia');
select is((select count(*) from public.occurrences), 3::bigint,
  'responsavel A1 le as tres ocorrencias da familia');
select is((select count(*) from public.choice_group_options), 3::bigint,
  'responsavel A1 le as opcoes dos dois grupos da familia');
select is((select count(*) from public.point_ledger), 3::bigint,
  'responsavel A1 le o extrato dos dois filhos e o lancamento do responsavel');
select is(
  (select count(*) from public.point_ledger where profile_id is not null),
  1::bigint,
  'responsavel A1 le o lancamento com beneficiario profile_id'
);
select is(
  (select count(*) from public.occurrences where child_id = 'c3333333-3333-4333-8333-333333333333'),
  0::bigint,
  'responsavel A1 nao le ocorrencia da familia B'
);

reset role;

-- ---------------------------------------------------------------------------
-- Crianca A1: so o proprio recorte, sem o irmao nem a familia B
-- ---------------------------------------------------------------------------

select set_config('request.jwt.claim', '', true);
select set_config(
  'request.jwt.claims',
  jsonb_build_object(
    'sub', '33333333-3333-4333-8333-333333333333',
    'role', 'authenticated',
    'app_metadata', jsonb_build_object('role', 'child')
  )::text,
  true
);
set local role authenticated;

select is((select count(*) from public.task_templates), 2::bigint,
  'crianca A1 le so as proprias tarefas');
select is((select count(*) from public.task_versions), 2::bigint,
  'crianca A1 le so as proprias versoes');
select is((select count(*) from public.task_steps), 3::bigint,
  'crianca A1 le so as proprias etapas');
select is((select count(*) from public.choice_groups), 1::bigint,
  'crianca A1 le so o proprio grupo');
select is((select count(*) from public.choice_group_options), 2::bigint,
  'crianca A1 le so as opcoes do proprio grupo');
select is((select count(*) from public.occurrences), 2::bigint,
  'crianca A1 le so as proprias ocorrencias');
select is((select count(*) from public.occurrence_options), 2::bigint,
  'crianca A1 le so as opcoes da propria ocorrencia');
select is((select count(*) from public.occurrence_steps), 3::bigint,
  'crianca A1 le so as proprias etapas de ocorrencia');
select is((select count(*) from public.occurrence_events), 1::bigint,
  'crianca A1 le so os proprios eventos');
select is((select count(*) from public.point_ledger), 1::bigint,
  'crianca A1 le so o proprio extrato');
select is(
  (select count(*) from public.point_ledger
    where profile_id = '11111111-1111-4111-8111-111111111111'),
  0::bigint,
  'crianca A1 nao le o lancamento com beneficiario profile_id'
);
select is(
  (select count(*) from public.occurrence_steps
    where last_answer = 'resposta secreta do irmao'),
  0::bigint,
  'crianca A1 nao le a coluna last_answer do irmao'
);

select is(
  (select count(*) from public.occurrences
    where id = 'a1000000-0000-4000-8000-000000000002'),
  0::bigint,
  'crianca A1 nao le a ocorrencia do irmao'
);
select is(
  (select count(*) from public.occurrences
    where id = 'a1000000-0000-4000-8000-000000000003'),
  0::bigint,
  'crianca A1 nao le a ocorrencia da familia B'
);

select throws_ok(
  $$insert into public.task_templates (family_id, child_id, responsible_id)
    values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
            'c1111111-1111-4111-8111-111111111111',
            '11111111-1111-4111-8111-111111111111')$$,
  '42501', null,
  'crianca A1 nao cria tarefa direto'
);
select throws_ok(
  $$update public.occurrences set status = 'cancelada'$$,
  '42501', null,
  'crianca A1 nao altera ocorrencia direto'
);
select throws_ok(
  $$delete from public.occurrences$$,
  '42501', null,
  'crianca A1 nao apaga ocorrencia direto'
);
select throws_ok(
  'select count(*) from private.step_answer_keys',
  '42501', null,
  'crianca A1 nao le o gabarito'
);

select set_config('app.anonymizing_child', 'on', true);
select throws_ok(
  $$update public.occurrence_events
    set feedback = 'limpo'
    where id = 'b1000000-0000-4000-8000-000000000001'$$,
  '42501', null,
  'variavel de anonimizacao nao da UPDATE a authenticated'
);
select set_config('app.anonymizing_child', 'off', true);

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
  'select count(*) from public.occurrences',
  '42501', null,
  'anon nao le occurrences'
);
select throws_ok(
  'select count(*) from public.task_templates',
  '42501', null,
  'anon nao le task_templates'
);

reset role;

-- ---------------------------------------------------------------------------
-- FK composta: crianca A1 nao aponta para linha do irmao
-- ---------------------------------------------------------------------------

select throws_ok(
  $$insert into public.task_versions (
      family_id, template_id, child_id, version_number, title, icon, category,
      step_order_mode, recurrence_kind, recurrence_due_date, starts_on,
      points_base, modified_by
    ) values (
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      '7a000000-0000-4000-8000-000000000001',
      'c2222222-2222-4222-8222-222222222222', 2, 'X', 'x', 'x', 'fixed',
      'single', '2026-12-10', '2026-12-01', 10,
      '11111111-1111-4111-8111-111111111111'
    )$$,
  '23503', null,
  'versao de crianca A1 nao aceita irmao A2'
);

select throws_ok(
  $$insert into public.task_steps (
      family_id, child_id, version_id, position, kind, title, checklist_items
    ) values (
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      'c2222222-2222-4222-8222-222222222222',
      '8a000000-0000-4000-8000-000000000001', 9, 'checklist', 'X',
      '[{"id":"i1","label":"X"}]'::jsonb
    )$$,
  '23503', null,
  'etapa de crianca A1 nao aceita irmao A2'
);

select throws_ok(
  $$insert into public.occurrences (
      family_id, child_id, source_type, template_id, version_id, local_date,
      title, points_base, step_order_mode
    ) values (
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      'c2222222-2222-4222-8222-222222222222', 'template',
      '7a000000-0000-4000-8000-000000000001',
      '8a000000-0000-4000-8000-000000000001', '2026-12-27',
      'Arrumar a cama', 10, 'fixed'
    )$$,
  'P0001', null,
  'ocorrencia de tarefa recusa crianca irma'
);

select throws_ok(
  $$insert into public.occurrences (
      family_id, child_id, source_type, choice_group_id, local_date,
      title, points_base, step_order_mode
    ) values (
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      'c2222222-2222-4222-8222-222222222222', 'choice_group',
      '9a000000-0000-4000-8000-000000000001', '2026-12-27', 'X', 0, 'fixed'
    )$$,
  '23503', null,
  'ocorrencia de grupo recusa crianca irma'
);

select throws_ok(
  $$insert into public.occurrence_options (
      family_id, child_id, occurrence_id, template_id, position
    ) values (
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      'c2222222-2222-4222-8222-222222222222',
      'a1000000-0000-4000-8000-000000000001',
      '7a000000-0000-4000-8000-000000000001', 3
    )$$,
  '23503', null,
  'opcao de ocorrencia recusa crianca irma'
);

insert into public.occurrences (
  id, family_id, child_id, source_type, template_id, version_id, local_date,
  title, points_base, step_order_mode
)
values (
  'a1000000-0000-4000-8000-000000000009', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  'c1111111-1111-4111-8111-111111111111', 'template',
  '7a000000-0000-4000-8000-000000000001',
  '8a000000-0000-4000-8000-000000000001', '2026-12-28',
  'Arrumar a cama', 10, 'fixed'
);

select throws_ok(
  $$insert into public.occurrence_steps (
      family_id, child_id, occurrence_id, step_id, version_id, position,
      original_position, kind
    ) values (
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      'c2222222-2222-4222-8222-222222222222',
      'a1000000-0000-4000-8000-000000000009',
      '91000000-0000-4000-8000-000000000001',
      '8a000000-0000-4000-8000-000000000001', 1, 1, 'checklist'
    )$$,
  '23503', null,
  'etapa de ocorrencia recusa crianca irma'
);

insert into public.occurrence_steps (
  family_id, child_id, occurrence_id, step_id, version_id, position,
  original_position, kind, auto_corrected
)
values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'c1111111-1111-4111-8111-111111111111',
   'a1000000-0000-4000-8000-000000000009', '91000000-0000-4000-8000-000000000001',
   '8a000000-0000-4000-8000-000000000001', 1, 1, 'checklist', false),
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'c1111111-1111-4111-8111-111111111111',
   'a1000000-0000-4000-8000-000000000009', '91000000-0000-4000-8000-000000000002',
   '8a000000-0000-4000-8000-000000000001', 2, 2, 'quiz', true);

select throws_ok(
  $$insert into public.occurrence_events (
      family_id, child_id, occurrence_id, type, actor_id
    ) values (
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      'c2222222-2222-4222-8222-222222222222',
      'a1000000-0000-4000-8000-000000000001', 'OccurrenceStarted',
      '11111111-1111-4111-8111-111111111111'
    )$$,
  '23503', null,
  'evento de ocorrencia recusa crianca irma'
);

-- ---------------------------------------------------------------------------
-- Imutabilidade: nem o dono da tabela altera, apaga ou trunca
-- (libera os eventos adiados antes de truncar; depois volta a adiar)
-- ---------------------------------------------------------------------------

set constraints all immediate;

select throws_ok(
  $$update public.task_versions set title = 'X'
    where id = '8a000000-0000-4000-8000-000000000001'$$,
  'P0001', null, 'task_versions recusa UPDATE'
);
select throws_ok(
  $$delete from public.task_versions
    where id = '8a000000-0000-4000-8000-000000000001'$$,
  'P0001', null, 'task_versions recusa DELETE'
);

select throws_ok(
  $$update public.task_steps set title = 'X'
    where id = '91000000-0000-4000-8000-000000000001'$$,
  'P0001', null, 'task_steps recusa UPDATE'
);
select throws_ok(
  $$delete from public.task_steps
    where id = '91000000-0000-4000-8000-000000000001'$$,
  'P0001', null, 'task_steps recusa DELETE'
);

select throws_ok(
  $$update private.step_answer_keys set correct_answer = '5'
    where step_id = '91000000-0000-4000-8000-000000000002'$$,
  'P0001', null, 'step_answer_keys recusa UPDATE'
);
select throws_ok(
  $$delete from private.step_answer_keys
    where step_id = '91000000-0000-4000-8000-000000000002'$$,
  'P0001', null, 'step_answer_keys recusa DELETE'
);
select throws_ok(
  'truncate private.step_answer_keys',
  'P0001', null, 'step_answer_keys recusa TRUNCATE'
);

select throws_ok(
  $$update public.occurrence_options set position = 1
    where occurrence_id = 'a1000000-0000-4000-8000-000000000004'
      and template_id = '7a000000-0000-4000-8000-000000000001'$$,
  'P0001', null, 'occurrence_options recusa UPDATE'
);
select throws_ok(
  $$delete from public.occurrence_options
    where occurrence_id = 'a1000000-0000-4000-8000-000000000004'
      and template_id = '7a000000-0000-4000-8000-000000000001'$$,
  'P0001', null, 'occurrence_options recusa DELETE'
);
select throws_ok(
  'truncate public.occurrence_options',
  'P0001', null, 'occurrence_options recusa TRUNCATE'
);

select throws_ok(
  $$delete from public.occurrence_steps
    where occurrence_id = 'a1000000-0000-4000-8000-000000000001'
      and step_id = '91000000-0000-4000-8000-000000000001'$$,
  'P0001', null, 'occurrence_steps recusa DELETE direto'
);

select throws_ok(
  $$delete from public.occurrences
    where id = 'a1000000-0000-4000-8000-000000000009'$$,
  'P0001', null, 'occurrences recusa DELETE direto'
);

select throws_ok(
  $$update public.occurrence_events set detail = 'completed'
    where id = 'b1000000-0000-4000-8000-000000000001'$$,
  'P0001', null, 'occurrence_events recusa UPDATE fora da anonimizacao'
);
select throws_ok(
  $$delete from public.occurrence_events
    where id = 'b1000000-0000-4000-8000-000000000001'$$,
  'P0001', null, 'occurrence_events recusa DELETE'
);
select throws_ok(
  'truncate public.occurrence_events',
  'P0001', null, 'occurrence_events recusa TRUNCATE'
);

select throws_ok(
  $$update public.point_ledger set amount = 20
    where id = 'd1000000-0000-4000-8000-000000000001'$$,
  'P0001', null, 'point_ledger recusa UPDATE'
);
select throws_ok(
  $$delete from public.point_ledger
    where id = 'd1000000-0000-4000-8000-000000000001'$$,
  'P0001', null, 'point_ledger recusa DELETE'
);
select throws_ok(
  'truncate public.point_ledger',
  'P0001', null, 'point_ledger recusa TRUNCATE'
);

select throws_ok(
  'truncate public.occurrences cascade',
  'P0001', null,
  'TRUNCATE ... CASCADE em occurrences e barrado pelo trigger das filhas'
);

select throws_ok(
  'truncate public.task_templates cascade',
  'P0001', null,
  'TRUNCATE ... CASCADE em task_templates e barrado pelo trigger das filhas'
);

select throws_ok(
  $$update public.choice_group_options set position = 1
    where group_id = '9a000000-0000-4000-8000-000000000001'
      and template_id = '7a000000-0000-4000-8000-000000000001'$$,
  'P0001', null, 'opcao de grupo com ocorrencia recusa UPDATE'
);
select throws_ok(
  $$delete from public.choice_group_options
    where group_id = '9a000000-0000-4000-8000-000000000001'
      and template_id = '7a000000-0000-4000-8000-000000000001'$$,
  'P0001', null, 'opcao de grupo com ocorrencia recusa DELETE'
);
select throws_ok(
  'truncate public.choice_group_options',
  'P0001', null, 'choice_group_options recusa TRUNCATE'
);

set constraints all deferred;

select lives_ok(
  $$delete from public.choice_group_options
    where group_id = '9a000000-0000-4000-8000-000000000002'
      and template_id = '7a000000-0000-4000-8000-000000000002';
    insert into public.choice_group_options (group_id, template_id, position)
    values ('9a000000-0000-4000-8000-000000000002',
            '7a000000-0000-4000-8000-000000000002', 1)$$,
  'opcao de grupo sem ocorrencia ainda pode ser trocada'
);

select set_config('app.anonymizing_child', 'on', true);
select lives_ok(
  $$update public.occurrence_events set feedback = null
    where id = 'b1000000-0000-4000-8000-000000000001'$$,
  'anonimizacao do dono pode limpar feedback'
);
select throws_ok(
  $$update public.occurrence_events set detail = 'completed'
    where id = 'b1000000-0000-4000-8000-000000000001'$$,
  'P0001', null,
  'anonimizacao nao altera outra coluna do evento'
);
select set_config('app.anonymizing_child', 'off', true);

-- ---------------------------------------------------------------------------
-- Regras adiadas: cada caso precisa forcar o gatilho com SET CONSTRAINTS ALL
-- IMMEDIATE antes do rollback, senao o teste prova nada
-- ---------------------------------------------------------------------------

select throws_ok(
  $$set constraints all deferred;
    insert into public.task_versions (
      id, family_id, template_id, child_id, version_number, title, icon, category,
      step_order_mode, recurrence_kind, recurrence_due_date, starts_on,
      requires_confirmation, points_base, modified_by
    ) values (
      '8a000000-0000-4000-8000-000000000010', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      '7a000000-0000-4000-8000-000000000001', 'c1111111-1111-4111-8111-111111111111',
      2, 'Dissertativa sem confirmacao', 'book', 'estudo', 'fixed', 'single',
      '2026-12-19', '2026-12-01', false, 10, '11111111-1111-4111-8111-111111111111'
    );
    insert into public.task_steps (
      id, family_id, child_id, version_id, position, kind, prompt
    ) values (
      '91000000-0000-4000-8000-000000000010', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      'c1111111-1111-4111-8111-111111111111', '8a000000-0000-4000-8000-000000000010',
      1, 'essay', 'Explique'
    );
    set constraints all immediate;$$,
  'P0001', 'versao com dissertativa exige confirmacao do responsavel',
  'dissertativa sem confirmacao e recusada pelo trigger adiado'
);

select throws_ok(
  $$set constraints all deferred;
    insert into public.choice_groups (
      id, family_id, child_id, responsible_id, recurrence_kind, recurrence_due_date, starts_on
    ) values (
      '9a000000-0000-4000-8000-000000000010', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      'c1111111-1111-4111-8111-111111111111', '11111111-1111-4111-8111-111111111111',
      'single', '2026-12-19', '2026-12-01'
    );
    set constraints all immediate;$$,
  'P0001', 'grupo 9a000000-0000-4000-8000-000000000010 precisa de 1 a 3 opcoes, tem 0',
  'grupo sem opcao e recusado pelo trigger adiado'
);

select throws_ok(
  $$insert into public.choice_groups (
      id, family_id, child_id, responsible_id, recurrence_kind, recurrence_due_date, starts_on
    ) values (
      '9a000000-0000-4000-8000-000000000011', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      'c1111111-1111-4111-8111-111111111111', '11111111-1111-4111-8111-111111111111',
      'single', '2026-12-19', '2026-12-01'
    );
    insert into public.choice_group_options (group_id, template_id, position)
    values ('9a000000-0000-4000-8000-000000000011',
            '7a000000-0000-4000-8000-000000000001', 4)$$,
  '23514', null,
  'quarta opcao e recusada pelo CHECK de posicao 1..3'
);

select throws_ok(
  $$set constraints all deferred;
    insert into public.occurrences (
      id, family_id, child_id, source_type, template_id, version_id, local_date,
      title, points_base, step_order_mode
    ) values (
      'a1000000-0000-4000-8000-000000000011', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      'c1111111-1111-4111-8111-111111111111', 'template',
      '7a000000-0000-4000-8000-000000000001', '8a000000-0000-4000-8000-000000000001',
      '2026-12-29', 'Arrumar a cama', 10, 'fixed'
    );
    set constraints all immediate;$$,
  'P0001', 'ocorrencia a1000000-0000-4000-8000-000000000011 tem 0 etapas, esperado 2',
  'ocorrencia sem etapas e recusada pelo trigger adiado'
);

select throws_ok(
  $$set constraints all deferred;
    insert into public.occurrences (
      id, family_id, child_id, source_type, template_id, version_id, local_date,
      title, points_base, step_order_mode
    ) values (
      'a1000000-0000-4000-8000-000000000012', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      'c1111111-1111-4111-8111-111111111111', 'template',
      '7a000000-0000-4000-8000-000000000001', '8a000000-0000-4000-8000-000000000001',
      '2026-12-30', 'Arrumar a cama', 10, 'fixed'
    );
    insert into public.occurrence_steps (
      family_id, child_id, occurrence_id, step_id, version_id, position,
      original_position, kind, auto_corrected
    ) values
      ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'c1111111-1111-4111-8111-111111111111',
       'a1000000-0000-4000-8000-000000000012', '91000000-0000-4000-8000-000000000001',
       '8a000000-0000-4000-8000-000000000001', 1, 1, 'checklist', false),
      ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'c1111111-1111-4111-8111-111111111111',
       'a1000000-0000-4000-8000-000000000012', '91000000-0000-4000-8000-000000000002',
       '8a000000-0000-4000-8000-000000000001', 3, 2, 'quiz', true);
    set constraints all immediate;$$,
  'P0001', 'posicoes das etapas da ocorrencia nao formam 1..2',
  'posicoes das etapas fora da permissao original sao recusadas pelo trigger adiado'
);

-- ---------------------------------------------------------------------------
-- Coerencia ocorrencia x versao x opcao
-- ---------------------------------------------------------------------------

select throws_ok(
  $$insert into public.occurrences (
      family_id, child_id, source_type, template_id, version_id, local_date,
      title, points_base, step_order_mode
    ) values (
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      'c1111111-1111-4111-8111-111111111111', 'template',
      '7a000000-0000-4000-8000-000000000001',
      '8a000000-0000-4000-8000-000000000001', '2026-12-26',
      'Titulo errado', 10, 'fixed'
    )$$,
  'P0001', null,
  'ocorrencia precisa espelhar a versao fixada'
);

insert into public.occurrences (
  id, family_id, child_id, source_type, choice_group_id, local_date,
  title, points_base, step_order_mode
)
values (
  'a1000000-0000-4000-8000-000000000008', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  'c1111111-1111-4111-8111-111111111111', 'choice_group',
  '9a000000-0000-4000-8000-000000000001', '2026-12-14', 'Escolha do dia', 0, 'fixed'
);

insert into public.occurrence_options (family_id, child_id, occurrence_id, template_id, position)
values (
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'c1111111-1111-4111-8111-111111111111',
  'a1000000-0000-4000-8000-000000000008', '7a000000-0000-4000-8000-000000000001', 1
);

select throws_ok(
  $$update public.occurrences
    set version_id = '8a000000-0000-4000-8000-000000000003',
        title = 'Ler um livro',
        points_base = 10
    where id = 'a1000000-0000-4000-8000-000000000008'$$,
  'P0001', null,
  'versao escolhida precisa ser opcao do grupo'
);

-- ---------------------------------------------------------------------------
-- Timer: tudo nulo ou tudo preenchido
-- ---------------------------------------------------------------------------

select throws_ok(
  $$insert into public.occurrences (
      family_id, child_id, source_type, template_id, version_id, local_date,
      title, points_base, step_order_mode, timer_limit_ms
    ) values (
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      'c1111111-1111-4111-8111-111111111111', 'template',
      '7a000000-0000-4000-8000-000000000001',
      '8a000000-0000-4000-8000-000000000001', '2026-12-20',
      'Arrumar a cama', 10, 'fixed', 60000
    )$$,
  '23514', null,
  'timer parcial e recusado'
);

select throws_ok(
  $$insert into public.occurrences (
      family_id, child_id, source_type, template_id, version_id, local_date,
      title, points_base, step_order_mode,
      timer_limit_ms, timer_state, timer_accumulated_ms
    ) values (
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      'c1111111-1111-4111-8111-111111111111', 'template',
      '7a000000-0000-4000-8000-000000000001',
      '8a000000-0000-4000-8000-000000000001', '2026-12-21',
      'Arrumar a cama', 10, 'fixed', 60000, 'running', 0
    )$$,
  '23514', null,
  'timer running exige started_at'
);

select throws_ok(
  $$insert into public.occurrences (
      family_id, child_id, source_type, template_id, version_id, local_date,
      title, points_base, step_order_mode,
      timer_limit_ms, timer_state, timer_accumulated_ms, timer_started_at
    ) values (
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      'c1111111-1111-4111-8111-111111111111', 'template',
      '7a000000-0000-4000-8000-000000000001',
      '8a000000-0000-4000-8000-000000000001', '2026-12-22',
      'Arrumar a cama', 10, 'fixed', 60000, 'notStarted', 0, now()
    )$$,
  '23514', null,
  'timer parado recusa started_at'
);

select lives_ok(
  $$insert into public.occurrences (
      id, family_id, child_id, source_type, template_id, version_id, local_date,
      title, points_base, step_order_mode,
      timer_limit_ms, timer_state, timer_accumulated_ms
    ) values (
      'a1000000-0000-4000-8000-000000000005', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      'c1111111-1111-4111-8111-111111111111', 'template',
      '7a000000-0000-4000-8000-000000000001',
      '8a000000-0000-4000-8000-000000000001', '2026-12-23',
      'Arrumar a cama', 10, 'fixed', 60000, 'paused', 5000
    );
    insert into public.occurrence_steps (
      family_id, child_id, occurrence_id, step_id, version_id, position,
      original_position, kind, auto_corrected
    ) values
      ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
       'c1111111-1111-4111-8111-111111111111',
       'a1000000-0000-4000-8000-000000000005',
       '91000000-0000-4000-8000-000000000001',
       '8a000000-0000-4000-8000-000000000001', 1, 1, 'checklist', false),
      ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
       'c1111111-1111-4111-8111-111111111111',
       'a1000000-0000-4000-8000-000000000005',
       '91000000-0000-4000-8000-000000000002',
       '8a000000-0000-4000-8000-000000000001', 2, 2, 'quiz', true)$$,
  'timer completo e aceito'
);

-- ---------------------------------------------------------------------------
-- Idempotencia: uma ocorrencia por fonte, crianca e data local
-- ---------------------------------------------------------------------------

select throws_ok(
  $$insert into public.occurrences (
      family_id, child_id, source_type, template_id, version_id, local_date,
      title, points_base, step_order_mode
    ) values (
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      'c1111111-1111-4111-8111-111111111111', 'template',
      '7a000000-0000-4000-8000-000000000001',
      '8a000000-0000-4000-8000-000000000001', '2026-12-10',
      'Arrumar a cama', 10, 'fixed'
    )$$,
  '23505', null,
  'tarefa nao duplica na mesma data'
);

select throws_ok(
  $$insert into public.occurrences (
      family_id, child_id, source_type, choice_group_id, local_date,
      title, points_base, step_order_mode
    ) values (
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      'c1111111-1111-4111-8111-111111111111', 'choice_group',
      '9a000000-0000-4000-8000-000000000001', '2026-12-11', 'Escolha do dia', 0, 'fixed'
    )$$,
  '23505', null,
  'grupo nao duplica na mesma data'
);

select lives_ok(
  $$insert into public.occurrences (
      id, family_id, child_id, source_type, template_id, version_id, local_date,
      title, points_base, step_order_mode
    ) values (
      'a1000000-0000-4000-8000-000000000006', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      'c1111111-1111-4111-8111-111111111111', 'template',
      '7a000000-0000-4000-8000-000000000001',
      '8a000000-0000-4000-8000-000000000001', '2026-12-24',
      'Arrumar a cama', 10, 'fixed'
    );
    insert into public.occurrence_steps (
      family_id, child_id, occurrence_id, step_id, version_id, position,
      original_position, kind, auto_corrected
    ) values
      ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
       'c1111111-1111-4111-8111-111111111111',
       'a1000000-0000-4000-8000-000000000006',
       '91000000-0000-4000-8000-000000000001',
       '8a000000-0000-4000-8000-000000000001', 1, 1, 'checklist', false),
      ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
       'c1111111-1111-4111-8111-111111111111',
       'a1000000-0000-4000-8000-000000000006',
       '91000000-0000-4000-8000-000000000002',
       '8a000000-0000-4000-8000-000000000001', 2, 2, 'quiz', true)$$,
  'mesma tarefa em outra data e aceita'
);

select lives_ok(
  $$insert into public.occurrences (
      id, family_id, child_id, source_type, template_id, version_id, local_date,
      title, points_base, step_order_mode
    ) values (
      'a1000000-0000-4000-8000-000000000007', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      'c1111111-1111-4111-8111-111111111111', 'template',
      '7a000000-0000-4000-8000-000000000003',
      '8a000000-0000-4000-8000-000000000003', '2026-12-24',
      'Ler um livro', 10, 'fixed'
    );
    insert into public.occurrence_steps (
      family_id, child_id, occurrence_id, step_id, version_id, position,
      original_position, kind
    ) values (
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      'c1111111-1111-4111-8111-111111111111',
      'a1000000-0000-4000-8000-000000000007',
      '91000000-0000-4000-8000-000000000004',
      '8a000000-0000-4000-8000-000000000003', 1, 1, 'checklist'
    )$$,
  'outra tarefa na mesma data e aceita'
);

-- ---------------------------------------------------------------------------
-- Exclusao controlada de intocadas: FKs continuam RESTRICT; a funcao dona
-- apaga as filhas, desliga a variavel e a linha occurrences revalida intocada.
-- O evento de reordenacao restaurado nao impede a exclusao.
-- ---------------------------------------------------------------------------

set constraints all immediate;

set constraints all deferred;

insert into public.occurrences (
  id, family_id, child_id, source_type, template_id, version_id, local_date,
  title, points_base, step_order_mode
)
values (
  'a1000000-0000-4000-8000-000000000011', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  'c1111111-1111-4111-8111-111111111111', 'template',
  '7a000000-0000-4000-8000-000000000001', '8a000000-0000-4000-8000-000000000001',
  '2026-12-31', 'Arrumar a cama', 10, 'fixed'
);

insert into public.occurrence_steps (
  family_id, child_id, occurrence_id, step_id, version_id, position,
  original_position, kind, auto_corrected
)
values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'c1111111-1111-4111-8111-111111111111',
   'a1000000-0000-4000-8000-000000000011', '91000000-0000-4000-8000-000000000001',
   '8a000000-0000-4000-8000-000000000001', 1, 1, 'checklist', false),
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'c1111111-1111-4111-8111-111111111111',
   'a1000000-0000-4000-8000-000000000011', '91000000-0000-4000-8000-000000000002',
   '8a000000-0000-4000-8000-000000000001', 2, 2, 'quiz', true);

insert into public.occurrence_events (id, family_id, child_id, occurrence_id, type, actor_id)
values (
  'b1000000-0000-4000-8000-000000000002', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  'c1111111-1111-4111-8111-111111111111', 'a1000000-0000-4000-8000-000000000011',
  'StepsReordered', '11111111-1111-4111-8111-111111111111'
);

insert into public.occurrences (
  id, family_id, child_id, source_type, choice_group_id, local_date,
  title, points_base, step_order_mode
)
values (
  'a1000000-0000-4000-8000-000000000012', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  'c1111111-1111-4111-8111-111111111111', 'choice_group',
  '9a000000-0000-4000-8000-000000000001', '2026-12-31', 'Escolha do dia', 0, 'fixed'
);

insert into public.occurrence_options (family_id, child_id, occurrence_id, template_id, position)
values (
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'c1111111-1111-4111-8111-111111111111',
  'a1000000-0000-4000-8000-000000000012', '7a000000-0000-4000-8000-000000000001', 1
);

insert into public.occurrences (
  id, family_id, child_id, source_type, template_id, version_id, local_date,
  title, points_base, step_order_mode, status, started_at
)
values (
  'a1000000-0000-4000-8000-000000000013', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  'c1111111-1111-4111-8111-111111111111', 'template',
  '7a000000-0000-4000-8000-000000000001', '8a000000-0000-4000-8000-000000000001',
  '2027-01-01', 'Arrumar a cama', 10, 'fixed', 'emAndamento', now()
);

insert into public.occurrence_steps (
  family_id, child_id, occurrence_id, step_id, version_id, position,
  original_position, kind, auto_corrected
)
values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'c1111111-1111-4111-8111-111111111111',
   'a1000000-0000-4000-8000-000000000013', '91000000-0000-4000-8000-000000000001',
   '8a000000-0000-4000-8000-000000000001', 1, 1, 'checklist', false),
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'c1111111-1111-4111-8111-111111111111',
   'a1000000-0000-4000-8000-000000000013', '91000000-0000-4000-8000-000000000002',
   '8a000000-0000-4000-8000-000000000001', 2, 2, 'quiz', true);

insert into public.occurrence_events (id, family_id, child_id, occurrence_id, type, actor_id)
values (
  'b1000000-0000-4000-8000-000000000003', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  'c1111111-1111-4111-8111-111111111111', 'a1000000-0000-4000-8000-000000000013',
  'OccurrenceStarted', '11111111-1111-4111-8111-111111111111'
);

set constraints all immediate;

select ok(
  private.occurrence_is_untouched('a1000000-0000-4000-8000-000000000011'),
  'helper reconhece tarefa intocada mesmo com evento de reordenacao restaurada'
);
select ok(
  not private.occurrence_is_untouched('a1000000-0000-4000-8000-000000000013'),
  'helper rejeita ocorrencia tocada com evento'
);
select is(
  private.delete_untouched_occurrence('a1000000-0000-4000-8000-000000000013'),
  false,
  'funcao autorizada recusa ocorrencia tocada com evento'
);
select is(
  (select count(*) from public.occurrences
    where id = 'a1000000-0000-4000-8000-000000000013'),
  1::bigint,
  'ocorrencia tocada permanece no banco'
);
select is(
  (select count(*) from public.occurrence_events
    where occurrence_id = 'a1000000-0000-4000-8000-000000000013'),
  1::bigint,
  'evento da ocorrencia tocada permanece no banco'
);

select is(
  private.delete_untouched_occurrence('a1000000-0000-4000-8000-000000000011'),
  true,
  'caminho controlado apaga ocorrencia intocada de tarefa'
);
select is(
  (select count(*) from public.occurrences
    where id = 'a1000000-0000-4000-8000-000000000011'),
  0::bigint,
  'ocorrencia intocada de tarefa foi apagada'
);
select is(
  (select count(*) from public.occurrence_steps
    where occurrence_id = 'a1000000-0000-4000-8000-000000000011'),
  0::bigint,
  'etapas da ocorrencia intocada de tarefa foram apagadas'
);
select is(
  (select count(*) from public.occurrence_events
    where occurrence_id = 'a1000000-0000-4000-8000-000000000011'),
  0::bigint,
  'evento de reordenacao da ocorrencia intocada foi apagado'
);

select is(
  private.delete_untouched_occurrence('a1000000-0000-4000-8000-000000000012'),
  true,
  'caminho controlado apaga ocorrencia intocada de grupo'
);
select is(
  (select count(*) from public.occurrences
    where id = 'a1000000-0000-4000-8000-000000000012'),
  0::bigint,
  'ocorrencia intocada de grupo foi apagada'
);
select is(
  (select count(*) from public.occurrence_options
    where occurrence_id = 'a1000000-0000-4000-8000-000000000012'),
  0::bigint,
  'opcoes da ocorrencia intocada de grupo foram apagadas'
);
select is(
  current_setting('app.deleting_untouched', true),
  'off',
  'funcao autorizada desliga a variavel de sessao ao terminar'
);

select throws_ok(
  $$delete from public.occurrence_events
    where id = 'b1000000-0000-4000-8000-000000000003'$$,
  'P0001', null,
  'DELETE direto de evento sem a variavel e recusado'
);

select set_config('request.jwt.claim', '', true);
select set_config(
  'request.jwt.claims',
  jsonb_build_object(
    'sub', '33333333-3333-4333-8333-333333333333',
    'role', 'authenticated',
    'app_metadata', jsonb_build_object('role', 'child')
  )::text,
  true
);
set local role authenticated;
select set_config('app.deleting_untouched', 'on', true);
select throws_ok(
  $$delete from public.occurrences
    where id = 'a1000000-0000-4000-8000-000000000013'$$,
  '42501', null,
  'authenticated com a variavel nao apaga ocorrencia direto'
);
reset role;
select set_config('app.deleting_untouched', 'off', true);

select * from finish();
rollback;
