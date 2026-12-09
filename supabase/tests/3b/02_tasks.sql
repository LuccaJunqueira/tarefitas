-- B4 (0007): create_task, apply_task_edit, archive_task, create_choice_group e
-- get_task_edit.
--
-- Fixtures como postgres; assercoes como authenticated, child e anon. Cada
-- bloco volta para postgres antes de escrever fixture direta. Termina em
-- rollback. As constraint triggers adiadas sao forcadas com
-- `set constraints all immediate` para nao depender do commit (que nao ocorre).

begin;
select plan(74);

create function test_edit_today() returns date
language sql stable as $$ select (now() at time zone 'America/Sao_Paulo')::date $$;

create function test_edit_mon1() returns date
language sql stable as $$
  select test_edit_today()
    + ((1 - extract(dow from test_edit_today())::integer + 7) % 7)
$$;

create function test_edit_mon2() returns date
language sql stable as $$ select test_edit_mon1() + 7 $$;

create function test_edit_auth(p_user uuid, p_role text) returns void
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
-- Catalogo: as cinco funcoes novas sao SECURITY DEFINER, search_path vazio,
-- executaveis so por authenticated (nem anon, nem PUBLIC).
-- ---------------------------------------------------------------------------

select is_empty(
  $$
    select p.oid::regprocedure
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in (
        'create_task', 'apply_task_edit', 'archive_task',
        'create_choice_group', 'get_task_edit'
      )
      and (
        not p.prosecdef
        or not (coalesce(p.proconfig, '{}') @> array['search_path=""']::text[])
      )
  $$,
  'funcoes da 0007 sao SECURITY DEFINER com search_path vazio'
);

select is_empty(
  $$
    select t
    from unnest(array[
      'create_task', 'apply_task_edit', 'archive_task',
      'create_choice_group', 'get_task_edit'
    ]) as t
    where not exists (
      select 1
      from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public'
        and p.proname = t
        and has_function_privilege('authenticated', p.oid, 'EXECUTE')
    )
  $$,
  'authenticated executa as cinco funcoes da 0007'
);

select is_empty(
  $$
    select p.proname
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in (
        'create_task', 'apply_task_edit', 'archive_task',
        'create_choice_group', 'get_task_edit'
      )
      and has_function_privilege('anon', p.oid, 'EXECUTE')
  $$,
  'anon nao executa funcoes da 0007'
);

select is_empty(
  $$
    select p.proname
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    cross join lateral aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
    where n.nspname = 'public'
      and p.proname in (
        'create_task', 'apply_task_edit', 'archive_task',
        'create_choice_group', 'get_task_edit'
      )
      and a.grantee = 0
      and a.privilege_type = 'EXECUTE'
  $$,
  'PUBLIC nao executa funcoes da 0007'
);

