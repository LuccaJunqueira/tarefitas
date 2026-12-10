-- B3 (0011): lacunas do contrato que nao tinham assercao SQL com a fixture
-- exata do JSON. Fixtures como postgres; comandos como authenticated; estado
-- conferido como postgres. Termina em rollback.

begin;
select plan(21);

create function test_gap_today() returns date
language sql stable as $$
  select (now() at time zone 'America/Sao_Paulo')::date
$$;

create function test_gap_day(p_offset integer) returns date
language sql stable as $$ select test_gap_today() + p_offset $$;

create function test_gap_auth(p_user uuid, p_role text) returns void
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
  ('6a000000-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'parent-gap@example.test', '', now(), now()),
  ('6b000000-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'child-gap@example.test', '', now(), now());

insert into public.families (id, name, time_zone)
values ('6c000000-0000-4000-8000-000000000001', 'Familia lacunas', 'America/Sao_Paulo');

insert into public.children (id, family_id, display_name)
values ('6d000000-0000-4000-8000-000000000001',
        '6c000000-0000-4000-8000-000000000001', 'Filha lacunas');

insert into public.profiles (id, user_id, family_id, role, display_name, child_id)
values
  ('6a000000-0000-4000-8000-000000000001', '6a000000-0000-4000-8000-000000000001',
   '6c000000-0000-4000-8000-000000000001', 'parent', 'Mae lacunas', null),
  ('6b000000-0000-4000-8000-000000000001', '6b000000-0000-4000-8000-000000000001',
   '6c000000-0000-4000-8000-000000000001', 'child', 'Filha lacunas',
   '6d000000-0000-4000-8000-000000000001');

insert into public.task_templates (id, family_id, child_id, responsible_id)
values
  ('6e100000-0000-4000-8000-000000000001', '6c000000-0000-4000-8000-000000000001',
   '6d000000-0000-4000-8000-000000000001', '6a000000-0000-4000-8000-000000000001'),
  ('6e100000-0000-4000-8000-000000000002', '6c000000-0000-4000-8000-000000000001',
   '6d000000-0000-4000-8000-000000000001', '6a000000-0000-4000-8000-000000000001'),
  ('6e100000-0000-4000-8000-000000000003', '6c000000-0000-4000-8000-000000000001',
   '6d000000-0000-4000-8000-000000000001', '6a000000-0000-4000-8000-000000000001');

insert into public.task_versions (
  id, family_id, template_id, child_id, version_number, title, icon, category,
  step_order_mode, recurrence_kind, recurrence_due_date, starts_on,
  scheduled_time, requires_confirmation, points_base, timer_limit_ms, modified_by
)
values
  ('6e200000-0000-4000-8000-000000000001', '6c000000-0000-4000-8000-000000000001',
   '6e100000-0000-4000-8000-000000000001', '6d000000-0000-4000-8000-000000000001',
   1, 'Quiz unico', 'star', 'estudo', 'fixed', 'single',
   test_gap_today(), test_gap_day(-10), null, true, 10, 60000,
   '6a000000-0000-4000-8000-000000000001'),
  ('6e200000-0000-4000-8000-000000000002', '6c000000-0000-4000-8000-000000000001',
   '6e100000-0000-4000-8000-000000000002', '6d000000-0000-4000-8000-000000000001',
   1, 'Tres etapas', 'star', 'estudo', 'child', 'single',
   test_gap_today(), test_gap_day(-10), null, true, 10, null,
   '6a000000-0000-4000-8000-000000000001'),
  ('6e200000-0000-4000-8000-000000000003', '6c000000-0000-4000-8000-000000000001',
   '6e100000-0000-4000-8000-000000000003', '6d000000-0000-4000-8000-000000000001',
   1, 'Dois quizzes', 'star', 'estudo', 'child', 'single',
   test_gap_today(), test_gap_day(-10), null, true, 10, null,
   '6a000000-0000-4000-8000-000000000001');

insert into public.task_steps (
  id, family_id, child_id, version_id, position, kind, title, question,
  prompt, checklist_items, shield_enabled
)
values
  ('6e300000-0000-4000-8000-000000000001', '6c000000-0000-4000-8000-000000000001',
   '6d000000-0000-4000-8000-000000000001', '6e200000-0000-4000-8000-000000000001',
   1, 'quiz', null, 'Qual a cor do ceu?', null, null, true),
  ('6e300000-0000-4000-8000-000000000002', '6c000000-0000-4000-8000-000000000001',
   '6d000000-0000-4000-8000-000000000001', '6e200000-0000-4000-8000-000000000002',
   1, 'quiz', null, 'Quanto e 2 + 2?', null, null, true),
  ('6e300000-0000-4000-8000-000000000003', '6c000000-0000-4000-8000-000000000001',
   '6d000000-0000-4000-8000-000000000001', '6e200000-0000-4000-8000-000000000002',
   2, 'quiz', null, 'Quanto e 3 + 3?', null, null, true),
  ('6e300000-0000-4000-8000-000000000004', '6c000000-0000-4000-8000-000000000001',
   '6d000000-0000-4000-8000-000000000001', '6e200000-0000-4000-8000-000000000002',
   3, 'essay', null, null, 'Escreva sobre o dia.', null, false),
  ('6e300000-0000-4000-8000-000000000005', '6c000000-0000-4000-8000-000000000001',
   '6d000000-0000-4000-8000-000000000001', '6e200000-0000-4000-8000-000000000003',
   1, 'quiz', null, 'Quanto e 4 + 4?', null, null, true),
  ('6e300000-0000-4000-8000-000000000006', '6c000000-0000-4000-8000-000000000001',
   '6d000000-0000-4000-8000-000000000001', '6e200000-0000-4000-8000-000000000003',
   2, 'quiz', null, 'Quanto e 5 + 5?', null, null, true);

insert into private.step_answer_keys (step_id, correct_answer)
values
  ('6e300000-0000-4000-8000-000000000001', 'azul'),
  ('6e300000-0000-4000-8000-000000000002', '4'),
  ('6e300000-0000-4000-8000-000000000003', '6'),
  ('6e300000-0000-4000-8000-000000000005', '8'),
  ('6e300000-0000-4000-8000-000000000006', '10');

insert into public.occurrences (
  id, family_id, child_id, source_type, template_id, choice_group_id,
  version_id, local_date, title, scheduled_time, points_base, points_granted,
  status, wait_reason, round, step_order_mode, requires_confirmation,
  timer_limit_ms, timer_state, timer_accumulated_ms, timer_started_at,
  started_at, submitted_at, finished_at, feedback
)
values
  ('6f100000-0000-4000-8000-000000000001', '6c000000-0000-4000-8000-000000000001',
   '6d000000-0000-4000-8000-000000000001', 'template', '6e100000-0000-4000-8000-000000000001',
   null, '6e200000-0000-4000-8000-000000000001', test_gap_day(-1), 'Quiz unico',
   null, 10, 0, 'aguardandoResponsavel', 'respostaIncorreta', 1, 'fixed', true,
   60000, 'paused', 0, null, now() - interval '10 minutes', now() - interval '5 minutes',
   null, null),
  ('6f100000-0000-4000-8000-000000000002', '6c000000-0000-4000-8000-000000000001',
   '6d000000-0000-4000-8000-000000000001', 'template', '6e100000-0000-4000-8000-000000000002',
   null, '6e200000-0000-4000-8000-000000000002', test_gap_day(-2), 'Tres etapas',
   null, 10, 0, 'aguardandoResponsavel', 'respostaIncorreta', 1, 'child', true,
   null, null, null, null, now() - interval '10 minutes', now() - interval '5 minutes',
   null, null),
  ('6f100000-0000-4000-8000-000000000003', '6c000000-0000-4000-8000-000000000001',
   '6d000000-0000-4000-8000-000000000001', 'template', '6e100000-0000-4000-8000-000000000001',
   null, '6e200000-0000-4000-8000-000000000001', test_gap_day(-3), 'Quiz unico',
   null, 10, 0, 'aguardandoResponsavel', 'exigida', 1, 'fixed', true,
   null, null, null, null, now() - interval '10 minutes', now() - interval '5 minutes',
   null, null),
  ('6f100000-0000-4000-8000-000000000004', '6c000000-0000-4000-8000-000000000001',
   '6d000000-0000-4000-8000-000000000001', 'template', '6e100000-0000-4000-8000-000000000003',
   null, '6e200000-0000-4000-8000-000000000003', test_gap_day(-4), 'Dois quizzes',
   null, 10, 0, 'aguardandoResponsavel', 'exigida', 1, 'child', true,
   null, null, null, null, now() - interval '10 minutes', now() - interval '5 minutes',
   null, null),
  ('6f100000-0000-4000-8000-000000000005', '6c000000-0000-4000-8000-000000000001',
   '6d000000-0000-4000-8000-000000000001', 'template', '6e100000-0000-4000-8000-000000000001',
   null, '6e200000-0000-4000-8000-000000000001', test_gap_day(-5), 'Quiz unico',
   null, 10, 0, 'aguardandoResponsavel', 'pedidoDeAjuda', 1, 'fixed', true,
   60000, 'paused', 0, null, now() - interval '10 minutes', now() - interval '5 minutes',
   null, null),
  ('6f100000-0000-4000-8000-000000000006', '6c000000-0000-4000-8000-000000000001',
   '6d000000-0000-4000-8000-000000000001', 'template', '6e100000-0000-4000-8000-000000000001',
   null, '6e200000-0000-4000-8000-000000000001', test_gap_day(-6), 'Quiz unico',
   null, 10, 0, 'aguardandoResponsavel', 'respostaIncorreta', 1, 'fixed', true,
   60000, 'paused', 0, null, now() - interval '10 minutes', now() - interval '5 minutes',
   null, null);

insert into public.occurrence_steps (
  family_id, child_id, occurrence_id, step_id, version_id, position,
  original_position, kind, auto_corrected, attempts, shield_uses_remaining,
  completed, last_answer, last_result
)
values
  ('6c000000-0000-4000-8000-000000000001', '6d000000-0000-4000-8000-000000000001',
   '6f100000-0000-4000-8000-000000000001', '6e300000-0000-4000-8000-000000000001',
   '6e200000-0000-4000-8000-000000000001', 1, 1, 'quiz', true, 1, 0, false, '5', 'wrong'),
  ('6c000000-0000-4000-8000-000000000001', '6d000000-0000-4000-8000-000000000001',
   '6f100000-0000-4000-8000-000000000002', '6e300000-0000-4000-8000-000000000002',
   '6e200000-0000-4000-8000-000000000002', 1, 1, 'quiz', true, 2, 0, false, '5', 'wrong'),
  ('6c000000-0000-4000-8000-000000000001', '6d000000-0000-4000-8000-000000000001',
   '6f100000-0000-4000-8000-000000000002', '6e300000-0000-4000-8000-000000000003',
   '6e200000-0000-4000-8000-000000000002', 2, 2, 'quiz', true, 1, 0, true, '6', 'correct'),
  ('6c000000-0000-4000-8000-000000000001', '6d000000-0000-4000-8000-000000000001',
   '6f100000-0000-4000-8000-000000000002', '6e300000-0000-4000-8000-000000000004',
   '6e200000-0000-4000-8000-000000000002', 3, 3, 'essay', false, 0, 0, false, null, null),
  ('6c000000-0000-4000-8000-000000000001', '6d000000-0000-4000-8000-000000000001',
   '6f100000-0000-4000-8000-000000000003', '6e300000-0000-4000-8000-000000000001',
   '6e200000-0000-4000-8000-000000000001', 1, 1, 'quiz', true, 1, 0, true, 'azul', 'correct'),
  ('6c000000-0000-4000-8000-000000000001', '6d000000-0000-4000-8000-000000000001',
   '6f100000-0000-4000-8000-000000000004', '6e300000-0000-4000-8000-000000000005',
   '6e200000-0000-4000-8000-000000000003', 1, 1, 'quiz', true, 1, 0, true, '8', 'correct'),
  ('6c000000-0000-4000-8000-000000000001', '6d000000-0000-4000-8000-000000000001',
   '6f100000-0000-4000-8000-000000000004', '6e300000-0000-4000-8000-000000000006',
   '6e200000-0000-4000-8000-000000000003', 2, 2, 'quiz', true, 1, 0, true, '10', 'correct'),
  ('6c000000-0000-4000-8000-000000000001', '6d000000-0000-4000-8000-000000000001',
   '6f100000-0000-4000-8000-000000000005', '6e300000-0000-4000-8000-000000000001',
   '6e200000-0000-4000-8000-000000000001', 1, 1, 'quiz', true, 1, 0, true, 'azul', 'correct'),
  ('6c000000-0000-4000-8000-000000000001', '6d000000-0000-4000-8000-000000000001',
   '6f100000-0000-4000-8000-000000000006', '6e300000-0000-4000-8000-000000000001',
   '6e200000-0000-4000-8000-000000000001', 1, 1, 'quiz', true, 1, 0, false, '5', 'wrong');

set constraints all immediate;
set constraints all deferred;

-- ---------------------------------------------------------------------------
-- pontos/pai/criar e pontos/pai/minimo-1: create_task base 10 e base 3
-- ---------------------------------------------------------------------------

select test_gap_auth('6a000000-0000-4000-8000-000000000001', 'parent');
set local role authenticated;

select public.create_task(
  '6e400000-0000-4000-8000-000000000001',
  '6e500000-0000-4000-8000-000000000001',
  '6d000000-0000-4000-8000-000000000001',
  'Tarefa base dez', 'star', 'rotina', 'fixed',
  'single', test_gap_today(), null, null, test_gap_today(), null, false, 10, null,
  '[{"kind":"checklist","title":"Item","items":[{"id":"i1","label":"Fazer"}]}]'::jsonb
);

select public.create_task(
  '6e400000-0000-4000-8000-000000000002',
  '6e500000-0000-4000-8000-000000000002',
  '6d000000-0000-4000-8000-000000000001',
  'Tarefa base tres', 'star', 'rotina', 'fixed',
  'single', test_gap_today(), null, null, test_gap_today(), null, false, 3, null,
  '[{"kind":"checklist","title":"Item","items":[{"id":"i1","label":"Fazer"}]}]'::jsonb
);

reset role;

select is(
  (select amount from public.point_ledger
   where entry_key = 'parent_create:6e400000-0000-4000-8000-000000000001'),
  2,
  'pontos/pai/criar: base 10 credita 2 ao responsavel'
);

select is(
  (select amount from public.point_ledger
   where entry_key = 'parent_create:6e400000-0000-4000-8000-000000000002'),
  1,
  'pontos/pai/minimo-1: base 3 credita o minimo de 1'
);

-- ---------------------------------------------------------------------------
-- transicao/relancar/resposta-incorreta
-- ---------------------------------------------------------------------------

select test_gap_auth('6a000000-0000-4000-8000-000000000001', 'parent');
set local role authenticated;

select set_config(
  'test.gap_relaunch_001',
  public.relaunch(
    '6f100000-0000-4000-8000-000000000001', null, 'Tente de novo.'
  )::text,
  true
);

select is(
  current_setting('test.gap_relaunch_001')::jsonb ->> 'status',
  'emAndamento',
  'transicao/relancar/resposta-incorreta: volta para emAndamento'
);

select is(
  current_setting('test.gap_relaunch_001')::jsonb ->> 'round',
  '2',
  'transicao/relancar/resposta-incorreta: incrementa o round'
);

select is(
  (select completed from public.occurrence_steps
   where occurrence_id = '6f100000-0000-4000-8000-000000000001'),
  false,
  'transicao/relancar/resposta-incorreta: reabre a etapa errada'
);

select is(
  (select coalesce(last_result, 'nulo') from public.occurrence_steps
   where occurrence_id = '6f100000-0000-4000-8000-000000000001'),
  'nulo',
  'transicao/relancar/resposta-incorreta: limpa o resultado anterior'
);

select is(
  (select feedback from public.occurrences
   where id = '6f100000-0000-4000-8000-000000000001'),
  'Tente de novo.',
  'transicao/relancar/resposta-incorreta: grava o recado'
);

select is(
  (select timer_state from public.occurrences
   where id = '6f100000-0000-4000-8000-000000000001'),
  'running',
  'transicao/relancar/resposta-incorreta: retoma o timer pausado'
);

-- ---------------------------------------------------------------------------
-- transicao/relancar/incorreta-so-refaz-erradas
-- ---------------------------------------------------------------------------

select set_config(
  'test.gap_relaunch_002',
  public.relaunch('6f100000-0000-4000-8000-000000000002')::text,
  true
);

select is(
  current_setting('test.gap_relaunch_002')::jsonb ->> 'status',
  'emAndamento',
  'transicao/relancar/incorreta-so-refaz-erradas: volta para emAndamento'
);

select is(
  current_setting('test.gap_relaunch_002')::jsonb ->> 'round',
  '2',
  'transicao/relancar/incorreta-so-refaz-erradas: incrementa o round'
);

select is(
  (select array_agg(completed order by position)
   from public.occurrence_steps
   where occurrence_id = '6f100000-0000-4000-8000-000000000002'),
  array[false, true, false],
  'transicao/relancar/incorreta-so-refaz-erradas: so a etapa errada reabre'
);

select is(
  (select array_agg(last_result order by position)
   from public.occurrence_steps
   where occurrence_id = '6f100000-0000-4000-8000-000000000002'),
  array[null, 'correct', null]::text[],
  'transicao/relancar/incorreta-so-refaz-erradas: preserva o resultado correto'
);

-- ---------------------------------------------------------------------------
-- transicao/relancar/exigida-uma-etapa-implicita
-- ---------------------------------------------------------------------------

select is(
  public.relaunch('6f100000-0000-4000-8000-000000000003') ->> 'status',
  'emAndamento',
  'transicao/relancar/exigida-uma-etapa-implicita: volta para emAndamento'
);

select is(
  (select array_agg(completed order by position)
   from public.occurrence_steps
   where occurrence_id = '6f100000-0000-4000-8000-000000000003'),
  array[false],
  'transicao/relancar/exigida-uma-etapa-implicita: refaz a unica etapa'
);

-- ---------------------------------------------------------------------------
-- transicao/relancar/exigida-varias-com-selecao
-- ---------------------------------------------------------------------------

select is(
  public.relaunch(
    '6f100000-0000-4000-8000-000000000004',
    array['6e300000-0000-4000-8000-000000000005']::uuid[]
  ) ->> 'status',
  'emAndamento',
  'transicao/relancar/exigida-varias-com-selecao: volta para emAndamento'
);

select is(
  (select array_agg(completed order by position)
   from public.occurrence_steps
   where occurrence_id = '6f100000-0000-4000-8000-000000000004'),
  array[false, true],
  'transicao/relancar/exigida-varias-com-selecao: refaz so a etapa escolhida'
);

-- ---------------------------------------------------------------------------
-- transicao/relancar/ajuda-nao-relanca e transicao/ajuda/sem-pedido
-- ---------------------------------------------------------------------------

select throws_ok(
  $$select public.relaunch('6f100000-0000-4000-8000-000000000005')$$,
  'P0001', 'INVALID_TRANSITION',
  'transicao/relancar/ajuda-nao-relanca: pedido de ajuda nao relanca'
);

select throws_ok(
  $$select public.respond_to_help('6f100000-0000-4000-8000-000000000006')$$,
  'P0001', 'INVALID_TRANSITION',
  'transicao/ajuda/sem-pedido: responder sem pedido e recusado'
);

set constraints all immediate;
set constraints all deferred;
reset role;

-- ---------------------------------------------------------------------------
-- Regras puras do contrato
-- ---------------------------------------------------------------------------

select is(
  app.is_late('pendente', '2026-03-01', '2026-03-02'),
  true,
  'atrasada/dia-seguinte: pendente do dia anterior esta atrasada'
);

select is(
  app.is_late('aguardandoResponsavel', '2026-03-01', '2026-03-02'),
  false,
  'atrasada/espera-responsavel-nao-atrasa: espera do responsavel nunca atrasa'
);

select is(
  private.timer_remaining_ms(
    60000, 10000, 'running',
    '2026-03-02 12:00:50+00'::timestamptz,
    '2026-03-02 12:00:55+00'::timestamptz
  ),
  45000,
  'timer/fora-do-app-nao-cobra: 60/10/50/55 deixa 45 segundos'
);

select * from finish();
rollback;
