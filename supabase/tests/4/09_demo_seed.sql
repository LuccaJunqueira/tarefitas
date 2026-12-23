-- Etapa 6 item 7: seed de exemplo (load_demo_seed / clear_demo_seed).
begin;
select plan(42);

create or replace function test_demo_as_parent()
returns void language sql as $$
  select set_config('request.jwt.claim.role', 'authenticated', true);
  select set_config('request.jwt.claims', jsonb_build_object(
    'role', 'authenticated',
    'sub', 'aa100000-0000-4000-8000-000000000001',
    'app_metadata', jsonb_build_object('role', 'parent')
  )::text, true);
  set local role authenticated;
$$;

create or replace function test_demo_as_parent_b()
returns void language sql as $$
  select set_config('request.jwt.claim.role', 'authenticated', true);
  select set_config('request.jwt.claims', jsonb_build_object(
    'role', 'authenticated',
    'sub', 'aa100000-0000-4000-8000-000000000002',
    'app_metadata', jsonb_build_object('role', 'parent')
  )::text, true);
  set local role authenticated;
$$;

create or replace function test_demo_as_child()
returns void language sql as $$
  select set_config('request.jwt.claim.role', 'authenticated', true);
  select set_config('request.jwt.claims', jsonb_build_object(
    'role', 'authenticated',
    'sub', 'aa100000-0000-4000-8000-000000000099',
    'app_metadata', jsonb_build_object('role', 'child')
  )::text, true);
  set local role authenticated;
$$;

create or replace function test_demo_as_anon()
returns void language sql as $$
  select set_config('request.jwt.claim.role', 'anon', true);
  select set_config('request.jwt.claims', jsonb_build_object('role', 'anon')::text, true);
  set local role anon;
$$;

-- Fixtures
insert into auth.users (id, instance_id, aud, role, email, encrypted_password, created_at, updated_at)
values
  ('aa100000-0000-4000-8000-000000000001','00000000-0000-0000-0000-000000000000','authenticated','authenticated','p-demo-a@example.test','',now(),now()),
  ('aa100000-0000-4000-8000-000000000002','00000000-0000-0000-0000-000000000000','authenticated','authenticated','p-demo-b@example.test','',now(),now()),
  ('aa100000-0000-4000-8000-000000000099','00000000-0000-0000-0000-000000000000','authenticated','authenticated','c-demo-a@example.test','',now(),now());

insert into public.families (id, name, time_zone)
values
  ('fa100000-0000-4000-8000-000000000001','Fam Demo A','America/Sao_Paulo'),
  ('fa100000-0000-4000-8000-000000000002','Fam Demo B','UTC');

-- crianca real (nao demo) na familia A
insert into public.children (id, family_id, display_name, is_demo)
values ('ca100000-0000-4000-8000-000000000001','fa100000-0000-4000-8000-000000000001','Filho Real', false);

insert into public.profiles (id, user_id, family_id, role, display_name, child_id)
values
  ('ba100000-0000-4000-8000-000000000001','aa100000-0000-4000-8000-000000000001','fa100000-0000-4000-8000-000000000001','parent','Mae Demo A',null),
  ('ba100000-0000-4000-8000-000000000002','aa100000-0000-4000-8000-000000000002','fa100000-0000-4000-8000-000000000002','parent','Mae Demo B',null),
  ('ba100000-0000-4000-8000-000000000099','aa100000-0000-4000-8000-000000000099','fa100000-0000-4000-8000-000000000001','child','Filho Real','ca100000-0000-4000-8000-000000000001');

-- saldo real do responsavel A (deve permanecer intacto)
insert into public.point_ledger (family_id, profile_id, kind, amount, entry_key)
values ('fa100000-0000-4000-8000-000000000001','ba100000-0000-4000-8000-000000000001','adjustment',77,'real-parent-adjust');

-- ---------------------------------------------------------------------------
-- Catalogo / grants
-- ---------------------------------------------------------------------------
select ok(to_regprocedure('public.load_demo_seed(uuid)') is not null, 'load_demo_seed existe');
select ok(to_regprocedure('public.clear_demo_seed(uuid)') is not null, 'clear_demo_seed existe');
select ok((select prosecdef from pg_proc where oid = to_regprocedure('public.load_demo_seed(uuid)')), 'load_demo_seed e SECURITY DEFINER');
select ok((select prosecdef from pg_proc where oid = to_regprocedure('public.clear_demo_seed(uuid)')), 'clear_demo_seed e SECURITY DEFINER');
select ok((select coalesce(proconfig,'{}') @> array['search_path=""']::text[] from pg_proc where oid = to_regprocedure('public.load_demo_seed(uuid)')), 'load_demo_seed search_path vazio');
select ok((select coalesce(proconfig,'{}') @> array['search_path=""']::text[] from pg_proc where oid = to_regprocedure('public.clear_demo_seed(uuid)')), 'clear_demo_seed search_path vazio');
select ok(has_function_privilege('authenticated', 'public.load_demo_seed(uuid)', 'EXECUTE'), 'authenticated executa load_demo_seed');
select ok(has_function_privilege('authenticated', 'public.clear_demo_seed(uuid)', 'EXECUTE'), 'authenticated executa clear_demo_seed');
select ok(not has_function_privilege('anon', 'public.load_demo_seed(uuid)', 'EXECUTE')
      and not has_function_privilege('anon', 'public.clear_demo_seed(uuid)', 'EXECUTE'), 'anon nao executa seed');
