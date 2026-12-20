-- Etapa 6 (0019): painel semanal + arquivar/restaurar crianca.
-- Fixtures como postgres; termina em rollback.

begin;
select plan(41);

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

create or replace function test_as_parent_a()
returns void
language sql
as $$
  select set_config('request.jwt.claim.role', 'authenticated', true);
  select set_config('request.jwt.claims', jsonb_build_object(
    'role', 'authenticated',
    'sub', 'a1000000-0000-4000-8000-000000000001',
    'app_metadata', jsonb_build_object('role', 'parent')
  )::text, true);
  set local role authenticated;
$$;

create or replace function test_as_parent_b()
returns void
language sql
as $$
  select set_config('request.jwt.claim.role', 'authenticated', true);
  select set_config('request.jwt.claims', jsonb_build_object(
    'role', 'authenticated',
    'sub', 'a1000000-0000-4000-8000-000000000002',
    'app_metadata', jsonb_build_object('role', 'parent')
  )::text, true);
  set local role authenticated;
$$;

create or replace function test_as_child_a()
returns void
language sql
as $$
  select set_config('request.jwt.claim.role', 'authenticated', true);
  select set_config('request.jwt.claims', jsonb_build_object(
    'role', 'authenticated',
    'sub', 'a1000000-0000-4000-8000-000000000099',
    'app_metadata', jsonb_build_object('role', 'child')
  )::text, true);
  set local role authenticated;
$$;

create or replace function test_as_anon()
returns void
language sql
as $$
  select set_config('request.jwt.claim.role', 'anon', true);
  select set_config('request.jwt.claims', jsonb_build_object('role', 'anon')::text, true);
  set local role anon;
$$;

-- ---------------------------------------------------------------------------
-- Fixtures
-- ---------------------------------------------------------------------------

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, created_at, updated_at)
values
  ('a1000000-0000-4000-8000-000000000001','00000000-0000-0000-0000-000000000000','authenticated','authenticated','p-a6@example.test','',now(),now()),
  ('a1000000-0000-4000-8000-000000000002','00000000-0000-0000-0000-000000000000','authenticated','authenticated','p-b6@example.test','',now(),now()),
  ('a1000000-0000-4000-8000-000000000099','00000000-0000-0000-0000-000000000000','authenticated','authenticated','c-a6@example.test','',now(),now());

insert into public.families (id, name, time_zone)
values
  ('f1000000-0000-4000-8000-000000000001','Fam A6','America/Sao_Paulo'),
  ('f1000000-0000-4000-8000-000000000002','Fam B6','UTC');

insert into public.children (id, family_id, display_name)
values
  ('c1000000-0000-4000-8000-000000000001','f1000000-0000-4000-8000-000000000001','Ana'),
  ('c1000000-0000-4000-8000-000000000002','f1000000-0000-4000-8000-000000000002','Beto'),
  ('c1000000-0000-4000-8000-000000000003','f1000000-0000-4000-8000-000000000001','Cai');

insert into public.profiles (id, user_id, family_id, role, display_name, child_id)
values
  ('b1000000-0000-4000-8000-000000000001','a1000000-0000-4000-8000-000000000001','f1000000-0000-4000-8000-000000000001','parent','Mae A',null),
  ('b1000000-0000-4000-8000-000000000002','a1000000-0000-4000-8000-000000000002','f1000000-0000-4000-8000-000000000002','parent','Mae B',null),
  ('b1000000-0000-4000-8000-000000000099','a1000000-0000-4000-8000-000000000099','f1000000-0000-4000-8000-000000000001','child','Ana','c1000000-0000-4000-8000-000000000001');

insert into public.preferences (id, family_id, profile_id, updated_by)
values
  ('d1000000-0000-4000-8000-0000000000a1','f1000000-0000-4000-8000-000000000001',null,'b1000000-0000-4000-8000-000000000001'),
  ('d1000000-0000-4000-8000-0000000000a2','f1000000-0000-4000-8000-000000000002',null,'b1000000-0000-4000-8000-000000000002');

-- Tarefa/versao para criar ocorrencias (familia A)
insert into public.task_templates (id, family_id, child_id, responsible_id)
values ('e1000000-0000-4000-8000-000000000001','f1000000-0000-4000-8000-000000000001','c1000000-0000-4000-8000-000000000001','b1000000-0000-4000-8000-000000000001');

insert into public.task_versions (
  id, family_id, template_id, child_id, version_number, title, icon, category,
  step_order_mode, recurrence_kind, recurrence_due_date, starts_on,
  requires_confirmation, points_base, modified_by
)
values (
  'a2000000-0000-4000-8000-000000000001','f1000000-0000-4000-8000-000000000001','e1000000-0000-4000-8000-000000000001','c1000000-0000-4000-8000-000000000001',
  1,'Ler','book','estudo','fixed','single','2026-12-14','2026-12-14',false,10,'b1000000-0000-4000-8000-000000000001'
);

