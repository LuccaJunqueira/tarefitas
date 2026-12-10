-- B5 (0006): app.recurrence_matches, public.apply_generation_plan e
-- public.delete_untouched.
--
-- Fixtures como postgres; assercoes como authenticated e anon. A fixture dos
-- vetores de recorrencia e gerada do JSON por
-- scripts/generate-recurrence-fixture.mjs. Termina em rollback.

begin;
select plan(58);

-- Data local de cada familia e as duas proximas segundas dentro da janela de
-- 14 dias. Ficam em funcoes para o mesmo valor valer no fixture e nas
-- assercoes.
create function test_today_sp() returns date
language sql stable as $$ select (now() at time zone 'America/Sao_Paulo')::date $$;

create function test_today_utc() returns date
language sql stable as $$ select (now() at time zone 'UTC')::date $$;

create function test_mon1() returns date
language sql stable as $$
  select test_today_sp()
    + ((1 - extract(dow from test_today_sp())::integer + 7) % 7)
$$;

create function test_mon2() returns date
language sql stable as $$ select test_mon1() + 7 $$;

\ir fixtures/recurrence-vectors.v1.psql

-- ---------------------------------------------------------------------------
-- Catalogo
-- ---------------------------------------------------------------------------

select ok(
  (select p.prosecdef
      and p.provolatile = 's'
      and coalesce(p.proconfig, '{}') @> array['search_path=""']::text[]
   from pg_proc p
   join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'app'
     and p.proname = 'recurrence_matches'),
  'app.recurrence_matches e SECURITY DEFINER, STABLE e search_path vazio'
);

select ok(
  not has_function_privilege(
    'authenticated',
    'app.recurrence_matches(text,date,text[],integer,date,date)',
    'EXECUTE'
  ),
  'authenticated nao executa o helper de recorrencia'
);

select ok(
  has_function_privilege(
    'authenticated',
    'public.apply_generation_plan(uuid,text,uuid,date[],date[],uuid[])',
    'EXECUTE'
  ),
  'authenticated executa apply_generation_plan'
);

select ok(
  not has_function_privilege(
    'anon',
    'public.apply_generation_plan(uuid,text,uuid,date[],date[],uuid[])',
    'EXECUTE'
  ),
  'anon nao executa apply_generation_plan'
);

select ok(
  has_function_privilege('authenticated', 'public.delete_untouched(uuid[])', 'EXECUTE'),
  'authenticated executa delete_untouched'
);

select ok(
  not has_function_privilege('anon', 'public.delete_untouched(uuid[])', 'EXECUTE'),
  'anon nao executa delete_untouched'
);

select is_empty(
  $$
    select p.oid::regprocedure
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in ('apply_generation_plan', 'delete_untouched')
      and (
        not p.prosecdef
        or not (coalesce(p.proconfig, '{}') @> array['search_path=""']::text[])
      )
  $$,
  'funcoes de escrita de public sao SECURITY DEFINER com search_path vazio'
);

-- ---------------------------------------------------------------------------
-- Vetores de recorrencia (fonte unica: packages/core/contracts)
-- ---------------------------------------------------------------------------

select is(
  (select count(*) from recurrence_vectors),
  18::bigint,
  'a fixture carregou os 18 vetores do JSON'
);

select is_empty(
  $$
    select rv.id
    from recurrence_vectors rv
    where (
      select coalesce(array_agg(d::date order by d), '{}'::date[])
      from generate_series(rv.from_date, rv.to_date, interval '1 day') as d
      where app.recurrence_matches(
        rv.kind, rv.due_date, rv.weekdays, rv.interval_days, rv.starts_on, d::date
      )
    ) is distinct from rv.expected
  $$,
  'app.recurrence_matches bate com os 18 vetores do JSON'
);