select ok((select count(*) = 0 from information_schema.role_table_grants
  where table_schema='private' and table_name='approval_audits' and grantee in ('anon','authenticated','service_role')), 'private.approval_audits sem grants (regressao)');

-- ---------------------------------------------------------------------------
-- Isolamento / chamada invalida => mesma resposta generica
-- ---------------------------------------------------------------------------
select throws_ok($$select test_demo_as_anon(); select public.load_demo_seed('fa100000-0000-4000-8000-000000000001'::uuid)$$, null, null, 'anon nao carrega seed (erro generico)');
reset role;
select throws_ok($$select test_demo_as_child(); select public.load_demo_seed('fa100000-0000-4000-8000-000000000001'::uuid)$$, null, null, 'crianca nao carrega seed (erro generico)');
reset role;
select throws_ok($$select test_demo_as_parent_b(); select public.load_demo_seed('fa100000-0000-4000-8000-000000000001'::uuid)$$, null, null, 'responsavel de outra familia nao carrega seed (erro generico)');
reset role;
select throws_ok($$select test_demo_as_parent_b(); select public.clear_demo_seed('fa100000-0000-4000-8000-000000000001'::uuid)$$, null, null, 'responsavel de outra familia nao limpa seed (erro generico)');
reset role;

-- ---------------------------------------------------------------------------
-- Carga + idempotencia
-- ---------------------------------------------------------------------------
select lives_ok($$select test_demo_as_parent(); select public.load_demo_seed('fa100000-0000-4000-8000-000000000001'::uuid)$$, 'responsavel carrega seed da propria familia');
reset role;
select ok((select count(*) = 2 from public.children where family_id='fa100000-0000-4000-8000-000000000001' and is_demo), 'seed criou 2 criancas de exemplo');
select ok((select count(*) = 1 from public.children where family_id='fa100000-0000-4000-8000-000000000001' and is_demo=false), 'crianca real intacta');
select ok((select count(*) = 9 from public.occurrences o join public.children c on c.id=o.child_id where c.family_id='fa100000-0000-4000-8000-000000000001' and c.is_demo), 'seed criou 9 ocorrencias de exemplo (5 estados + 5 motivos)');
select ok((select count(distinct o.status) = 5 from public.occurrences o join public.children c on c.id=o.child_id where c.family_id='fa100000-0000-4000-8000-000000000001' and c.is_demo), 'cobre os 5 estados');
select ok((select count(distinct o.wait_reason) = 5 from public.occurrences o join public.children c on c.id=o.child_id where c.family_id='fa100000-0000-4000-8000-000000000001' and c.is_demo and o.status='aguardandoResponsavel'), 'cobre os 5 wait_reason');
select ok((select count(*) = 1 from public.occurrences o join public.children c on c.id=o.child_id where c.family_id='fa100000-0000-4000-8000-000000000001' and c.is_demo and o.status='pendente' and o.local_date < (now() at time zone 'America/Sao_Paulo')::date), 'atrasada = pendente com data local passada (fuso SP)');
select ok((select count(*) = 1 from private.step_answer_keys k join public.task_steps s on s.id=k.step_id join public.children c on c.id=s.child_id where c.family_id='fa100000-0000-4000-8000-000000000001' and c.is_demo), 'gabarito existe apenas no private (1 chave)');
select ok((select count(*) = 0 from public.point_ledger l join public.children c on c.id=l.child_id where c.family_id='fa100000-0000-4000-8000-000000000001' and c.is_demo and l.kind in ('parent_approve','parent_create')), 'seed NAO credita pontos de responsavel');
select ok((select coalesce(sum(amount),0) = 77 from public.point_ledger where family_id='fa100000-0000-4000-8000-000000000001' and profile_id='ba100000-0000-4000-8000-000000000001'), 'saldo real do responsavel intacto apos carregar');

