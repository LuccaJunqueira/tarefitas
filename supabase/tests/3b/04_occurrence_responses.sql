-- B2 (0009): respostas do responsavel, relancamento, aprovacao, cancelamento
-- e pedido de tempo.
--
-- Fixtures como postgres; cada RPC roda como `authenticated` e as constraint
-- triggers adiadas sao forcadas com `set constraints all immediate` antes de
-- voltar ao papel de dono. Termina em rollback.
--
-- Cobre: respond_to_help, relaunch, approve, cancel, grant_more_time e
-- deny_more_time, com positivo, estado invalido, familia errada, crianca
-- recusada, anon recusado e a tentativa de burlar a volta de etapa concluida
-- por UPDATE direto como `authenticated`.

begin;
select plan(72);

create function test_resp_today() returns date
language sql stable as $$
  select (now() at time zone 'America/Sao_Paulo')::date
$$;

create function test_resp_day(p_offset integer) returns date
language sql stable as $$ select test_resp_today() + p_offset $$;

create function test_resp_auth(p_user uuid, p_role text) returns void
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
  ('71111111-1111-4111-8111-111111111111', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'parent-a1-resp@example.test', '', now(), now()),
  ('72222222-2222-4222-8222-222222222222', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'parent-a2-resp@example.test', '', now(), now()),
  ('73333333-3333-4333-8333-333333333333', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'child-a1-resp@example.test', '', now(), now()),
  ('74444444-4444-4444-8444-444444444444', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'child-a2-resp@example.test', '', now(), now()),
  ('75555555-5555-4555-8555-555555555555', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'parent-b-resp@example.test', '', now(), now()),
  ('76666666-6666-4666-8666-666666666666', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'child-b-resp@example.test', '', now(), now());

insert into public.families (id, name, time_zone)
values
  ('7a000000-0000-4000-8000-000000000001', 'Familia A resp', 'America/Sao_Paulo'),
  ('7b000000-0000-4000-8000-000000000001', 'Familia B resp', 'UTC');

insert into public.children (id, family_id, display_name)
values
  ('7c111111-1111-4111-8111-111111111111', '7a000000-0000-4000-8000-000000000001', 'Filha A1'),
  ('7c222222-2222-4222-8222-222222222222', '7a000000-0000-4000-8000-000000000001', 'Filho A2'),
  ('7cb00000-0000-4000-8000-000000000001', '7b000000-0000-4000-8000-000000000001', 'Filho B');

insert into public.profiles (id, user_id, family_id, role, display_name, child_id)
values
  ('71111111-1111-4111-8111-111111111111', '71111111-1111-4111-8111-111111111111',
   '7a000000-0000-4000-8000-000000000001', 'parent', 'Mae A1', null),
  ('72222222-2222-4222-8222-222222222222', '72222222-2222-4222-8222-222222222222',
   '7a000000-0000-4000-8000-000000000001', 'parent', 'Pai A2', null),
  ('73333333-3333-4333-8333-333333333333', '73333333-3333-4333-8333-333333333333',
   '7a000000-0000-4000-8000-000000000001', 'child', 'Filha A1',
   '7c111111-1111-4111-8111-111111111111'),
  ('74444444-4444-4444-8444-444444444444', '74444444-4444-4444-8444-444444444444',
   '7a000000-0000-4000-8000-000000000001', 'child', 'Filho A2',
   '7c222222-2222-4222-8222-222222222222'),
  ('75555555-5555-4555-8555-555555555555', '75555555-5555-4555-8555-555555555555',
   '7b000000-0000-4000-8000-000000000001', 'parent', 'Mae B', null),
  ('76666666-6666-4666-8666-666666666666', '76666666-6666-4666-8666-666666666666',
   '7b000000-0000-4000-8000-000000000001', 'child', 'Filho B',
   '7cb00000-0000-4000-8000-000000000001');

insert into public.task_templates (id, family_id, child_id, responsible_id)
values
  ('7d100000-0000-4000-8000-000000000001', '7a000000-0000-4000-8000-000000000001',
   '7c111111-1111-4111-8111-111111111111', '71111111-1111-4111-8111-111111111111'),
  ('7d100000-0000-4000-8000-000000000002', '7a000000-0000-4000-8000-000000000001',
   '7c111111-1111-4111-8111-111111111111', '71111111-1111-4111-8111-111111111111'),
  ('7d100000-0000-4000-8000-000000000003', '7a000000-0000-4000-8000-000000000001',
   '7c111111-1111-4111-8111-111111111111', '71111111-1111-4111-8111-111111111111'),
  ('7d100000-0000-4000-8000-000000000004', '7a000000-0000-4000-8000-000000000001',
   '7c111111-1111-4111-8111-111111111111', '71111111-1111-4111-8111-111111111111'),
  ('7d100000-0000-4000-8000-000000000005', '7a000000-0000-4000-8000-000000000001',
   '7c111111-1111-4111-8111-111111111111', '71111111-1111-4111-8111-111111111111'),
  ('7d100000-0000-4000-8000-0000000000b0', '7b000000-0000-4000-8000-000000000001',
   '7cb00000-0000-4000-8000-000000000001', '75555555-5555-4555-8555-555555555555');