-- ---------------------------------------------------------------------------
-- Fixtures (como postgres)
-- ---------------------------------------------------------------------------

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, created_at, updated_at)
values
  ('11111111-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'parent-a@example.test', '', now(), now()),
  ('33333333-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'child-a@example.test', '', now(), now()),
  ('55555555-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'parent-b@example.test', '', now(), now());

insert into public.families (id, name, time_zone)
values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'Familia A', 'America/Sao_Paulo'),
  ('bbbbbbbb-0000-4000-8000-000000000001', 'Familia B', 'UTC');

insert into public.children (id, family_id, display_name, archived_at)
values
  ('c1111111-0000-4000-8000-000000000001',
   'aaaaaaaa-0000-4000-8000-000000000001', 'Filha A', null),
  ('c2222222-0000-4000-8000-000000000001',
   'aaaaaaaa-0000-4000-8000-000000000001', 'Filho arquivado', now()),
  ('cbbbbbbb-0000-4000-8000-000000000001',
   'bbbbbbbb-0000-4000-8000-000000000001', 'Filho B', null);

insert into public.profiles (id, user_id, family_id, role, display_name, child_id)
values
  ('11111111-0000-4000-8000-000000000001', '11111111-0000-4000-8000-000000000001',
   'aaaaaaaa-0000-4000-8000-000000000001', 'parent', 'Mae A', null),
  ('33333333-0000-4000-8000-000000000001', '33333333-0000-4000-8000-000000000001',
   'aaaaaaaa-0000-4000-8000-000000000001', 'child', 'Filha A',
   'c1111111-0000-4000-8000-000000000001'),
  ('55555555-0000-4000-8000-000000000001', '55555555-0000-4000-8000-000000000001',
   'bbbbbbbb-0000-4000-8000-000000000001', 'parent', 'Mae B', null);

insert into public.task_templates (id, family_id, child_id, responsible_id, archived_at)
values
  ('7a000000-0000-4000-8000-000000000001',
   'aaaaaaaa-0000-4000-8000-000000000001',
   'c1111111-0000-4000-8000-000000000001',
   '11111111-0000-4000-8000-000000000001', null),
  ('7a000000-0000-4000-8000-000000000002',
   'aaaaaaaa-0000-4000-8000-000000000001',
   'c1111111-0000-4000-8000-000000000001',
   '11111111-0000-4000-8000-000000000001', null),
  ('7a000000-0000-4000-8000-000000000003',
   'aaaaaaaa-0000-4000-8000-000000000001',
   'c1111111-0000-4000-8000-000000000001',
   '11111111-0000-4000-8000-000000000001', null),
  ('7a000000-0000-4000-8000-000000000004',
   'aaaaaaaa-0000-4000-8000-000000000001',
   'c1111111-0000-4000-8000-000000000001',
   '11111111-0000-4000-8000-000000000001', null),
  ('7a000000-0000-4000-8000-000000000005',
   'aaaaaaaa-0000-4000-8000-000000000001',
   'c1111111-0000-4000-8000-000000000001',
   '11111111-0000-4000-8000-000000000001', now()),
  ('7a000000-0000-4000-8000-000000000006',
   'aaaaaaaa-0000-4000-8000-000000000001',
   'c1111111-0000-4000-8000-000000000001',
   '11111111-0000-4000-8000-000000000001', null),
  ('7a000000-0000-4000-8000-000000000007',
   'aaaaaaaa-0000-4000-8000-000000000001',
   'c1111111-0000-4000-8000-000000000001',
   '11111111-0000-4000-8000-000000000001', null),
  ('7a000000-0000-4000-8000-000000000008',
   'bbbbbbbb-0000-4000-8000-000000000001',
   'cbbbbbbb-0000-4000-8000-000000000001',
   '55555555-0000-4000-8000-000000000001', null),
  ('7a000000-0000-4000-8000-000000000009',
   'aaaaaaaa-0000-4000-8000-000000000001',
   'c2222222-0000-4000-8000-000000000001',
   '11111111-0000-4000-8000-000000000001', null);

insert into public.task_versions (
  id, family_id, template_id, child_id, version_number, title, icon, category,
  step_order_mode, recurrence_kind, recurrence_due_date, recurrence_weekdays,
  recurrence_interval_days, starts_on, requires_confirmation, points_base,
  modified_by
)
values
  -- T1 v1: semanal, segunda.
  ('8a000000-0000-4000-8000-000000000001',
   'aaaaaaaa-0000-4000-8000-000000000001', '7a000000-0000-4000-8000-000000000001',
   'c1111111-0000-4000-8000-000000000001', 1, 'T1 v1', 'bed', 'rotina',
   'fixed', 'weekly', null, array['mon'], null, test_today_sp(), false, 10,
   '11111111-0000-4000-8000-000000000001'),
  -- T2 v1 e v2: single; a v2 (latest) muda a data.
  ('8a000000-0000-4000-8000-000000000011',
   'aaaaaaaa-0000-4000-8000-000000000001', '7a000000-0000-4000-8000-000000000002',
   'c1111111-0000-4000-8000-000000000001', 1, 'T2 v1', 'book', 'estudo',
   'fixed', 'single', test_today_sp() + 2, null, null, test_today_sp(), false, 5,
   '11111111-0000-4000-8000-000000000001'),
  ('8a000000-0000-4000-8000-000000000012',
   'aaaaaaaa-0000-4000-8000-000000000001', '7a000000-0000-4000-8000-000000000002',
   'c1111111-0000-4000-8000-000000000001', 2, 'T2 v2', 'book', 'estudo',
   'fixed', 'single', test_today_sp() + 4, null, null, test_today_sp(), false, 6,
   '11111111-0000-4000-8000-000000000001'),
  -- T3 v1: semanal, segunda.
  ('8a000000-0000-4000-8000-000000000021',
   'aaaaaaaa-0000-4000-8000-000000000001', '7a000000-0000-4000-8000-000000000003',
   'c1111111-0000-4000-8000-000000000001', 1, 'T3 v1', 'game', 'lazer',
   'fixed', 'weekly', null, array['mon'], null, test_today_sp(), false, 7,
   '11111111-0000-4000-8000-000000000001'),
  -- T4: single no passado.
  ('8a000000-0000-4000-8000-000000000031',
   'aaaaaaaa-0000-4000-8000-000000000001', '7a000000-0000-4000-8000-000000000004',
   'c1111111-0000-4000-8000-000000000001', 1, 'T4 passada', 'clock', 'rotina',
   'fixed', 'single', test_today_sp() - 2, null, null, test_today_sp() - 2, false, 4,
   '11111111-0000-4000-8000-000000000001'),
  -- T5: arquivada.
  ('8a000000-0000-4000-8000-000000000041',
   'aaaaaaaa-0000-4000-8000-000000000001', '7a000000-0000-4000-8000-000000000005',
   'c1111111-0000-4000-8000-000000000001', 1, 'T5 arquivada', 'box', 'rotina',
   'fixed', 'weekly', null, array['mon'], null, test_today_sp(), false, 1,
   '11111111-0000-4000-8000-000000000001'),
  -- T6: comeca no futuro.
  ('8a000000-0000-4000-8000-000000000051',
   'aaaaaaaa-0000-4000-8000-000000000001', '7a000000-0000-4000-8000-000000000006',
   'c1111111-0000-4000-8000-000000000001', 1, 'T6 futura', 'star', 'rotina',
   'fixed', 'weekly', null, array['mon'], null, test_today_sp() + 5, false, 0,
   '11111111-0000-4000-8000-000000000001'),
  -- T7: a cada 15 dias, com quiz e escudo.
  ('8a000000-0000-4000-8000-000000000061',
   'aaaaaaaa-0000-4000-8000-000000000001', '7a000000-0000-4000-8000-000000000007',
   'c1111111-0000-4000-8000-000000000001', 1, 'T7 intervalo', 'math', 'estudo',
   'fixed', 'every_n_days', null, null, 15, test_today_sp(), false, 3,
   '11111111-0000-4000-8000-000000000001'),
  -- T8: familia B, fuso UTC.
  ('8a000000-0000-4000-8000-000000000071',
   'bbbbbbbb-0000-4000-8000-000000000001', '7a000000-0000-4000-8000-000000000008',
   'cbbbbbbb-0000-4000-8000-000000000001', 1, 'T8 UTC', 'globe', 'rotina',
   'fixed', 'single', test_today_utc(), null, null, test_today_utc(), false, 2,
   '55555555-0000-4000-8000-000000000001'),
  -- T9: crianca arquivada.
  ('8a000000-0000-4000-8000-000000000081',
   'aaaaaaaa-0000-4000-8000-000000000001', '7a000000-0000-4000-8000-000000000009',
   'c2222222-0000-4000-8000-000000000001', 1, 'T9 crianca arquivada', 'box', 'rotina',
   'fixed', 'weekly', null, array['mon'], null, test_today_sp(), false, 1,
   '11111111-0000-4000-8000-000000000001');

insert into public.task_steps (
  id, family_id, child_id, version_id, position, kind, title, question,
  checklist_items, shield_enabled
)
values
  ('91000000-0000-4000-8000-000000000001',
   'aaaaaaaa-0000-4000-8000-000000000001', 'c1111111-0000-4000-8000-000000000001',
   '8a000000-0000-4000-8000-000000000001', 1, 'checklist', 'Etapa 1', null,
   '[{"id":"i1","label":"Item"}]'::jsonb, false),
  ('91000000-0000-4000-8000-000000000002',
   'aaaaaaaa-0000-4000-8000-000000000001', 'c1111111-0000-4000-8000-000000000001',
   '8a000000-0000-4000-8000-000000000001', 2, 'checklist', 'Etapa 2', null,
   '[{"id":"i2","label":"Item"}]'::jsonb, false),
  ('91000000-0000-4000-8000-000000000011',
   'aaaaaaaa-0000-4000-8000-000000000001', 'c1111111-0000-4000-8000-000000000001',
   '8a000000-0000-4000-8000-000000000011', 1, 'checklist', 'T2 v1 etapa', null,
   '[{"id":"i1","label":"Item"}]'::jsonb, false),
  ('91000000-0000-4000-8000-000000000012',
   'aaaaaaaa-0000-4000-8000-000000000001', 'c1111111-0000-4000-8000-000000000001',
   '8a000000-0000-4000-8000-000000000012', 1, 'checklist', 'T2 v2 etapa', null,
   '[{"id":"i1","label":"Item"}]'::jsonb, false),
  ('91000000-0000-4000-8000-000000000021',
   'aaaaaaaa-0000-4000-8000-000000000001', 'c1111111-0000-4000-8000-000000000001',
   '8a000000-0000-4000-8000-000000000021', 1, 'checklist', 'T3 etapa', null,
   '[{"id":"i1","label":"Item"}]'::jsonb, false),
  ('91000000-0000-4000-8000-000000000031',
   'aaaaaaaa-0000-4000-8000-000000000001', 'c1111111-0000-4000-8000-000000000001',
   '8a000000-0000-4000-8000-000000000031', 1, 'checklist', 'T4 etapa', null,
   '[{"id":"i1","label":"Item"}]'::jsonb, false),
  ('91000000-0000-4000-8000-000000000041',
   'aaaaaaaa-0000-4000-8000-000000000001', 'c1111111-0000-4000-8000-000000000001',
   '8a000000-0000-4000-8000-000000000041', 1, 'checklist', 'T5 etapa', null,
   '[{"id":"i1","label":"Item"}]'::jsonb, false),
  ('91000000-0000-4000-8000-000000000051',
   'aaaaaaaa-0000-4000-8000-000000000001', 'c1111111-0000-4000-8000-000000000001',
   '8a000000-0000-4000-8000-000000000051', 1, 'checklist', 'T6 etapa', null,
   '[{"id":"i1","label":"Item"}]'::jsonb, false),
  ('91000000-0000-4000-8000-000000000061',
   'aaaaaaaa-0000-4000-8000-000000000001', 'c1111111-0000-4000-8000-000000000001',
   '8a000000-0000-4000-8000-000000000061', 1, 'quiz', null, 'Quanto e 2+2?',
   null, true),
  ('91000000-0000-4000-8000-000000000071',
   'bbbbbbbb-0000-4000-8000-000000000001', 'cbbbbbbb-0000-4000-8000-000000000001',
   '8a000000-0000-4000-8000-000000000071', 1, 'checklist', 'T8 etapa', null,
   '[{"id":"i1","label":"Item"}]'::jsonb, false),
  ('91000000-0000-4000-8000-000000000081',
   'aaaaaaaa-0000-4000-8000-000000000001', 'c2222222-0000-4000-8000-000000000001',
   '8a000000-0000-4000-8000-000000000081', 1, 'checklist', 'T9 etapa', null,
   '[{"id":"i1","label":"Item"}]'::jsonb, false);

insert into private.step_answer_keys (step_id, correct_answer)
values ('91000000-0000-4000-8000-000000000061', '4');

insert into public.choice_groups (
  id, family_id, child_id, responsible_id, recurrence_kind, recurrence_weekdays,
  starts_on, archived_at
)
values
  ('9a000000-0000-4000-8000-000000000001',
   'aaaaaaaa-0000-4000-8000-000000000001',
   'c1111111-0000-4000-8000-000000000001',
   '11111111-0000-4000-8000-000000000001', 'weekly', array['mon'],
   test_today_sp(), null),
  ('9a000000-0000-4000-8000-000000000002',
   'aaaaaaaa-0000-4000-8000-000000000001',
   'c1111111-0000-4000-8000-000000000001',
   '11111111-0000-4000-8000-000000000001', 'weekly', array['mon'],
   test_today_sp(), now()),
  ('9a000000-0000-4000-8000-000000000003',
   'aaaaaaaa-0000-4000-8000-000000000001',
   'c1111111-0000-4000-8000-000000000001',
   '11111111-0000-4000-8000-000000000001', 'weekly', array['mon'],
   test_today_sp(), null);

insert into public.choice_group_options (group_id, template_id, position)
values
  ('9a000000-0000-4000-8000-000000000001', '7a000000-0000-4000-8000-000000000001', 1),
  ('9a000000-0000-4000-8000-000000000001', '7a000000-0000-4000-8000-000000000007', 2),
  ('9a000000-0000-4000-8000-000000000002', '7a000000-0000-4000-8000-000000000001', 1),
  ('9a000000-0000-4000-8000-000000000003', '7a000000-0000-4000-8000-000000000001', 1),
  ('9a000000-0000-4000-8000-000000000003', '7a000000-0000-4000-8000-000000000007', 2);

-- Ocorrencia passada de T4, para as recusas de data passada.
insert into public.occurrences (
  id, family_id, child_id, source_type, template_id, version_id, local_date,
  title, points_base, step_order_mode, requires_confirmation
)
values (
  'a4000000-0000-4000-8000-000000000001',
  'aaaaaaaa-0000-4000-8000-000000000001',
  'c1111111-0000-4000-8000-000000000001', 'template',
  '7a000000-0000-4000-8000-000000000004',
  '8a000000-0000-4000-8000-000000000031', test_today_sp() - 2,
  'T4 passada', 4, 'fixed', false
);

insert into public.occurrence_steps (
  family_id, child_id, occurrence_id, step_id, version_id, position,
  original_position, kind
)
values (
  'aaaaaaaa-0000-4000-8000-000000000001',
  'c1111111-0000-4000-8000-000000000001',
  'a4000000-0000-4000-8000-000000000001',
  '91000000-0000-4000-8000-000000000031',
  '8a000000-0000-4000-8000-000000000031', 1, 1, 'checklist'
);

-- G3: grupo com opcao ja escolhida (versao fixada e etapas).
insert into public.occurrences (
  id, family_id, child_id, source_type, choice_group_id, local_date, title,
  points_base, step_order_mode, requires_confirmation
)
values (
  'a3000000-0000-4000-8000-000000000001',
  'aaaaaaaa-0000-4000-8000-000000000001',
  'c1111111-0000-4000-8000-000000000001', 'choice_group',
  '9a000000-0000-4000-8000-000000000003', test_mon1(),
  'Escolha uma atividade', 0, 'fixed', false
);

insert into public.occurrence_options (
  family_id, child_id, occurrence_id, template_id, position
)
values
  ('aaaaaaaa-0000-4000-8000-000000000001',
   'c1111111-0000-4000-8000-000000000001',
   'a3000000-0000-4000-8000-000000000001',
   '7a000000-0000-4000-8000-000000000001', 1),
  ('aaaaaaaa-0000-4000-8000-000000000001',
   'c1111111-0000-4000-8000-000000000001',
   'a3000000-0000-4000-8000-000000000001',
   '7a000000-0000-4000-8000-000000000007', 2);

update public.occurrences
set version_id = '8a000000-0000-4000-8000-000000000001',
    title = 'T1 v1',
    points_base = 10
where id = 'a3000000-0000-4000-8000-000000000001';

insert into public.occurrence_steps (
  family_id, child_id, occurrence_id, step_id, version_id, position,
  original_position, kind
)
select
  'aaaaaaaa-0000-4000-8000-000000000001',
  'c1111111-0000-4000-8000-000000000001',
  'a3000000-0000-4000-8000-000000000001',
  s.id, s.version_id, s.position, s.position, s.kind
from public.task_steps s
where s.version_id = '8a000000-0000-4000-8000-000000000001';

set constraints all immediate;
set constraints all deferred;

-- ---------------------------------------------------------------------------
-- Criacao e idempotencia (T1, semanal segunda)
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
  public.apply_generation_plan(
    'c1111111-0000-4000-8000-000000000001', 'template',
    '7a000000-0000-4000-8000-000000000001',
    array[test_mon1(), test_mon2()], '{}'::date[], '{}'::uuid[]
  )->>'created',
  '2',
  'gera as duas segundas da janela'
);

select is(
  public.apply_generation_plan(
    'c1111111-0000-4000-8000-000000000001', 'template',
    '7a000000-0000-4000-8000-000000000001',
    array[test_mon1(), test_mon2()], '{}'::date[], '{}'::uuid[]
  )->>'created',
  '0',
  'repetir o plano nao duplica ocorrencia'
);

select is(
  (select count(*) from public.occurrences o
   where o.template_id = '7a000000-0000-4000-8000-000000000001'),
  2::bigint,
  'T1 tem exatamente duas ocorrencias'
);

select is(
  (select o.title || ':' || o.points_base || ':' || o.version_id
   from public.occurrences o
   where o.template_id = '7a000000-0000-4000-8000-000000000001'
     and o.local_date = test_mon1()),
  'T1 v1:10:8a000000-0000-4000-8000-000000000001',
  'snapshot da ocorrencia vem da versao latest'
);

select is(
  (select count(*) from public.occurrence_steps s
   join public.occurrences o on o.id = s.occurrence_id
   where o.template_id = '7a000000-0000-4000-8000-000000000001'
     and o.local_date = test_mon1()),
  2::bigint,
  'ocorrencia criada recebeu as etapas da versao'
);

set constraints all immediate;
set constraints all deferred;

-- ---------------------------------------------------------------------------
-- Recusas de data (janela do servidor, starts_on e recorrencia latest)
-- ---------------------------------------------------------------------------

select throws_ok(
  $$select public.apply_generation_plan(
      'c1111111-0000-4000-8000-000000000001', 'template',
      '7a000000-0000-4000-8000-000000000001',
      array[test_today_sp() - 1], '{}'::date[], '{}'::uuid[])$$,
  'P0001', null,
  'recusa data anterior a hoje'
);

select throws_ok(
  $$select public.apply_generation_plan(
      'c1111111-0000-4000-8000-000000000001', 'template',
      '7a000000-0000-4000-8000-000000000001',
      array[test_today_sp() + 14], '{}'::date[], '{}'::uuid[])$$,
  'P0001', null,
  'recusa data depois de hoje + 13'
);

select throws_ok(
  $$select public.apply_generation_plan(
      'c1111111-0000-4000-8000-000000000001', 'template',
      '7a000000-0000-4000-8000-000000000006',
      array[test_today_sp() + 2], '{}'::date[], '{}'::uuid[])$$,
  'P0001', null,
  'recusa data anterior a starts_on'
);

select throws_ok(
  $$select public.apply_generation_plan(
      'c1111111-0000-4000-8000-000000000001', 'template',
      '7a000000-0000-4000-8000-000000000007',
      array[test_today_sp() + 1], '{}'::date[], '{}'::uuid[])$$,
  'P0001', null,
  'recusa data que nao fecha o intervalo de 15 dias'
);

select throws_ok(
  $$select public.apply_generation_plan(
      'c1111111-0000-4000-8000-000000000001', 'template',
      '7a000000-0000-4000-8000-000000000002',
      array[test_today_sp() + 2], '{}'::date[], '{}'::uuid[])$$,
  'P0001', null,
  'recusa data que so pertencia a versao antiga'
);

select is(
  public.apply_generation_plan(
    'c1111111-0000-4000-8000-000000000001', 'template',
    '7a000000-0000-4000-8000-000000000002',
    array[test_today_sp() + 4], '{}'::date[], '{}'::uuid[]
  )->>'created',
  '1',
  'cria na data da versao latest'
);

select throws_ok(
  $$select public.apply_generation_plan(
      'c1111111-0000-4000-8000-000000000001', 'template',
      '7a000000-0000-4000-8000-000000000008',
      array[test_today_sp() + 4], '{}'::date[], '{}'::uuid[])$$,
  'P0001', null,
  'recusa fonte de outra familia'
);

select throws_ok(
  $$select public.apply_generation_plan(
      'c1111111-0000-4000-8000-000000000001', 'template',
      '7a000000-0000-4000-8000-000000000009',
      array[test_today_sp() + 4], '{}'::date[], '{}'::uuid[])$$,
  'P0001', null,
  'recusa fonte de outra crianca'
);

-- ---------------------------------------------------------------------------
-- Intervalo, quiz, arquivados e fuso
-- ---------------------------------------------------------------------------

select is(
  public.apply_generation_plan(
    'c1111111-0000-4000-8000-000000000001', 'template',
    '7a000000-0000-4000-8000-000000000007',
    array[test_today_sp()], '{}'::date[], '{}'::uuid[]
  )->>'created',
  '1',
  'cria a ocorrencia de hoje no intervalo'
);

select is(
  (select s.auto_corrected and s.shield_uses_remaining = 1
   from public.occurrence_steps s
   join public.occurrences o on o.id = s.occurrence_id
   where o.template_id = '7a000000-0000-4000-8000-000000000007'
     and o.local_date = test_today_sp()),
  true,
  'escudo/um-uso-gratis-por-etapa: quiz com gabarito nasce auto-corrigido e com escudo'
);

select is(
  public.apply_generation_plan(
    'c1111111-0000-4000-8000-000000000001', 'template',
    '7a000000-0000-4000-8000-000000000005',
    array[test_mon1()], '{}'::date[], '{}'::uuid[]
  ),
  jsonb_build_object('created', 0, 'updated', 0, 'removed', 0),
  'tarefa arquivada nao gera'
);

select is(
  public.apply_generation_plan(
    'c2222222-0000-4000-8000-000000000001', 'template',
    '7a000000-0000-4000-8000-000000000009',
    array[test_mon1()], '{}'::date[], '{}'::uuid[]
  ),
  jsonb_build_object('created', 0, 'updated', 0, 'removed', 0),
  'crianca arquivada nao gera'
);

select set_config(
  'request.jwt.claims',
  jsonb_build_object(
    'sub', '55555555-0000-4000-8000-000000000001',
    'role', 'authenticated',
    'app_metadata', jsonb_build_object('role', 'parent')
  )::text,
  true
);

select is(
  public.apply_generation_plan(
    'cbbbbbbb-0000-4000-8000-000000000001', 'template',
    '7a000000-0000-4000-8000-000000000008',
    array[test_today_utc()], '{}'::date[], '{}'::uuid[]
  )->>'created',
  '1',
  'familia UTC usa o dia local UTC'
);

-- Captura o id ainda como pai B: a RLS impede o pai A de enxergar a ocorrencia
-- depois, mas o teste de oraculo precisa mandar um id real de outra familia.
select set_config(
  'test.family_b_occurrence',
  (select o.id::text from public.occurrences o
   where o.template_id = '7a000000-0000-4000-8000-000000000008'
     and o.local_date = test_today_utc()),
  true
);

select throws_ok(
  $$select public.apply_generation_plan(
      'cbbbbbbb-0000-4000-8000-000000000001', 'template',
      '7a000000-0000-4000-8000-000000000008',
      array[test_today_utc() - 1], '{}'::date[], '{}'::uuid[])$$,
  'P0001', null,
  'familia UTC recusa o dia anterior no fuso dela'
);

-- A janela e o fuso sao provados sem depender da hora em que o teste roda:
-- familia A recusa ontem no fuso dela e familia B recusa ontem no fuso UTC.
-- (Comparar `today` de dois fusos no mesmo instante exigiria uma terceira
-- familia; a funcao usa `families.time_zone` e o caso UTC ja cobre o caminho.)

select set_config(
  'request.jwt.claims',
  jsonb_build_object(
    'sub', '11111111-0000-4000-8000-000000000001',
    'role', 'authenticated',
    'app_metadata', jsonb_build_object('role', 'parent')
  )::text,
  true
);

-- ---------------------------------------------------------------------------
-- Grupo de escolha
-- ---------------------------------------------------------------------------

select is(
  public.apply_generation_plan(
    'c1111111-0000-4000-8000-000000000001', 'choice_group',
    '9a000000-0000-4000-8000-000000000001',
    array[test_mon1()], '{}'::date[], '{}'::uuid[]
  )->>'created',
  '1',
  'gera ocorrencia do grupo sem escolha'
);

select is(
  (select o.version_id is null
      and o.title = 'Escolha uma atividade'
      and (select count(*) from public.occurrence_options p
           where p.occurrence_id = o.id) = 2
      and (select count(*) from public.occurrence_steps s
           where s.occurrence_id = o.id) = 0
   from public.occurrences o
   where o.choice_group_id = '9a000000-0000-4000-8000-000000000001'
     and o.local_date = test_mon1()),
  true,
  'grupo sem escolha nasce com version nula e opcoes snapshotadas'
);

select is(
  public.apply_generation_plan(
    'c1111111-0000-4000-8000-000000000001', 'choice_group',
    '9a000000-0000-4000-8000-000000000001',
    array[test_mon1()], '{}'::date[], '{}'::uuid[]
  )->>'created',
  '0',
  'repetir o grupo nao duplica'
);

select throws_ok(
  $$
    select public.apply_generation_plan(
      'c1111111-0000-4000-8000-000000000001', 'choice_group',
      '9a000000-0000-4000-8000-000000000001',
      '{}'::date[], '{}'::date[],
      array[
        (select o.id from public.occurrences o
         where o.choice_group_id = '9a000000-0000-4000-8000-000000000001'
           and o.local_date = test_mon1())
      ])
  $$,
  'P0001', null,
  'recusa remover data que ainda pertence a recorrencia'
);

select throws_ok(
  $$select public.apply_generation_plan(
      'c1111111-0000-4000-8000-000000000001', 'choice_group',
      '9a000000-0000-4000-8000-000000000001',
      '{}'::date[], array[test_mon1()], '{}'::uuid[])$$,
  'P0001', null,
  'grupo de escolha nao aceita update de versao'
);

select is(
  public.apply_generation_plan(
    'c1111111-0000-4000-8000-000000000001', 'choice_group',
    '9a000000-0000-4000-8000-000000000002',
    array[test_mon1()], '{}'::date[], '{}'::uuid[]
  ),
  jsonb_build_object('created', 0, 'updated', 0, 'removed', 0),
  'grupo arquivado nao gera'
);

select is(
  public.apply_generation_plan(
    'c1111111-0000-4000-8000-000000000001', 'choice_group',
    '9a000000-0000-4000-8000-000000000003',
    array[test_mon1()], '{}'::date[], '{}'::uuid[]
  )->>'created',
  '0',
  'grupo com opcao ja escolhida nao duplica'
);

select is(
  (select o.version_id
   from public.occurrences o
   where o.choice_group_id = '9a000000-0000-4000-8000-000000000003'
     and o.local_date = test_mon1()),
  '8a000000-0000-4000-8000-000000000001'::uuid,
  'a escolha fixada do grupo continua intacta'
);

set constraints all immediate;
set constraints all deferred;

-- ---------------------------------------------------------------------------
-- Atualizacao de versao so em ocorrencia intocada
-- ---------------------------------------------------------------------------

select is(
  public.apply_generation_plan(
    'c1111111-0000-4000-8000-000000000001', 'template',
    '7a000000-0000-4000-8000-000000000003',
    array[test_mon1(), test_mon2()], '{}'::date[], '{}'::uuid[]
  )->>'created',
  '2',
  'T3 nasce com duas segundas'
);

-- Toca a segunda ocorrencia de T1 e de T3, e cria a versao 2 das duas.
reset role;

update public.occurrences set status = 'emAndamento'
where template_id = '7a000000-0000-4000-8000-000000000001'
  and local_date = test_mon2();

update public.occurrences set status = 'emAndamento'
where template_id = '7a000000-0000-4000-8000-000000000003'
  and local_date = test_mon1();

insert into public.task_versions (
  id, family_id, template_id, child_id, version_number, title, icon, category,
  step_order_mode, recurrence_kind, recurrence_weekdays, starts_on,
  requires_confirmation, points_base, modified_by
)
values
  ('8a000000-0000-4000-8000-000000000002',
   'aaaaaaaa-0000-4000-8000-000000000001', '7a000000-0000-4000-8000-000000000001',
   'c1111111-0000-4000-8000-000000000001', 2, 'T1 v2', 'bed', 'rotina',
   'fixed', 'weekly', array['mon'], test_today_sp(), false, 20,
   '11111111-0000-4000-8000-000000000001'),
  ('8a000000-0000-4000-8000-000000000022',
   'aaaaaaaa-0000-4000-8000-000000000001', '7a000000-0000-4000-8000-000000000003',
   'c1111111-0000-4000-8000-000000000001', 2, 'T3 v2', 'game', 'lazer',
   'fixed', 'weekly', array['tue'], test_today_sp(), false, 8,
   '11111111-0000-4000-8000-000000000001');

insert into public.task_steps (
  id, family_id, child_id, version_id, position, kind, title, checklist_items
)
values
  ('91000000-0000-4000-8000-000000000003',
   'aaaaaaaa-0000-4000-8000-000000000001', 'c1111111-0000-4000-8000-000000000001',
   '8a000000-0000-4000-8000-000000000002', 1, 'checklist', 'T1 v2 etapa',
   '[{"id":"i1","label":"Item"}]'::jsonb),
  ('91000000-0000-4000-8000-000000000023',
   'aaaaaaaa-0000-4000-8000-000000000001', 'c1111111-0000-4000-8000-000000000001',
   '8a000000-0000-4000-8000-000000000022', 1, 'checklist', 'T3 v2 etapa',
   '[{"id":"i1","label":"Item"}]'::jsonb);

set constraints all immediate;
set constraints all deferred;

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
  public.apply_generation_plan(
    'c1111111-0000-4000-8000-000000000001', 'template',
    '7a000000-0000-4000-8000-000000000001',
    '{}'::date[], array[test_mon1(), test_mon2()], '{}'::uuid[]
  )->>'updated',
  '1',
  'atualiza so a ocorrencia intocada'
);