-- segunda carga: idempotente, sem duplicar
select lives_ok($$select test_demo_as_parent(); select public.load_demo_seed('fa100000-0000-4000-8000-000000000001'::uuid)$$, 'segunda carga e no-op');
reset role;
select ok((select count(*) = 2 from public.children where family_id='fa100000-0000-4000-8000-000000000001' and is_demo), 'idempotencia: ainda 2 criancas demo');

-- create_child_invite recusa is_demo
select throws_ok($$select test_demo_as_parent(); select public.create_child_invite((select id from public.children where family_id='fa100000-0000-4000-8000-000000000001' and is_demo limit 1))$$, null, null, 'create_child_invite recusa crianca demo');
reset role;
-- saldo de cada crianca demo = soma do proprio livro-razao (leitura por service_role)
select ok((
  with sums as (
    select c.id,
      coalesce((select sum(amount) from public.point_ledger l where l.child_id = c.id),0) as ledger_sum
    from public.children c
    where c.family_id='fa100000-0000-4000-8000-000000000001' and c.is_demo
  )
  select count(*) = 2 and bool_and(ledger_sum = 20 or ledger_sum = 0) from sums
), 'saldo de cada crianca demo = soma do livro-razao (20 e 0)');

-- ---------------------------------------------------------------------------
-- Limpeza (arquivar), auditoria, idempotencia, sem tocar dados reais
-- ---------------------------------------------------------------------------
select lives_ok($$select test_demo_as_parent(); select public.clear_demo_seed('fa100000-0000-4000-8000-000000000001'::uuid)$$, 'responsavel limpa exemplos');
reset role;
select ok((select count(*) = 2 from public.children where family_id='fa100000-0000-4000-8000-000000000001' and is_demo and archived_at is not null), 'limpeza arquiva criancas demo');
select ok((select count(*) = 0 from public.children where family_id='fa100000-0000-4000-8000-000000000001' and is_demo and archived_at is null), 'nenhuma crianca demo ativa apos limpar');
select ok((select count(*) >= 2 from private.guardian_audit where family_id='fa100000-0000-4000-8000-000000000001' and action='exemplos_removidos'), 'auditoria por filho com action exemplos_removidos');
select ok((select count(*) = 0 from public.task_templates where family_id='fa100000-0000-4000-8000-000000000001' and is_demo and archived_at is null), 'templates demo arquivados');
select ok((select count(*) = 0 from public.choice_groups where family_id='fa100000-0000-4000-8000-000000000001' and is_demo and archived_at is null), 'grupo demo arquivado');

-- nada de exemplo aparece nas leituras de painel/ranking (fontes SQL)
select ok((select count(*) = 0 from public.child_balances where family_id='fa100000-0000-4000-8000-000000000001' and child_id in (select id from public.children where family_id='fa100000-0000-4000-8000-000000000001' and is_demo)), 'ranking/balances sem criancas demo');
select throws_ok($$select test_demo_as_parent(); select public.get_weekly_panel((select id from public.children where family_id='fa100000-0000-4000-8000-000000000001' and is_demo limit 1), current_date)$$, null, null, 'painel semanal recusa crianca demo/arquivada');
reset role;

-- dados reais intactos
select ok((select count(*) = 1 from public.children where family_id='fa100000-0000-4000-8000-000000000001' and is_demo=false and archived_at is null), 'crianca real segue ativa');
select ok((select coalesce(sum(amount),0) = 77 from public.point_ledger where family_id='fa100000-0000-4000-8000-000000000001' and profile_id='ba100000-0000-4000-8000-000000000001'), 'saldo real do responsavel intacto apos limpar');
select ok((select count(*) = 9 from public.occurrences o join public.children c on c.id=o.child_id where c.family_id='fa100000-0000-4000-8000-000000000001' and c.is_demo), 'ocorrencias demo permanecem no banco (imutaveis) apos arquivar');

-- idempotencia da limpeza
select lives_ok($$select test_demo_as_parent(); select public.clear_demo_seed('fa100000-0000-4000-8000-000000000001'::uuid)$$, 'limpeza idempotente (no-op)');
reset role;

-- ---------------------------------------------------------------------------
-- Fuso UTC (familia B)
-- ---------------------------------------------------------------------------
select lives_ok($$select test_demo_as_parent_b(); select public.load_demo_seed('fa100000-0000-4000-8000-000000000002'::uuid)$$, 'seed carrega em familia UTC');
reset role;
select ok((select count(*) = 1 from public.occurrences o join public.children c on c.id=o.child_id where c.family_id='fa100000-0000-4000-8000-000000000002' and c.is_demo and o.status='pendente' and o.local_date < (now() at time zone 'UTC')::date), 'atrasada calculada no fuso UTC');

select * from finish();
rollback;
