-- Ocorrencias na semana de 2026-12-14 (segunda) .. 20 (domingo)
-- inclui: aprovada (done), pendente, aguardandoResponsavel, e uma fora da semana
insert into public.occurrences (
  id, family_id, child_id, source_type, template_id, version_id, local_date,
  title, points_base, points_granted, status, wait_reason, requires_confirmation, step_order_mode, submitted_at, finished_at
)
values
  ('d2000000-0000-4000-8000-000000000001','f1000000-0000-4000-8000-000000000001','c1000000-0000-4000-8000-000000000001','template','e1000000-0000-4000-8000-000000000001','a2000000-0000-4000-8000-000000000001','2026-12-14','Ler',10,10,'aprovada',null,false,'fixed','2026-12-14 10:00:00+00','2026-12-14 10:05:00+00'),
  ('d2000000-0000-4000-8000-000000000002','f1000000-0000-4000-8000-000000000001','c1000000-0000-4000-8000-000000000001','template','e1000000-0000-4000-8000-000000000001','a2000000-0000-4000-8000-000000000001','2026-12-15','Ler',10,0,'pendente',null,false,'fixed',null,null),
  ('d2000000-0000-4000-8000-000000000003','f1000000-0000-4000-8000-000000000001','c1000000-0000-4000-8000-000000000001','template','e1000000-0000-4000-8000-000000000001','a2000000-0000-4000-8000-000000000001','2026-12-20','Ler',10,0,'aguardandoResponsavel','exigida',false,'fixed','2026-12-20 10:00:00+00',null),
  ('d2000000-0000-4000-8000-000000000004','f1000000-0000-4000-8000-000000000001','c1000000-0000-4000-8000-000000000001','template','e1000000-0000-4000-8000-000000000001','a2000000-0000-4000-8000-000000000001','2026-12-21','Ler',10,0,'pendente',null,false,'fixed',null,null);

-- Familia B (UTC) com ocorrencias cruzando meia-noite local (datas locais 14 e 20)
insert into public.task_templates (id, family_id, child_id, responsible_id)
values ('e2000000-0000-4000-8000-000000000001','f1000000-0000-4000-8000-000000000002','c1000000-0000-4000-8000-000000000002','b1000000-0000-4000-8000-000000000002');

insert into public.task_versions (
  id, family_id, template_id, child_id, version_number, title, icon, category,
  step_order_mode, recurrence_kind, recurrence_due_date, starts_on,
  requires_confirmation, points_base, modified_by
)
values (
  'a3000000-0000-4000-8000-000000000001','f1000000-0000-4000-8000-000000000002','e2000000-0000-4000-8000-000000000001','c1000000-0000-4000-8000-000000000002',
  1,'Math','book','estudo','fixed','single','2026-12-14','2026-12-14',false,5,'b1000000-0000-4000-8000-000000000002'
);

insert into public.occurrences (
  id, family_id, child_id, source_type, template_id, version_id, local_date,
  title, points_base, points_granted, status, wait_reason, requires_confirmation, step_order_mode, submitted_at, finished_at
)
values
  ('d3000000-0000-4000-8000-000000000001','f1000000-0000-4000-8000-000000000002','c1000000-0000-4000-8000-000000000002','template','e2000000-0000-4000-8000-000000000001','a3000000-0000-4000-8000-000000000001','2026-12-14','Math',5,0,'pendente',null,false,'fixed',null,null),
  ('d3000000-0000-4000-8000-000000000002','f1000000-0000-4000-8000-000000000002','c1000000-0000-4000-8000-000000000002','template','e2000000-0000-4000-8000-000000000001','a3000000-0000-4000-8000-000000000001','2026-12-20','Math',5,5,'aprovada',null,false,'fixed','2026-12-20 10:00:00+00','2026-12-20 10:05:00+00');

-- credencial/sessao/convite para Ana (testar archive)
insert into private.child_credentials (child_id, pin_salt, pin_hash, pin_iterations, failed_attempts, blocked_until)
values ('c1000000-0000-4000-8000-000000000001', decode(repeat('aa',16),'hex'), decode(repeat('bb',32),'hex'), 600000, 2, null);

insert into auth.sessions (id, user_id, created_at, updated_at)
values ('51000000-0000-4000-8000-000000000001','a1000000-0000-4000-8000-000000000099', now(), now());

insert into private.child_invites (id, family_id, child_id, token_hash, expires_at, used_at, revoked_at)
values ('11000000-0000-4000-8000-000000000001','f1000000-0000-4000-8000-000000000001','c1000000-0000-4000-8000-000000000001', encode(digest('pending-a6','sha256'),'hex'), now()+interval '1 day', null, null);

