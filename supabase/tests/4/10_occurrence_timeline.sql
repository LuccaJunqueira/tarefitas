-- Etapa 6 Decisao B: public.get_occurrence_timeline (0023).
-- Fixtures como postgres; cada chamada roda como `authenticated` e a transacao termina em rollback.

begin;
select plan(26);

create or replace function test_tl_as(p_user uuid, p_role text)
returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim', '', true);
  perform set_config(
    'request.jwt.claims',
    jsonb_build_object(
      'sub', p_user,
      'role', case when p_role = 'anon' then 'anon' else 'authenticated' end,
      'app_metadata', jsonb_build_object('role', p_role)
    )::text,
    true
  );
  set local role anon;
  if p_role <> 'anon' then
    set local role authenticated;
  end if;
end;
$$;

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, created_at, updated_at)
values
  ('a1000000-0000-4000-8000-000000000001','00000000-0000-0000-0000-000000000000','authenticated','authenticated','tl-parent-a@example.test','',now(),now()),
  ('a1000000-0000-4000-8000-000000000002','00000000-0000-0000-0000-000000000000','authenticated','authenticated','tl-parent-b@example.test','',now(),now()),
  ('a1000000-0000-4000-8000-000000000099','00000000-0000-0000-0000-000000000000','authenticated','authenticated','tl-child-a@example.test','',now(),now());

insert into public.families (id, name, time_zone)
values
  ('af100000-0000-4000-8000-000000000001','Fam Timeline A','America/Sao_Paulo'),
  ('af100000-0000-4000-8000-000000000002','Fam Timeline B','UTC');

insert into public.children (id, family_id, display_name, is_demo)
values
  ('ac100000-0000-4000-8000-000000000001','af100000-0000-4000-8000-000000000001','Filha Real',false),
  ('ac100000-0000-4000-8000-000000000002','af100000-0000-4000-8000-000000000001','Filha Arquivada',false),
  ('ac100000-0000-4000-8000-000000000003','af100000-0000-4000-8000-000000000001','Filha Exemplo',true),
  ('ac100000-0000-4000-8000-000000000004','af100000-0000-4000-8000-000000000002','Filha B',false);

update public.children
   set archived_at = now()
 where id = 'ac100000-0000-4000-8000-000000000002';

insert into public.profiles (id, user_id, family_id, role, display_name, child_id)
values
  ('ab100000-0000-4000-8000-000000000001','a1000000-0000-4000-8000-000000000001','af100000-0000-4000-8000-000000000001','parent','Mae Timeline A',null),
  ('ab100000-0000-4000-8000-000000000002','a1000000-0000-4000-8000-000000000002','af100000-0000-4000-8000-000000000002','parent','Mae Timeline B',null),
  ('ab100000-0000-4000-8000-000000000099','a1000000-0000-4000-8000-000000000099','af100000-0000-4000-8000-000000000001','child','Filha Real','ac100000-0000-4000-8000-000000000001');

insert into public.task_templates (id, family_id, child_id, responsible_id)
values
  ('ad100000-0000-4000-8000-000000000001','af100000-0000-4000-8000-000000000001','ac100000-0000-4000-8000-000000000001','ab100000-0000-4000-8000-000000000001'),
  ('ad100000-0000-4000-8000-000000000002','af100000-0000-4000-8000-000000000001','ac100000-0000-4000-8000-000000000002','ab100000-0000-4000-8000-000000000001'),
  ('ad100000-0000-4000-8000-000000000003','af100000-0000-4000-8000-000000000001','ac100000-0000-4000-8000-000000000003','ab100000-0000-4000-8000-000000000001'),
  ('ad100000-0000-4000-8000-000000000004','af100000-0000-4000-8000-000000000002','ac100000-0000-4000-8000-000000000004','ab100000-0000-4000-8000-000000000002');

