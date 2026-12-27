-- Etapa 9 (0025): RPCs de preferencias, quem edita o que e herdanca no create_child.
-- Fixtures como postgres; termina em rollback.

begin;
select plan(28);

create or replace function test_pref_as_parent_a()
returns void language sql as $$
  select set_config('request.jwt.claim.role', 'authenticated', true);
  select set_config('request.jwt.claims', jsonb_build_object(
    'role', 'authenticated',
    'sub', '11111111-1111-4111-8111-111111111111',
    'app_metadata', jsonb_build_object('role', 'parent')
  )::text, true);
  set local role authenticated;
$$;

create or replace function test_pref_as_parent_b()
returns void language sql as $$
  select set_config('request.jwt.claim.role', 'authenticated', true);
  select set_config('request.jwt.claims', jsonb_build_object(
    'role', 'authenticated',
    'sub', '55555555-5555-4555-8555-555555555555',
    'app_metadata', jsonb_build_object('role', 'parent')
  )::text, true);
  set local role authenticated;
$$;

create or replace function test_pref_as_child_a1()
returns void language sql as $$
  select set_config('request.jwt.claim.role', 'authenticated', true);
  select set_config('request.jwt.claims', jsonb_build_object(
    'role', 'authenticated',
    'sub', '33333333-3333-4333-8333-333333333333',
    'app_metadata', jsonb_build_object('role', 'child')
  )::text, true);
  set local role authenticated;
$$;

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, created_at, updated_at)
values
  ('11111111-1111-4111-8111-111111111111', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'p-a-pref@example.test', '', now(), now()),
  ('55555555-5555-4555-8555-555555555555', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'p-b-pref@example.test', '', now(), now()),
  ('33333333-3333-4333-8333-333333333333', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'c-a1-pref@example.test', '', now(), now()),
  ('44444444-4444-4444-8444-444444444444', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'c-a2-pref@example.test', '', now(), now()),
  ('66666666-6666-4666-8666-666666666666', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'p-a2-pref@example.test', '', now(), now());

insert into public.families (id, name, time_zone)
values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Familia A', 'America/Sao_Paulo'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'Familia B', 'America/Sao_Paulo');