select is(
  (select o.version_id || ':' || o.title || ':' || o.points_base
   from public.occurrences o
   where o.template_id = '7a000000-0000-4000-8000-000000000001'
     and o.local_date = test_mon1()),
  '8a000000-0000-4000-8000-000000000002:T1 v2:20',
  'a ocorrencia intocada passa para a versao nova'
);

select is(
  (select count(*) from public.occurrence_steps s
   join public.occurrences o on o.id = s.occurrence_id
   where o.template_id = '7a000000-0000-4000-8000-000000000001'
     and o.local_date = test_mon1()),
  1::bigint,
  'as etapas antigas foram trocadas pelas da versao nova'
);

select is(
  (select o.version_id
   from public.occurrences o
   where o.template_id = '7a000000-0000-4000-8000-000000000001'
     and o.local_date = test_mon2()),
  '8a000000-0000-4000-8000-000000000001'::uuid,
  'a ocorrencia tocada mantem a versao antiga'
);

select is(
  public.apply_generation_plan(
    'c1111111-0000-4000-8000-000000000001', 'template',
    '7a000000-0000-4000-8000-000000000001',
    '{}'::date[], array[test_mon1(), test_mon2()], '{}'::uuid[]
  ),
  jsonb_build_object('created', 0, 'updated', 0, 'removed', 0),
  'reenviar o update nao repete a troca de versao'
);

