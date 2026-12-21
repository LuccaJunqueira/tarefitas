-- Etapa 4, passo 4 (0012): convites da crianca, credencial do PIN e a ACL
-- normalizada de `public`. Fixtures como postgres; termina em rollback.

begin;
select plan(25);

-- ---------------------------------------------------------------------------
-- Catalogo: colunas, indices, chaves, RLS e ausencia de policy
-- ---------------------------------------------------------------------------

select has_column(
  'private', 'child_invites', 'revoked_at',
  'child_invites ganhou revoked_at'
);

select ok(
  (
    select i.indisunique and i.indpred is not null
    from pg_index i
    join pg_class c on c.oid = i.indexrelid
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'private'
      and c.relname = 'child_invites_one_pending_idx'
  ),
  'child_invites_one_pending_idx e unico e parcial'
);

select has_pk('private', 'child_credentials', 'child_credentials tem PK');
select has_pk('private', 'guardian_invites', 'guardian_invites tem PK');
select ok(
  (
    select i.indisunique
    from pg_index i
    join pg_class c on c.oid = i.indexrelid
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'private'
      and c.relname = 'guardian_invites_token_hash_key'
  ),
  'guardian_invites.token_hash tem restricao unica'
);

select ok(
  (select c.relrowsecurity from pg_class c where c.oid = 'private.child_credentials'::regclass),
  'RLS ativa em private.child_credentials'
);
select ok(
  (select c.relrowsecurity from pg_class c where c.oid = 'private.guardian_invites'::regclass),
  'RLS ativa em private.guardian_invites'
);
select is(
  (
    select count(*)
    from pg_policies
    where schemaname = 'private'
      and tablename in ('child_invites', 'child_credentials', 'guardian_invites', 'approval_audits')
  ),
  0::bigint,
  'nenhuma tabela de private tem policy (nega tudo)'
);

-- ---------------------------------------------------------------------------
-- Fixtures: uma familia e uma crianca
-- ---------------------------------------------------------------------------

insert into public.families (id, name)
values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Familia A');

insert into public.children (id, family_id, display_name)
values (
  'c1111111-1111-4111-8111-111111111111',
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  'Filha A1'
);

-- ---------------------------------------------------------------------------
-- Convite da crianca: um pendente por crianca; historico se acumula
-- ---------------------------------------------------------------------------

select lives_ok(
  $$
    insert into private.child_invites (id, family_id, child_id, token_hash, expires_at)
    values (
      '10000000-0000-4000-8000-000000000001',
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      'c1111111-1111-4111-8111-111111111111',
      'hash-1',
      now() + interval '48 hours'
    )
  $$,
  'primeiro convite pendente entra'
);

select throws_ok(
  $$
    insert into private.child_invites (id, family_id, child_id, token_hash, expires_at)
    values (
      '10000000-0000-4000-8000-000000000002',
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      'c1111111-1111-4111-8111-111111111111',
      'hash-2',
      now() + interval '48 hours'
    )
  $$,
  '23505',
  null,
  'segundo convite pendente para a mesma crianca e recusado'
);

update private.child_invites
set revoked_at = now()
where id = '10000000-0000-4000-8000-000000000001';

select lives_ok(
  $$
    insert into private.child_invites (id, family_id, child_id, token_hash, expires_at)
    values (
      '10000000-0000-4000-8000-000000000002',
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      'c1111111-1111-4111-8111-111111111111',
      'hash-2',
      now() + interval '48 hours'
    )
  $$,
  'depois de revogar o primeiro, o segundo pendente entra'
);

insert into private.child_invites (id, family_id, child_id, token_hash, expires_at, used_at)
values (
  '10000000-0000-4000-8000-000000000003',
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  'c1111111-1111-4111-8111-111111111111',
  'hash-3',
  now() + interval '48 hours',
  now()
);

update private.child_invites
set used_at = now()
where id = '10000000-0000-4000-8000-000000000002';

select lives_ok(
  $$
    insert into private.child_invites (id, family_id, child_id, token_hash, expires_at)
    values (
      '10000000-0000-4000-8000-000000000004',
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      'c1111111-1111-4111-8111-111111111111',
      'hash-4',
      now() + interval '48 hours'
    )
  $$,
  'convite usado nao bloqueia um novo pendente (historico)'
);

-- ---------------------------------------------------------------------------
-- Convite de responsavel: varios pendentes por familia; token unico
-- ---------------------------------------------------------------------------

insert into private.guardian_invites (id, family_id, token_hash, expires_at)
values
  ('20000000-0000-4000-8000-000000000001', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
   'guardian-1', now() + interval '48 hours'),
  ('20000000-0000-4000-8000-000000000002', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
   'guardian-2', now() + interval '48 hours');

select is(
  (
    select count(*)
    from private.guardian_invites
    where family_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
      and used_at is null
      and revoked_at is null
  ),
  2::bigint,
  'dois convites de responsavel pendentes convivem na mesma familia'
);

select throws_ok(
  $$
    insert into private.guardian_invites (id, family_id, token_hash, expires_at)
    values (
      '20000000-0000-4000-8000-000000000003',
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      'guardian-1',
      now() + interval '48 hours'
    )
  $$,
  '23505',
  null,
  'token de responsavel repetido e recusado'
);

