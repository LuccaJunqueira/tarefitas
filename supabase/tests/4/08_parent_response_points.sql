-- Etapa 6 (item 4): aprovacao com pontos concedidos ajustados.
-- Fixtures como postgres; cada RPC roda como `authenticated` e a transacao
-- termina em rollback.

begin;
select plan(31);

create or replace function test_points_user(p_user uuid, p_role text)
returns void language plpgsql as $$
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
  set local role authenticated;
end;
$$;

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, created_at, updated_at)
values
  ('81111111-1111-4111-8111-111111111111', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'parent-points-a@example.test', '', now(), now()),
  ('85555555-5555-4555-8555-555555555555', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'parent-points-b@example.test', '', now(), now()),
  ('83333333-3333-4333-8333-333333333333', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'child-points-a@example.test', '', now(), now());

insert into public.families (id, name, time_zone)
values
  ('8a000000-0000-4000-8000-000000000001', 'Familia pontos A', 'America/Sao_Paulo'),
  ('8b000000-0000-4000-8000-000000000001', 'Familia pontos B', 'UTC');

insert into public.children (id, family_id, display_name)
values
  ('8c111111-1111-4111-8111-111111111111', '8a000000-0000-4000-8000-000000000001', 'Filha A'),
  ('8cb00000-0000-4000-8000-000000000001', '8b000000-0000-4000-8000-000000000001', 'Filha B');

insert into public.profiles (id, user_id, family_id, role, display_name, child_id)
values
  ('81111111-1111-4111-8111-111111111111', '81111111-1111-4111-8111-111111111111',
   '8a000000-0000-4000-8000-000000000001', 'parent', 'Mae A', null),
  ('85555555-5555-4555-8555-555555555555', '85555555-5555-4555-8555-555555555555',
   '8b000000-0000-4000-8000-000000000001', 'parent', 'Mae B', null),
  ('83333333-3333-4333-8333-333333333333', '83333333-3333-4333-8333-333333333333',
   '8a000000-0000-4000-8000-000000000001', 'child', 'Filha A', '8c111111-1111-4111-8111-111111111111');

insert into public.task_templates (id, family_id, child_id, responsible_id)
values
  ('8d100000-0000-4000-8000-000000000001', '8a000000-0000-4000-8000-000000000001',
   '8c111111-1111-4111-8111-111111111111', '81111111-1111-4111-8111-111111111111'),
  ('8d100000-0000-4000-8000-000000000002', '8a000000-0000-4000-8000-000000000001',
   '8c111111-1111-4111-8111-111111111111', '81111111-1111-4111-8111-111111111111'),
  ('8d100000-0000-4000-8000-000000000003', '8a000000-0000-4000-8000-000000000001',
   '8c111111-1111-4111-8111-111111111111', '81111111-1111-4111-8111-111111111111'),
  ('8d100000-0000-4000-8000-000000000004', '8b000000-0000-4000-8000-000000000001',
   '8cb00000-0000-4000-8000-000000000001', '85555555-5555-4555-8555-555555555555'),
  ('8d100000-0000-4000-8000-000000000005', '8a000000-0000-4000-8000-000000000001',
   '8c111111-1111-4111-8111-111111111111', '81111111-1111-4111-8111-111111111111');

insert into public.task_versions (
  id, family_id, template_id, child_id, version_number, title, icon, category,
  step_order_mode, recurrence_kind, recurrence_due_date, starts_on,
  scheduled_time, requires_confirmation, points_base, timer_limit_ms, modified_by
)
values
  ('8d200000-0000-4000-8000-000000000001', '8a000000-0000-4000-8000-000000000001',
   '8d100000-0000-4000-8000-000000000001', '8c111111-1111-4111-8111-111111111111',
   1, 'Aprovada com ajuste', 'star', 'rotina', 'fixed', 'single',
   current_date, current_date, null, true, 24, null, '81111111-1111-4111-8111-111111111111'),
  ('8d200000-0000-4000-8000-000000000002', '8a000000-0000-4000-8000-000000000001',
   '8d100000-0000-4000-8000-000000000002', '8c111111-1111-4111-8111-111111111111',
   1, 'Ajuste para zero', 'star', 'rotina', 'fixed', 'single',
   current_date, current_date, null, true, 10, null, '81111111-1111-4111-8111-111111111111'),
  ('8d200000-0000-4000-8000-000000000003', '8a000000-0000-4000-8000-000000000001',
   '8d100000-0000-4000-8000-000000000003', '8c111111-1111-4111-8111-111111111111',
   1, 'Resposta errada', 'star', 'estudo', 'fixed', 'single',
   current_date, current_date, null, true, 20, null, '81111111-1111-4111-8111-111111111111'),
  ('8d200000-0000-4000-8000-000000000004', '8b000000-0000-4000-8000-000000000001',
   '8d100000-0000-4000-8000-000000000004', '8cb00000-0000-4000-8000-000000000001',
   1, 'Tarefa B', 'star', 'rotina', 'fixed', 'single',
   current_date, current_date, null, true, 30, null, '85555555-5555-4555-8555-555555555555'),
  ('8d200000-0000-4000-8000-000000000005', '8a000000-0000-4000-8000-000000000001',
   '8d100000-0000-4000-8000-000000000005', '8c111111-1111-4111-8111-111111111111',
   1, 'Bonus acima do base', 'star', 'rotina', 'fixed', 'single',
   current_date, current_date, null, true, 10, null, '81111111-1111-4111-8111-111111111111');