set constraints all immediate;
set constraints all deferred;

-- ---------------------------------------------------------------------------
-- Remocao: so intocada, so fora da recorrencia latest, nunca no passado
-- ---------------------------------------------------------------------------

select throws_ok(
  $$
    select public.apply_generation_plan(
      'c1111111-0000-4000-8000-000000000001', 'template',
      '7a000000-0000-4000-8000-000000000003',
      '{}'::date[], '{}'::date[],
      array[
        (select o.id from public.occurrences o
         where o.template_id = '7a000000-0000-4000-8000-000000000003'
           and o.local_date = test_mon1())
      ])
  $$,
  'P0001', null,
  'recusa remover ocorrencia tocada'
);

-- Guarda o id antes de apagar para provar que o reenvio nao falha.
select set_config(
  'test.removed_t3',
  (select o.id::text from public.occurrences o
   where o.template_id = '7a000000-0000-4000-8000-000000000003'
     and o.local_date = test_mon2()),
  true
);

select is(
  public.apply_generation_plan(
    'c1111111-0000-4000-8000-000000000001', 'template',
    '7a000000-0000-4000-8000-000000000003',
    '{}'::date[], '{}'::date[],
    array[current_setting('test.removed_t3')::uuid]
  )->>'removed',
  '1',
  'remove ocorrencia intocada que saiu da recorrencia latest'
);