insert into public.task_versions (
  id, family_id, template_id, child_id, version_number, title, icon, category,
  step_order_mode, recurrence_kind, recurrence_due_date, starts_on,
  scheduled_time, requires_confirmation, points_base, timer_limit_ms, modified_by
)
values
  ('ad200000-0000-4000-8000-000000000001','af100000-0000-4000-8000-000000000001','ad100000-0000-4000-8000-000000000001','ac100000-0000-4000-8000-000000000001',1,'Quiz com ajuste','star','estudo','fixed','single',current_date,current_date,null,true,24,null,'ab100000-0000-4000-8000-000000000001'),
  ('ad200000-0000-4000-8000-000000000002','af100000-0000-4000-8000-000000000001','ad100000-0000-4000-8000-000000000002','ac100000-0000-4000-8000-000000000002',1,'Arquivada','star','estudo','fixed','single',current_date,current_date,null,true,10,null,'ab100000-0000-4000-8000-000000000001'),
  ('ad200000-0000-4000-8000-000000000003','af100000-0000-4000-8000-000000000001','ad100000-0000-4000-8000-000000000003','ac100000-0000-4000-8000-000000000003',1,'Exemplo','star','estudo','fixed','single',current_date,current_date,null,true,10,null,'ab100000-0000-4000-8000-000000000001'),
  ('ad200000-0000-4000-8000-000000000004','af100000-0000-4000-8000-000000000002','ad100000-0000-4000-8000-000000000004','ac100000-0000-4000-8000-000000000004',1,'Familia B','star','estudo','fixed','single',current_date,current_date,null,true,10,null,'ab100000-0000-4000-8000-000000000002');

insert into public.task_steps (
  id, family_id, child_id, version_id, position, kind, title, question, prompt, checklist_items
)
values
  ('ad300000-0000-4000-8000-000000000001','af100000-0000-4000-8000-000000000001','ac100000-0000-4000-8000-000000000001','ad200000-0000-4000-8000-000000000001',1,'quiz',null,'Quanto e 2+2?',null,null),
  ('ad300000-0000-4000-8000-000000000002','af100000-0000-4000-8000-000000000001','ac100000-0000-4000-8000-000000000002','ad200000-0000-4000-8000-000000000002',1,'checklist','Feito',null,null,'[{"id":"i1","label":"Concluir"}]'::jsonb),
  ('ad300000-0000-4000-8000-000000000003','af100000-0000-4000-8000-000000000001','ac100000-0000-4000-8000-000000000003','ad200000-0000-4000-8000-000000000003',1,'checklist','Feito',null,null,'[{"id":"i1","label":"Concluir"}]'::jsonb),
  ('ad300000-0000-4000-8000-000000000004','af100000-0000-4000-8000-000000000002','ac100000-0000-4000-8000-000000000004','ad200000-0000-4000-8000-000000000004',1,'checklist','Feito',null,null,'[{"id":"i1","label":"Concluir"}]'::jsonb);

-- Gabarito so em private; nunca pode aparecer no retorno da RPC.
insert into private.step_answer_keys (step_id, correct_answer)
values ('ad300000-0000-4000-8000-000000000001','4');

insert into public.occurrences (
  id, family_id, child_id, source_type, template_id, version_id, local_date,
  title, points_base, points_granted, status, wait_reason, step_order_mode,
  requires_confirmation, submitted_at, finished_at
)
values
  ('ae100000-0000-4000-8000-000000000001','af100000-0000-4000-8000-000000000001','ac100000-0000-4000-8000-000000000001','template','ad100000-0000-4000-8000-000000000001','ad200000-0000-4000-8000-000000000001',current_date,'Quiz com ajuste',24,12,'aprovada',null,'fixed',true,now(),now()),
  ('ae100000-0000-4000-8000-000000000002','af100000-0000-4000-8000-000000000001','ac100000-0000-4000-8000-000000000002','template','ad100000-0000-4000-8000-000000000002','ad200000-0000-4000-8000-000000000002',current_date,'Arquivada',10,10,'aprovada',null,'fixed',true,now(),now()),
  ('ae100000-0000-4000-8000-000000000003','af100000-0000-4000-8000-000000000001','ac100000-0000-4000-8000-000000000003','template','ad100000-0000-4000-8000-000000000003','ad200000-0000-4000-8000-000000000003',current_date,'Exemplo',10,10,'aprovada',null,'fixed',true,now(),now()),
  ('ae100000-0000-4000-8000-000000000004','af100000-0000-4000-8000-000000000002','ac100000-0000-4000-8000-000000000004','template','ad100000-0000-4000-8000-000000000004','ad200000-0000-4000-8000-000000000004',current_date,'Familia B',10,10,'aprovada',null,'fixed',true,now(),now());