insert into public.task_steps (
  id, family_id, child_id, version_id, position, kind, title, question, prompt, checklist_items
)
values
  ('8d300000-0000-4000-8000-000000000001', '8a000000-0000-4000-8000-000000000001',
   '8c111111-1111-4111-8111-111111111111', '8d200000-0000-4000-8000-000000000001',
   1, 'checklist', 'Feito', null, null, '[{"id":"i1","label":"Concluir"}]'::jsonb),
  ('8d300000-0000-4000-8000-000000000002', '8a000000-0000-4000-8000-000000000001',
   '8c111111-1111-4111-8111-111111111111', '8d200000-0000-4000-8000-000000000002',
   1, 'checklist', 'Feito', null, null, '[{"id":"i1","label":"Concluir"}]'::jsonb),
  ('8d300000-0000-4000-8000-000000000003', '8a000000-0000-4000-8000-000000000001',
   '8c111111-1111-4111-8111-111111111111', '8d200000-0000-4000-8000-000000000003',
   1, 'quiz', null, 'Quanto e 2+2?', null, null),
  ('8d300000-0000-4000-8000-000000000004', '8b000000-0000-4000-8000-000000000001',
   '8cb00000-0000-4000-8000-000000000001', '8d200000-0000-4000-8000-000000000004',
   1, 'checklist', 'Feito', null, null, '[{"id":"i1","label":"Concluir"}]'::jsonb),
  ('8d300000-0000-4000-8000-000000000005', '8a000000-0000-4000-8000-000000000001',
   '8c111111-1111-4111-8111-111111111111', '8d200000-0000-4000-8000-000000000005',
   1, 'checklist', 'Feito', null, null, '[{"id":"i1","label":"Concluir"}]'::jsonb);

insert into private.step_answer_keys (step_id, correct_answer)
values ('8d300000-0000-4000-8000-000000000003', '4');

insert into public.occurrences (
  id, family_id, child_id, source_type, template_id, version_id, local_date,
  title, points_base, status, wait_reason, step_order_mode,
  requires_confirmation, submitted_at
)
values
  ('8f100000-0000-4000-8000-000000000001', '8a000000-0000-4000-8000-000000000001',
   '8c111111-1111-4111-8111-111111111111', 'template', '8d100000-0000-4000-8000-000000000001',
   '8d200000-0000-4000-8000-000000000001', current_date, 'Aprovada com ajuste',
   24, 'aguardandoResponsavel', 'exigida', 'fixed', true, now()),
  ('8f100000-0000-4000-8000-000000000002', '8a000000-0000-4000-8000-000000000001',
   '8c111111-1111-4111-8111-111111111111', 'template', '8d100000-0000-4000-8000-000000000002',
   '8d200000-0000-4000-8000-000000000002', current_date, 'Ajuste para zero',
   10, 'aguardandoResponsavel', 'exigida', 'fixed', true, now()),
  ('8f100000-0000-4000-8000-000000000003', '8a000000-0000-4000-8000-000000000001',
   '8c111111-1111-4111-8111-111111111111', 'template', '8d100000-0000-4000-8000-000000000003',
   '8d200000-0000-4000-8000-000000000003', current_date, 'Resposta errada',
   20, 'aguardandoResponsavel', 'respostaIncorreta', 'fixed', true, now()),
  ('8f100000-0000-4000-8000-000000000004', '8b000000-0000-4000-8000-000000000001',
   '8cb00000-0000-4000-8000-000000000001', 'template', '8d100000-0000-4000-8000-000000000004',
   '8d200000-0000-4000-8000-000000000004', current_date, 'Tarefa B',
   30, 'aguardandoResponsavel', 'exigida', 'fixed', true, now()),
  ('8f100000-0000-4000-8000-000000000005', '8a000000-0000-4000-8000-000000000001',
   '8c111111-1111-4111-8111-111111111111', 'template', '8d100000-0000-4000-8000-000000000005',
   '8d200000-0000-4000-8000-000000000005', current_date, 'Bonus acima do base',
   10, 'aguardandoResponsavel', 'exigida', 'fixed', true, now());