insert into public.task_versions (
  id, family_id, template_id, child_id, version_number, title, icon, category,
  step_order_mode, recurrence_kind, recurrence_due_date, starts_on,
  scheduled_time, requires_confirmation, points_base, timer_limit_ms, modified_by
)
values
  ('7d200000-0000-4000-8000-000000000001', '7a000000-0000-4000-8000-000000000001',
   '7d100000-0000-4000-8000-000000000001', '7c111111-1111-4111-8111-111111111111',
   1, 'Checklist simples', 'star', 'rotina', 'fixed', 'single',
   test_resp_today(), test_resp_today(), null, false, 5, null,
   '71111111-1111-4111-8111-111111111111'),
  ('7d200000-0000-4000-8000-000000000002', '7a000000-0000-4000-8000-000000000001',
   '7d100000-0000-4000-8000-000000000002', '7c111111-1111-4111-8111-111111111111',
   1, 'Duas etapas', 'star', 'estudo', 'child', 'single',
   test_resp_today(), test_resp_today(), null, true, 40, null,
   '71111111-1111-4111-8111-111111111111'),
  ('7d200000-0000-4000-8000-000000000003', '7a000000-0000-4000-8000-000000000001',
   '7d100000-0000-4000-8000-000000000003', '7c111111-1111-4111-8111-111111111111',
   1, 'Dissertativa', 'pen', 'estudo', 'fixed', 'single',
   test_resp_today(), test_resp_today(), null, true, 100, null,
   '71111111-1111-4111-8111-111111111111'),
  ('7d200000-0000-4000-8000-000000000004', '7a000000-0000-4000-8000-000000000001',
   '7d100000-0000-4000-8000-000000000004', '7c111111-1111-4111-8111-111111111111',
   1, 'Cronometrada curta', 'clock', 'rotina', 'fixed', 'single',
   test_resp_today(), test_resp_today(), null, false, 10, 60000,
   '71111111-1111-4111-8111-111111111111'),
  ('7d200000-0000-4000-8000-000000000005', '7a000000-0000-4000-8000-000000000001',
   '7d100000-0000-4000-8000-000000000005', '7c111111-1111-4111-8111-111111111111',
   1, 'Cronometrada longa', 'clock', 'rotina', 'fixed', 'single',
   test_resp_today(), test_resp_today(), null, false, 10, 7200000,
   '71111111-1111-4111-8111-111111111111'),
  ('7d200000-0000-4000-8000-0000000000b0', '7b000000-0000-4000-8000-000000000001',
   '7d100000-0000-4000-8000-0000000000b0', '7cb00000-0000-4000-8000-000000000001',
   1, 'Tarefa B', 'star', 'rotina', 'fixed', 'single',
   test_resp_today(), test_resp_today(), null, false, 7, 60000,
   '75555555-5555-4555-8555-555555555555');

insert into public.task_steps (
  id, family_id, child_id, version_id, position, kind, title, question,
  prompt, checklist_items, shield_enabled
)
values
  ('7d300000-0000-4000-8000-000000000011', '7a000000-0000-4000-8000-000000000001',
   '7c111111-1111-4111-8111-111111111111', '7d200000-0000-4000-8000-000000000001',
   1, 'checklist', 'Boca', null, null, '[{"id":"i1","label":"Escovar"}]'::jsonb, false),
  ('7d300000-0000-4000-8000-000000000021', '7a000000-0000-4000-8000-000000000001',
   '7c111111-1111-4111-8111-111111111111', '7d200000-0000-4000-8000-000000000002',
   1, 'quiz', null, 'Qual a cor do ceu?', null, null, true),
  ('7d300000-0000-4000-8000-000000000022', '7a000000-0000-4000-8000-000000000001',
   '7c111111-1111-4111-8111-111111111111', '7d200000-0000-4000-8000-000000000002',
   2, 'checklist', 'Mochila', null, null, '[{"id":"i1","label":"Arrumar"}]'::jsonb, false),
  ('7d300000-0000-4000-8000-000000000031', '7a000000-0000-4000-8000-000000000001',
   '7c111111-1111-4111-8111-111111111111', '7d200000-0000-4000-8000-000000000003',
   1, 'essay', null, null, 'Escreva sobre o dia.', null, false),
  ('7d300000-0000-4000-8000-000000000041', '7a000000-0000-4000-8000-000000000001',
   '7c111111-1111-4111-8111-111111111111', '7d200000-0000-4000-8000-000000000004',
   1, 'checklist', 'Agua', null, null, '[{"id":"i1","label":"Beber"}]'::jsonb, false),
  ('7d300000-0000-4000-8000-000000000051', '7a000000-0000-4000-8000-000000000001',
   '7c111111-1111-4111-8111-111111111111', '7d200000-0000-4000-8000-000000000005',
   1, 'checklist', 'Longa', null, null, '[{"id":"i1","label":"Terminar"}]'::jsonb, false),
  ('7d300000-0000-4000-8000-0000000000b1', '7b000000-0000-4000-8000-000000000001',
   '7cb00000-0000-4000-8000-000000000001', '7d200000-0000-4000-8000-0000000000b0',
   1, 'checklist', 'B', null, null, '[{"id":"i1","label":"Item"}]'::jsonb, false);

insert into private.step_answer_keys (step_id, correct_answer)
values ('7d300000-0000-4000-8000-000000000021', 'azul');