insert into public.occurrence_steps (
  family_id, child_id, occurrence_id, step_id, version_id,
  position, original_position, kind, auto_corrected, attempts, shield_uses_remaining,
  completed, last_answer, last_result
)
values
  ('af100000-0000-4000-8000-000000000001','ac100000-0000-4000-8000-000000000001',
   'ae100000-0000-4000-8000-000000000001','ad300000-0000-4000-8000-000000000001',
   'ad200000-0000-4000-8000-000000000001',1,1,'quiz',true,1,0,false,'5','wrong');

insert into public.occurrence_events (
  family_id, child_id, occurrence_id, type, actor_id, step_id, feedback, detail, created_at
)
values
  ('af100000-0000-4000-8000-000000000001','ac100000-0000-4000-8000-000000000001',
   'ae100000-0000-4000-8000-000000000001','StepAnswered','ab100000-0000-4000-8000-000000000099',
   'ad300000-0000-4000-8000-000000000001',null,'wrong', now() - interval '3 minutes'),
  ('af100000-0000-4000-8000-000000000001','ac100000-0000-4000-8000-000000000001',
   'ae100000-0000-4000-8000-000000000001','OccurrenceSubmitted','ab100000-0000-4000-8000-000000000099',
   null,null,null, now() - interval '2 minutes'),
  ('af100000-0000-4000-8000-000000000001','ac100000-0000-4000-8000-000000000001',
   'ae100000-0000-4000-8000-000000000001','OccurrenceApproved','ab100000-0000-4000-8000-000000000001',
   null,null,null, now() - interval '1 minute');

insert into private.approval_audits (occurrence_id, actor_id, points_base, points_granted, created_at)
values ('ae100000-0000-4000-8000-000000000001','ab100000-0000-4000-8000-000000000001',24,12, now() - interval '1 minute');

-- ---------------------------------------------------------------------------
-- Catalogo / grants / seguranca do private
-- ---------------------------------------------------------------------------
select ok(to_regprocedure('public.get_occurrence_timeline(uuid)') is not null, 'get_occurrence_timeline existe');
select ok((select prosecdef from pg_proc where oid = to_regprocedure('public.get_occurrence_timeline(uuid)')), 'e SECURITY DEFINER');
select ok((select coalesce(proconfig,'{}') @> array['search_path=""']::text[] from pg_proc where oid = to_regprocedure('public.get_occurrence_timeline(uuid)')), 'search_path vazio');
select ok(has_function_privilege('authenticated', 'public.get_occurrence_timeline(uuid)', 'EXECUTE'), 'authenticated executa');
select ok(not has_function_privilege('anon', 'public.get_occurrence_timeline(uuid)', 'EXECUTE')
      and not has_function_privilege('service_role', 'public.get_occurrence_timeline(uuid)', 'EXECUTE'), 'anon e service_role nao executam');
select is(
  (select count(*)::integer from information_schema.role_table_grants
    where table_schema='private' and table_name='approval_audits'
      and grantee in ('anon','authenticated','service_role')),
  0, 'private.approval_audits continua sem grants'
);

-- ---------------------------------------------------------------------------
-- Autorizacao: mesma resposta generica para qualquer chamador/funcao invalida
-- ---------------------------------------------------------------------------
select throws_ok($$select test_tl_as(null, 'anon'); select public.get_occurrence_timeline('ae100000-0000-4000-8000-000000000001'::uuid)$$, null, null, 'anon nao le timeline');
reset role;
select throws_ok($$select test_tl_as('a1000000-0000-4000-8000-000000000099', 'child'); select public.get_occurrence_timeline('ae100000-0000-4000-8000-000000000001'::uuid)$$, null, null, 'crianca nao le timeline');
reset role;
select throws_ok($$select test_tl_as('a1000000-0000-4000-8000-000000000002', 'parent'); select public.get_occurrence_timeline('ae100000-0000-4000-8000-000000000001'::uuid)$$, 'P0001', 'NOT_ALLOWED', 'responsavel de outra familia e recusado');
reset role;
select throws_ok($$select test_tl_as('a1000000-0000-4000-8000-000000000001', 'parent'); select public.get_occurrence_timeline('ae100000-0000-4000-8000-000000000004'::uuid)$$, 'P0001', 'NOT_ALLOWED', 'ocorrencia de outra familia e recusada');
reset role;
select throws_ok($$select test_tl_as('a1000000-0000-4000-8000-000000000001', 'parent'); select public.get_occurrence_timeline(null)$$, 'P0001', 'NOT_ALLOWED', 'id nulo e recusado');
reset role;
select throws_ok($$select test_tl_as('a1000000-0000-4000-8000-000000000001', 'parent'); select public.get_occurrence_timeline('ffffffff-ffff-4fff-8fff-ffffffffffff'::uuid)$$, 'P0001', 'NOT_ALLOWED', 'ocorrencia inexistente tem a mesma mensagem');
reset role;
select throws_ok($$select test_tl_as('a1000000-0000-4000-8000-000000000001', 'parent'); select public.get_occurrence_timeline('ae100000-0000-4000-8000-000000000002'::uuid)$$, 'P0001', 'NOT_ALLOWED', 'crianca arquivada e recusada');
reset role;
select throws_ok($$select test_tl_as('a1000000-0000-4000-8000-000000000001', 'parent'); select public.get_occurrence_timeline('ae100000-0000-4000-8000-000000000003'::uuid)$$, 'P0001', 'NOT_ALLOWED', 'crianca de exemplo e recusada');
reset role;