insert into public.children (id, family_id, display_name)
values
  ('c1111111-1111-4111-8111-111111111111', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Filha A1'),
  ('c2222222-2222-4222-8222-222222222222', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Filho A2'),
  ('c3333333-3333-4333-8333-333333333333', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'Filha B');

insert into public.profiles (id, user_id, family_id, role, display_name, child_id)
values
  ('11111111-1111-4111-8111-111111111111', '11111111-1111-4111-8111-111111111111',
   'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'parent', 'Mae A', null),
  ('55555555-5555-4555-8555-555555555555', '55555555-5555-4555-8555-555555555555',
   'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'parent', 'Mae B', null),
  ('33333333-3333-4333-8333-333333333333', '33333333-3333-4333-8333-333333333333',
   'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'child', 'Filha A1',
   'c1111111-1111-4111-8111-111111111111'),
  ('44444444-4444-4444-8444-444444444444', '44444444-4444-4444-8444-444444444444',
   'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'child', 'Filho A2',
   'c2222222-2222-4222-8222-222222222222'),
  ('66666666-6666-4666-8666-666666666666', '66666666-6666-4666-8666-666666666666',
   'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'parent', 'Pai A', null);

insert into public.preferences (id, family_id, profile_id, updated_by)
values
  ('d1000000-0000-4000-8000-000000000001', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', null,
   '11111111-1111-4111-8111-111111111111'),
  ('d1000000-0000-4000-8000-000000000002', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
   '33333333-3333-4333-8333-333333333333', '11111111-1111-4111-8111-111111111111'),
  ('d1000000-0000-4000-8000-000000000003', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
   '44444444-4444-4444-8444-444444444444', '11111111-1111-4111-8111-111111111111'),
  ('d1000000-0000-4000-8000-000000000004', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', null,
   '55555555-5555-4555-8555-555555555555'),
  ('d1000000-0000-4000-8000-000000000005', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
   '66666666-6666-4666-8666-666666666666', '66666666-6666-4666-8666-666666666666');

-- 1-5: responsavel edita padrao, filho e a si; valida allowlist e dominio.
select test_pref_as_parent_a();

select is(
  (select public.update_preferences(null, '{"fontSizeLevel": 3, "soundsEnabled": true}'::jsonb)
     ->> 'fontSizeLevel'),
  '3',
  'responsavel altera o padrao da familia'
);

select is(
  (select public.update_preferences(
      '33333333-3333-4333-8333-333333333333',
      '{"contrast": "high", "complexity": "simple"}'::jsonb) ->> 'contrast'),
  'high',
  'responsavel altera preferencias do proprio filho'
);

select is(
  (select public.update_preferences(null, '{}'::jsonb) ->> 'schemaVersion'),
  '1',
  'resposta traz schemaVersion 1'
);

select throws_ok(
  $$select public.update_preferences('55555555-5555-4555-8555-555555555555', '{"theme": "dark"}'::jsonb)$$,
  'P0001', 'ROLE_NOT_ALLOWED',
  'responsavel nao edita perfil de outra familia'
);

select throws_ok(
  $$select public.update_preferences(null, '{"schemaVersion": 9}'::jsonb)$$,
  'P0001', 'INVALID_PREFERENCE',
  'schemaVersion nao e editavel pelo cliente'
);
select throws_ok(
  $$select public.update_preferences('66666666-6666-4666-8666-666666666666', '{"theme": "dark"}'::jsonb)$$,
  'P0001', 'ROLE_NOT_ALLOWED',
  'responsavel nao edita preferencias de outro responsavel da mesma familia'
);
select throws_ok(
  $$select public.set_family_default('66666666-6666-4666-8666-666666666666')$$,
  'P0001', 'ROLE_NOT_ALLOWED',
  'responsavel nao promove preferencias de outro responsavel a padrao da familia'
);

-- 6-9: validacao de tipos e enums.
select throws_ok(
  $$select public.update_preferences(null, '{"fontSizeLevel": 9}'::jsonb)$$,
  'P0001', 'INVALID_PREFERENCE',
  'nivel de fonte fora de 1..4 e rejeitado'
);
select throws_ok(
  $$select public.update_preferences(null, '{"contrast": "ultra"}'::jsonb)$$,
  'P0001', 'INVALID_PREFERENCE',
  'contraste fora do dominio e rejeitado'
);
select throws_ok(
  $$select public.update_preferences(null, '{"soundsEnabled": "sim"}'::jsonb)$$,
  'P0001', 'INVALID_PREFERENCE',
  'soundsEnabled exige booleano'
);
select throws_ok(
  $$select public.update_preferences(null, '[]'::jsonb)$$,
  'P0001', 'INVALID_PREFERENCE',
  'patch deve ser objeto JSON'
);

-- 10-15: crianca so edita tema, sons (se permitido) e modo calmo.
select test_pref_as_child_a1();

select is(
  (select public.update_preferences(
      '33333333-3333-4333-8333-333333333333',
      '{"theme": "dark", "calmMode": true, "soundsEnabled": true}'::jsonb) ->> 'theme'),
  'dark',
  'crianca edita tema, modo calmo e liga som quando o responsavel permitiu'
);

select throws_ok(
  $$select public.update_preferences('33333333-3333-4333-8333-333333333333', '{"contrast": "high"}'::jsonb)$$,
  'P0001', 'INVALID_PREFERENCE',
  'crianca nao altera contraste'
);

select throws_ok(
  $$select public.update_preferences('33333333-3333-4333-8333-333333333333', '{"fontSizeLevel": 4}'::jsonb)$$,
  'P0001', 'INVALID_PREFERENCE',
  'crianca nao altera tamanho da fonte'
);

select throws_ok(
  $$select public.update_preferences('44444444-4444-4444-8444-444444444444', '{"theme": "light"}'::jsonb)$$,
  'P0001', 'ROLE_NOT_ALLOWED',
  'crianca nao edita preferencias do irmao'
);

select throws_ok(
  $$select public.update_preferences(null, '{"theme": "light"}'::jsonb)$$,
  'P0001', 'ROLE_NOT_ALLOWED',
  'crianca nao edita o padrao da familia'
);

-- 16: crianca nao liga som se o padrao da familia desligou.
select test_pref_as_parent_a();
select is(
  (select public.update_preferences(null, '{"soundsEnabled": false}'::jsonb) ->> 'soundsEnabled'),
  'false',
  'responsavel desliga sons no padrao da familia'
);
select test_pref_as_child_a1();
select throws_ok(
  $$select public.update_preferences('33333333-3333-4333-8333-333333333333', '{"soundsEnabled": true}'::jsonb)$$,
  'P0001', 'ROLE_NOT_ALLOWED',
  'crianca nao liga som quando o responsavel desligou'
);

-- 17-20: copy_preferences e set_family_default, somente responsavel da familia.
select test_pref_as_parent_a();
select is(
  (select public.copy_preferences(
      '33333333-3333-4333-8333-333333333333',
      '44444444-4444-4444-8444-444444444444') ->> 'calmMode'),
  'true',
  'responsavel copia preferencias entre filhos da mesma familia'
);
select throws_ok(
  $$select public.copy_preferences(
      '33333333-3333-4333-8333-333333333333',
      '33333333-3333-4333-8333-333333333333')$$,
  'P0001', 'INVALID_PREFERENCE',
  'origem e destino iguais sao rejeitados'
);
select throws_ok(
  $$select public.copy_preferences(null, '55555555-5555-4555-8555-555555555555')$$,
  'P0001', 'ROLE_NOT_ALLOWED',
  'destino fora da familia e rejeitado'
);
select is(
  (select public.set_family_default('33333333-3333-4333-8333-333333333333') ->> 'contrast'),
  'high',
  'set_family_default promove preferencias da crianca a padrao da familia'
);

-- 21: crianca nao copia preferencias.
select test_pref_as_child_a1();
select throws_ok(
  $$select public.copy_preferences(null, '44444444-4444-4444-8444-444444444444')$$,
  'P0001', 'ROLE_NOT_ALLOWED',
  'crianca nao executa copy_preferences'
);

-- 22-23: crianca nova herda o padrao da familia.
select test_pref_as_parent_a();
select lives_ok(
  $$select public.create_child('Filho Novo')$$,
  'responsavel cria crianca nova'
);
select is(
  (select p.contrast from public.preferences p
    join public.profiles pr on pr.id = p.profile_id
   where pr.display_name = 'Filho Novo'),
  'high',
  'crianca nova herda o padrao da familia'
);

-- 24-26: anon nao executa nenhuma RPC de preferencias.
set local role anon;
select throws_ok(
  $$select public.update_preferences(null, '{"theme": "dark"}'::jsonb)$$,
  '42501', null,
  'anon nao executa update_preferences'
);
select throws_ok(
  $$select public.copy_preferences(null, '33333333-3333-4333-8333-333333333333')$$,
  '42501', null,
  'anon nao executa copy_preferences'
);
select throws_ok(
  $$select public.set_family_default('33333333-3333-4333-8333-333333333333')$$,
  '42501', null,
  'anon nao executa set_family_default'
);

select * from finish();
rollback;