insert into public.occurrences (
  id, family_id, child_id, source_type, template_id, choice_group_id,
  version_id, local_date, title, scheduled_time, points_base, points_granted,
  status, wait_reason, round, step_order_mode, requires_confirmation,
  timer_limit_ms, timer_state, timer_accumulated_ms, timer_started_at,
  started_at, submitted_at, finished_at, feedback
)
values
  ('7f100000-0000-4000-8000-000000000001', '7a000000-0000-4000-8000-000000000001',
   '7c111111-1111-4111-8111-111111111111', 'template', '7d100000-0000-4000-8000-000000000004',
   null, '7d200000-0000-4000-8000-000000000004', test_resp_day(-1), 'Cronometrada curta',
   null, 10, 0, 'aguardandoResponsavel', 'pedidoDeAjuda', 1, 'fixed', false,
   60000, 'paused', 1000, null, now() - interval '10 minutes', null, null, null),
  ('7f100000-0000-4000-8000-000000000002', '7a000000-0000-4000-8000-000000000001',
   '7c111111-1111-4111-8111-111111111111', 'template', '7d100000-0000-4000-8000-000000000001',
   null, '7d200000-0000-4000-8000-000000000001', test_resp_day(-2), 'Checklist simples',
   null, 5, 0, 'aguardandoResponsavel', 'pedidoDeAjuda', 1, 'fixed', false,
   null, null, null, null, null, null, null, null),
  ('7f100000-0000-4000-8000-000000000003', '7a000000-0000-4000-8000-000000000001',
   '7c111111-1111-4111-8111-111111111111', 'template', '7d100000-0000-4000-8000-000000000002',
   null, '7d200000-0000-4000-8000-000000000002', test_resp_day(-3), 'Duas etapas',
   null, 40, 0, 'aguardandoResponsavel', 'exigida', 1, 'child', true,
   null, null, null, null, now() - interval '20 minutes', now() - interval '5 minutes',
   null, 'Recado antigo.'),
  ('7f100000-0000-4000-8000-000000000004', '7a000000-0000-4000-8000-000000000001',
   '7c111111-1111-4111-8111-111111111111', 'template', '7d100000-0000-4000-8000-000000000003',
   null, '7d200000-0000-4000-8000-000000000003', test_resp_day(-4), 'Dissertativa',
   null, 100, 0, 'aguardandoResponsavel', 'dissertativa', 1, 'fixed', true,
   null, null, null, null, now() - interval '20 minutes', now() - interval '5 minutes',
   null, null),
  ('7f100000-0000-4000-8000-000000000005', '7a000000-0000-4000-8000-000000000001',
   '7c111111-1111-4111-8111-111111111111', 'template', '7d100000-0000-4000-8000-000000000002',
   null, '7d200000-0000-4000-8000-000000000002', test_resp_day(-5), 'Duas etapas',
   null, 40, 0, 'aguardandoResponsavel', 'respostaIncorreta', 1, 'child', true,
   null, null, null, null, now() - interval '20 minutes', now() - interval '5 minutes',
   null, null),
  ('7f100000-0000-4000-8000-000000000006', '7a000000-0000-4000-8000-000000000001',
   '7c111111-1111-4111-8111-111111111111', 'template', '7d100000-0000-4000-8000-000000000004',
   null, '7d200000-0000-4000-8000-000000000004', test_resp_day(-6), 'Cronometrada curta',
   null, 10, 0, 'aguardandoResponsavel', 'pedidoDeTempo', 1, 'fixed', false,
   60000, 'paused', 1000, null, now() - interval '10 minutes', null, null, null),
  ('7f100000-0000-4000-8000-000000000007', '7a000000-0000-4000-8000-000000000001',
   '7c111111-1111-4111-8111-111111111111', 'template', '7d100000-0000-4000-8000-000000000005',
   null, '7d200000-0000-4000-8000-000000000005', test_resp_day(-7), 'Cronometrada longa',
   null, 10, 0, 'aguardandoResponsavel', 'pedidoDeTempo', 1, 'fixed', false,
   7200000, 'paused', 7200000, null, now() - interval '10 minutes', null, null, null),
  ('7f100000-0000-4000-8000-000000000008', '7a000000-0000-4000-8000-000000000001',
   '7c111111-1111-4111-8111-111111111111', 'template', '7d100000-0000-4000-8000-000000000005',
   null, '7d200000-0000-4000-8000-000000000005', test_resp_day(-8), 'Cronometrada longa',
   null, 10, 0, 'aguardandoResponsavel', 'pedidoDeTempo', 1, 'fixed', false,
   7200000, 'paused', 7200000, null, now() - interval '10 minutes', null, null, null),
  ('7f100000-0000-4000-8000-000000000009', '7a000000-0000-4000-8000-000000000001',
   '7c111111-1111-4111-8111-111111111111', 'template', '7d100000-0000-4000-8000-000000000004',
   null, '7d200000-0000-4000-8000-000000000004', test_resp_day(-9), 'Cronometrada curta',
   null, 10, 0, 'aguardandoResponsavel', 'pedidoDeTempo', 1, 'fixed', false,
   60000, 'paused', 1000, null, now() - interval '10 minutes', null, null, null),
  ('7f100000-0000-4000-8000-000000000010', '7a000000-0000-4000-8000-000000000001',
   '7c111111-1111-4111-8111-111111111111', 'template', '7d100000-0000-4000-8000-000000000004',
   null, '7d200000-0000-4000-8000-000000000004', test_resp_day(-10), 'Cronometrada curta',
   null, 10, 0, 'aguardandoResponsavel', 'pedidoDeTempo', 1, 'fixed', false,
   60000, 'paused', 1000, null, now() - interval '10 minutes', null, null, null),
  ('7f100000-0000-4000-8000-000000000011', '7a000000-0000-4000-8000-000000000001',
   '7c111111-1111-4111-8111-111111111111', 'template', '7d100000-0000-4000-8000-000000000002',
   null, '7d200000-0000-4000-8000-000000000002', test_resp_day(-11), 'Duas etapas',
   null, 40, 0, 'aguardandoResponsavel', 'exigida', 1, 'child', true,
   null, null, null, null, now() - interval '20 minutes', now() - interval '5 minutes',
   null, null),
  ('7f100000-0000-4000-8000-000000000012', '7a000000-0000-4000-8000-000000000001',
   '7c111111-1111-4111-8111-111111111111', 'template', '7d100000-0000-4000-8000-000000000002',
   null, '7d200000-0000-4000-8000-000000000002', test_resp_day(-12), 'Duas etapas',
   null, 40, 40, 'aprovada', null, 1, 'child', true,
   null, null, null, null, now() - interval '20 minutes', now() - interval '10 minutes',
   now() - interval '5 minutes', null),
  ('7f100000-0000-4000-8000-000000000013', '7a000000-0000-4000-8000-000000000001',
   '7c111111-1111-4111-8111-111111111111', 'template', '7d100000-0000-4000-8000-000000000002',
   null, '7d200000-0000-4000-8000-000000000002', test_resp_day(-13), 'Duas etapas',
   null, 40, 0, 'aguardandoResponsavel', 'respostaIncorreta', 1, 'child', true,
   null, null, null, null, now() - interval '20 minutes', now() - interval '5 minutes',
   null, null),
  ('7f100000-0000-4000-8000-000000000014', '7a000000-0000-4000-8000-000000000001',
   '7c111111-1111-4111-8111-111111111111', 'template', '7d100000-0000-4000-8000-000000000002',
   null, '7d200000-0000-4000-8000-000000000002', test_resp_day(-14), 'Duas etapas',
   null, 40, 0, 'emAndamento', null, 1, 'child', true,
   null, null, null, null, now() - interval '20 minutes', null, null, null),
  ('7f100000-0000-4000-8000-000000000015', '7a000000-0000-4000-8000-000000000001',
   '7c111111-1111-4111-8111-111111111111', 'template', '7d100000-0000-4000-8000-000000000001',
   null, '7d200000-0000-4000-8000-000000000001', test_resp_day(-15), 'Checklist simples',
   null, 5, 0, 'pendente', null, 1, 'fixed', false,
   null, null, null, null, null, null, null, null),
  ('7f100000-0000-4000-8000-000000000016', '7a000000-0000-4000-8000-000000000001',
   '7c111111-1111-4111-8111-111111111111', 'template', '7d100000-0000-4000-8000-000000000001',
   null, '7d200000-0000-4000-8000-000000000001', test_resp_day(-16), 'Checklist simples',
   null, 5, 0, 'cancelada', null, 1, 'fixed', false,
   null, null, null, null, null, null, now() - interval '5 minutes', null),
  ('7f100000-0000-4000-8000-000000000017', '7a000000-0000-4000-8000-000000000001',
   '7c111111-1111-4111-8111-111111111111', 'template', '7d100000-0000-4000-8000-000000000001',
   null, '7d200000-0000-4000-8000-000000000001', test_resp_day(-17), 'Checklist simples',
   null, 5, 5, 'aprovada', null, 1, 'fixed', false,
   null, null, null, null, now() - interval '20 minutes', now() - interval '10 minutes',
   now() - interval '5 minutes', null),
  ('7f100000-0000-4000-8000-000000000018', '7b000000-0000-4000-8000-000000000001',
   '7cb00000-0000-4000-8000-000000000001', 'template', '7d100000-0000-4000-8000-0000000000b0',
   null, '7d200000-0000-4000-8000-0000000000b0', test_resp_day(-18), 'Tarefa B',
   null, 7, 0, 'aguardandoResponsavel', 'pedidoDeTempo', 1, 'fixed', false,
   60000, 'paused', 1000, null, now() - interval '10 minutes', null, null, null);