-- ---------------------------------------------------------------------------
-- Fixtures
-- ---------------------------------------------------------------------------

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, created_at, updated_at)
values
  ('11111111-1111-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'parent-a1-edit@example.test', '', now(), now()),
  ('22222222-1111-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'parent-a2-edit@example.test', '', now(), now()),
  ('33333333-1111-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'child-a-edit@example.test', '', now(), now()),
  ('55555555-1111-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'parent-b-edit@example.test', '', now(), now());

insert into public.families (id, name, time_zone)
values
  ('aaaaaaaa-1111-4000-8000-000000000001', 'Familia A edit', 'America/Sao_Paulo'),
  ('bbbbbbbb-1111-4000-8000-000000000001', 'Familia B edit', 'UTC');

insert into public.children (id, family_id, display_name)
values
  ('c1111111-1111-4000-8000-000000000001',
   'aaaaaaaa-1111-4000-8000-000000000001', 'Filha A'),
  ('c2222222-1111-4000-8000-000000000001',
   'aaaaaaaa-1111-4000-8000-000000000001', 'Filho A2'),
  ('cbbbbbbb-1111-4000-8000-000000000001',
   'bbbbbbbb-1111-4000-8000-000000000001', 'Filho B');

insert into public.profiles (id, user_id, family_id, role, display_name, child_id)
values
  ('11111111-1111-4000-8000-000000000001', '11111111-1111-4000-8000-000000000001',
   'aaaaaaaa-1111-4000-8000-000000000001', 'parent', 'Mae A1', null),
  ('22222222-1111-4000-8000-000000000001', '22222222-1111-4000-8000-000000000001',
   'aaaaaaaa-1111-4000-8000-000000000001', 'parent', 'Pai A2', null),
  ('33333333-1111-4000-8000-000000000001', '33333333-1111-4000-8000-000000000001',
   'aaaaaaaa-1111-4000-8000-000000000001', 'child', 'Filha A',
   'c1111111-1111-4000-8000-000000000001'),
  ('55555555-1111-4000-8000-000000000001', '55555555-1111-4000-8000-000000000001',
   'bbbbbbbb-1111-4000-8000-000000000001', 'parent', 'Mae B', null);

-- Templates sem versao para o grupo de escolha (insercao direta como postgres).
insert into public.task_templates (id, family_id, child_id, responsible_id)
values
  ('a1000000-1111-4000-8000-000000000011',
   'aaaaaaaa-1111-4000-8000-000000000001',
   'c1111111-1111-4000-8000-000000000001',
   '11111111-1111-4000-8000-000000000001'),
  ('a1000000-1111-4000-8000-000000000012',
   'aaaaaaaa-1111-4000-8000-000000000001',
   'c1111111-1111-4000-8000-000000000001',
   '11111111-1111-4000-8000-000000000001'),
  ('a1000000-1111-4000-8000-000000000013',
   'aaaaaaaa-1111-4000-8000-000000000001',
   'c1111111-1111-4000-8000-000000000001',
   '11111111-1111-4000-8000-000000000001'),
  ('a1000000-1111-4000-8000-000000000014',
   'aaaaaaaa-1111-4000-8000-000000000001',
   'c1111111-1111-4000-8000-000000000001',
   '11111111-1111-4000-8000-000000000001'),
  ('a1000000-1111-4000-8000-000000000015',
   'bbbbbbbb-1111-4000-8000-000000000001',
   'cbbbbbbb-1111-4000-8000-000000000001',
   '55555555-1111-4000-8000-000000000001');

-- ---------------------------------------------------------------------------
-- Responsavel A1
-- ---------------------------------------------------------------------------

select test_edit_auth('11111111-1111-4000-8000-000000000001', 'parent');
set local role authenticated;

select is(
  public.create_task(
    'b1000000-1111-4000-8000-000000000001',
    'b2000000-1111-4000-8000-000000000001',
    'c1111111-1111-4000-8000-000000000001',
    'Escovar os dentes', 'tooth', 'rotina', 'fixed',
    'weekly', null, array['mon'], null, test_edit_mon1(), '08:00', false, 40, null,
    '[
      {"kind":"checklist","title":"Boca","items":[{"id":"i1","label":"Escovar"}]},
      {"kind":"quiz","question":"Quanto e 2+2?","correctAnswer":"resposta-secreta-1","shieldEnabled":true}
    ]'::jsonb
  ) ->> 'versionNumber',
  '1',
  'create_task devolve a primeira versao'
);

select is(
  public.create_task(
    'b1000000-1111-4000-8000-000000000001',
    'b2000000-1111-4000-8000-000000000001',
    'c1111111-1111-4000-8000-000000000001',
    'Escovar os dentes', 'tooth', 'rotina', 'fixed',
    'weekly', null, array['mon'], null, test_edit_mon1(), '08:00', false, 40, null,
    '[
      {"kind":"checklist","title":"Boca","items":[{"id":"i1","label":"Escovar"}]},
      {"kind":"quiz","question":"Quanto e 2+2?","correctAnswer":"resposta-secreta-1","shieldEnabled":true}
    ]'::jsonb
  ) ->> 'created',
  'false',
  'reenviar o mesmo create nao duplica a tarefa'
);

select is(
  (select count(*) from public.task_templates t
   where t.id = 'b1000000-1111-4000-8000-000000000001'),
  1::bigint,
  'existe um template para o create'
);

select is(
  (select count(*) from public.task_versions v
   where v.template_id = 'b1000000-1111-4000-8000-000000000001'),
  1::bigint,
  'existe uma versao para o create'
);

select is(
  (select count(*) from public.task_steps s
   where s.version_id = 'b2000000-1111-4000-8000-000000000001'),
  2::bigint,
  'create_task gravou as duas etapas'
);

-- O gabarito nao esta em nenhum retorno, so em private/get_task_edit.
select is(
  position(
    'resposta-secreta-1' in
    public.create_task(
      'b1000000-1111-4000-8000-000000000001',
      'b2000000-1111-4000-8000-000000000001',
      'c1111111-1111-4000-8000-000000000001',
      'Escovar os dentes', 'tooth', 'rotina', 'fixed',
      'weekly', null, array['mon'], null, test_edit_mon1(), '08:00', false, 40, null,
      '[
        {"kind":"checklist","title":"Boca","items":[{"id":"i1","label":"Escovar"}]},
        {"kind":"quiz","question":"Quanto e 2+2?","correctAnswer":"resposta-secreta-1","shieldEnabled":true}
      ]'::jsonb
    )::text
  ),
  0,
  'o retorno de create_task nao contem o gabarito'
);

-- Assercoes que precisam ler tabelas sem GRANT para authenticated.
reset role;

select is(
  (select count(*)
   from private.step_answer_keys k
   join public.task_steps s on s.id = k.step_id
   where s.version_id = 'b2000000-1111-4000-8000-000000000001'),
  1::bigint,
  'o gabarito foi gravado em private.step_answer_keys'
);

select is(
  (select l.amount from public.point_ledger l
   where l.entry_key = 'parent_create:b1000000-1111-4000-8000-000000000001'),
  10,
  'create_task credita 25% do base ao responsavel'
);

select is(
  (select count(*) from public.point_ledger l
   where l.entry_key = 'parent_create:b1000000-1111-4000-8000-000000000001'),
  1::bigint,
  'o credito de create_task e idempotente pelo entry_key'
);

-- ---------------------------------------------------------------------------
-- Erros estaveis do create_task (como A1)
-- ---------------------------------------------------------------------------

select test_edit_auth('11111111-1111-4000-8000-000000000001', 'parent');
set local role authenticated;

select throws_ok(
  $$select public.create_task(
      'b1000000-1111-4000-8000-000000000010',
      'b2000000-1111-4000-8000-000000000010',
      'c1111111-1111-4000-8000-000000000001',
      '   ', 'icon', 'rotina', 'fixed',
      'weekly', null, array['mon'], null, test_edit_mon1(), null, false, 0, null,
      '[{"kind":"essay","prompt":"Escreva"}]'::jsonb
    )$$,
  'P0001', 'INVALID_STEP',
  'titulo vazio devolve INVALID_STEP'
);

select throws_ok(
  $$select public.create_task(
      'b1000000-1111-4000-8000-000000000010',
      'b2000000-1111-4000-8000-000000000010',
      'c1111111-1111-4000-8000-000000000001',
      'Tarefa', 'icon', 'rotina', 'fixed',
      'weekly', null, array['mon'], null, test_edit_mon1(), null, false, 0, null,
      '[]'::jsonb
    )$$,
  'P0001', 'INVALID_STEP',
  'tarefa sem etapa devolve INVALID_STEP'
);

select throws_ok(
  $$select public.create_task(
      'b1000000-1111-4000-8000-000000000010',
      'b2000000-1111-4000-8000-000000000010',
      'c1111111-1111-4000-8000-000000000001',
      'Tarefa', 'icon', 'rotina', 'fixed',
      'weekly', null, array['mon'], null, test_edit_mon1(), null, false, 0, null,
      '[{"kind":"essay","prompt":"Escreva"}]'::jsonb
    )$$,
  'P0001', 'ESSAY_REQUIRES_CONFIRMATION',
  'dissertativa sem confirmacao devolve ESSAY_REQUIRES_CONFIRMATION'
);

select throws_ok(
  $$select public.create_task(
      'b1000000-1111-4000-8000-000000000010',
      'b2000000-1111-4000-8000-000000000010',
      'c1111111-1111-4000-8000-000000000001',
      'Tarefa', 'icon', 'rotina', 'fixed',
      'weekly', null, array['mon'], null, test_edit_mon1(), null, false, 0, null,
      '[{"kind":"quiz","question":"Q?","shieldEnabled":true}]'::jsonb
    )$$,
  'P0001', 'SHIELD_WITHOUT_ANSWER',
  'escudo sem gabarito devolve SHIELD_WITHOUT_ANSWER'
);

select throws_ok(
  $$select public.create_task(
      'b1000000-1111-4000-8000-000000000010',
      'b2000000-1111-4000-8000-000000000010',
      'c1111111-1111-4000-8000-000000000001',
      'Tarefa', 'icon', 'rotina', 'fixed',
      'weekly', null, '{}'::text[], null, test_edit_mon1(), null, false, 0, null,
      '[{"kind":"checklist","title":"X","items":[{"id":"i1","label":"Y"}]}]'::jsonb
    )$$,
  'P0001', 'INVALID_RECURRENCE',
  'semanal sem dia devolve INVALID_RECURRENCE'
);

select throws_ok(
  $$select public.create_task(
      'b1000000-1111-4000-8000-000000000010',
      'b2000000-1111-4000-8000-000000000010',
      'c1111111-1111-4000-8000-000000000001',
      'Tarefa', 'icon', 'rotina', 'fixed',
      'weekly', null, array['mon'], null, test_edit_mon1(), null, false, -1, null,
      '[{"kind":"checklist","title":"X","items":[{"id":"i1","label":"Y"}]}]'::jsonb
    )$$,
  'P0001', 'INVALID_POINTS',
  'pontos negativos devolvem INVALID_POINTS'
);

select throws_ok(
  $$select public.create_task(
      'b1000000-1111-4000-8000-000000000010',
      'b2000000-1111-4000-8000-000000000010',
      'c1111111-1111-4000-8000-000000000001',
      'Tarefa', 'icon', 'rotina', 'fixed',
      'weekly', null, array['mon'], null, test_edit_mon1(), null, false, 0, 5000,
      '[{"kind":"checklist","title":"X","items":[{"id":"i1","label":"Y"}]}]'::jsonb
    )$$,
  'P0001', 'INVALID_TIMER_LIMIT',
  'timer abaixo de 10 s devolve INVALID_TIMER_LIMIT'
);

select throws_ok(
  $$select public.create_task(
      'b1000000-1111-4000-8000-000000000010',
      'b2000000-1111-4000-8000-000000000010',
      'cbbbbbbb-1111-4000-8000-000000000001',
      'Tarefa', 'icon', 'rotina', 'fixed',
      'weekly', null, array['mon'], null, test_edit_mon1(), null, false, 0, null,
      '[{"kind":"checklist","title":"X","items":[{"id":"i1","label":"Y"}]}]'::jsonb
    )$$,
  'P0001', 'FAMILY_MISMATCH',
  'crianca de outra familia devolve FAMILY_MISMATCH'
);

select throws_ok(
  $$select public.create_task(
      'b1000000-1111-4000-8000-000000000001',
      'b2000000-1111-4000-8000-000000000002',
      'c2222222-1111-4000-8000-000000000001',
      'Tarefa', 'icon', 'rotina', 'fixed',
      'weekly', null, array['mon'], null, test_edit_mon1(), null, false, 0, null,
      '[{"kind":"checklist","title":"X","items":[{"id":"i1","label":"Y"}]}]'::jsonb
    )$$,
  'P0001', 'INVALID_ID',
  'id de template ja usado em outro escopo devolve INVALID_ID'
);

-- ---------------------------------------------------------------------------
-- get_task_edit: unico caminho de leitura do gabarito
-- ---------------------------------------------------------------------------

select is(
  public.get_task_edit('b1000000-1111-4000-8000-000000000001')
    -> 'version' ->> 'title',
  'Escovar os dentes',
  'get_task_edit devolve a versao latest para o responsavel'
);

select is(
  public.get_task_edit('b1000000-1111-4000-8000-000000000001')
    -> 'version' -> 'steps' -> 1 ->> 'correctAnswer',
  'resposta-secreta-1',
  'get_task_edit devolve o gabarito para o responsavel'
);

select is(
  jsonb_array_length(
    public.get_task_edit('b1000000-1111-4000-8000-000000000001')
      -> 'version' -> 'steps'
  ),
  2,
  'get_task_edit devolve as duas etapas'
);

-- ---------------------------------------------------------------------------
-- apply_task_edit: criacao da T2, geracao de ocorrencias e edicao atomica
-- ---------------------------------------------------------------------------

select is(
  public.create_task(
    'b1000000-1111-4000-8000-000000000002',
    'b2000000-1111-4000-8000-000000000002',
    'c1111111-1111-4000-8000-000000000001',
    'Mochila', 'bag', 'estudo', 'fixed',
    'weekly', null, array['mon'], null, test_edit_mon1(), null, false, 0, null,
    '[
      {"kind":"checklist","title":"Mochila","items":[{"id":"m1","label":"Livros"}]},
      {"kind":"quiz","question":"Quanto e 3+3?","correctAnswer":"gabarito-t2","shieldEnabled":false}
    ]'::jsonb
  ) ->> 'versionNumber',
  '1',
  'T2 nasce na versao 1'
);