-- ---------------------------------------------------------------------------
-- Catalogo / grants
-- ---------------------------------------------------------------------------

select ok(to_regprocedure('public.get_weekly_panel(uuid,date)') is not null, 'get_weekly_panel existe');
select ok(to_regprocedure('public.archive_child(uuid)') is not null, 'archive_child existe');
select ok(to_regprocedure('public.restore_child(uuid)') is not null, 'restore_child existe');
select ok(has_function_privilege('authenticated','public.get_weekly_panel(uuid,date)','EXECUTE'), 'authenticated executa get_weekly_panel');
select ok(has_function_privilege('authenticated','public.archive_child(uuid)','EXECUTE'), 'authenticated executa archive_child');
select ok(has_function_privilege('authenticated','public.restore_child(uuid)','EXECUTE'), 'authenticated executa restore_child');
select ok(not has_function_privilege('anon','public.get_weekly_panel(uuid,date)','EXECUTE'), 'anon nao executa get_weekly_panel');
select ok(not has_function_privilege('anon','public.archive_child(uuid)','EXECUTE'), 'anon nao executa archive_child');
select ok(not has_function_privilege('anon','public.restore_child(uuid)','EXECUTE'), 'anon nao executa restore_child');

-- ---------------------------------------------------------------------------
-- get_weekly_panel: caminho feliz (SP) + normaliza segunda + contagens + lista
-- ---------------------------------------------------------------------------

select test_as_parent_a();