insert into public.occurrence_steps (
  family_id, child_id, occurrence_id, step_id, version_id, position,
  original_position, kind, auto_corrected, attempts, shield_uses_remaining,
  completed, last_answer, last_result
)
values
  ('7a000000-0000-4000-8000-000000000001', '7c111111-1111-4111-8111-111111111111',
   '7f100000-0000-4000-8000-000000000001', '7d300000-0000-4000-8000-000000000041',
   '7d200000-0000-4000-8000-000000000004', 1, 1, 'checklist', false, 0, 0, false, null, null),
  ('7a000000-0000-4000-8000-000000000001', '7c111111-1111-4111-8111-111111111111',
   '7f100000-0000-4000-8000-000000000002', '7d300000-0000-4000-8000-000000000011',
   '7d200000-0000-4000-8000-000000000001', 1, 1, 'checklist', false, 0, 0, false, null, null),
  ('7a000000-0000-4000-8000-000000000001', '7c111111-1111-4111-8111-111111111111',
   '7f100000-0000-4000-8000-000000000003', '7d300000-0000-4000-8000-000000000021',
   '7d200000-0000-4000-8000-000000000002', 1, 1, 'quiz', true, 2, 1, true, 'azul', 'correct'),
  ('7a000000-0000-4000-8000-000000000001', '7c111111-1111-4111-8111-111111111111',
   '7f100000-0000-4000-8000-000000000003', '7d300000-0000-4000-8000-000000000022',
   '7d200000-0000-4000-8000-000000000002', 2, 2, 'checklist', false, 1, 0, true, 'Mochila ok', null),
  ('7a000000-0000-4000-8000-000000000001', '7c111111-1111-4111-8111-111111111111',
   '7f100000-0000-4000-8000-000000000004', '7d300000-0000-4000-8000-000000000031',
   '7d200000-0000-4000-8000-000000000003', 1, 1, 'essay', false, 1, 0, true, 'texto', null),
  ('7a000000-0000-4000-8000-000000000001', '7c111111-1111-4111-8111-111111111111',
   '7f100000-0000-4000-8000-000000000005', '7d300000-0000-4000-8000-000000000021',
   '7d200000-0000-4000-8000-000000000002', 1, 1, 'quiz', true, 2, 0, false, 'verde', 'wrong'),
  ('7a000000-0000-4000-8000-000000000001', '7c111111-1111-4111-8111-111111111111',
   '7f100000-0000-4000-8000-000000000005', '7d300000-0000-4000-8000-000000000022',
   '7d200000-0000-4000-8000-000000000002', 2, 2, 'checklist', false, 1, 0, true, 'ok', null),
  ('7a000000-0000-4000-8000-000000000001', '7c111111-1111-4111-8111-111111111111',
   '7f100000-0000-4000-8000-000000000006', '7d300000-0000-4000-8000-000000000041',
   '7d200000-0000-4000-8000-000000000004', 1, 1, 'checklist', false, 0, 0, false, null, null),
  ('7a000000-0000-4000-8000-000000000001', '7c111111-1111-4111-8111-111111111111',
   '7f100000-0000-4000-8000-000000000007', '7d300000-0000-4000-8000-000000000051',
   '7d200000-0000-4000-8000-000000000005', 1, 1, 'checklist', false, 0, 0, false, null, null),
  ('7a000000-0000-4000-8000-000000000001', '7c111111-1111-4111-8111-111111111111',
   '7f100000-0000-4000-8000-000000000008', '7d300000-0000-4000-8000-000000000051',
   '7d200000-0000-4000-8000-000000000005', 1, 1, 'checklist', false, 0, 0, false, null, null),
  ('7a000000-0000-4000-8000-000000000001', '7c111111-1111-4111-8111-111111111111',
   '7f100000-0000-4000-8000-000000000009', '7d300000-0000-4000-8000-000000000041',
   '7d200000-0000-4000-8000-000000000004', 1, 1, 'checklist', false, 0, 0, false, null, null),
  ('7a000000-0000-4000-8000-000000000001', '7c111111-1111-4111-8111-111111111111',
   '7f100000-0000-4000-8000-000000000010', '7d300000-0000-4000-8000-000000000041',
   '7d200000-0000-4000-8000-000000000004', 1, 1, 'checklist', false, 0, 0, false, null, null),
  ('7a000000-0000-4000-8000-000000000001', '7c111111-1111-4111-8111-111111111111',
   '7f100000-0000-4000-8000-000000000011', '7d300000-0000-4000-8000-000000000021',
   '7d200000-0000-4000-8000-000000000002', 1, 1, 'quiz', true, 1, 1, true, 'azul', 'correct'),
  ('7a000000-0000-4000-8000-000000000001', '7c111111-1111-4111-8111-111111111111',
   '7f100000-0000-4000-8000-000000000011', '7d300000-0000-4000-8000-000000000022',
   '7d200000-0000-4000-8000-000000000002', 2, 2, 'checklist', false, 1, 0, true, 'ok', null),
  ('7a000000-0000-4000-8000-000000000001', '7c111111-1111-4111-8111-111111111111',
   '7f100000-0000-4000-8000-000000000012', '7d300000-0000-4000-8000-000000000021',
   '7d200000-0000-4000-8000-000000000002', 1, 1, 'quiz', true, 1, 1, true, 'azul', 'correct'),
  ('7a000000-0000-4000-8000-000000000001', '7c111111-1111-4111-8111-111111111111',
   '7f100000-0000-4000-8000-000000000012', '7d300000-0000-4000-8000-000000000022',
   '7d200000-0000-4000-8000-000000000002', 2, 2, 'checklist', false, 1, 0, true, 'ok', null),
  ('7a000000-0000-4000-8000-000000000001', '7c111111-1111-4111-8111-111111111111',
   '7f100000-0000-4000-8000-000000000013', '7d300000-0000-4000-8000-000000000021',
   '7d200000-0000-4000-8000-000000000002', 1, 1, 'quiz', true, 2, 0, false, 'verde', 'wrong'),
  ('7a000000-0000-4000-8000-000000000001', '7c111111-1111-4111-8111-111111111111',
   '7f100000-0000-4000-8000-000000000013', '7d300000-0000-4000-8000-000000000022',
   '7d200000-0000-4000-8000-000000000002', 2, 2, 'checklist', false, 1, 0, true, 'ok', null),
  ('7a000000-0000-4000-8000-000000000001', '7c111111-1111-4111-8111-111111111111',
   '7f100000-0000-4000-8000-000000000014', '7d300000-0000-4000-8000-000000000021',
   '7d200000-0000-4000-8000-000000000002', 1, 1, 'quiz', true, 0, 1, false, null, null),
  ('7a000000-0000-4000-8000-000000000001', '7c111111-1111-4111-8111-111111111111',
   '7f100000-0000-4000-8000-000000000014', '7d300000-0000-4000-8000-000000000022',
   '7d200000-0000-4000-8000-000000000002', 2, 2, 'checklist', false, 0, 0, false, null, null),
  ('7a000000-0000-4000-8000-000000000001', '7c111111-1111-4111-8111-111111111111',
   '7f100000-0000-4000-8000-000000000015', '7d300000-0000-4000-8000-000000000011',
   '7d200000-0000-4000-8000-000000000001', 1, 1, 'checklist', false, 0, 0, false, null, null),
  ('7a000000-0000-4000-8000-000000000001', '7c111111-1111-4111-8111-111111111111',
   '7f100000-0000-4000-8000-000000000016', '7d300000-0000-4000-8000-000000000011',
   '7d200000-0000-4000-8000-000000000001', 1, 1, 'checklist', false, 0, 0, false, null, null),
  ('7a000000-0000-4000-8000-000000000001', '7c111111-1111-4111-8111-111111111111',
   '7f100000-0000-4000-8000-000000000017', '7d300000-0000-4000-8000-000000000011',
   '7d200000-0000-4000-8000-000000000001', 1, 1, 'checklist', false, 1, 0, true, 'ok', null),
  ('7b000000-0000-4000-8000-000000000001', '7cb00000-0000-4000-8000-000000000001',
   '7f100000-0000-4000-8000-000000000018', '7d300000-0000-4000-8000-0000000000b1',
   '7d200000-0000-4000-8000-0000000000b0', 1, 1, 'checklist', false, 0, 0, false, null, null);