select is(
  public.apply_generation_plan(
    'c1111111-1111-4000-8000-000000000001', 'template',
    'b1000000-1111-4000-8000-000000000002',
    array[test_edit_mon1(), test_edit_mon2()], '{}'::date[], '{}'::uuid[]
  ) ->> 'created',
  '2',
  'a geracao criou as duas ocorrencias de T2'
);

set constraints all immediate;
set constraints all deferred;

select is(
  public.apply_task_edit(
    'b1000000-1111-4000-8000-000000000002',
    'b2000000-1111-4000-8000-000000000003',
    '{"title":"Mochila melhor"}'::jsonb,
    '{}'::date[],
    array[test_edit_mon1(), test_edit_mon2()],
    '{}'::uuid[]
  ) ->> 'versionNumber',
  '2',
  'apply_task_edit cria a versao 2'
);

select is(
  public.apply_task_edit(
    'b1000000-1111-4000-8000-000000000002',
    'b2000000-1111-4000-8000-000000000003',
    '{"title":"Mochila melhor"}'::jsonb,
    '{}'::date[],
    array[test_edit_mon1(), test_edit_mon2()],
    '{}'::uuid[]
  ) ->> 'created',
  '0',
  'reenviar a edicao nao cria ocorrencia'
);

select is(
  public.apply_task_edit(
    'b1000000-1111-4000-8000-000000000002',
    'b2000000-1111-4000-8000-000000000003',
    '{"title":"Mochila melhor"}'::jsonb,
    '{}'::date[],
    array[test_edit_mon1(), test_edit_mon2()],
    '{}'::uuid[]
  ) ->> 'updated',
  '0',
  'reenviar a edicao nao repete o update'
);