insert into public.occurrence_steps (
  family_id, child_id, occurrence_id, step_id, version_id,
  position, original_position, kind, auto_corrected, attempts, shield_uses_remaining,
  completed, last_answer, last_result
)
values
  ('8a000000-0000-4000-8000-000000000001', '8c111111-1111-4111-8111-111111111111',
   '8f100000-0000-4000-8000-000000000001', '8d300000-0000-4000-8000-000000000001',
   '8d200000-0000-4000-8000-000000000001', 1, 1, 'checklist', false, 0, 0, true, null, null),
  ('8a000000-0000-4000-8000-000000000001', '8c111111-1111-4111-8111-111111111111',
   '8f100000-0000-4000-8000-000000000002', '8d300000-0000-4000-8000-000000000002',
   '8d200000-0000-4000-8000-000000000002', 1, 1, 'checklist', false, 0, 0, true, null, null),
  ('8a000000-0000-4000-8000-000000000001', '8c111111-1111-4111-8111-111111111111',
   '8f100000-0000-4000-8000-000000000003', '8d300000-0000-4000-8000-000000000003',
   '8d200000-0000-4000-8000-000000000003', 1, 1, 'quiz', true, 1, 0, false, '5', 'wrong'),
  ('8b000000-0000-4000-8000-000000000001', '8cb00000-0000-4000-8000-000000000001',
   '8f100000-0000-4000-8000-000000000004', '8d300000-0000-4000-8000-000000000004',
   '8d200000-0000-4000-8000-000000000004', 1, 1, 'checklist', false, 0, 0, true, null, null),
  ('8a000000-0000-4000-8000-000000000001', '8c111111-1111-4111-8111-111111111111',
   '8f100000-0000-4000-8000-000000000005', '8d300000-0000-4000-8000-000000000005',
   '8d200000-0000-4000-8000-000000000005', 1, 1, 'checklist', false, 0, 0, true, null, null);

set constraints all immediate;

select test_points_user('81111111-1111-4111-8111-111111111111', 'parent');

select lives_ok(
  $$select public.approve('8f100000-0000-4000-8000-000000000001', 12)$$,
  'responsavel aprova com 12 pontos concedidos'
);
select is(
  (select points_granted from public.occurrences where id = '8f100000-0000-4000-8000-000000000001'),
  12, 'points_granted recebe o ajuste'
);
select is(
  (select points_base from public.occurrences where id = '8f100000-0000-4000-8000-000000000001'),
  24, 'points_base permanece imutavel'
);
select is(
  (select amount from public.point_ledger where entry_key = 'child_base:8f100000-0000-4000-8000-000000000001'),
  24, 'ledger guarda o base da crianca'
);
select is(
  (select amount from public.point_ledger where entry_key = 'child_adjustment:8f100000-0000-4000-8000-000000000001'),
  -12, 'ledger guarda o ajuste negativo'
);
select is(
  (select balance::integer from public.child_balances where child_id = '8c111111-1111-4111-8111-111111111111'),
  12, 'saldo igual ao concedido (pontos/ajuste/saldo-concedido-ranking-base)'
);
select is(
  (select amount from public.point_ledger where entry_key = 'parent_approve:8f100000-0000-4000-8000-000000000001'),
  12, 'responsavel recebe 50% do base (inalterado)'
);
select is(
  (select feedback from public.occurrences where id = '8f100000-0000-4000-8000-000000000001'),
  null::text, 'ocorrencia nao grava valor original no feedback legivel'
);
select is(
  (select count(*)::integer from public.occurrence_events
    where occurrence_id = '8f100000-0000-4000-8000-000000000001'
      and type = 'OccurrenceApproved'
      and feedback is null),
  1, 'evento de aprovacao nao grava valor original no feedback'
);