set constraints all immediate;
set constraints all deferred;

-- ---------------------------------------------------------------------------
-- respond_to_help
-- ---------------------------------------------------------------------------

select test_resp_auth('71111111-1111-4111-8111-111111111111', 'parent');
set local role authenticated;

select is(
  public.respond_to_help('7f100000-0000-4000-8000-000000000001', 'Vamos juntos.') ->> 'status',
  'emAndamento',
  'transicao/ajuda/responder: respond_to_help volta a ocorrencia para emAndamento'
);

select is(
  public.respond_to_help('7f100000-0000-4000-8000-000000000002') ->> 'status',
  'emAndamento',
  'respond_to_help sem timer tambem volta para emAndamento'
);

select throws_ok(
  $$select public.relaunch('7f100000-0000-4000-8000-000000000002')$$,
  'P0001', 'INVALID_TRANSITION',
  'relaunch recusa ocorrencia que nao esta em espera de resposta'
);

set constraints all immediate;
set constraints all deferred;
reset role;

select is(
  (select feedback from public.occurrences where id = '7f100000-0000-4000-8000-000000000001'),
  'Vamos juntos.',
  'respond_to_help grava o feedback exibido'
);

select is(
  (select count(*)::integer from public.occurrence_events
   where occurrence_id = '7f100000-0000-4000-8000-000000000001'
     and type = 'HelpAnswered'
     and feedback = 'Vamos juntos.'),
  1,
  'respond_to_help guarda o feedback no evento'
);