select is(
  (select count(*) from public.task_versions v
   where v.template_id = 'b1000000-1111-4000-8000-000000000002'),
  2::bigint,
  'reenviar a edicao nao cria outra versao'
);

select is(
  (select count(*) from public.occurrences o
   where o.template_id = 'b1000000-1111-4000-8000-000000000002'
     and o.version_id = 'b2000000-1111-4000-8000-000000000003'),
  2::bigint,
  'as duas ocorrencias passaram para a versao 2'
);

set constraints all immediate;
set constraints all deferred;

select is(
  position(
    'gabarito-t2' in
    public.apply_task_edit(
      'b1000000-1111-4000-8000-000000000002',
      'b2000000-1111-4000-8000-000000000004',
      '{"title":"Mochila 3"}'::jsonb,
      '{}'::date[],
      array[test_edit_mon1(), test_edit_mon2()],
      '{}'::uuid[]
    )::text
  ),
  0,
  'o retorno de apply_task_edit nao contem o gabarito'
);

reset role;

select is(
  (select count(*)
   from private.step_answer_keys k
   join public.task_steps s on s.id = k.step_id
   where s.version_id = 'b2000000-1111-4000-8000-000000000004'),
  1::bigint,
  'a edicao sem etapas copiou o gabarito para a versao nova'
);

