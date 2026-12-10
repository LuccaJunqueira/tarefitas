-- B3 (0008): comandos da ocorrencia, replay por request_id, pontos e eventos.
--
-- Fixtures como postgres; assercoes de estado tambem como postgres, depois de
-- cada RPC rodar como `authenticated` e de forcar as constraint triggers
-- adiadas com `set constraints all immediate`. Termina em rollback.
--
-- Cobre: start, answer_step, use_shield, get_choice_group_options,
-- choose_option, reorder_steps, pause/resume, submit, request_help e
-- request_more_time. Cada comando tem positivo, replay/no-op, estado invalido,
-- crianca errada, familia errada e responsavel recusado.

begin;
select plan(143);

create function test_cmd_today() returns date
language sql stable as $$
  select (now() at time zone 'America/Sao_Paulo')::date
$$;

create function test_cmd_day(p_offset integer) returns date
language sql stable as $$ select test_cmd_today() + p_offset $$;

create function test_cmd_auth(p_user uuid, p_role text) returns void
language plpgsql as $$
begin
  perform set_config('request.jwt.claim', '', true);
  perform set_config(
    'request.jwt.claims',
    jsonb_build_object(
      'sub', p_user,
      'role', 'authenticated',
      'app_metadata', jsonb_build_object('role', p_role)
    )::text,
    true
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Fixtures
-- ---------------------------------------------------------------------------

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, created_at, updated_at)
values
  ('11111111-3333-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'parent-a1-cmd@example.test', '', now(), now()),
  ('22222222-3333-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'parent-a2-cmd@example.test', '', now(), now()),
  ('33333333-3333-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'child-a1-cmd@example.test', '', now(), now()),
  ('44444444-3333-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'child-a2-cmd@example.test', '', now(), now()),
  ('55555555-3333-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'parent-b-cmd@example.test', '', now(), now()),
  ('66666666-3333-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'child-b-cmd@example.test', '', now(), now());

insert into public.families (id, name, time_zone)
values
  ('aaaaaaaa-3333-4000-8000-000000000001', 'Familia A cmd', 'America/Sao_Paulo'),
  ('bbbbbbbb-3333-4000-8000-000000000001', 'Familia B cmd', 'UTC');

insert into public.children (id, family_id, display_name)
values
  ('c1111111-3333-4000-8000-000000000001', 'aaaaaaaa-3333-4000-8000-000000000001', 'Filha A1'),
  ('c2222222-3333-4000-8000-000000000001', 'aaaaaaaa-3333-4000-8000-000000000001', 'Filho A2'),
  ('cbbbbbbb-3333-4000-8000-000000000001', 'bbbbbbbb-3333-4000-8000-000000000001', 'Filho B');

insert into public.profiles (id, user_id, family_id, role, display_name, child_id)
values
  ('11111111-3333-4000-8000-000000000001', '11111111-3333-4000-8000-000000000001',
   'aaaaaaaa-3333-4000-8000-000000000001', 'parent', 'Mae A1', null),
  ('22222222-3333-4000-8000-000000000001', '22222222-3333-4000-8000-000000000001',
   'aaaaaaaa-3333-4000-8000-000000000001', 'parent', 'Pai A2', null),
  ('33333333-3333-4000-8000-000000000001', '33333333-3333-4000-8000-000000000001',
   'aaaaaaaa-3333-4000-8000-000000000001', 'child', 'Filha A1',
   'c1111111-3333-4000-8000-000000000001'),
  ('44444444-3333-4000-8000-000000000001', '44444444-3333-4000-8000-000000000001',
   'aaaaaaaa-3333-4000-8000-000000000001', 'child', 'Filho A2',
   'c2222222-3333-4000-8000-000000000001'),
  ('55555555-3333-4000-8000-000000000001', '55555555-3333-4000-8000-000000000001',
   'bbbbbbbb-3333-4000-8000-000000000001', 'parent', 'Mae B', null),
  ('66666666-3333-4000-8000-000000000001', '66666666-3333-4000-8000-000000000001',
   'bbbbbbbb-3333-4000-8000-000000000001', 'child', 'Filho B',
   'cbbbbbbb-3333-4000-8000-000000000001');

insert into public.task_templates (id, family_id, child_id, responsible_id)
values
  ('d1000000-3333-4000-8000-000000000001',
   'aaaaaaaa-3333-4000-8000-000000000001',
   'c1111111-3333-4000-8000-000000000001',
   '11111111-3333-4000-8000-000000000001'),
  ('d1000000-3333-4000-8000-000000000002',
   'aaaaaaaa-3333-4000-8000-000000000001',
   'c1111111-3333-4000-8000-000000000001',
   '11111111-3333-4000-8000-000000000001'),
  ('d1000000-3333-4000-8000-000000000003',
   'aaaaaaaa-3333-4000-8000-000000000001',
   'c1111111-3333-4000-8000-000000000001',
   '11111111-3333-4000-8000-000000000001'),
  ('d1000000-3333-4000-8000-000000000010',
   'aaaaaaaa-3333-4000-8000-000000000001',
   'c2222222-3333-4000-8000-000000000001',
   '11111111-3333-4000-8000-000000000001'),
  ('d1000000-3333-4000-8000-000000000020',
   'bbbbbbbb-3333-4000-8000-000000000001',
   'cbbbbbbb-3333-4000-8000-000000000001',
   '55555555-3333-4000-8000-000000000001');

insert into public.task_versions (
  id, family_id, template_id, child_id, version_number, title, icon, category,
  step_order_mode, recurrence_kind, recurrence_due_date, starts_on,
  scheduled_time, requires_confirmation, points_base, timer_limit_ms, modified_by
)
values
  ('d2000000-3333-4000-8000-000000000001',
   'aaaaaaaa-3333-4000-8000-000000000001', 'd1000000-3333-4000-8000-000000000001',
   'c1111111-3333-4000-8000-000000000001', 1, 'Tarefa A1', 'star', 'rotina',
   'child', 'single', test_cmd_today(), test_cmd_today(), null, false, 40, null,
   '11111111-3333-4000-8000-000000000001'),
  ('d2000000-3333-4000-8000-000000000002',
   'aaaaaaaa-3333-4000-8000-000000000001', 'd1000000-3333-4000-8000-000000000002',
   'c1111111-3333-4000-8000-000000000001', 1, 'Tarefa dissertativa', 'pen', 'estudo',
   'fixed', 'single', test_cmd_today(), test_cmd_today(), null, true, 100, null,
   '11111111-3333-4000-8000-000000000001'),
  ('d2000000-3333-4000-8000-000000000003',
   'aaaaaaaa-3333-4000-8000-000000000001', 'd1000000-3333-4000-8000-000000000003',
   'c1111111-3333-4000-8000-000000000001', 1, 'Tarefa cronometrada', 'clock', 'rotina',
   'fixed', 'single', test_cmd_today(), test_cmd_today(), null, false, 10, 60000,
   '11111111-3333-4000-8000-000000000001'),
  ('d2000000-3333-4000-8000-000000000010',
   'aaaaaaaa-3333-4000-8000-000000000001', 'd1000000-3333-4000-8000-000000000010',
   'c2222222-3333-4000-8000-000000000001', 1, 'Tarefa A2', 'star', 'rotina',
   'fixed', 'single', test_cmd_today(), test_cmd_today(), null, false, 5, null,
   '11111111-3333-4000-8000-000000000001'),
  ('d2000000-3333-4000-8000-000000000020',
   'bbbbbbbb-3333-4000-8000-000000000001', 'd1000000-3333-4000-8000-000000000020',
   'cbbbbbbb-3333-4000-8000-000000000001', 1, 'Tarefa B', 'star', 'rotina',
   'fixed', 'single', test_cmd_today(), test_cmd_today(), null, false, 7, null,
   '55555555-3333-4000-8000-000000000001');

insert into public.task_steps (
  id, family_id, child_id, version_id, position, kind, title, question,
  prompt, checklist_items, shield_enabled
)
values
  ('d3000000-3333-4000-8000-000000000001',
   'aaaaaaaa-3333-4000-8000-000000000001',
   'c1111111-3333-4000-8000-000000000001',
   'd2000000-3333-4000-8000-000000000001', 1, 'quiz',
   null, 'Qual a cor do ceu?', null, null, true),
  ('d3000000-3333-4000-8000-000000000002',
   'aaaaaaaa-3333-4000-8000-000000000001',
   'c1111111-3333-4000-8000-000000000001',
   'd2000000-3333-4000-8000-000000000001', 2, 'checklist',
   'Boca', null, null, '[{"id":"i1","label":"Escovar"}]'::jsonb, false),
  ('d3000000-3333-4000-8000-000000000003',
   'aaaaaaaa-3333-4000-8000-000000000001',
   'c1111111-3333-4000-8000-000000000001',
   'd2000000-3333-4000-8000-000000000002', 1, 'essay',
   null, null, 'Escreva sobre o dia.', null, false),
  ('d3000000-3333-4000-8000-000000000004',
   'aaaaaaaa-3333-4000-8000-000000000001',
   'c1111111-3333-4000-8000-000000000001',
   'd2000000-3333-4000-8000-000000000003', 1, 'checklist',
   'Agua', null, null, '[{"id":"i1","label":"Beber"}]'::jsonb, false),
  ('d3000000-3333-4000-8000-000000000010',
   'aaaaaaaa-3333-4000-8000-000000000001',
   'c2222222-3333-4000-8000-000000000001',
   'd2000000-3333-4000-8000-000000000010', 1, 'checklist',
   'A2', null, null, '[{"id":"i1","label":"Item"}]'::jsonb, false),
  ('d3000000-3333-4000-8000-000000000020',
   'bbbbbbbb-3333-4000-8000-000000000001',
   'cbbbbbbb-3333-4000-8000-000000000001',
   'd2000000-3333-4000-8000-000000000020', 1, 'checklist',
   'B', null, null, '[{"id":"i1","label":"Item"}]'::jsonb, false);

insert into private.step_answer_keys (step_id, correct_answer)
values ('d3000000-3333-4000-8000-000000000001', 'azul');

insert into public.choice_groups (
  id, family_id, child_id, responsible_id, recurrence_kind,
  recurrence_due_date, starts_on, scheduled_time
)
values (
  'e1000000-3333-4000-8000-000000000001',
  'aaaaaaaa-3333-4000-8000-000000000001',
  'c1111111-3333-4000-8000-000000000001',
  '11111111-3333-4000-8000-000000000001',
  'single', test_cmd_today(), test_cmd_today(), null
);

insert into public.choice_group_options (group_id, template_id, position)
values
  ('e1000000-3333-4000-8000-000000000001', 'd1000000-3333-4000-8000-000000000001', 1),
  ('e1000000-3333-4000-8000-000000000001', 'd1000000-3333-4000-8000-000000000002', 2);

insert into public.occurrences (
  id, family_id, child_id, source_type, template_id, choice_group_id,
  version_id, local_date, title, scheduled_time, points_base, points_granted,
  status, wait_reason, round, step_order_mode, requires_confirmation,
  timer_limit_ms, timer_state, timer_accumulated_ms, timer_started_at,
  started_at, submitted_at, finished_at
)
values
  ('f1000000-3333-4000-8000-000000000001',
   'aaaaaaaa-3333-4000-8000-000000000001', 'c1111111-3333-4000-8000-000000000001',
   'template', 'd1000000-3333-4000-8000-000000000001', null,
   'd2000000-3333-4000-8000-000000000001', test_cmd_day(-1), 'Tarefa A1', null,
   40, 0, 'pendente', null, 1, 'child', false, null, null, null, null, null, null, null),
  ('f1000000-3333-4000-8000-000000000002',
   'aaaaaaaa-3333-4000-8000-000000000001', 'c1111111-3333-4000-8000-000000000001',
   'template', 'd1000000-3333-4000-8000-000000000001', null,
   'd2000000-3333-4000-8000-000000000001', test_cmd_day(-2), 'Tarefa A1', null,
   40, 0, 'emAndamento', null, 1, 'child', false, null, null, null, null,
   now(), null, null),
  ('f1000000-3333-4000-8000-000000000003',
   'aaaaaaaa-3333-4000-8000-000000000001', 'c1111111-3333-4000-8000-000000000001',
   'template', 'd1000000-3333-4000-8000-000000000001', null,
   'd2000000-3333-4000-8000-000000000001', test_cmd_day(-3), 'Tarefa A1', null,
   40, 0, 'emAndamento', null, 1, 'child', false, null, null, null, null,
   now(), null, null),
  ('f1000000-3333-4000-8000-000000000004',
   'aaaaaaaa-3333-4000-8000-000000000001', 'c1111111-3333-4000-8000-000000000001',
   'template', 'd1000000-3333-4000-8000-000000000001', null,
   'd2000000-3333-4000-8000-000000000001', test_cmd_day(-4), 'Tarefa A1', null,
   40, 0, 'emAndamento', null, 1, 'child', false, null, null, null, null,
   now(), null, null),
  ('f1000000-3333-4000-8000-000000000005',
   'aaaaaaaa-3333-4000-8000-000000000001', 'c1111111-3333-4000-8000-000000000001',
   'template', 'd1000000-3333-4000-8000-000000000001', null,
   'd2000000-3333-4000-8000-000000000001', test_cmd_day(-5), 'Tarefa A1', null,
   40, 0, 'emAndamento', null, 1, 'child', false, null, null, null, null,
   now(), null, null),
  ('f1000000-3333-4000-8000-000000000006',
   'aaaaaaaa-3333-4000-8000-000000000001', 'c1111111-3333-4000-8000-000000000001',
   'template', 'd1000000-3333-4000-8000-000000000001', null,
   'd2000000-3333-4000-8000-000000000001', test_cmd_day(-6), 'Tarefa A1', null,
   40, 0, 'emAndamento', null, 1, 'child', false, null, null, null, null,
   now(), null, null),
  ('f1000000-3333-4000-8000-000000000007',
   'aaaaaaaa-3333-4000-8000-000000000001', 'c1111111-3333-4000-8000-000000000001',
   'template', 'd1000000-3333-4000-8000-000000000001', null,
   'd2000000-3333-4000-8000-000000000001', test_cmd_day(-7), 'Tarefa A1', null,
   40, 0, 'pendente', null, 1, 'child', false, null, null, null, null, null, null, null),
  ('f1000000-3333-4000-8000-000000000008',
   'aaaaaaaa-3333-4000-8000-000000000001', 'c1111111-3333-4000-8000-000000000001',
   'template', 'd1000000-3333-4000-8000-000000000002', null,
   'd2000000-3333-4000-8000-000000000002', test_cmd_day(-8), 'Tarefa dissertativa', null,
   100, 0, 'pendente', null, 1, 'fixed', true, null, null, null, null, null, null, null),
  ('f1000000-3333-4000-8000-000000000009',
   'aaaaaaaa-3333-4000-8000-000000000001', 'c1111111-3333-4000-8000-000000000001',
   'template', 'd1000000-3333-4000-8000-000000000003', null,
   'd2000000-3333-4000-8000-000000000003', test_cmd_day(-9), 'Tarefa cronometrada', null,
   10, 0, 'emAndamento', null, 1, 'fixed', false, 60000, 'running', 0,
   now(), now(), null, null),
  ('f1000000-3333-4000-8000-000000000010',
   'aaaaaaaa-3333-4000-8000-000000000001', 'c1111111-3333-4000-8000-000000000001',
   'template', 'd1000000-3333-4000-8000-000000000003', null,
   'd2000000-3333-4000-8000-000000000003', test_cmd_day(-10), 'Tarefa cronometrada', null,
   10, 0, 'emAndamento', null, 1, 'fixed', false, 60000, 'paused', 1000,
   null, now(), null, null),
  ('f1000000-3333-4000-8000-000000000011',
   'aaaaaaaa-3333-4000-8000-000000000001', 'c1111111-3333-4000-8000-000000000001',
   'template', 'd1000000-3333-4000-8000-000000000003', null,
   'd2000000-3333-4000-8000-000000000003', test_cmd_day(-11), 'Tarefa cronometrada', null,
   10, 0, 'emAndamento', null, 1, 'fixed', false, 60000, 'running', 0,
   now() - interval '2 minutes', now(), null, null),
  ('f1000000-3333-4000-8000-000000000012',
   'aaaaaaaa-3333-4000-8000-000000000001', 'c1111111-3333-4000-8000-000000000001',
   'template', 'd1000000-3333-4000-8000-000000000003', null,
   'd2000000-3333-4000-8000-000000000003', test_cmd_day(-12), 'Tarefa cronometrada', null,
   10, 0, 'emAndamento', null, 1, 'fixed', false, null, null, null, null,
   now(), null, null),
  ('f1000000-3333-4000-8000-000000000013',
   'aaaaaaaa-3333-4000-8000-000000000001', 'c1111111-3333-4000-8000-000000000001',
   'template', 'd1000000-3333-4000-8000-000000000002', null,
   'd2000000-3333-4000-8000-000000000002', test_cmd_day(-13), 'Tarefa dissertativa', null,
   100, 0, 'emAndamento', null, 1, 'fixed', true, null, null, null, null,
   now(), null, null),
  ('f1000000-3333-4000-8000-000000000014',
   'aaaaaaaa-3333-4000-8000-000000000001', 'c1111111-3333-4000-8000-000000000001',
   'template', 'd1000000-3333-4000-8000-000000000003', null,
   'd2000000-3333-4000-8000-000000000003', test_cmd_day(-14), 'Tarefa cronometrada', null,
   10, 0, 'pendente', null, 1, 'fixed', false, null, null, null, null, null, null, null),
  ('f1000000-3333-4000-8000-000000000015',
   'aaaaaaaa-3333-4000-8000-000000000001', 'c1111111-3333-4000-8000-000000000001',
   'template', 'd1000000-3333-4000-8000-000000000003', null,
   'd2000000-3333-4000-8000-000000000003', test_cmd_day(-15), 'Tarefa cronometrada', null,
   10, 0, 'pendente', null, 1, 'fixed', false, null, null, null, null, null, null, null),
  ('f1000000-3333-4000-8000-000000000016',
   'aaaaaaaa-3333-4000-8000-000000000001', 'c2222222-3333-4000-8000-000000000001',
   'template', 'd1000000-3333-4000-8000-000000000010', null,
   'd2000000-3333-4000-8000-000000000010', test_cmd_day(-16), 'Tarefa A2', null,
   5, 0, 'emAndamento', null, 1, 'fixed', false, null, null, null, null,
   now(), null, null),
  ('f1000000-3333-4000-8000-000000000017',
   'bbbbbbbb-3333-4000-8000-000000000001', 'cbbbbbbb-3333-4000-8000-000000000001',
   'template', 'd1000000-3333-4000-8000-000000000020', null,
   'd2000000-3333-4000-8000-000000000020', test_cmd_day(-17), 'Tarefa B', null,
   7, 0, 'emAndamento', null, 1, 'fixed', false, null, null, null, null,
   now(), null, null),
  ('f1000000-3333-4000-8000-000000000018',
   'aaaaaaaa-3333-4000-8000-000000000001', 'c1111111-3333-4000-8000-000000000001',
   'choice_group', null, 'e1000000-3333-4000-8000-000000000001',
   null, test_cmd_day(-18), 'Escolha', null,
   0, 0, 'pendente', null, 1, 'fixed', false, null, null, null, null, null, null, null),
  ('f1000000-3333-4000-8000-000000000019',
   'aaaaaaaa-3333-4000-8000-000000000001', 'c1111111-3333-4000-8000-000000000001',
   'choice_group', null, 'e1000000-3333-4000-8000-000000000001',
   null, test_cmd_day(-19), 'Escolha', null,
   0, 0, 'pendente', null, 1, 'fixed', false, null, null, null, null, null, null, null),
  ('f1000000-3333-4000-8000-000000000020',
   'aaaaaaaa-3333-4000-8000-000000000001', 'c1111111-3333-4000-8000-000000000001',
   'choice_group', null, 'e1000000-3333-4000-8000-000000000001',
   null, test_cmd_day(-20), 'Escolha', null,
   0, 0, 'pendente', null, 1, 'fixed', false, null, null, null, null, null, null, null),
  ('f1000000-3333-4000-8000-000000000021',
   'aaaaaaaa-3333-4000-8000-000000000001', 'c1111111-3333-4000-8000-000000000001',
   'template', 'd1000000-3333-4000-8000-000000000001', null,
   'd2000000-3333-4000-8000-000000000001', test_cmd_day(-21), 'Tarefa A1', null,
   40, 0, 'pendente', null, 1, 'child', false, null, null, null, null, null, null, null),
  ('f1000000-3333-4000-8000-000000000022',
   'aaaaaaaa-3333-4000-8000-000000000001', 'c1111111-3333-4000-8000-000000000001',
   'template', 'd1000000-3333-4000-8000-000000000003', null,
   'd2000000-3333-4000-8000-000000000003', test_cmd_day(-22), 'Tarefa cronometrada', null,
   10, 10, 'aprovada', null, 1, 'fixed', false, null, null, null, null,
   now(), now(), now()),
  ('f1000000-3333-4000-8000-000000000023',
   'aaaaaaaa-3333-4000-8000-000000000001', 'c1111111-3333-4000-8000-000000000001',
   'template', 'd1000000-3333-4000-8000-000000000003', null,
   'd2000000-3333-4000-8000-000000000003', test_cmd_day(-23), 'Tarefa cronometrada', null,
   10, 0, 'cancelada', null, 1, 'fixed', false, null, null, null, null,
   null, null, now()),
  ('f1000000-3333-4000-8000-000000000024',
   'aaaaaaaa-3333-4000-8000-000000000001', 'c1111111-3333-4000-8000-000000000001',
   'template', 'd1000000-3333-4000-8000-000000000003', null,
   'd2000000-3333-4000-8000-000000000003', test_cmd_day(-24), 'Tarefa cronometrada', null,
   10, 0, 'pendente', null, 1, 'fixed', false, 60000, 'notStarted', 0,
   null, null, null, null);

insert into public.occurrence_options (family_id, child_id, occurrence_id, template_id, position)
values
  ('aaaaaaaa-3333-4000-8000-000000000001', 'c1111111-3333-4000-8000-000000000001',
   'f1000000-3333-4000-8000-000000000018', 'd1000000-3333-4000-8000-000000000001', 1),
  ('aaaaaaaa-3333-4000-8000-000000000001', 'c1111111-3333-4000-8000-000000000001',
   'f1000000-3333-4000-8000-000000000018', 'd1000000-3333-4000-8000-000000000002', 2),
  ('aaaaaaaa-3333-4000-8000-000000000001', 'c1111111-3333-4000-8000-000000000001',
   'f1000000-3333-4000-8000-000000000019', 'd1000000-3333-4000-8000-000000000001', 1),
  ('aaaaaaaa-3333-4000-8000-000000000001', 'c1111111-3333-4000-8000-000000000001',
   'f1000000-3333-4000-8000-000000000019', 'd1000000-3333-4000-8000-000000000002', 2),
  ('aaaaaaaa-3333-4000-8000-000000000001', 'c1111111-3333-4000-8000-000000000001',
   'f1000000-3333-4000-8000-000000000020', 'd1000000-3333-4000-8000-000000000001', 1),
  ('aaaaaaaa-3333-4000-8000-000000000001', 'c1111111-3333-4000-8000-000000000001',
   'f1000000-3333-4000-8000-000000000020', 'd1000000-3333-4000-8000-000000000002', 2);

insert into public.occurrence_steps (
  family_id, child_id, occurrence_id, step_id, version_id, position,
  original_position, kind, auto_corrected, attempts, shield_uses_remaining,
  completed, last_answer, last_result
)
values
  ('aaaaaaaa-3333-4000-8000-000000000001', 'c1111111-3333-4000-8000-000000000001',
   'f1000000-3333-4000-8000-000000000001', 'd3000000-3333-4000-8000-000000000001',
   'd2000000-3333-4000-8000-000000000001', 1, 1, 'quiz', true, 0, 1, false, null, null),
  ('aaaaaaaa-3333-4000-8000-000000000001', 'c1111111-3333-4000-8000-000000000001',
   'f1000000-3333-4000-8000-000000000001', 'd3000000-3333-4000-8000-000000000002',
   'd2000000-3333-4000-8000-000000000001', 2, 2, 'checklist', false, 0, 0, false, null, null),
  ('aaaaaaaa-3333-4000-8000-000000000001', 'c1111111-3333-4000-8000-000000000001',
   'f1000000-3333-4000-8000-000000000002', 'd3000000-3333-4000-8000-000000000001',
   'd2000000-3333-4000-8000-000000000001', 1, 1, 'quiz', true, 0, 1, false, null, null),
  ('aaaaaaaa-3333-4000-8000-000000000001', 'c1111111-3333-4000-8000-000000000001',
   'f1000000-3333-4000-8000-000000000002', 'd3000000-3333-4000-8000-000000000002',
   'd2000000-3333-4000-8000-000000000001', 2, 2, 'checklist', false, 0, 0, false, null, null),
  ('aaaaaaaa-3333-4000-8000-000000000001', 'c1111111-3333-4000-8000-000000000001',
   'f1000000-3333-4000-8000-000000000003', 'd3000000-3333-4000-8000-000000000001',
   'd2000000-3333-4000-8000-000000000001', 1, 1, 'quiz', true, 0, 1, false, null, null),
  ('aaaaaaaa-3333-4000-8000-000000000001', 'c1111111-3333-4000-8000-000000000001',
   'f1000000-3333-4000-8000-000000000003', 'd3000000-3333-4000-8000-000000000002',
   'd2000000-3333-4000-8000-000000000001', 2, 2, 'checklist', false, 0, 0, false, null, null),
  ('aaaaaaaa-3333-4000-8000-000000000001', 'c1111111-3333-4000-8000-000000000001',
   'f1000000-3333-4000-8000-000000000004', 'd3000000-3333-4000-8000-000000000001',
   'd2000000-3333-4000-8000-000000000001', 1, 1, 'quiz', true, 0, 1, false, null, null),
  ('aaaaaaaa-3333-4000-8000-000000000001', 'c1111111-3333-4000-8000-000000000001',
   'f1000000-3333-4000-8000-000000000004', 'd3000000-3333-4000-8000-000000000002',
   'd2000000-3333-4000-8000-000000000001', 2, 2, 'checklist', false, 0, 0, false, null, null),
  ('aaaaaaaa-3333-4000-8000-000000000001', 'c1111111-3333-4000-8000-000000000001',
   'f1000000-3333-4000-8000-000000000005', 'd3000000-3333-4000-8000-000000000001',
   'd2000000-3333-4000-8000-000000000001', 1, 1, 'quiz', true, 0, 0, false, null, null),
  ('aaaaaaaa-3333-4000-8000-000000000001', 'c1111111-3333-4000-8000-000000000001',
   'f1000000-3333-4000-8000-000000000005', 'd3000000-3333-4000-8000-000000000002',
   'd2000000-3333-4000-8000-000000000001', 2, 2, 'checklist', false, 0, 0, false, null, null),
  ('aaaaaaaa-3333-4000-8000-000000000001', 'c1111111-3333-4000-8000-000000000001',
   'f1000000-3333-4000-8000-000000000006', 'd3000000-3333-4000-8000-000000000001',
   'd2000000-3333-4000-8000-000000000001', 1, 1, 'quiz', true, 0, 1, false, null, null),
  ('aaaaaaaa-3333-4000-8000-000000000001', 'c1111111-3333-4000-8000-000000000001',
   'f1000000-3333-4000-8000-000000000006', 'd3000000-3333-4000-8000-000000000002',
   'd2000000-3333-4000-8000-000000000001', 2, 2, 'checklist', false, 0, 0, false, null, null),
  ('aaaaaaaa-3333-4000-8000-000000000001', 'c1111111-3333-4000-8000-000000000001',
   'f1000000-3333-4000-8000-000000000007', 'd3000000-3333-4000-8000-000000000001',
   'd2000000-3333-4000-8000-000000000001', 1, 1, 'quiz', true, 0, 1, false, null, null),
  ('aaaaaaaa-3333-4000-8000-000000000001', 'c1111111-3333-4000-8000-000000000001',
   'f1000000-3333-4000-8000-000000000007', 'd3000000-3333-4000-8000-000000000002',
   'd2000000-3333-4000-8000-000000000001', 2, 2, 'checklist', false, 0, 0, false, null, null),
  ('aaaaaaaa-3333-4000-8000-000000000001', 'c1111111-3333-4000-8000-000000000001',
   'f1000000-3333-4000-8000-000000000008', 'd3000000-3333-4000-8000-000000000003',
   'd2000000-3333-4000-8000-000000000002', 1, 1, 'essay', false, 0, 0, false, null, null),
  ('aaaaaaaa-3333-4000-8000-000000000001', 'c1111111-3333-4000-8000-000000000001',
   'f1000000-3333-4000-8000-000000000009', 'd3000000-3333-4000-8000-000000000004',
   'd2000000-3333-4000-8000-000000000003', 1, 1, 'checklist', false, 0, 0, false, null, null),
  ('aaaaaaaa-3333-4000-8000-000000000001', 'c1111111-3333-4000-8000-000000000001',
   'f1000000-3333-4000-8000-000000000010', 'd3000000-3333-4000-8000-000000000004',
   'd2000000-3333-4000-8000-000000000003', 1, 1, 'checklist', false, 0, 0, false, null, null),
  ('aaaaaaaa-3333-4000-8000-000000000001', 'c1111111-3333-4000-8000-000000000001',
   'f1000000-3333-4000-8000-000000000011', 'd3000000-3333-4000-8000-000000000004',
   'd2000000-3333-4000-8000-000000000003', 1, 1, 'checklist', false, 0, 0, false, null, null),
  ('aaaaaaaa-3333-4000-8000-000000000001', 'c1111111-3333-4000-8000-000000000001',
   'f1000000-3333-4000-8000-000000000012', 'd3000000-3333-4000-8000-000000000004',
   'd2000000-3333-4000-8000-000000000003', 1, 1, 'checklist', false, 0, 0, true, 'ok', null),
  ('aaaaaaaa-3333-4000-8000-000000000001', 'c1111111-3333-4000-8000-000000000001',
   'f1000000-3333-4000-8000-000000000013', 'd3000000-3333-4000-8000-000000000003',
   'd2000000-3333-4000-8000-000000000002', 1, 1, 'essay', false, 0, 0, true, 'texto', null),
  ('aaaaaaaa-3333-4000-8000-000000000001', 'c1111111-3333-4000-8000-000000000001',
   'f1000000-3333-4000-8000-000000000014', 'd3000000-3333-4000-8000-000000000004',
   'd2000000-3333-4000-8000-000000000003', 1, 1, 'checklist', false, 0, 0, false, null, null),
  ('aaaaaaaa-3333-4000-8000-000000000001', 'c1111111-3333-4000-8000-000000000001',
   'f1000000-3333-4000-8000-000000000015', 'd3000000-3333-4000-8000-000000000004',
   'd2000000-3333-4000-8000-000000000003', 1, 1, 'checklist', false, 0, 0, false, null, null),
  ('aaaaaaaa-3333-4000-8000-000000000001', 'c2222222-3333-4000-8000-000000000001',
   'f1000000-3333-4000-8000-000000000016', 'd3000000-3333-4000-8000-000000000010',
   'd2000000-3333-4000-8000-000000000010', 1, 1, 'checklist', false, 0, 0, false, null, null),
  ('bbbbbbbb-3333-4000-8000-000000000001', 'cbbbbbbb-3333-4000-8000-000000000001',
   'f1000000-3333-4000-8000-000000000017', 'd3000000-3333-4000-8000-000000000020',
   'd2000000-3333-4000-8000-000000000020', 1, 1, 'checklist', false, 0, 0, false, null, null),
  ('aaaaaaaa-3333-4000-8000-000000000001', 'c1111111-3333-4000-8000-000000000001',
   'f1000000-3333-4000-8000-000000000021', 'd3000000-3333-4000-8000-000000000001',
   'd2000000-3333-4000-8000-000000000001', 1, 1, 'quiz', true, 0, 1, false, null, null),
  ('aaaaaaaa-3333-4000-8000-000000000001', 'c1111111-3333-4000-8000-000000000001',
   'f1000000-3333-4000-8000-000000000021', 'd3000000-3333-4000-8000-000000000002',
   'd2000000-3333-4000-8000-000000000001', 2, 2, 'checklist', false, 0, 0, false, null, null),
  ('aaaaaaaa-3333-4000-8000-000000000001', 'c1111111-3333-4000-8000-000000000001',
   'f1000000-3333-4000-8000-000000000022', 'd3000000-3333-4000-8000-000000000004',
   'd2000000-3333-4000-8000-000000000003', 1, 1, 'checklist', false, 1, 0, true, 'ok', null),
  ('aaaaaaaa-3333-4000-8000-000000000001', 'c1111111-3333-4000-8000-000000000001',
   'f1000000-3333-4000-8000-000000000023', 'd3000000-3333-4000-8000-000000000004',
   'd2000000-3333-4000-8000-000000000003', 1, 1, 'checklist', false, 0, 0, false, null, null),
  ('aaaaaaaa-3333-4000-8000-000000000001', 'c1111111-3333-4000-8000-000000000001',
   'f1000000-3333-4000-8000-000000000024', 'd3000000-3333-4000-8000-000000000004',
   'd2000000-3333-4000-8000-000000000003', 1, 1, 'checklist', false, 0, 0, false, null, null);

set constraints all immediate;
set constraints all deferred;

-- ---------------------------------------------------------------------------
-- Vetores pareados de resposta (answer-vectors.v1.json)
-- ---------------------------------------------------------------------------

select is(app.answers_match('Café', 'café'), true, 'resposta/caixa');
select is(app.answers_match('4', '  4  '), true, 'resposta/espacos');
select is(app.answers_match('4', E'\t4\t'), true, 'resposta/tabs');
select is(app.answers_match('café', 'CAFÉ'), true, 'resposta/acento-igual');
select is(app.answers_match('café', 'cafe'), false, 'resposta/acento-diferente');
select is(app.answers_match('café', 'cafe' || chr(769)), true, 'resposta/nfd-nfc');
select is(app.answers_match('2 + 2', '2+2'), false, 'resposta/espaco-interno');
select is(app.answers_match('4', '   '), false, 'resposta/so-espacos');
select is(
  app.answers_match('4', chr(160) || '4' || chr(160)),
  false,
  'resposta/nbsp-nao-removido'
);
select is(app.answers_match(null, '4'), false, 'resposta/sem-gabarito');

-- ---------------------------------------------------------------------------
-- start_occurrence
-- ---------------------------------------------------------------------------

select test_cmd_auth('33333333-3333-4000-8000-000000000001', 'child');
set local role authenticated;

select throws_ok(
  $$select public.start_occurrence('f1000000-3333-4000-8000-000000000020')$$,
  'P0001', 'INVALID_TRANSITION',
  'transicao/comecar/grupo-sem-escolha: start antes de escolher a opcao do grupo e recusado'
);

select is(
  public.start_occurrence('f1000000-3333-4000-8000-000000000001') ->> 'status',
  'emAndamento',
  'transicao/comecar/pendente-crianca: start inicia a ocorrencia pendente'
);

select is(
  public.start_occurrence('f1000000-3333-4000-8000-000000000001') ->> 'status',
  'emAndamento',
  'start repetido devolve o estado atual'
);

select is(
  public.start_occurrence('f1000000-3333-4000-8000-000000000024')
    -> 'timer' ->> 'state',
  'running',
  'start liga o timer que estava em notStarted'
);

select throws_ok(
  $$select public.start_occurrence('f1000000-3333-4000-8000-000000000022')$$,
  'P0001', 'INVALID_TRANSITION',
  'transicao/comecar/aprovada-terminal: start em ocorrencia aprovada e recusado'
);

set constraints all immediate;
set constraints all deferred;
reset role;

select is(
  (select count(*)::integer
   from public.occurrence_events
   where occurrence_id = 'f1000000-3333-4000-8000-000000000001'
     and type = 'OccurrenceStarted'),
  1,
  'start gera um unico OccurrenceStarted mesmo com retry'
);

select is(
  (select started_at is not null
   from public.occurrences
   where id = 'f1000000-3333-4000-8000-000000000001'),
  true,
  'start grava started_at'
);

-- ---------------------------------------------------------------------------
-- answer_step
-- ---------------------------------------------------------------------------

select test_cmd_auth('33333333-3333-4000-8000-000000000001', 'child');
set local role authenticated;

select is(
  public.answer_step(
    'f1000000-3333-4000-8000-000000000001',
    'd3000000-3333-4000-8000-000000000002',
    'Escovado',
    'a0000000-3333-4000-8000-000000000001'
  ) -> 'steps' -> 1 ->> 'completed',
  'true',
  'answer_step conclui etapa manual'
);

select is(
  public.answer_step(
    'f1000000-3333-4000-8000-000000000003',
    'd3000000-3333-4000-8000-000000000001',
    '  AZUL  ',
    'a0000000-3333-4000-8000-000000000002'
  ) -> 'steps' -> 0 ->> 'lastResult',
  'correct',
  'transicao/responder/certa: answer_step corrige o quiz no servidor'
);

select is(
  public.answer_step(
    'f1000000-3333-4000-8000-000000000003',
    'd3000000-3333-4000-8000-000000000001',
    '  AZUL  ',
    'a0000000-3333-4000-8000-000000000002'
  ) -> 'steps' -> 0 ->> 'attempts',
  '1',
  'replay do answer_step nao soma tentativa'
);

select is(
  public.answer_step(
    'f1000000-3333-4000-8000-000000000003',
    'd3000000-3333-4000-8000-000000000001',
    '  AZUL  ',
    'a0000000-3333-4000-8000-000000000002'
  ) -> 'steps' -> 0 ? 'correctAnswer',
  false,
  'retorno do answer_step nao tem gabarito'
);

select is(
  public.answer_step(
    'f1000000-3333-4000-8000-000000000004',
    'd3000000-3333-4000-8000-000000000001',
    'verde',
    'a0000000-3333-4000-8000-000000000003'
  ) -> 'steps' -> 0 ->> 'shieldUsesRemaining',
  '0',
  'transicao/responder/errada-com-escudo: resposta errada consome o escudo da etapa'
);

select is(
  public.answer_step(
    'f1000000-3333-4000-8000-000000000005',
    'd3000000-3333-4000-8000-000000000001',
    'verde',
    'a0000000-3333-4000-8000-000000000004'
  ) ->> 'status',
  'aguardandoResponsavel',
  'transicao/responder/errada-sem-escudo: resposta errada sem escudo espera o responsavel'
);

select is(
  public.answer_step(
    'f1000000-3333-4000-8000-000000000005',
    'd3000000-3333-4000-8000-000000000001',
    'verde',
    'a0000000-3333-4000-8000-000000000004'
  ) ->> 'waitReason',
  'respostaIncorreta',
  'resposta errada sem escudo usa waitReason respostaIncorreta'
);

select throws_ok(
  $$select public.answer_step(
      'f1000000-3333-4000-8000-000000000003',
      'd3000000-3333-4000-8000-000000000001',
      'azul',
      'a0000000-3333-4000-8000-000000000005'
    )$$,
  'P0001', 'INVALID_TRANSITION',
  'responder etapa ja concluida e recusado'
);

select throws_ok(
  $$select public.answer_step(
      'f1000000-3333-4000-8000-000000000003',
      'f9000000-3333-4000-8000-000000000001',
      'azul',
      'a0000000-3333-4000-8000-000000000006'
    )$$,
  'P0001', 'STEP_NOT_FOUND',
  'etapa que nao pertence a ocorrencia devolve STEP_NOT_FOUND'
);

select throws_ok(
  $$select public.answer_step(
      'f1000000-3333-4000-8000-000000000003',
      'd3000000-3333-4000-8000-000000000001',
      'azul',
      null
    )$$,
  'P0001', 'INVALID_ID',
  'answer_step sem request_id e recusado'
);

set constraints all immediate;
set constraints all deferred;
reset role;

select is(
  (select attempts
   from public.occurrence_steps
   where occurrence_id = 'f1000000-3333-4000-8000-000000000003'
     and step_id = 'd3000000-3333-4000-8000-000000000001'),
  1,
  'replay do answer_step nao altera attempts no banco'
);

select is(
  (select count(*)::integer
   from public.occurrence_events
   where occurrence_id = 'f1000000-3333-4000-8000-000000000003'
     and type = 'StepAnswered'),
  1,
  'replay do answer_step nao duplica evento'
);

select is(
  (select count(*)::integer
   from public.occurrence_events
   where occurrence_id = 'f1000000-3333-4000-8000-000000000005'
     and type = 'StepAnswered'
     and detail = 'wrong'),
  1,
  'resposta errada gera um StepAnswered wrong'
);

-- ---------------------------------------------------------------------------
-- use_shield
-- ---------------------------------------------------------------------------

select test_cmd_auth('33333333-3333-4000-8000-000000000001', 'child');
set local role authenticated;

select is(
  public.use_shield(
    'f1000000-3333-4000-8000-000000000006',
    'd3000000-3333-4000-8000-000000000001',
    'a0000000-3333-4000-8000-000000000010'
  ) -> 'steps' -> 0 ->> 'shieldUsesRemaining',
  '0',
  'use_shield consome o escudo da etapa'
);

select is(
  public.use_shield(
    'f1000000-3333-4000-8000-000000000006',
    'd3000000-3333-4000-8000-000000000001',
    'a0000000-3333-4000-8000-000000000010'
  ) -> 'steps' -> 0 ->> 'shieldUsesRemaining',
  '0',
  'replay do use_shield nao consome de novo'
);

select throws_ok(
  $$select public.use_shield(
      'f1000000-3333-4000-8000-000000000006',
      'd3000000-3333-4000-8000-000000000001',
      'a0000000-3333-4000-8000-000000000011'
    )$$,
  'P0001', 'SHIELD_NOT_AVAILABLE',
  'transicao/escudo/sem-saldo: use_shield sem escudo restante e recusado'
);

select throws_ok(
  $$select public.use_shield(
      'f1000000-3333-4000-8000-000000000006',
      'd3000000-3333-4000-8000-000000000002',
      'a0000000-3333-4000-8000-000000000012'
    )$$,
  'P0001', 'INVALID_STEP',
  'use_shield em etapa que nao e quiz e recusado'
);

select throws_ok(
  $$select public.use_shield(
      'f1000000-3333-4000-8000-000000000007',
      'd3000000-3333-4000-8000-000000000001',
      'a0000000-3333-4000-8000-000000000013'
    )$$,
  'P0001', 'INVALID_TRANSITION',
  'use_shield em ocorrencia pendente e recusado'
);

set constraints all immediate;
set constraints all deferred;
reset role;

select is(
  (select count(*)::integer
   from public.occurrence_events
   where occurrence_id = 'f1000000-3333-4000-8000-000000000006'
     and type = 'ShieldUsed'),
  1,
  'replay do use_shield nao duplica evento'
);

-- ---------------------------------------------------------------------------
-- get_choice_group_options
-- ---------------------------------------------------------------------------

select test_cmd_auth('33333333-3333-4000-8000-000000000001', 'child');
set local role authenticated;

select is(
  jsonb_array_length(
    public.get_choice_group_options('f1000000-3333-4000-8000-000000000018')
  ),
  2,
  'get_choice_group_options devolve as opcoes do grupo para a crianca'
);

select is(
  public.get_choice_group_options('f1000000-3333-4000-8000-000000000018')
    -> 0 ->> 'templateId',
  'd1000000-3333-4000-8000-000000000001',
  'opcoes vem na ordem de posicao'
);

set local role authenticated;
select test_cmd_auth('11111111-3333-4000-8000-000000000001', 'parent');
set local role authenticated;

select is(
  jsonb_array_length(
    public.get_choice_group_options('f1000000-3333-4000-8000-000000000018')
  ),
  2,
  'responsavel da familia le as opcoes do grupo'
);

select test_cmd_auth('44444444-3333-4000-8000-000000000001', 'child');

select throws_ok(
  $$select public.get_choice_group_options('f1000000-3333-4000-8000-000000000018')$$,
  'P0001', 'ROLE_NOT_ALLOWED',
  'irmao nao le as opcoes da ocorrencia'
);

select test_cmd_auth('33333333-3333-4000-8000-000000000001', 'child');

select throws_ok(
  $$select public.get_choice_group_options('f1000000-3333-4000-8000-000000000017')$$,
  'P0001', 'OCCURRENCE_NOT_FOUND',
  'outra familia nao le as opcoes'
);

select throws_ok(
  $$select public.get_choice_group_options('f1000000-3333-4000-8000-000000000001')$$,
  'P0001', 'INVALID_CHOICE_GROUP',
  'get_choice_group_options recusa ocorrencia que nao e grupo'
);

reset role;

-- ---------------------------------------------------------------------------
-- choose_option
-- ---------------------------------------------------------------------------

select test_cmd_auth('33333333-3333-4000-8000-000000000001', 'child');
set local role authenticated;

select is(
  public.choose_option(
    'f1000000-3333-4000-8000-000000000018',
    'd1000000-3333-4000-8000-000000000001'
  ) ->> 'templateId',
  'd1000000-3333-4000-8000-000000000001',
  'choose_option devolve o template escolhido mesmo sem gravar template_id'
);

select is(
  public.choose_option(
    'f1000000-3333-4000-8000-000000000018',
    'd1000000-3333-4000-8000-000000000001'
  ) ->> 'pointsBase',
  '40',
  'choose_option espelha os pontos da versao escolhida'
);

select is(
  jsonb_array_length(
    public.choose_option(
      'f1000000-3333-4000-8000-000000000018',
      'd1000000-3333-4000-8000-000000000001'
    ) -> 'steps'
  ),
  2,
  'choose_option cria as etapas da versao escolhida'
);

select throws_ok(
  $$select public.choose_option(
      'f1000000-3333-4000-8000-000000000018',
      'd1000000-3333-4000-8000-000000000002'
    )$$,
  'P0001', 'INVALID_TRANSITION',
  'transicao/escolher/ja-escolhida: trocar a opcao ja escolhida e recusado'
);

select throws_ok(
  $$select public.choose_option(
      'f1000000-3333-4000-8000-000000000019',
      'd1000000-3333-4000-8000-000000000003'
    )$$,
  'P0001', 'INVALID_CHOICE_GROUP',
  'transicao/escolher/opcao-fora-do-grupo: opcao fora do grupo e recusada'
);

select throws_ok(
  $$select public.choose_option(
      'f1000000-3333-4000-8000-000000000021',
      'd1000000-3333-4000-8000-000000000001'
    )$$,
  'P0001', 'INVALID_TRANSITION',
  'choose_option em ocorrencia de tarefa e recusado'
);

select is(
  public.start_occurrence('f1000000-3333-4000-8000-000000000018') ->> 'status',
  'emAndamento',
  'transicao/escolher/opcao-do-grupo: grupo escolhido pode comecar'
);

set constraints all immediate;
set constraints all deferred;
reset role;

select is(
  (select count(*)::integer
   from public.occurrence_events
   where occurrence_id = 'f1000000-3333-4000-8000-000000000018'
     and type = 'OptionChosen'),
  1,
  'replay de choose_option nao duplica evento'
);

select is(
  (select template_id
   from public.occurrences
   where id = 'f1000000-3333-4000-8000-000000000018'),
  null::uuid,
  'ocorrencia de grupo mantem template_id nulo e usa version_id'
);

-- ---------------------------------------------------------------------------
-- Aprovacao automatica em grupo credita crianca e responsavel
-- ---------------------------------------------------------------------------

select test_cmd_auth('33333333-3333-4000-8000-000000000001', 'child');
set local role authenticated;

select is(
  public.answer_step(
    'f1000000-3333-4000-8000-000000000018',
    'd3000000-3333-4000-8000-000000000001',
    'azul',
    'a0000000-3333-4000-8000-000000000050'
  ) -> 'steps' -> 0 ->> 'lastResult',
  'correct',
  'quiz da versao escolhida e corrigido antes do envio'
);

select is(
  public.answer_step(
    'f1000000-3333-4000-8000-000000000018',
    'd3000000-3333-4000-8000-000000000002',
    'ok',
    'a0000000-3333-4000-8000-000000000051'
  ) -> 'steps' -> 1 ->> 'completed',
  'true',
  'checklist da versao escolhida e concluido'
);

select is(
  public.submit_occurrence('f1000000-3333-4000-8000-000000000018')
    ->> 'status',
  'aprovada',
  'submit de grupo sem confirmacao aprova na hora'
);

select is(
  public.submit_occurrence('f1000000-3333-4000-8000-000000000018')
    ->> 'pointsGranted',
  '40',
  'submit de grupo credita points_base da versao escolhida'
);

set constraints all immediate;
set constraints all deferred;
reset role;

select is(
  (select sum(amount)::integer
   from public.point_ledger
   where occurrence_id = 'f1000000-3333-4000-8000-000000000018'
     and kind = 'child_base'),
  40,
  'credito da crianca no grupo usa a versao escolhida'
);

select is(
  (select sum(amount)::integer
   from public.point_ledger
   where occurrence_id = 'f1000000-3333-4000-8000-000000000018'
     and kind = 'parent_approve'),
  20,
  'credito do responsavel no grupo usa metade do base'
);

select is(
  (select count(*)::integer
   from public.point_ledger
   where occurrence_id = 'f1000000-3333-4000-8000-000000000018'),
  2,
  'credito automatico do grupo entra uma vez por beneficiario'
);

-- ---------------------------------------------------------------------------
-- reorder_steps
-- ---------------------------------------------------------------------------

select test_cmd_auth('33333333-3333-4000-8000-000000000001', 'child');
set local role authenticated;

select is(
  public.reorder_steps(
    'f1000000-3333-4000-8000-000000000007',
    array[
      'd3000000-3333-4000-8000-000000000002',
      'd3000000-3333-4000-8000-000000000001'
    ]::uuid[]
  ) -> 'steps' -> 0 ->> 'stepId',
  'd3000000-3333-4000-8000-000000000002',
  'transicao/ordem/modo-livre: reorder_steps aplica a nova ordem'
);

select is(
  app.is_untouched('f1000000-3333-4000-8000-000000000007'),
  false,
  'ordem trocada deixa a ocorrencia tocada'
);

select is(
  public.reorder_steps(
    'f1000000-3333-4000-8000-000000000007',
    array[
      'd3000000-3333-4000-8000-000000000002',
      'd3000000-3333-4000-8000-000000000001'
    ]::uuid[]
  ) -> 'steps' -> 0 ->> 'stepId',
  'd3000000-3333-4000-8000-000000000002',
  'reorder_steps com a ordem ja aplicada e no-op'
);

select is(
  public.reorder_steps(
    'f1000000-3333-4000-8000-000000000007',
    array[
      'd3000000-3333-4000-8000-000000000001',
      'd3000000-3333-4000-8000-000000000002'
    ]::uuid[]
  ) -> 'steps' -> 0 ->> 'stepId',
  'd3000000-3333-4000-8000-000000000001',
  'reorder_steps restaura a ordem original'
);

select throws_ok(
  $$select public.reorder_steps(
      'f1000000-3333-4000-8000-000000000007',
      array['d3000000-3333-4000-8000-000000000001']::uuid[]
    )$$,
  'P0001', 'INVALID_STEP_ORDER',
  'ordem sem todas as etapas e recusada'
);

select throws_ok(
  $$select public.reorder_steps(
      'f1000000-3333-4000-8000-000000000007',
      array[
        'd3000000-3333-4000-8000-000000000001',
        'd3000000-3333-4000-8000-000000000001'
      ]::uuid[]
    )$$,
  'P0001', 'INVALID_STEP_ORDER',
  'ordem com etapa repetida e recusada'
);

select throws_ok(
  $$select public.reorder_steps(
      'f1000000-3333-4000-8000-000000000007',
      array[
        'd3000000-3333-4000-8000-000000000001',
        'f9000000-3333-4000-8000-000000000002'
      ]::uuid[]
    )$$,
  'P0001', 'INVALID_STEP_ORDER',
  'ordem com etapa estranha e recusada'
);

select throws_ok(
  $$select public.reorder_steps(
      'f1000000-3333-4000-8000-000000000008',
      array['d3000000-3333-4000-8000-000000000003']::uuid[]
    )$$,
  'P0001', 'INVALID_STEP_ORDER',
  'transicao/ordem/modo-fixo: reorder_steps em modo fixed e recusado'
);

select throws_ok(
  $$select public.reorder_steps(
      'f1000000-3333-4000-8000-000000000022',
      array['d3000000-3333-4000-8000-000000000004']::uuid[]
    )$$,
  'P0001', 'INVALID_TRANSITION',
  'reorder_steps depois de aprovada e recusado'
);

set constraints all immediate;
set constraints all deferred;
reset role;

select is(
  app.is_untouched('f1000000-3333-4000-8000-000000000007'),
  true,
  'restaurar a ordem original volta a deixar a ocorrencia intocada'
);

select is(
  (select count(*)::integer
   from public.occurrence_events
   where occurrence_id = 'f1000000-3333-4000-8000-000000000007'
     and type = 'StepsReordered'),
  2,
  'reorder no-op nao gera evento'
);

-- ---------------------------------------------------------------------------
-- pause_timer e resume_timer
-- ---------------------------------------------------------------------------

select test_cmd_auth('33333333-3333-4000-8000-000000000001', 'child');
set local role authenticated;

select is(
  public.pause_timer('f1000000-3333-4000-8000-000000000009', 'appExit')
    -> 'timer' ->> 'state',
  'paused',
  'pause_timer pausa o timer em execucao'
);

select is(
  public.pause_timer('f1000000-3333-4000-8000-000000000009', 'appExit')
    -> 'timer' ->> 'state',
  'paused',
  'transicao/timer/pausar: pause_timer repetido pausado e no-op'
);

select throws_ok(
  $$select public.pause_timer(
      'f1000000-3333-4000-8000-000000000009',
      'motivoErrado'
    )$$,
  'P0001', 'INVALID_ID',
  'pause_timer com motivo desconhecido e recusado'
);

select throws_ok(
  $$select public.pause_timer('f1000000-3333-4000-8000-000000000001', 'appExit')$$,
  'P0001', 'TIMER_NOT_RUNNING',
  'transicao/timer/pausar-parado: pause_timer sem timer em execucao e recusado'
);

select throws_ok(
  $$select public.pause_timer('f1000000-3333-4000-8000-000000000007', 'appExit')$$,
  'P0001', 'INVALID_TRANSITION',
  'pause_timer em ocorrencia pendente e recusado'
);

select is(
  public.resume_timer('f1000000-3333-4000-8000-000000000010')
    -> 'timer' ->> 'state',
  'running',
  'resume_timer retoma o timer pausado'
);

select is(
  public.resume_timer('f1000000-3333-4000-8000-000000000010')
    -> 'timer' ->> 'state',
  'running',
  'transicao/timer/retomar: resume_timer repetido rodando e no-op'
);

select throws_ok(
  $$select public.resume_timer('f1000000-3333-4000-8000-000000000001')$$,
  'P0001', 'TIMER_NOT_PAUSED',
  'resume_timer sem timer pausado e recusado'
);

select throws_ok(
  $$select public.resume_timer('f1000000-3333-4000-8000-000000000007')$$,
  'P0001', 'INVALID_TRANSITION',
  'resume_timer em ocorrencia pendente e recusado'
);

set constraints all immediate;
set constraints all deferred;
reset role;

select is(
  (select count(*)::integer
   from public.occurrence_events
   where occurrence_id = 'f1000000-3333-4000-8000-000000000009'
     and type = 'TimerPaused'),
  1,
  'pause_timer no-op nao duplica evento'
);

select is(
  (select count(*)::integer
   from public.occurrence_events
   where occurrence_id = 'f1000000-3333-4000-8000-000000000010'
     and type = 'TimerResumed'),
  1,
  'resume_timer no-op nao duplica evento'
);

-- ---------------------------------------------------------------------------
-- submit_occurrence
-- ---------------------------------------------------------------------------

select test_cmd_auth('33333333-3333-4000-8000-000000000001', 'child');
set local role authenticated;

select is(
  public.submit_occurrence('f1000000-3333-4000-8000-000000000012')
    ->> 'status',
  'aprovada',
  'transicao/enviar/aprova-sem-confirmacao: submit sem confirmacao aprova na hora'
);

select is(
  public.submit_occurrence('f1000000-3333-4000-8000-000000000012')
    ->> 'pointsGranted',
  '10',
  'submit aprovado credita points_base'
);

select is(
  public.submit_occurrence('f1000000-3333-4000-8000-000000000012')
    ->> 'finishedAt' is not null,
  true,
  'submit aprovado grava finished_at'
);

select is(
  public.submit_occurrence('f1000000-3333-4000-8000-000000000013')
    ->> 'status',
  'aguardandoResponsavel',
  'submit com confirmacao espera o responsavel'
);

select is(
  public.submit_occurrence('f1000000-3333-4000-8000-000000000013')
    ->> 'waitReason',
  'dissertativa',
  'submit com dissertativa usa waitReason dissertativa'
);

select is(
  public.submit_occurrence('f1000000-3333-4000-8000-000000000013')
    ->> 'submittedAt' is not null,
  true,
  'submit com confirmacao grava submitted_at'
);

select throws_ok(
  $$select public.submit_occurrence('f1000000-3333-4000-8000-000000000009')$$,
  'P0001', 'INCOMPLETE_STEPS',
  'transicao/enviar/incompleta: submit com etapa incompleta e timer nao expirado e recusado'
);

select is(
  public.submit_occurrence('f1000000-3333-4000-8000-000000000011')
    ->> 'status',
  'aprovada',
  'timer expirado permite enviar com etapa incompleta'
);

select throws_ok(
  $$select public.submit_occurrence('f1000000-3333-4000-8000-000000000007')$$,
  'P0001', 'INVALID_TRANSITION',
  'submit de ocorrencia pendente e recusado'
);

select throws_ok(
  $$select public.submit_occurrence('f1000000-3333-4000-8000-000000000023')$$,
  'P0001', 'INVALID_TRANSITION',
  'submit de ocorrencia cancelada e recusado'
);

select is(
  public.submit_occurrence('f1000000-3333-4000-8000-000000000022')
    ->> 'status',
  'aprovada',
  'submit de ocorrencia ja aprovada devolve o estado'
);

set constraints all immediate;
set constraints all deferred;
reset role;

select is(
  (select count(*)::integer
   from public.occurrence_events
   where occurrence_id = 'f1000000-3333-4000-8000-000000000012'
     and type in ('OccurrenceSubmitted', 'OccurrenceApproved')),
  2,
  'submit aprovado gera os dois eventos'
);

select is(
  (select count(*)::integer
   from public.point_ledger
   where occurrence_id = 'f1000000-3333-4000-8000-000000000012'),
  2,
  'submit aprovado credita crianca e responsavel'
);

select is(
  (select sum(amount)::integer
   from public.point_ledger
   where occurrence_id = 'f1000000-3333-4000-8000-000000000012'
     and kind = 'child_base'),
  10,
  'credito da crianca usa points_base'
);

select is(
  (select sum(amount)::integer
   from public.point_ledger
   where occurrence_id = 'f1000000-3333-4000-8000-000000000012'
     and kind = 'parent_approve'),
  5,
  'credito do responsavel usa metade do base'
);

select is(
  (select count(*)::integer
   from public.occurrence_events
   where occurrence_id = 'f1000000-3333-4000-8000-000000000012'
     and type = 'OccurrenceSubmitted'),
  1,
  'replay do submit nao duplica o evento de envio'
);

-- ---------------------------------------------------------------------------
-- request_help e request_more_time
-- ---------------------------------------------------------------------------

select test_cmd_auth('33333333-3333-4000-8000-000000000001', 'child');
set local role authenticated;

select is(
  public.request_help('f1000000-3333-4000-8000-000000000014') ->> 'status',
  'aguardandoResponsavel',
  'transicao/ajuda/pede: request_help espera o responsavel'
);

select is(
  public.request_help('f1000000-3333-4000-8000-000000000014')
    ->> 'waitReason',
  'pedidoDeAjuda',
  'request_help usa waitReason pedidoDeAjuda'
);

select is(
  public.request_help('f1000000-3333-4000-8000-000000000014') ->> 'status',
  'aguardandoResponsavel',
  'request_help repetido e no-op'
);

select throws_ok(
  $$select public.request_help('f1000000-3333-4000-8000-000000000022')$$,
  'P0001', 'INVALID_TRANSITION',
  'request_help em ocorrencia aprovada e recusado'
);

select is(
  public.request_more_time('f1000000-3333-4000-8000-000000000015')
    ->> 'status',
  'aguardandoResponsavel',
  'transicao/tempo/pede: request_more_time espera o responsavel'
);

select is(
  public.request_more_time('f1000000-3333-4000-8000-000000000015')
    ->> 'waitReason',
  'pedidoDeTempo',
  'request_more_time usa waitReason pedidoDeTempo'
);

select is(
  public.request_more_time('f1000000-3333-4000-8000-000000000015')
    ->> 'status',
  'aguardandoResponsavel',
  'request_more_time repetido e no-op'
);

select throws_ok(
  $$select public.request_more_time('f1000000-3333-4000-8000-000000000023')$$,
  'P0001', 'INVALID_TRANSITION',
  'request_more_time em ocorrencia cancelada e recusado'
);

set constraints all immediate;
set constraints all deferred;
reset role;

select is(
  (select count(*)::integer
   from public.occurrence_events
   where occurrence_id = 'f1000000-3333-4000-8000-000000000014'
     and type = 'HelpRequested'),
  1,
  'request_help repetido nao duplica evento'
);

select is(
  (select count(*)::integer
   from public.occurrence_events
   where occurrence_id = 'f1000000-3333-4000-8000-000000000015'
     and type = 'MoreTimeRequested'),
  1,
  'request_more_time repetido nao duplica evento'
);

-- ---------------------------------------------------------------------------
-- Atores: responsavel, irmao, outra familia e anon
-- ---------------------------------------------------------------------------

select test_cmd_auth('11111111-3333-4000-8000-000000000001', 'parent');
set local role authenticated;

select throws_ok(
  $$select public.start_occurrence('f1000000-3333-4000-8000-000000000021')$$,
  'P0001', 'ROLE_NOT_ALLOWED', 'transicao/comecar/papel-pai-negado: responsavel nao inicia ocorrencia'
);
select throws_ok(
  $$select public.answer_step('f1000000-3333-4000-8000-000000000021',
      'd3000000-3333-4000-8000-000000000001', 'x',
      'a0000000-3333-4000-8000-000000000020')$$,
  'P0001', 'ROLE_NOT_ALLOWED', 'transicao/responder/papel-pai-negado: responsavel nao responde etapa'
);
select throws_ok(
  $$select public.use_shield('f1000000-3333-4000-8000-000000000021',
      'd3000000-3333-4000-8000-000000000001',
      'a0000000-3333-4000-8000-000000000021')$$,
  'P0001', 'ROLE_NOT_ALLOWED', 'responsavel nao usa escudo'
);
select throws_ok(
  $$select public.choose_option('f1000000-3333-4000-8000-000000000019',
      'd1000000-3333-4000-8000-000000000001')$$,
  'P0001', 'ROLE_NOT_ALLOWED', 'responsavel nao escolhe opcao'
);
select throws_ok(
  $$select public.reorder_steps('f1000000-3333-4000-8000-000000000021',
      array['d3000000-3333-4000-8000-000000000001']::uuid[])$$,
  'P0001', 'ROLE_NOT_ALLOWED', 'responsavel nao reordena etapas'
);
select throws_ok(
  $$select public.pause_timer('f1000000-3333-4000-8000-000000000021', 'appExit')$$,
  'P0001', 'ROLE_NOT_ALLOWED', 'responsavel nao pausa timer'
);
select throws_ok(
  $$select public.resume_timer('f1000000-3333-4000-8000-000000000021')$$,
  'P0001', 'ROLE_NOT_ALLOWED', 'responsavel nao retoma timer'
);
select throws_ok(
  $$select public.submit_occurrence('f1000000-3333-4000-8000-000000000021')$$,
  'P0001', 'ROLE_NOT_ALLOWED', 'responsavel nao envia ocorrencia'
);
select throws_ok(
  $$select public.request_help('f1000000-3333-4000-8000-000000000021')$$,
  'P0001', 'ROLE_NOT_ALLOWED', 'responsavel nao pede ajuda'
);
select throws_ok(
  $$select public.request_more_time('f1000000-3333-4000-8000-000000000021')$$,
  'P0001', 'ROLE_NOT_ALLOWED', 'responsavel nao pede mais tempo'
);

select test_cmd_auth('44444444-3333-4000-8000-000000000001', 'child');

select throws_ok(
  $$select public.start_occurrence('f1000000-3333-4000-8000-000000000021')$$,
  'P0001', 'ROLE_NOT_ALLOWED', 'irmao nao inicia ocorrencia alheia'
);
select throws_ok(
  $$select public.answer_step('f1000000-3333-4000-8000-000000000021',
      'd3000000-3333-4000-8000-000000000001', 'x',
      'a0000000-3333-4000-8000-000000000030')$$,
  'P0001', 'ROLE_NOT_ALLOWED', 'irmao nao responde etapa alheia'
);
select throws_ok(
  $$select public.use_shield('f1000000-3333-4000-8000-000000000021',
      'd3000000-3333-4000-8000-000000000001',
      'a0000000-3333-4000-8000-000000000031')$$,
  'P0001', 'ROLE_NOT_ALLOWED', 'irmao nao usa escudo alheio'
);
select throws_ok(
  $$select public.choose_option('f1000000-3333-4000-8000-000000000019',
      'd1000000-3333-4000-8000-000000000001')$$,
  'P0001', 'ROLE_NOT_ALLOWED', 'irmao nao escolhe opcao alheia'
);
select throws_ok(
  $$select public.reorder_steps('f1000000-3333-4000-8000-000000000021',
      array['d3000000-3333-4000-8000-000000000001']::uuid[])$$,
  'P0001', 'ROLE_NOT_ALLOWED', 'irmao nao reordena etapas alheias'
);
select throws_ok(
  $$select public.pause_timer('f1000000-3333-4000-8000-000000000021', 'appExit')$$,
  'P0001', 'ROLE_NOT_ALLOWED', 'irmao nao pausa timer alheio'
);
select throws_ok(
  $$select public.resume_timer('f1000000-3333-4000-8000-000000000021')$$,
  'P0001', 'ROLE_NOT_ALLOWED', 'irmao nao retoma timer alheio'
);
select throws_ok(
  $$select public.submit_occurrence('f1000000-3333-4000-8000-000000000021')$$,
  'P0001', 'ROLE_NOT_ALLOWED', 'irmao nao envia ocorrencia alheia'
);
select throws_ok(
  $$select public.request_help('f1000000-3333-4000-8000-000000000021')$$,
  'P0001', 'ROLE_NOT_ALLOWED', 'irmao nao pede ajuda em ocorrencia alheia'
);
select throws_ok(
  $$select public.request_more_time('f1000000-3333-4000-8000-000000000021')$$,
  'P0001', 'ROLE_NOT_ALLOWED', 'irmao nao pede mais tempo em ocorrencia alheia'
);
select throws_ok(
  $$select public.get_choice_group_options('f1000000-3333-4000-8000-000000000019')$$,
  'P0001', 'ROLE_NOT_ALLOWED', 'irmao nao le opcoes alheias'
);

select test_cmd_auth('33333333-3333-4000-8000-000000000001', 'child');

select throws_ok(
  $$select public.start_occurrence('f1000000-3333-4000-8000-000000000017')$$,
  'P0001', 'OCCURRENCE_NOT_FOUND', 'transicao/comecar/outra-familia: outra familia nao inicia ocorrencia'
);
select throws_ok(
  $$select public.answer_step('f1000000-3333-4000-8000-000000000017',
      'd3000000-3333-4000-8000-000000000020', 'x',
      'a0000000-3333-4000-8000-000000000040')$$,
  'P0001', 'OCCURRENCE_NOT_FOUND', 'outra familia nao responde etapa'
);
select throws_ok(
  $$select public.use_shield('f1000000-3333-4000-8000-000000000017',
      'd3000000-3333-4000-8000-000000000020',
      'a0000000-3333-4000-8000-000000000041')$$,
  'P0001', 'OCCURRENCE_NOT_FOUND', 'outra familia nao usa escudo'
);
select throws_ok(
  $$select public.choose_option('f1000000-3333-4000-8000-000000000017',
      'd1000000-3333-4000-8000-000000000020')$$,
  'P0001', 'OCCURRENCE_NOT_FOUND', 'outra familia nao escolhe opcao'
);
select throws_ok(
  $$select public.reorder_steps('f1000000-3333-4000-8000-000000000017',
      array['d3000000-3333-4000-8000-000000000020']::uuid[])$$,
  'P0001', 'OCCURRENCE_NOT_FOUND', 'outra familia nao reordena etapas'
);
select throws_ok(
  $$select public.pause_timer('f1000000-3333-4000-8000-000000000017', 'appExit')$$,
  'P0001', 'OCCURRENCE_NOT_FOUND', 'outra familia nao pausa timer'
);
select throws_ok(
  $$select public.resume_timer('f1000000-3333-4000-8000-000000000017')$$,
  'P0001', 'OCCURRENCE_NOT_FOUND', 'outra familia nao retoma timer'
);
select throws_ok(
  $$select public.submit_occurrence('f1000000-3333-4000-8000-000000000017')$$,
  'P0001', 'OCCURRENCE_NOT_FOUND', 'outra familia nao envia ocorrencia'
);
select throws_ok(
  $$select public.request_help('f1000000-3333-4000-8000-000000000017')$$,
  'P0001', 'OCCURRENCE_NOT_FOUND', 'outra familia nao pede ajuda'
);
select throws_ok(
  $$select public.request_more_time('f1000000-3333-4000-8000-000000000017')$$,
  'P0001', 'OCCURRENCE_NOT_FOUND', 'outra familia nao pede mais tempo'
);
select throws_ok(
  $$select public.get_choice_group_options('f1000000-3333-4000-8000-000000000017')$$,
  'P0001', 'OCCURRENCE_NOT_FOUND', 'outra familia nao le opcoes'
);

select throws_ok(
  $$select public.start_occurrence('f1000000-3333-4000-8000-0000000000ff')$$,
  'P0001', 'OCCURRENCE_NOT_FOUND',
  'id inexistente responde igual a ocorrencia de outra familia'
);

reset role;

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, created_at, updated_at)
values
  ('99999999-3333-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'sem-perfil-cmd@example.test', '', now(), now());

select test_cmd_auth('99999999-3333-4000-8000-000000000001', 'child');
set local role authenticated;

select throws_ok(
  $$select public.start_occurrence('f1000000-3333-4000-8000-000000000021')$$,
  'P0001', 'INVALID_ACTOR', 'autenticado sem perfil recebe INVALID_ACTOR'
);

reset role;
set local role anon;

select throws_ok(
  $$select public.start_occurrence('f1000000-3333-4000-8000-000000000021')$$,
  '42501', null,
  'anon nao executa start_occurrence'
);

reset role;

-- ---------------------------------------------------------------------------
-- Travas de acesso
-- ---------------------------------------------------------------------------

select is(
  has_table_privilege('authenticated', 'private.command_requests', 'SELECT'),
  false,
  'authenticated nao le private.command_requests'
);

select is(
  (select count(*)::integer
   from (values ('answer_step'), ('use_shield')) as c(command)
   where exists (
     select 1
     from public.occurrence_events e
     where e.feedback = 'gabarito'
   )),
  0,
  'nenhum evento carrega o gabarito'
);

select * from finish();
rollback;