select is(
  (select timer_state from public.occurrences where id = '7f100000-0000-4000-8000-000000000001'),
  'running',
  'respond_to_help retoma o timer pausado'
);

select is(
  (select timer_accumulated_ms from public.occurrences where id = '7f100000-0000-4000-8000-000000000001'),
  1000,
  'respond_to_help preserva o tempo acumulado'
);

select is(
  (select round from public.occurrences where id = '7f100000-0000-4000-8000-000000000001'),
  1,
  'respond_to_help nao muda o round'
);

select is(
  (select timer_limit_ms from public.occurrences where id = '7f100000-0000-4000-8000-000000000002'),
  null::integer,
  'respond_to_help nao inventa timer quando a tarefa nao tem'
);

select is(
  (select started_at is not null from public.occurrences where id = '7f100000-0000-4000-8000-000000000002'),
  true,
  'respond_to_help inicia started_at quando faltava'
);

-- ---------------------------------------------------------------------------
-- relaunch
-- ---------------------------------------------------------------------------

select test_resp_auth('71111111-1111-4111-8111-111111111111', 'parent');
set local role authenticated;

select throws_ok(
  $$select public.relaunch('7f100000-0000-4000-8000-000000000003')$$,
  'P0001', 'INVALID_STEP_SELECTION',
  'transicao/relancar/exigida-varias-sem-selecao: relaunch com varias etapas exige selecao'
);

select throws_ok(
  $$select public.relaunch(
      '7f100000-0000-4000-8000-000000000003',
      array['7d300000-0000-4000-8000-000000000021',
            '7d300000-0000-4000-8000-000000000021']::uuid[]
    )$$,
  'P0001', 'INVALID_STEP_SELECTION',
  'relaunch recusa etapa repetida'
);

select throws_ok(
  $$select public.relaunch(
      '7f100000-0000-4000-8000-000000000003',
      array['7d300000-0000-4000-8000-000000000041']::uuid[]
    )$$,
  'P0001', 'INVALID_STEP_SELECTION',
  'transicao/relancar/etapa-fora-da-ocorrencia: relaunch recusa etapa de outra ocorrencia'
);

select is(
  public.relaunch(
    '7f100000-0000-4000-8000-000000000003',
    array['7d300000-0000-4000-8000-000000000021']::uuid[]
  ) ->> 'status',
  'emAndamento',
  'relaunch valido volta para emAndamento'
);

select is(
  public.relaunch(
    '7f100000-0000-4000-8000-000000000004'
  ) ->> 'status',
  'emAndamento',
  'relaunch com uma etapa refaz a etapa implicitamente'
);

select is(
  public.relaunch(
    '7f100000-0000-4000-8000-000000000005',
    null,
    'Tente de novo com calma.'
  ) ->> 'round',
  '2',
  'relaunch de resposta incorreta incrementa o round'
);

set constraints all immediate;
set constraints all deferred;
reset role;

select is(
  (select round from public.occurrences where id = '7f100000-0000-4000-8000-000000000003'),
  2,
  'relaunch de espera incrementa o round'
);

select is(
  (select completed from public.occurrence_steps
   where occurrence_id = '7f100000-0000-4000-8000-000000000003'
     and step_id = '7d300000-0000-4000-8000-000000000021'),
  false,
  'relaunch devolve a etapa escolhida para pendente'
);

select is(
  (select last_answer from public.occurrence_steps
   where occurrence_id = '7f100000-0000-4000-8000-000000000003'
     and step_id = '7d300000-0000-4000-8000-000000000021'),
  null,
  'relaunch limpa a resposta anterior'
);

select is(
  (select last_result from public.occurrence_steps
   where occurrence_id = '7f100000-0000-4000-8000-000000000003'
     and step_id = '7d300000-0000-4000-8000-000000000021'),
  null,
  'relaunch limpa o resultado anterior'
);

select is(
  (select attempts from public.occurrence_steps
   where occurrence_id = '7f100000-0000-4000-8000-000000000003'
     and step_id = '7d300000-0000-4000-8000-000000000021'),
  2,
  'relaunch preserva as tentativas'
);

select is(
  (select shield_uses_remaining from public.occurrence_steps
   where occurrence_id = '7f100000-0000-4000-8000-000000000003'
     and step_id = '7d300000-0000-4000-8000-000000000021'),
  1,
  'relaunch preserva o escudo restante'
);

select is(
  (select completed from public.occurrence_steps
   where occurrence_id = '7f100000-0000-4000-8000-000000000003'
     and step_id = '7d300000-0000-4000-8000-000000000022'),
  true,
  'relaunch nao mexe nas etapas fora da selecao'
);

select is(
  (select feedback from public.occurrences where id = '7f100000-0000-4000-8000-000000000003'),
  null,
  'transicao/relancar/sem-recado-limpa-feedback: relaunch sem recado limpa o feedback exibido'
);

select is(
  (select completed from public.occurrence_steps
   where occurrence_id = '7f100000-0000-4000-8000-000000000004'
     and step_id = '7d300000-0000-4000-8000-000000000031'),
  false,
  'relaunch de uma etapa unica a refaz sem selecao'
);