select is(
  (select count(*) from public.task_versions v
   where v.template_id = 'b1000000-1111-4000-8000-000000000002'),
  3::bigint,
  'a segunda edicao criou a versao 3'
);

set local role authenticated;

select is(
  public.get_task_edit('b1000000-1111-4000-8000-000000000002')
    -> 'version' ->> 'versionNumber',
  '3',
  'get_task_edit mostra a versao 3 como latest'
);

-- A chave unica e a trava final contra duas versoes com o mesmo numero.
reset role;

select throws_ok(
  $$insert into public.task_versions (
      id, family_id, template_id, child_id, version_number, title, icon,
      category, step_order_mode, recurrence_kind, recurrence_weekdays,
      starts_on, points_base, modified_by
    )
    values (
      'b2000000-1111-4000-8000-000000000099',
      'aaaaaaaa-1111-4000-8000-000000000001',
      'b1000000-1111-4000-8000-000000000002',
      'c1111111-1111-4000-8000-000000000001',
      3, 'Duplicada', 'x', 'estudo', 'fixed', 'weekly', array['mon'],
      test_edit_mon1(), 0, '11111111-1111-4000-8000-000000000001'
    )$$,
  '23505', null,
  'versao com numero repetido e recusada pela chave unica'
);

select test_edit_auth('11111111-1111-4000-8000-000000000001', 'parent');
set local role authenticated;

-- Plano que nao pertence a recorrencia nova: a funcao chama o 0006 e recusa.
select throws_ok(
  $$select public.apply_task_edit(
      'b1000000-1111-4000-8000-000000000002',
      'b2000000-1111-4000-8000-000000000005',
      '{"recurrence":{"kind":"weekly","weekdays":["tue"]}}'::jsonb,
      '{}'::date[],
      array[test_edit_mon1()],
      '{}'::uuid[]
    )$$,
  'P0001', null,
  'plano com data fora da recorrencia nova e recusado'
);

select is(
  (select count(*) from public.task_versions v
   where v.template_id = 'b1000000-1111-4000-8000-000000000002'),
  3::bigint,
  'a recusa do plano nao deixa versao parcial'
);

-- Toca a ocorrencia de mon2 como postgres para o teste de remocao.
reset role;

select set_config(
  'test.edit_mon2_occurrence',
  (
    select o.id::text
    from public.occurrences o
    where o.template_id = 'b1000000-1111-4000-8000-000000000002'
      and o.local_date = test_edit_mon2()
  ),
  true
);