select is(
  public.apply_generation_plan(
    'c1111111-0000-4000-8000-000000000001', 'template',
    '7a000000-0000-4000-8000-000000000003',
    '{}'::date[], '{}'::date[],
    array[current_setting('test.removed_t3')::uuid]
  ),
  jsonb_build_object('created', 0, 'updated', 0, 'removed', 0),
  'reenviar a remocao ja aplicada devolve removed 0'
);

select is(
  (select count(*) from public.occurrences o
   where o.template_id = '7a000000-0000-4000-8000-000000000003'
     and o.local_date = test_mon2()),
  0::bigint,
  'a ocorrencia removida sumiu'
);

-- Um id de outra familia precisa responder igual a um id inexistente: se um
-- falhasse e o outro nao, a diferenca revelaria que o id existe.
select is(
  public.apply_generation_plan(
    'c1111111-0000-4000-8000-000000000001', 'template',
    '7a000000-0000-4000-8000-000000000001',
    '{}'::date[], '{}'::date[],
    array[current_setting('test.family_b_occurrence')::uuid]
  ),
  public.apply_generation_plan(
    'c1111111-0000-4000-8000-000000000001', 'template',
    '7a000000-0000-4000-8000-000000000001',
    '{}'::date[], '{}'::date[],
    array['00000000-0000-4000-8000-000000000000'::uuid]
  ),
  'id de outra familia responde igual a id inexistente'
);

