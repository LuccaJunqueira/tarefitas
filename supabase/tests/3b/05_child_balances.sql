-- B3 (0010): saldo por crianca.
--
-- Fixtures como postgres; as consultas rodam como `authenticated`/`anon` e
-- terminam em rollback. A visao e `security_invoker`, entao cada papel so ve o
-- que a RLS de `children` e `point_ledger` permite.
--
-- Cobre: colunas expostas, security_invoker, GRANT de authenticated e recusa de
-- anon, saldo somado com lancamento negativo, crianca sem lancamento com zero,
-- pontos de responsavel fora da soma, isolamento entre familias, crianca vendo
-- so a si e ninguem mais.

begin;
select plan(13);

create function test_bal_auth(p_user uuid, p_role text) returns void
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
  ('81111111-1111-4111-8111-111111111111', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'parent-a-bal@example.test', '', now(), now()),
  ('82222222-2222-4222-8222-222222222222', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'child-a1-bal@example.test', '', now(), now()),
  ('83333333-3333-4333-8333-333333333333', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'child-a2-bal@example.test', '', now(), now()),
  ('84444444-4444-4444-8444-444444444444', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'parent-b-bal@example.test', '', now(), now()),
  ('85555555-5555-4555-8555-555555555555', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'child-b-bal@example.test', '', now(), now());

insert into public.families (id, name, time_zone)
values
  ('8a000000-0000-4000-8000-000000000001', 'Familia A saldo', 'America/Sao_Paulo'),
  ('8b000000-0000-4000-8000-000000000001', 'Familia B saldo', 'UTC');

insert into public.children (id, family_id, display_name)
values
  ('8c111111-1111-4111-8111-111111111111', '8a000000-0000-4000-8000-000000000001', 'Filha A1'),
  ('8c222222-2222-4222-8222-222222222222', '8a000000-0000-4000-8000-000000000001', 'Filho A2'),
  ('8cb00000-0000-4000-8000-000000000001', '8b000000-0000-4000-8000-000000000001', 'Filho B');

insert into public.profiles (id, user_id, family_id, role, display_name, child_id)
values
  ('81111111-1111-4111-8111-111111111111', '81111111-1111-4111-8111-111111111111',
   '8a000000-0000-4000-8000-000000000001', 'parent', 'Mae A', null),
  ('82222222-2222-4222-8222-222222222222', '82222222-2222-4222-8222-222222222222',
   '8a000000-0000-4000-8000-000000000001', 'child', 'Filha A1',
   '8c111111-1111-4111-8111-111111111111'),
  ('83333333-3333-4333-8333-333333333333', '83333333-3333-4333-8333-333333333333',
   '8a000000-0000-4000-8000-000000000001', 'child', 'Filho A2',
   '8c222222-2222-4222-8222-222222222222'),
  ('84444444-4444-4444-8444-444444444444', '84444444-4444-4444-8444-444444444444',
   '8b000000-0000-4000-8000-000000000001', 'parent', 'Mae B', null),
  ('85555555-5555-4555-8555-555555555555', '85555555-5555-4555-8555-555555555555',
   '8b000000-0000-4000-8000-000000000001', 'child', 'Filho B',
   '8cb00000-0000-4000-8000-000000000001');

-- Familia A: A1 com +40, -10 e +5 (saldo 35); A2 sem lancamento (saldo 0);
-- responsavel com parent_create, que nao pode entrar no saldo da crianca.
-- Familia B: crianca com +7.
insert into public.point_ledger (family_id, child_id, kind, amount, entry_key)
values
  ('8a000000-0000-4000-8000-000000000001', '8c111111-1111-4111-8111-111111111111',
   'adjustment', 40, 'test:balance:a1:adjust40'),
  ('8a000000-0000-4000-8000-000000000001', '8c111111-1111-4111-8111-111111111111',
   'store_spend', -10, 'test:balance:a1:spend10'),
  ('8a000000-0000-4000-8000-000000000001', '8c111111-1111-4111-8111-111111111111',
   'adjustment', 5, 'test:balance:a1:adjust5'),
  ('8b000000-0000-4000-8000-000000000001', '8cb00000-0000-4000-8000-000000000001',
   'adjustment', 7, 'test:balance:b:adjust7');