with touched as (
  update public.occurrences
  set status = 'emAndamento'
  where id = current_setting('test.edit_mon2_occurrence')::uuid
  returning 1
)
select is(
  (select count(*) from touched),
  1::bigint,
  'a ocorrencia de mon2 foi tocada para o teste de remocao'
);

select test_edit_auth('11111111-1111-4000-8000-000000000001', 'parent');
set local role authenticated;

select throws_ok(
  $$select public.apply_task_edit(
      'b1000000-1111-4000-8000-000000000002',
      'b2000000-1111-4000-8000-000000000006',
      '{"recurrence":{"kind":"weekly","weekdays":["tue"]}}'::jsonb,
      '{}'::date[],
      '{}'::date[],
      array[current_setting('test.edit_mon2_occurrence')::uuid]
    )$$,
  'P0001', null,
  'remover ocorrencia tocada e recusado'
);

select is(
  (select count(*) from public.task_versions v
   where v.template_id = 'b1000000-1111-4000-8000-000000000002'),
  3::bigint,
  'a recusa da remocao nao deixa versao parcial'
);

select is(
  (select count(*) from public.occurrences o
   where o.id = current_setting('test.edit_mon2_occurrence')::uuid),
  1::bigint,
  'a ocorrencia tocada continua existindo'
);

-- Edicao que tira da recorrencia a data de uma ocorrencia tocada: ela fica
-- como esta e aparece em keptTouched, igual ao plano do dominio.
select is(
  public.apply_task_edit(
    'b1000000-1111-4000-8000-000000000002',
    'b2000000-1111-4000-8000-000000000008',
    '{"recurrence":{"kind":"weekly","weekdays":["tue"]}}'::jsonb,
    '{}'::date[],
    '{}'::date[],
    '{}'::uuid[]
  ) ->> 'keptTouched',
  '1',
  'edicao que remove a data de uma tocada devolve keptTouched = 1'
);

select is(
  (select count(*) from public.occurrences o
   where o.id = current_setting('test.edit_mon2_occurrence')::uuid),
  1::bigint,
  'a ocorrencia tocada continua existindo depois da edicao que a deixa para tras'
);

-- Trocar para recorrencia unica substitui o objeto inteiro: os dias da semana
-- da versao anterior nao podem sobrar.
select is(
  public.apply_task_edit(
    'b1000000-1111-4000-8000-000000000002',
    'b2000000-1111-4000-8000-000000000009',
    jsonb_build_object(
      'recurrence',
      jsonb_build_object('kind', 'single', 'dueDate', (test_edit_mon2() + 1)::text)
    ),
    '{}'::date[],
    '{}'::date[],
    '{}'::uuid[]
  ) ->> 'versionNumber',
  '5',
  'edicao para recorrencia unica cria a versao 5'
);

select is(
  public.get_task_edit('b1000000-1111-4000-8000-000000000002')
    -> 'version' -> 'recurrence' ->> 'weekdays',
  null::text,
  'recorrencia unica limpa os dias da semana da versao anterior'
);

-- ---------------------------------------------------------------------------
-- archive_task: para a geracao futura, preserva as futuras ja geradas
-- ---------------------------------------------------------------------------

select is(
  public.archive_task('b1000000-1111-4000-8000-000000000002') ->> 'changed',
  'true',
  'archive_task arquiva a tarefa'
);

select is(
  (select t.archived_at is not null from public.task_templates t
   where t.id = 'b1000000-1111-4000-8000-000000000002'),
  true,
  'archived_at fica preenchido'
);

select is(
  public.archive_task('b1000000-1111-4000-8000-000000000002') ->> 'changed',
  'false',
  'arquivar de novo nao muda nada'
);

select is(
  public.apply_generation_plan(
    'c1111111-1111-4000-8000-000000000001', 'template',
    'b1000000-1111-4000-8000-000000000002',
    array[test_edit_mon1()], '{}'::date[], '{}'::uuid[]
  ),
  jsonb_build_object('created', 0, 'updated', 0, 'removed', 0),
  'tarefa arquivada nao gera ocorrencia nova'
);

select is(
  (select count(*) from public.occurrences o
   where o.template_id = 'b1000000-1111-4000-8000-000000000002'),
  2::bigint,
  'as ocorrencias futuras ja geradas ficam depois do arquivamento'
);