reset role;
select is(
  (select count(*)::integer from private.approval_audits
    where occurrence_id = '8f100000-0000-4000-8000-000000000001'
      and actor_id = '81111111-1111-4111-8111-111111111111'
      and points_base = 24 and points_granted = 12),
  1, 'auditoria do ajuste fica em private.approval_audits (original/novo/quem)'
);
select ok(
  (select c.relrowsecurity and c.relforcerowsecurity
    from pg_class c where c.oid = 'private.approval_audits'::regclass),
  'private.approval_audits tem RLS e FORCE RLS'
);
select is(
  (select count(*)::integer from pg_policies
    where schemaname = 'private' and tablename = 'approval_audits'),
  0, 'private.approval_audits nao tem policy (nega tudo)'
);
select is_empty(
  $$
    select 1
    from unnest(array['anon', 'authenticated', 'service_role']) as r
    where has_table_privilege(r, 'private.approval_audits', 'SELECT')
       or has_table_privilege(r, 'private.approval_audits', 'INSERT')
       or has_table_privilege(r, 'private.approval_audits', 'UPDATE')
       or has_table_privilege(r, 'private.approval_audits', 'DELETE')
  $$
  ,
  'private sem grants: approval_audits inalcancavel para anon/authenticated/service_role'
);
select throws_ok(
  $$update private.approval_audits set points_granted = 99$$,
  'P0001', 'AUDIT_IMMUTABLE', 'auditoria do ajuste nao aceita UPDATE'
);
select throws_ok(
  $$delete from private.approval_audits$$,
  'P0001', 'AUDIT_IMMUTABLE', 'auditoria do ajuste nao aceita DELETE'
);
select test_points_user('81111111-1111-4111-8111-111111111111', 'parent');

select lives_ok(
  $$select public.approve('8f100000-0000-4000-8000-000000000001', 12)$$,
  'segundo clique e no-op'
);

select throws_ok(
  $$select public.approve('8f100000-0000-4000-8000-000000000005', 10001)$$,
  'P0001', 'INVALID_POINTS', 'ajuste acima do teto 10000 invalido'
);
select throws_ok(
  $$select public.approve('8f100000-0000-4000-8000-000000000005', -1)$$,
  'P0001', 'INVALID_POINTS', 'ajuste negativo invalido'
);

select lives_ok(
  $$select public.approve('8f100000-0000-4000-8000-000000000005', 15)$$,
  'ajuste acima do base e aceito (bonus XP)'
);
select is(
  (select points_granted from public.occurrences where id = '8f100000-0000-4000-8000-000000000005'),
  15, 'points_granted pode ficar acima do base'
);
select is(
  (select amount from public.point_ledger where entry_key = 'child_adjustment:8f100000-0000-4000-8000-000000000005'),
  5, 'child_adjustment aceita valor positivo'
);
select is(
  (select amount from public.point_ledger where entry_key = 'parent_approve:8f100000-0000-4000-8000-000000000005'),
  5, 'bonus acima do base nao muda pontos do responsavel (50% do base)'
);

select lives_ok(
  $$select public.approve('8f100000-0000-4000-8000-000000000002', 0)$$,
  'ajuste para 0'
);
select is(
  (select balance::integer from public.child_balances where child_id = '8c111111-1111-4111-8111-111111111111'),
  27, 'saldo soma tudo (concedido = 12+15+0)'
);
select is(
  (select coalesce(sum(amount),0)::integer from public.point_ledger
    where child_id = '8c111111-1111-4111-8111-111111111111' and kind = 'child_base'),
  44, 'ranking inalterado pelo ajuste: soma de child_base segue o valor base'
);

select throws_ok(
  $$select public.approve('8f100000-0000-4000-8000-000000000003', 5)$$,
  'P0001', 'INVALID_TRANSITION', 'respostaIncorreta nunca permite aprovar'
);
select throws_ok(
  $$select public.approve('8f100000-0000-4000-8000-000000000004', 5)$$,
  'P0001', 'OCCURRENCE_NOT_FOUND', 'outra familia recusada'
);

-- prova: crianca consulta a propria ocorrencia aprovada e nao recebe valor original
select test_points_user('83333333-3333-4333-8333-333333333333', 'child');
select is(
  (select feedback from public.occurrences where id = '8f100000-0000-4000-8000-000000000001'),
  null::text, 'resposta consultada pela crianca nao traz valor original do ajuste'
);
select is(
  (select count(*)::integer from public.occurrence_events
    where occurrence_id = '8f100000-0000-4000-8000-000000000001' and feedback is not null),
  0, 'crianca nao ve valor original em evento'
);
select throws_ok(
  $$select public.approve('8f100000-0000-4000-8000-000000000002', 1)$$,
  'P0001', 'ROLE_NOT_ALLOWED', 'crianca recusada'
);

reset role;
set local role anon;
select throws_ok(
  $$select public.approve('8f100000-0000-4000-8000-000000000002', 1)$$,
  '42501', null, 'anon nao executa a RPC'
);

rollback;