-- ---------------------------------------------------------------------------
-- Credencial do PIN: uma por crianca e iteracoes dentro da faixa
-- ---------------------------------------------------------------------------

select lives_ok(
  $$
    insert into private.child_credentials (child_id, pin_salt, pin_hash)
    values (
      'c1111111-1111-4111-8111-111111111111',
      decode(repeat('aa', 16), 'hex'),
      decode(repeat('bb', 32), 'hex')
    )
  $$,
  'credencial valida entra para a crianca'
);

select throws_ok(
  $$
    insert into private.child_credentials (child_id, pin_salt, pin_hash)
    values (
      'c1111111-1111-4111-8111-111111111111',
      decode(repeat('cc', 16), 'hex'),
      decode(repeat('dd', 32), 'hex')
    )
  $$,
  '23505',
  null,
  'segunda credencial para a mesma crianca e recusada'
);

select throws_ok(
  $$
    update private.child_credentials
    set pin_iterations = 50000
    where child_id = 'c1111111-1111-4111-8111-111111111111'
  $$,
  '23514',
  null,
  'iteracoes abaixo da faixa sao recusadas'
);

-- ---------------------------------------------------------------------------
-- ACL: private inalcancavel pelos tres papeis
-- ---------------------------------------------------------------------------

select is_empty(
  $$
    select 1
    from unnest(array['child_invites', 'child_credentials', 'guardian_invites', 'approval_audits']) as t
    where has_table_privilege('anon', 'private.' || t, 'SELECT')
      or has_table_privilege('anon', 'private.' || t, 'INSERT')
      or has_table_privilege('anon', 'private.' || t, 'UPDATE')
      or has_table_privilege('anon', 'private.' || t, 'DELETE')
  $$,
  'anon nao tem privilegio nas tabelas de private'
);

select is_empty(
  $$
    select 1
    from unnest(array['child_invites', 'child_credentials', 'guardian_invites', 'approval_audits']) as t
    where has_table_privilege('authenticated', 'private.' || t, 'SELECT')
      or has_table_privilege('authenticated', 'private.' || t, 'INSERT')
      or has_table_privilege('authenticated', 'private.' || t, 'UPDATE')
      or has_table_privilege('authenticated', 'private.' || t, 'DELETE')
  $$,
  'authenticated nao tem privilegio nas tabelas de private'
);

select is_empty(
  $$
    select 1
    from unnest(array['child_invites', 'child_credentials', 'guardian_invites', 'approval_audits']) as t
    where has_table_privilege('service_role', 'private.' || t, 'SELECT')
      or has_table_privilege('service_role', 'private.' || t, 'INSERT')
      or has_table_privilege('service_role', 'private.' || t, 'UPDATE')
      or has_table_privilege('service_role', 'private.' || t, 'DELETE')
  $$,
  'service_role nao tem privilegio nas tabelas de private'
);

-- ---------------------------------------------------------------------------
-- ACL: public igual ao remoto
-- ---------------------------------------------------------------------------

select is_empty(
  $$
    select t
    from unnest(array[
      'families', 'children', 'profiles', 'preferences', 'notifications',
      'task_templates', 'task_versions', 'task_steps', 'choice_groups',
      'choice_group_options', 'occurrences', 'occurrence_steps',
      'occurrence_options', 'occurrence_events', 'point_ledger', 'child_balances'
    ]) as t
    where has_table_privilege('service_role', 'public.' || t, 'SELECT')
      or has_table_privilege('service_role', 'public.' || t, 'INSERT')
      or has_table_privilege('service_role', 'public.' || t, 'UPDATE')
      or has_table_privilege('service_role', 'public.' || t, 'DELETE')
  $$,
  'service_role nao tem CRUD direto em public'
);

select ok(
  has_table_privilege('service_role', 'public.families', 'TRUNCATE'),
  'service_role mantem TRUNCATE em public, como no remoto'
);

select is_empty(
  $$
    select t
    from unnest(array['families', 'children', 'profiles', 'child_balances']) as t
    where has_table_privilege('authenticated', 'public.' || t, 'INSERT')
      or has_table_privilege('authenticated', 'public.' || t, 'UPDATE')
      or has_table_privilege('authenticated', 'public.' || t, 'DELETE')
  $$,
  'authenticated nao escreve direto em public'
);

select is_empty(
  $$
    select t
    from unnest(array['families', 'children', 'profiles', 'child_balances']) as t
    where has_table_privilege('anon', 'public.' || t, 'SELECT')
  $$,
  'anon nao le public'
);

select is_empty(
  $$
    select t
    from unnest(array[
      'families', 'children', 'profiles', 'preferences', 'notifications',
      'task_templates', 'task_versions', 'task_steps', 'choice_groups',
      'choice_group_options', 'occurrences', 'occurrence_steps',
      'occurrence_options', 'occurrence_events', 'point_ledger', 'child_balances'
    ]) as t
    where not has_table_privilege('authenticated', 'public.' || t, 'SELECT')
  $$,
  'authenticated continua lendo os dezesseis objetos de public'
);

select * from finish();
rollback;