select throws_ok(
  $$select public.apply_task_edit(
      'b1000000-1111-4000-8000-000000000002',
      'b2000000-1111-4000-8000-000000000007',
      '{"title":"Nao pode"}'::jsonb,
      '{}'::date[], '{}'::date[], '{}'::uuid[]
    )$$,
  'P0001', 'INVALID_COMMAND',
  'editar tarefa arquivada devolve INVALID_COMMAND'
);

-- ---------------------------------------------------------------------------
-- create_choice_group
-- ---------------------------------------------------------------------------

select throws_ok(
  $$select public.create_choice_group(
      'b3000000-1111-4000-8000-000000000001',
      'c1111111-1111-4000-8000-000000000001',
      '{}'::uuid[],
      'weekly', null, array['mon'], null, test_edit_mon1(), null
    )$$,
  'P0001', 'INVALID_CHOICE_GROUP',
  'grupo sem opcao devolve INVALID_CHOICE_GROUP'
);

select throws_ok(
  $$select public.create_choice_group(
      'b3000000-1111-4000-8000-000000000001',
      'c1111111-1111-4000-8000-000000000001',
      array[
        'a1000000-1111-4000-8000-000000000011',
        'a1000000-1111-4000-8000-000000000012',
        'a1000000-1111-4000-8000-000000000013',
        'a1000000-1111-4000-8000-000000000014'
      ]::uuid[],
      'weekly', null, array['mon'], null, test_edit_mon1(), null
    )$$,
  'P0001', 'INVALID_CHOICE_GROUP',
  'grupo com quatro opcoes devolve INVALID_CHOICE_GROUP'
);

select throws_ok(
  $$select public.create_choice_group(
      'b3000000-1111-4000-8000-000000000001',
      'c1111111-1111-4000-8000-000000000001',
      array[
        'a1000000-1111-4000-8000-000000000011',
        'a1000000-1111-4000-8000-000000000011'
      ]::uuid[],
      'weekly', null, array['mon'], null, test_edit_mon1(), null
    )$$,
  'P0001', 'INVALID_CHOICE_GROUP',
  'opcoes repetidas devolvem INVALID_CHOICE_GROUP'
);

select throws_ok(
  $$select public.create_choice_group(
      'b3000000-1111-4000-8000-000000000001',
      'c1111111-1111-4000-8000-000000000001',
      array['a1000000-1111-4000-8000-000000000015']::uuid[],
      'weekly', null, array['mon'], null, test_edit_mon1(), null
    )$$,
  'P0001', 'INVALID_CHOICE_GROUP',
  'opcao de outra familia devolve INVALID_CHOICE_GROUP'
);

select throws_ok(
  $$select public.create_choice_group(
      'b3000000-1111-4000-8000-000000000001',
      'c1111111-1111-4000-8000-000000000001',
      array['a1000000-1111-4000-8000-000000000011']::uuid[],
      'weekly', null, '{}'::text[], null, test_edit_mon1(), null
    )$$,
  'P0001', 'INVALID_RECURRENCE',
  'recorrencia invalida do grupo devolve INVALID_RECURRENCE'
);

select is(
  public.create_choice_group(
    'b3000000-1111-4000-8000-000000000001',
    'c1111111-1111-4000-8000-000000000001',
    array[
      'a1000000-1111-4000-8000-000000000011',
      'a1000000-1111-4000-8000-000000000012'
    ]::uuid[],
    'weekly', null, array['mon'], null, test_edit_mon1(), null
  ) ->> 'changed',
  'true',
  'grupo com duas opcoes e criado'
);

select is(
  (select count(*) from public.choice_groups g
   where g.id = 'b3000000-1111-4000-8000-000000000001'),
  1::bigint,
  'existe um grupo para o create'
);

select is(
  (select count(*) from public.choice_group_options o
   where o.group_id = 'b3000000-1111-4000-8000-000000000001'),
  2::bigint,
  'o grupo tem as duas opcoes'
);

select is(
  public.create_choice_group(
    'b3000000-1111-4000-8000-000000000001',
    'c1111111-1111-4000-8000-000000000001',
    array[
      'a1000000-1111-4000-8000-000000000011',
      'a1000000-1111-4000-8000-000000000012'
    ]::uuid[],
    'weekly', null, array['mon'], null, test_edit_mon1(), null
  ) ->> 'changed',
  'false',
  'reenviar o grupo nao duplica'
);

select is(
  (select count(*) from public.choice_groups g
   where g.id = 'b3000000-1111-4000-8000-000000000001'),
  1::bigint,
  'o reenvio do grupo nao cria outro'
);

set constraints all immediate;
set constraints all deferred;

-- ---------------------------------------------------------------------------
-- Papel negado: crianca nao executa nenhuma das cinco funcoes
-- ---------------------------------------------------------------------------