select is(
  (select attempts from public.occurrence_steps
   where occurrence_id = '7f100000-0000-4000-8000-000000000004'
     and step_id = '7d300000-0000-4000-8000-000000000031'),
  1,
  'relaunch de etapa unica preserva as tentativas'
);

select is(
  (select last_result from public.occurrence_steps
   where occurrence_id = '7f100000-0000-4000-8000-000000000005'
     and step_id = '7d300000-0000-4000-8000-000000000021'),
  null,
  'relaunch de resposta incorreta refaz so a etapa errada'
);

select is(
  (select completed from public.occurrence_steps
   where occurrence_id = '7f100000-0000-4000-8000-000000000005'
     and step_id = '7d300000-0000-4000-8000-000000000022'),
  true,
  'relaunch de resposta incorreta nao refaz a etapa correta'
);

select is(
  (select feedback from public.occurrences where id = '7f100000-0000-4000-8000-000000000005'),
  'Tente de novo com calma.',
  'relaunch grava o recado novo'
);

select is(
  (select count(*)::integer from public.occurrence_events
   where occurrence_id = '7f100000-0000-4000-8000-000000000005'
     and type = 'OccurrenceRelaunched'
     and feedback = 'Tente de novo com calma.'),
  1,
  'relaunch guarda o recado no evento'
);

select is(
  current_setting('app.relaunching_occurrence', true),
  '',
  'relaunch desliga a variavel de sessao ao terminar'
);

-- ---------------------------------------------------------------------------
-- grant_more_time e deny_more_time
-- ---------------------------------------------------------------------------

select test_resp_auth('71111111-1111-4111-8111-111111111111', 'parent');
set local role authenticated;

select is(
  public.grant_more_time('7f100000-0000-4000-8000-000000000006', 5000)
    -> 'timer' ->> 'limitMs',
  '65000',
  'transicao/tempo/concede: grant_more_time soma o tempo ao limite'
);

select is(
  public.grant_more_time('7f100000-0000-4000-8000-000000000007', 7200000)
    -> 'timer' ->> 'limitMs',
  '14400000',
  'grant_more_time aceita total de 4 horas'
);

select throws_ok(
  $$select public.grant_more_time('7f100000-0000-4000-8000-000000000008', 7200001)$$,
  'P0001', 'INVALID_EXTRA_TIME',
  'grant_more_time recusa total acima de 4 horas'
);

select throws_ok(
  $$select public.grant_more_time('7f100000-0000-4000-8000-000000000009', 0)$$,
  'P0001', 'INVALID_EXTRA_TIME',
  'grant_more_time recusa tempo extra zero'
);

select is(
  public.deny_more_time('7f100000-0000-4000-8000-000000000010') ->> 'status',
  'emAndamento',
  'transicao/tempo/nega: deny_more_time volta para emAndamento'
);

set constraints all immediate;
set constraints all deferred;
reset role;

select is(
  (select status from public.occurrences where id = '7f100000-0000-4000-8000-000000000006'),
  'emAndamento',
  'grant_more_time volta para emAndamento'
);

select is(
  (select timer_state from public.occurrences where id = '7f100000-0000-4000-8000-000000000006'),
  'running',
  'grant_more_time retoma o timer pausado'
);

select is(
  (select timer_accumulated_ms from public.occurrences where id = '7f100000-0000-4000-8000-000000000006'),
  1000,
  'grant_more_time preserva o tempo acumulado'
);

select is(
  (select count(*)::integer from public.occurrence_events
   where occurrence_id = '7f100000-0000-4000-8000-000000000006'
     and type = 'MoreTimeGranted'),
  1,
  'grant_more_time gera um unico evento'
);

select is(
  (select status from public.occurrences where id = '7f100000-0000-4000-8000-000000000008'),
  'aguardandoResponsavel',
  'grant_more_time recusado nao muda o estado'
);

select is(
  (select timer_state from public.occurrences where id = '7f100000-0000-4000-8000-000000000010'),
  'running',
  'deny_more_time retoma o timer pausado'
);

select is(
  (select timer_limit_ms from public.occurrences where id = '7f100000-0000-4000-8000-000000000010'),
  60000,
  'deny_more_time nao muda o limite'
);

select is(
  (select count(*)::integer from public.occurrence_events
   where occurrence_id = '7f100000-0000-4000-8000-000000000010'
     and type = 'MoreTimeDenied'),
  1,
  'deny_more_time gera um unico evento'
);

-- ---------------------------------------------------------------------------
-- approve
-- ---------------------------------------------------------------------------

select test_resp_auth('73333333-3333-4333-8333-333333333333', 'child');
set local role authenticated;

select throws_ok(
  $$select public.approve('7f100000-0000-4000-8000-000000000011')$$,
  'P0001', 'ROLE_NOT_ALLOWED',
  'transicao/aprovar/papel-crianca-negado: crianca nao aprova ocorrencia'
);

reset role;

select test_resp_auth('71111111-1111-4111-8111-111111111111', 'parent');
set local role authenticated;

select is(
  public.approve('7f100000-0000-4000-8000-000000000011') ->> 'status',
  'aprovada',
  'transicao/aprovar/exigida: approve aprova a espera exigida'
);

select is(
  public.approve('7f100000-0000-4000-8000-000000000011') ->> 'pointsGranted',
  '40',
  'approve repete sem duplicar e devolve o estado'
);

set constraints all immediate;
set constraints all deferred;
reset role;

select is(
  (select points_granted from public.occurrences where id = '7f100000-0000-4000-8000-000000000011'),
  40,
  'approve grava points_granted igual ao base'
);

select is(
  (select finished_at is not null from public.occurrences where id = '7f100000-0000-4000-8000-000000000011'),
  true,
  'approve grava finished_at'
);

select is(
  (select amount from public.point_ledger
   where occurrence_id = '7f100000-0000-4000-8000-000000000011'
     and kind = 'child_base'),
  40,
  'approve credita o base da crianca'
);