select is(
  (public.get_weekly_panel('c1000000-0000-4000-8000-000000000001', '2026-12-16') ->> 'weekStart'),
  '2026-12-14',
  'painel normaliza semana para segunda-feira'
);
select is(
  (public.get_weekly_panel('c1000000-0000-4000-8000-000000000001', '2026-12-16') ->> 'weekEnd'),
  '2026-12-20',
  'painel calcula fim da semana (domingo)'
);
select is(
  (public.get_weekly_panel('c1000000-0000-4000-8000-000000000001', '2026-12-16') #>> '{counts,done}'),
  '1',
  'painel conta feitas (aprovada)'
);
select is(
  (public.get_weekly_panel('c1000000-0000-4000-8000-000000000001', '2026-12-16') #>> '{counts,pending}'),
  '1',
  'painel conta pendentes'
);
select is(
  (public.get_weekly_panel('c1000000-0000-4000-8000-000000000001', '2026-12-16') #>> '{counts,awaiting}'),
  '1',
  'painel conta aguardando'
);
select is(
  jsonb_array_length(public.get_weekly_panel('c1000000-0000-4000-8000-000000000001', '2026-12-16') -> 'occurrences'),
  3,
  'painel lista apenas ocorrencias da semana'
);
select ok(
  (public.get_weekly_panel('c1000000-0000-4000-8000-000000000001', '2026-12-16')::text not like '%correctAnswer%')
  and (public.get_weekly_panel('c1000000-0000-4000-8000-000000000001', '2026-12-16')::text not like '%gabarito%'),
  'painel nao expoe gabarito'
);

-- UTC + semana cruzando fronteira (dom e seg incluidos pela data local)
select test_as_parent_b();
select is(
  (public.get_weekly_panel('c1000000-0000-4000-8000-000000000002', '2026-12-17') ->> 'timeZone'),
  'UTC',
  'painel usa fuso da familia (UTC)'
);
select is(
  jsonb_array_length(public.get_weekly_panel('c1000000-0000-4000-8000-000000000002', '2026-12-17') -> 'occurrences'),
  2,
  'painel em UTC inclui seg-dom da semana (cruza fronteira de semana)'
);

-- ---------------------------------------------------------------------------
-- Isolamento / erros genericos
-- ---------------------------------------------------------------------------

select test_as_parent_a();
select throws_ok(
  $$select public.get_weekly_panel('c1000000-0000-4000-8000-000000000002', '2026-12-16')$$,
  'P0001', 'NOT_ALLOWED',
  'painel recusa crianca de outra familia com msg generica'
);

select test_as_child_a();
select throws_ok(
  $$select public.get_weekly_panel('c1000000-0000-4000-8000-000000000001', '2026-12-16')$$,
  'P0001', 'ROLE_NOT_ALLOWED',
  'crianca nao chama get_weekly_panel'
);
select throws_ok(
  $$select public.archive_child('c1000000-0000-4000-8000-000000000001')$$,
  'P0001', 'ROLE_NOT_ALLOWED',
  'crianca nao chama archive_child'
);

select test_as_anon();
select throws_ok(
  $$select public.get_weekly_panel('c1000000-0000-4000-8000-000000000001', '2026-12-16')$$,
  NULL,
  'anon e recusado em get_weekly_panel'
);

-- ---------------------------------------------------------------------------
-- archive_child: efeito real + auditoria + revogacao sessao/convite
-- ---------------------------------------------------------------------------

reset role;
select test_as_parent_a();

select is(
  (public.archive_child('c1000000-0000-4000-8000-000000000001') ->> 'changed'),
  'true',
  'archive_child primeiro arquivamento tem efeito'
);

reset role;
select ok((select archived_at is not null from public.children where id = 'c1000000-0000-4000-8000-000000000001'), 'archive_child marca archived_at');
select ok((select count(*) = 0 from auth.sessions where user_id='a1000000-0000-4000-8000-000000000099'), 'archive_child apaga sessoes do usuario sintetico');
select ok((select revoked_at is not null from private.child_invites where id='11000000-0000-4000-8000-000000000001'), 'archive_child revoga convite pendente');
select ok((select count(*) = 1 from private.guardian_audit where action='child_archived' and child_id='c1000000-0000-4000-8000-000000000001'), 'archive_child registra 1 auditoria');

-- idempotente: segunda chamada nao gera nova auditoria nem muda resposta util
select test_as_parent_a();
select is(
  (public.archive_child('c1000000-0000-4000-8000-000000000001') ->> 'changed'),
  'false',
  'archive_child segunda vez sem efeito (idempotente)'
);
reset role;
select ok((select count(*) = 1 from private.guardian_audit where action='child_archived' and child_id='c1000000-0000-4000-8000-000000000001'), 'archive_child duas vezes seguidas gera exatamente UMA linha de auditoria');

-- crianca arquivada nao consegue child-login (begin nao retorna credencial)
set local role service_role;
select is(
  (select count(*)::int from public.begin_child_login('c1000000-0000-4000-8000-000000000001'::uuid)),
  0,
  'crianca arquivada nao consegue iniciar child-login'
);
reset role;

-- ---------------------------------------------------------------------------
-- restore_child: apenas limpa archived_at; nao reativa convite nem sessao
-- ---------------------------------------------------------------------------

-- cria uma sessao nova para provar que restore nao mexe nela
insert into auth.sessions (id, user_id, created_at, updated_at)
values ('51000000-0000-4000-8000-000000000002','a1000000-0000-4000-8000-000000000099', now(), now());

select test_as_parent_a();
select is(
  (public.restore_child('c1000000-0000-4000-8000-000000000001') ->> 'changed'),
  'true',
  'restore_child restaura crianca arquivada'
);
reset role;
select ok((select archived_at is null from public.children where id = 'c1000000-0000-4000-8000-000000000001'), 'restore_child limpa archived_at');
select ok((select revoked_at is not null from private.child_invites where id='11000000-0000-4000-8000-000000000001'), 'restore_child nao reativa convite revogado');
select ok((select count(*) = 1 from auth.sessions where user_id='a1000000-0000-4000-8000-000000000099'), 'restore_child nao reativa/apaga sessoes (sessao nova permanece)');
select ok((select count(*) = 1 from private.guardian_audit where action='child_restored' and child_id='c1000000-0000-4000-8000-000000000001'), 'restore_child registra auditoria');

-- idempotente
select test_as_parent_a();
select is(
  (public.restore_child('c1000000-0000-4000-8000-000000000001') ->> 'changed'),
  'false',
  'restore_child segunda vez sem efeito'
);
reset role;
select ok((select count(*) = 1 from private.guardian_audit where action='child_restored' and child_id='c1000000-0000-4000-8000-000000000001'), 'restore_child idempotente nao duplica auditoria');

-- ---------------------------------------------------------------------------
-- Outra familia: mesma msg generica (sem oraculo)
-- ---------------------------------------------------------------------------

select test_as_parent_b();
select throws_ok(
  $$select public.archive_child('c1000000-0000-4000-8000-000000000001')$$,
  'P0001', 'NOT_ALLOWED',
  'archive_child recusa crianca de outra familia com msg generica'
);
select throws_ok(
  $$select public.restore_child('c1000000-0000-4000-8000-000000000001')$$,
  'P0001', 'NOT_ALLOWED',
  'restore_child recusa crianca de outra familia com msg generica'
);

-- ---------------------------------------------------------------------------
-- Imutabilidade da auditoria segue valendo apos ALTER do CHECK
-- ---------------------------------------------------------------------------

reset role;
select throws_ok(
  $$update private.guardian_audit set action = 'pin_reset' where action = 'child_archived'$$,
  'P0001', 'AUDIT_IMMUTABLE',
  'auditoria continua imutavel (UPDATE bloqueado) apos ampliar CHECK'
);
select throws_ok(
  $$delete from private.guardian_audit where action = 'child_restored'$$,
  'P0001', 'AUDIT_IMMUTABLE',
  'auditoria continua imutavel (DELETE bloqueado) apos ampliar CHECK'
);

select * from finish();
rollback;