insert into public.point_ledger (family_id, profile_id, kind, amount, entry_key)
values (
  '8a000000-0000-4000-8000-000000000001', '81111111-1111-4111-8111-111111111111',
  'parent_create', 5, 'test:balance:a:parentcreate5'
);

-- ---------------------------------------------------------------------------
-- Forma da visao e privilegios
-- ---------------------------------------------------------------------------

select ok(
  (select 'security_invoker=true' = any(c.reloptions)
   from pg_class c
   where c.oid = 'public.child_balances'::regclass),
  'child_balances roda com security_invoker'
);

select is(
  (select array_agg(column_name::text order by ordinal_position)
   from information_schema.columns
   where table_schema = 'public'
     and table_name = 'child_balances'),
  array['family_id', 'child_id', 'balance'],
  'child_balances expoe so familia, crianca e saldo'
);

select ok(
  has_table_privilege('authenticated', 'public.child_balances', 'SELECT'),
  'authenticated le child_balances'
);

select ok(
  not has_table_privilege('anon', 'public.child_balances', 'SELECT'),
  'anon nao le child_balances'
);

-- ---------------------------------------------------------------------------
-- Responsavel A: as duas criancas da familia A
-- ---------------------------------------------------------------------------

select test_bal_auth('81111111-1111-4111-8111-111111111111', 'parent');
set local role authenticated;

select results_eq(
  $$select child_id, balance from public.child_balances order by child_id$$,
  $$values
      ('8c111111-1111-4111-8111-111111111111'::uuid, 35::bigint),
      ('8c222222-2222-4222-8222-222222222222'::uuid, 0::bigint)$$,
  'responsavel A ve as duas criancas com o saldo somado'
);

select is(
  (select sum(balance)::bigint from public.child_balances),
  35::bigint,
  'pontos de responsavel nao entram no saldo das criancas'
);

select is(
  (select sum(balance)::bigint from public.child_balances),
  (select coalesce(sum(l.amount), 0)::bigint
   from public.point_ledger l
   where l.child_id is not null),
  'saldo das criancas bate com a soma do livro-razao'
);

reset role;

-- ---------------------------------------------------------------------------
-- Crianca A1: so o proprio saldo
-- ---------------------------------------------------------------------------

select test_bal_auth('82222222-2222-4222-8222-222222222222', 'child');
set local role authenticated;

select results_eq(
  $$select child_id, balance from public.child_balances$$,
  $$values ('8c111111-1111-4111-8111-111111111111'::uuid, 35::bigint)$$,
  'crianca A1 ve so o proprio saldo'
);

reset role;

-- ---------------------------------------------------------------------------
-- Crianca A2: sem lancamento, saldo zero e nada da irma
-- ---------------------------------------------------------------------------

select test_bal_auth('83333333-3333-4333-8333-333333333333', 'child');
set local role authenticated;

select is(
  (select balance from public.child_balances),
  0::bigint,
  'crianca sem lancamento aparece com saldo zero'
);

select is(
  (select count(*)::integer from public.child_balances),
  1,
  'crianca A2 nao ve a irma'
);

reset role;

-- ---------------------------------------------------------------------------
-- Familia B: isolamento nos dois sentidos
-- ---------------------------------------------------------------------------

select test_bal_auth('84444444-4444-4444-8444-444444444444', 'parent');
set local role authenticated;

select results_eq(
  $$select child_id, balance from public.child_balances$$,
  $$values ('8cb00000-0000-4000-8000-000000000001'::uuid, 7::bigint)$$,
  'responsavel B ve so a crianca da familia B'
);

reset role;

select test_bal_auth('85555555-5555-4555-8555-555555555555', 'child');
set local role authenticated;

select is(
  (select balance from public.child_balances),
  7::bigint,
  'crianca B ve o proprio saldo'
);

reset role;

-- ---------------------------------------------------------------------------
-- Anonimo
-- ---------------------------------------------------------------------------

set local role anon;

select throws_ok(
  $$select * from public.child_balances$$,
  '42501', null,
  'anon nao consulta child_balances'
);

reset role;

select * from finish();
rollback;