select is(
  (select amount from public.point_ledger
   where occurrence_id = '7f100000-0000-4000-8000-000000000011'
     and kind = 'parent_approve'),
  20,
  'pontos/pai/aprovar: approve credita metade do base ao responsavel'
);

select is(
  (select count(*)::integer from public.point_ledger
   where occurrence_id = '7f100000-0000-4000-8000-000000000011'),
  2,
  'approve gera dois lancamentos'
);

select is(
  (select count(*)::integer from public.occurrence_events
   where occurrence_id = '7f100000-0000-4000-8000-000000000011'
     and type = 'OccurrenceApproved'),
  1,
  'approve repetido nao duplica evento'
);

select is(
  public.approve('7f100000-0000-4000-8000-000000000012') ->> 'status',
  'aprovada',
  'approve de ocorrencia ja aprovada devolve o estado'
);

select is(
  (select count(*)::integer from public.point_ledger
   where occurrence_id = '7f100000-0000-4000-8000-000000000012'),
  0,
  'approve de ocorrencia ja aprovada nao credita de novo'
);

select is(
  (select count(*)::integer from public.occurrence_events
   where occurrence_id = '7f100000-0000-4000-8000-000000000012'
     and type = 'OccurrenceApproved'),
  0,
  'approve de ocorrencia ja aprovada nao gera evento'
);

select throws_ok(
  $$select public.approve('7f100000-0000-4000-8000-000000000013')$$,
  'P0001', 'INVALID_TRANSITION',
  'transicao/aprovar/resposta-incorreta-nunca: approve recusa resposta incorreta'
);

select throws_ok(
  $$select public.approve('7f100000-0000-4000-8000-000000000014')$$,
  'P0001', 'INVALID_TRANSITION',
  'approve recusa ocorrencia em andamento'
);

-- ---------------------------------------------------------------------------
-- cancel
-- ---------------------------------------------------------------------------

select is(
  public.cancel('7f100000-0000-4000-8000-000000000015') ->> 'status',
  'cancelada',
  'transicao/cancelar/pendente: cancel encerra ocorrencia pendente'
);

select is(
  public.cancel('7f100000-0000-4000-8000-000000000016') ->> 'status',
  'cancelada',
  'cancel repetido devolve o estado'
);

select throws_ok(
  $$select public.cancel('7f100000-0000-4000-8000-000000000017')$$,
  'P0001', 'INVALID_TRANSITION',
  'cancel recusa ocorrencia ja aprovada'
);

set constraints all immediate;
set constraints all deferred;
reset role;

select is(
  (select finished_at is not null from public.occurrences where id = '7f100000-0000-4000-8000-000000000015'),
  true,
  'cancel grava finished_at'
);

select is(
  (select points_granted from public.occurrences where id = '7f100000-0000-4000-8000-000000000015'),
  0,
  'cancel nao concede pontos'
);

select is(
  (select count(*)::integer from public.occurrence_events
   where occurrence_id = '7f100000-0000-4000-8000-000000000015'
     and type = 'OccurrenceCancelled'),
  1,
  'cancel gera um unico evento'
);

select is(
  (select count(*)::integer from public.point_ledger
   where occurrence_id = '7f100000-0000-4000-8000-000000000015'),
  0,
  'cancel nao escreve no livro-razao'
);

select is(
  (select count(*)::integer from public.occurrence_events
   where occurrence_id = '7f100000-0000-4000-8000-000000000016'
     and type = 'OccurrenceCancelled'),
  0,
  'cancel de ocorrencia ja cancelada nao gera evento'
);

-- ---------------------------------------------------------------------------
-- Atores: irmao, outra familia e authenticated direto
-- ---------------------------------------------------------------------------

select test_resp_auth('74444444-4444-4444-8444-444444444444', 'child');
set local role authenticated;

select throws_ok(
  $$select public.respond_to_help('7f100000-0000-4000-8000-000000000001')$$,
  'P0001', 'ROLE_NOT_ALLOWED',
  'transicao/ajuda/papel-crianca-negado: irmao nao responde ajuda da ocorrencia'
);

reset role;

select test_resp_auth('71111111-1111-4111-8111-111111111111', 'parent');
set local role authenticated;

select throws_ok(
  $$select public.grant_more_time('7f100000-0000-4000-8000-000000000018', 1000)$$,
  'P0001', 'OCCURRENCE_NOT_FOUND',
  'responsavel de outra familia nao concede tempo'
);

reset role;

select test_resp_auth('75555555-5555-4555-8555-555555555555', 'parent');
set local role authenticated;

select is(
  public.grant_more_time('7f100000-0000-4000-8000-000000000018', 1000)
    -> 'timer' ->> 'limitMs',
  '61000',
  'responsavel da familia concede tempo na propria ocorrencia'
);

reset role;

select test_resp_auth('73333333-3333-4333-8333-333333333333', 'child');
set local role authenticated;

select set_config(
  'app.relaunching_occurrence',
  '7f100000-0000-4000-8000-000000000005',
  true
);

select throws_ok(
  $$update public.occurrence_steps
    set completed = false
    where occurrence_id = '7f100000-0000-4000-8000-000000000005'
      and step_id = '7d300000-0000-4000-8000-000000000022'$$,
  '42501', null,
  'authenticated nao volta etapa concluida por UPDATE direto, nem com a variavel ligada'
);

reset role;
select set_config('app.relaunching_occurrence', '', true);

select is(
  (select completed from public.occurrence_steps
   where occurrence_id = '7f100000-0000-4000-8000-000000000005'
     and step_id = '7d300000-0000-4000-8000-000000000022'),
  true,
  'tentativa direta nao altera a etapa'
);

set local role anon;

select throws_ok(
  $$select public.approve('7f100000-0000-4000-8000-000000000011')$$,
  '42501', null,
  'anon nao executa approve'
);

reset role;

select * from finish();
rollback;