reset role;
select test_edit_auth('33333333-1111-4000-8000-000000000001', 'child');
set local role authenticated;

select throws_ok(
  $$select public.create_task(
      'b1000000-1111-4000-8000-000000000020',
      'b2000000-1111-4000-8000-000000000020',
      'c1111111-1111-4000-8000-000000000001',
      'X', 'x', 'x', 'fixed',
      'weekly', null, array['mon'], null, test_edit_mon1(), null, false, 0, null,
      '[{"kind":"checklist","title":"X","items":[{"id":"i1","label":"Y"}]}]'::jsonb
    )$$,
  'P0001', 'ROLE_NOT_ALLOWED',
  'crianca nao executa create_task'
);

select throws_ok(
  $$select public.apply_task_edit(
      'b1000000-1111-4000-8000-000000000001',
      'b2000000-1111-4000-8000-000000000021',
      '{}'::jsonb, '{}'::date[], '{}'::date[], '{}'::uuid[]
    )$$,
  'P0001', 'ROLE_NOT_ALLOWED',
  'crianca nao executa apply_task_edit'
);

select throws_ok(
  $$select public.archive_task('b1000000-1111-4000-8000-000000000001')$$,
  'P0001', 'ROLE_NOT_ALLOWED',
  'crianca nao executa archive_task'
);

select throws_ok(
  $$select public.create_choice_group(
      'b3000000-1111-4000-8000-000000000002',
      'c1111111-1111-4000-8000-000000000001',
      array['a1000000-1111-4000-8000-000000000011']::uuid[],
      'weekly', null, array['mon'], null, test_edit_mon1(), null
    )$$,
  'P0001', 'ROLE_NOT_ALLOWED',
  'crianca nao executa create_choice_group'
);

select throws_ok(
  $$select public.get_task_edit('b1000000-1111-4000-8000-000000000001')$$,
  'P0001', 'ROLE_NOT_ALLOWED',
  'crianca nao executa get_task_edit'
);

-- ---------------------------------------------------------------------------
-- Outra familia: nenhuma funcao atravessa o escopo
-- ---------------------------------------------------------------------------

reset role;
select test_edit_auth('55555555-1111-4000-8000-000000000001', 'parent');
set local role authenticated;

select throws_ok(
  $$select public.create_task(
      'b1000000-1111-4000-8000-000000000030',
      'b2000000-1111-4000-8000-000000000030',
      'c1111111-1111-4000-8000-000000000001',
      'X', 'x', 'x', 'fixed',
      'weekly', null, array['mon'], null, test_edit_mon1(), null, false, 0, null,
      '[{"kind":"checklist","title":"X","items":[{"id":"i1","label":"Y"}]}]'::jsonb
    )$$,
  'P0001', 'FAMILY_MISMATCH',
  'responsavel de outra familia nao cria para a crianca'
);

select throws_ok(
  $$select public.apply_task_edit(
      'b1000000-1111-4000-8000-000000000001',
      'b2000000-1111-4000-8000-000000000031',
      '{}'::jsonb, '{}'::date[], '{}'::date[], '{}'::uuid[]
    )$$,
  'P0001', 'TASK_NOT_FOUND',
  'responsavel de outra familia nao edita a tarefa'
);

select throws_ok(
  $$select public.archive_task('b1000000-1111-4000-8000-000000000001')$$,
  'P0001', 'TASK_NOT_FOUND',
  'responsavel de outra familia nao arquiva a tarefa'
);

select throws_ok(
  $$select public.create_choice_group(
      'b3000000-1111-4000-8000-000000000003',
      'c1111111-1111-4000-8000-000000000001',
      array['a1000000-1111-4000-8000-000000000011']::uuid[],
      'weekly', null, array['mon'], null, test_edit_mon1(), null
    )$$,
  'P0001', 'FAMILY_MISMATCH',
  'responsavel de outra familia nao cria grupo para a crianca'
);

select throws_ok(
  $$select public.get_task_edit('b1000000-1111-4000-8000-000000000001')$$,
  'P0001', 'TASK_NOT_FOUND',
  'responsavel de outra familia nao le a tarefa'
);

-- ---------------------------------------------------------------------------
-- Anonimo: sem EXECUTE, nem chega a regra de papel
-- ---------------------------------------------------------------------------

reset role;
select set_config(
  'request.jwt.claims', jsonb_build_object('role', 'anon')::text, true
);
set local role anon;

select throws_ok(
  $$select public.get_task_edit('b1000000-1111-4000-8000-000000000001')$$,
  '42501', null,
  'anon nao executa get_task_edit'
);

reset role;

select * from finish();
rollback;