reset role;
select is(
  (select count(*) from public.occurrences o
   where o.id = current_setting('test.family_b_occurrence')::uuid),
  1::bigint,
  'a ocorrencia de outra familia continua la'
);
set local role authenticated;

select throws_ok(
  $$select public.apply_generation_plan(
      'c1111111-0000-4000-8000-000000000001', 'template',
      '7a000000-0000-4000-8000-000000000004',
      '{}'::date[], '{}'::date[],
      array['a4000000-0000-4000-8000-000000000001'::uuid])$$,
  'P0001', null,
  'recusa remover ocorrencia passada'
);

-- ---------------------------------------------------------------------------
-- delete_untouched
-- ---------------------------------------------------------------------------

select throws_ok(
  $$select public.delete_untouched(
      array['a4000000-0000-4000-8000-000000000001'::uuid])$$,
  'P0001', null,
  'delete_untouched recusa data passada'
);

select is(
  public.delete_untouched(array[
    (select o.id from public.occurrences o
     where o.template_id = '7a000000-0000-4000-8000-000000000001'
       and o.local_date = test_mon2())
  ]),
  '{}'::uuid[],
  'delete_untouched ignora ocorrencia tocada'
);

select is(
  public.delete_untouched(array[
    (select o.id from public.occurrences o
     where o.template_id = '7a000000-0000-4000-8000-000000000007'
       and o.local_date = test_today_sp())
  ]),
  array[
    (select o.id from public.occurrences o
     where o.template_id = '7a000000-0000-4000-8000-000000000007'
       and o.local_date = test_today_sp())
  ]::uuid[],
  'delete_untouched devolve o id realmente removido'
);