-- ---------------------------------------------------------------------------
-- Conteudo: eventos + ajuste (original/concedido/quem/quando), sem resposta/gabarito
-- ---------------------------------------------------------------------------
select test_tl_as('a1000000-0000-4000-8000-000000000001', 'parent');

select is(
  (select v->>'occurrenceId' from (select public.get_occurrence_timeline('ae100000-0000-4000-8000-000000000001'::uuid) as v) t),
  'ae100000-0000-4000-8000-000000000001', 'devolve occurrenceId da propria familia'
);
select is(
  (select jsonb_array_length(v->'events') from (select public.get_occurrence_timeline('ae100000-0000-4000-8000-000000000001'::uuid) as v) t),
  3, 'devolve os 3 eventos da ocorrencia'
);
select is(
  (select v->'events'->2->>'type' from (select public.get_occurrence_timeline('ae100000-0000-4000-8000-000000000001'::uuid) as v) t),
  'OccurrenceApproved', 'evento de aprovacao na linha do tempo'
);
select is(
  (select v->'events'->2->>'actorName' from (select public.get_occurrence_timeline('ae100000-0000-4000-8000-000000000001'::uuid) as v) t),
  'Mae Timeline A', 'evento identifica qual responsavel agiu'
);
select is(
  (select v->'events'->1->>'actorName' from (select public.get_occurrence_timeline('ae100000-0000-4000-8000-000000000001'::uuid) as v) t),
  'Filha Real', 'evento identifica a crianca pelo nome'
);
select is(
  (select jsonb_array_length(v->'adjustments') from (select public.get_occurrence_timeline('ae100000-0000-4000-8000-000000000001'::uuid) as v) t),
  1, 'devolve o ajuste de pontos auditado'
);
select is(
  (select v->'adjustments'->0->>'pointsBase' from (select public.get_occurrence_timeline('ae100000-0000-4000-8000-000000000001'::uuid) as v) t),
  '24', 'ajuste traz pontos originais'
);
select is(
  (select v->'adjustments'->0->>'pointsGranted' from (select public.get_occurrence_timeline('ae100000-0000-4000-8000-000000000001'::uuid) as v) t),
  '12', 'ajuste traz pontos concedidos'
);
select is(
  (select v->'adjustments'->0->>'actorName' from (select public.get_occurrence_timeline('ae100000-0000-4000-8000-000000000001'::uuid) as v) t),
  'Mae Timeline A', 'ajuste identifica quem aprovou'
);
select ok(
  (select v->'adjustments'->0->>'at' is not null from (select public.get_occurrence_timeline('ae100000-0000-4000-8000-000000000001'::uuid) as v) t),
  'ajuste traz quando ocorreu'
);
select ok(
  (select v::text not like '%lastAnswer%' and v::text not like '%correctAnswer%' and v::text not like '%"answer"%'
     from (select public.get_occurrence_timeline('ae100000-0000-4000-8000-000000000001'::uuid) as v) t),
  'nunca devolve campos de resposta ou gabarito'
);
select ok(
  (select v::text not like '%"4"%' from (select public.get_occurrence_timeline('ae100000-0000-4000-8000-000000000001'::uuid) as v) t),
  'nunca devolve o valor do gabarito'
);

reset role;