select is(
  (select count(*) from public.occurrences o
   where o.template_id = '7a000000-0000-4000-8000-000000000007'),
  0::bigint,
  'delete_untouched apagou a ocorrencia intocada'
);

-- ---------------------------------------------------------------------------
-- Ator: crianca, outra familia e anonimo
-- ---------------------------------------------------------------------------

select set_config(
  'request.jwt.claims',
  jsonb_build_object(
    'sub', '33333333-0000-4000-8000-000000000001',
    'role', 'authenticated',
    'app_metadata', jsonb_build_object('role', 'child')
  )::text,
  true
);

select throws_ok(
  $$select public.apply_generation_plan(
      'c1111111-0000-4000-8000-000000000001', 'template',
      '7a000000-0000-4000-8000-000000000001',
      array[test_mon1()], '{}'::date[], '{}'::uuid[])$$,
  'P0001', null,
  'crianca nao gera ocorrencia'
);

select set_config(
  'request.jwt.claims',
  jsonb_build_object(
    'sub', '55555555-0000-4000-8000-000000000001',
    'role', 'authenticated',
    'app_metadata', jsonb_build_object('role', 'parent')
  )::text,
  true
);

select throws_ok(
  $$select public.apply_generation_plan(
      'c1111111-0000-4000-8000-000000000001', 'template',
      '7a000000-0000-4000-8000-000000000001',
      array[test_mon1()], '{}'::date[], '{}'::uuid[])$$,
  'P0001', null,
  'responsavel de outra familia nao gera'
);

select throws_ok(
  $$select public.delete_untouched(
      array['a3000000-0000-4000-8000-000000000001'::uuid])$$,
  'P0001', null,
  'responsavel de outra familia nao apaga'
);

select set_config('request.jwt.claim', '', true);
select set_config(
  'request.jwt.claims',
  jsonb_build_object('role', 'anon')::text,
  true
);
set local role anon;

select throws_ok(
  $$select public.apply_generation_plan(
      'c1111111-0000-4000-8000-000000000001', 'template',
      '7a000000-0000-4000-8000-000000000001',
      array[test_mon1()], '{}'::date[], '{}'::uuid[])$$,
  '42501', null,
  'anon nao executa apply_generation_plan'
);

select throws_ok(
  $$select public.delete_untouched(
      array['a3000000-0000-4000-8000-000000000001'::uuid])$$,
  '42501', null,
  'anon nao executa delete_untouched'
);

reset role;

select * from finish();
rollback;
