-- Etapa 4, passo 10 (0017): reset de PIN / revogacao de convite pendente.
-- Fixtures como postgres; chamadas como service_role; termina em rollback.

begin;
select plan(37);

select set_config('test.salt1',  encode(repeat('11',16)::bytea,'hex'), true); -- not used
-- usa bytea direto nas chamadas

-- ---------------------------------------------------------------------------
-- Catalogo
-- ---------------------------------------------------------------------------

select ok(to_regprocedure('public.reset_child_pin(uuid,uuid,bytea,bytea,integer)') is not null, 'reset_child_pin existe');
select ok(to_regprocedure('public.revoke_child_pending_invite(uuid,uuid)') is not null, 'revoke_child_pending_invite existe');
select ok((select prosecdef from pg_proc where oid = to_regprocedure('public.reset_child_pin(uuid,uuid,bytea,bytea,integer)')), 'reset_child_pin e SECURITY DEFINER');
select ok((select prosecdef from pg_proc where oid = to_regprocedure('public.revoke_child_pending_invite(uuid,uuid)')), 'revoke_child_pending_invite e SECURITY DEFINER');
select ok((select coalesce(proconfig,'{}') @> array['search_path=""']::text[] from pg_proc where oid = to_regprocedure('public.reset_child_pin(uuid,uuid,bytea,bytea,integer)')), 'reset_child_pin search_path vazio');
select ok((select coalesce(proconfig,'{}') @> array['search_path=""']::text[] from pg_proc where oid = to_regprocedure('public.revoke_child_pending_invite(uuid,uuid)')), 'revoke_child_pending_invite search_path vazio');
select ok((select pg_get_userbyid(proowner) = 'postgres' from pg_proc where oid = to_regprocedure('public.reset_child_pin(uuid,uuid,bytea,bytea,integer)')), 'reset_child_pin dona postgres');
select ok((select pg_get_userbyid(proowner) = 'postgres' from pg_proc where oid = to_regprocedure('public.revoke_child_pending_invite(uuid,uuid)')), 'revoke_child_pending_invite dona postgres');
select ok(has_function_privilege('service_role', 'public.reset_child_pin(uuid,uuid,bytea,bytea,integer)', 'EXECUTE'), 'service_role executa reset_child_pin');
select ok(has_function_privilege('service_role', 'public.revoke_child_pending_invite(uuid,uuid)', 'EXECUTE'), 'service_role executa revoke_child_pending_invite');
select ok(not has_function_privilege('anon', 'public.reset_child_pin(uuid,uuid,bytea,bytea,integer)', 'EXECUTE')
      and not has_function_privilege('authenticated', 'public.reset_child_pin(uuid,uuid,bytea,bytea,integer)', 'EXECUTE')
      and not has_function_privilege('anon', 'public.revoke_child_pending_invite(uuid,uuid)', 'EXECUTE')
      and not has_function_privilege('authenticated', 'public.revoke_child_pending_invite(uuid,uuid)', 'EXECUTE'), 'anon/authenticated nao executam RPCs do passo 10');

select has_table('private'::name, 'guardian_audit'::name, 'tabela private.guardian_audit existe');
select ok((select relrowsecurity from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='private' and c.relname='guardian_audit'), 'guardian_audit tem RLS');
select ok((select relforcerowsecurity from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='private' and c.relname='guardian_audit'), 'guardian_audit tem FORCE RLS');

-- ---------------------------------------------------------------------------
-- Fixtures
-- ---------------------------------------------------------------------------

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, created_at, updated_at)
values
  ('a0000000-0000-4000-8000-000000000001','00000000-0000-0000-0000-000000000000','authenticated','authenticated','p1-0017@example.test','',now(),now()),
  ('a0000000-0000-4000-8000-000000000002','00000000-0000-0000-0000-000000000000','authenticated','authenticated','p2-0017@example.test','',now(),now()),
  ('a0000000-0000-4000-8000-000000000099','00000000-0000-0000-0000-000000000000','authenticated','authenticated','child-0017@example.test','',now(),now());

insert into public.families (id, name, time_zone)
values
  ('f0000000-0000-4000-8000-000000000001','Familia 17A','America/Sao_Paulo'),
  ('f0000000-0000-4000-8000-000000000002','Familia 17B','America/Sao_Paulo');

insert into public.children (id, family_id, display_name)
values
  ('c0000000-0000-4000-8000-000000000001','f0000000-0000-4000-8000-000000000001','Filho A'),
  ('c0000000-0000-4000-8000-000000000002','f0000000-0000-4000-8000-000000000002','Filho B'),
  ('c0000000-0000-4000-8000-000000000003','f0000000-0000-4000-8000-000000000001','Filho Arquivado');

update public.children set archived_at = now() where id = 'c0000000-0000-4000-8000-000000000003';

insert into public.profiles (id, user_id, family_id, role, display_name, child_id)
values
  ('b0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000001','f0000000-0000-4000-8000-000000000001','parent','Mae A',null),
  ('b0000000-0000-4000-8000-000000000002','a0000000-0000-4000-8000-000000000002','f0000000-0000-4000-8000-000000000002','parent','Mae B',null),
  ('b0000000-0000-4000-8000-000000000099','a0000000-0000-4000-8000-000000000099','f0000000-0000-4000-8000-000000000001','child','Filho A','c0000000-0000-4000-8000-000000000001');

insert into private.child_credentials (child_id, pin_salt, pin_hash, pin_iterations, failed_attempts, blocked_until)
values ('c0000000-0000-4000-8000-000000000001', decode(repeat('aa',16),'hex'), decode(repeat('bb',32),'hex'), 600000, 7, now() + interval '15 minutes');

insert into auth.sessions (id, user_id, created_at, updated_at)
values
  ('50000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000099', now(), now()),
  ('50000000-0000-4000-8000-000000000002','a0000000-0000-4000-8000-000000000099', now(), now());

insert into private.child_invites (id, family_id, child_id, token_hash, expires_at, used_at, revoked_at)
values
  ('10000000-0000-4000-8000-000000000001','f0000000-0000-4000-8000-000000000001','c0000000-0000-4000-8000-000000000001', encode(digest('pending-a','sha256'),'hex'), now()+interval '1 day', null, null),
  ('10000000-0000-4000-8000-000000000002','f0000000-0000-4000-8000-000000000001','c0000000-0000-4000-8000-000000000001', encode(digest('used-a','sha256'),'hex'), now()+interval '1 day', now(), null);

-- ---------------------------------------------------------------------------
-- Positivo: reset troca credencial, zera estado e revoga sessoes atomicamente
-- ---------------------------------------------------------------------------

set local role service_role;
select lives_ok(
  $$select public.reset_child_pin('a0000000-0000-4000-8000-000000000001','c0000000-0000-4000-8000-000000000001', decode(repeat('cc',16),'hex'), decode(repeat('dd',32),'hex'), 600000)$$,
  'responsavel da mesma familia reseta PIN'
);
reset role;

select ok((select pin_salt = decode(repeat('cc',16),'hex') from private.child_credentials where child_id='c0000000-0000-4000-8000-000000000001'), 'reset troca salt');
select ok((select pin_hash = decode(repeat('dd',32),'hex') from private.child_credentials where child_id='c0000000-0000-4000-8000-000000000001'), 'reset troca hash');
select ok((select failed_attempts = 0 from private.child_credentials where child_id='c0000000-0000-4000-8000-000000000001'), 'reset zera failed_attempts');
select ok((select blocked_until is null from private.child_credentials where child_id='c0000000-0000-4000-8000-000000000001'), 'reset zera blocked_until');
select ok((select count(*) = 0 from auth.sessions where user_id='a0000000-0000-4000-8000-000000000099'), 'reset apaga sessoes do usuario sintetico');
select ok((select count(*) = 1 from private.guardian_audit where action='pin_reset' and actor_profile_id='b0000000-0000-4000-8000-000000000001' and child_id='c0000000-0000-4000-8000-000000000001'), 'reset registra auditoria sem PIN');

-- ---------------------------------------------------------------------------
-- Convite: revoga so o pendente; aceito permanece; reconvite possivel
-- ---------------------------------------------------------------------------

set local role service_role;
select lives_ok(
  $$select public.revoke_child_pending_invite('a0000000-0000-4000-8000-000000000001','c0000000-0000-4000-8000-000000000001')$$,
  'responsavel revoga convite pendente'
);
reset role;

select ok((select revoked_at is not null from private.child_invites where id='10000000-0000-4000-8000-000000000001'), 'convite pendente marcado revoked_at');
select ok((select used_at is not null and revoked_at is null from private.child_invites where id='10000000-0000-4000-8000-000000000002'), 'convite ja aceito nao e alterado');
select ok((select count(*) = 1 from private.guardian_audit where action='invite_revoked' and child_id='c0000000-0000-4000-8000-000000000001'), 'revogacao registra auditoria');

-- revogar duas vezes seguidas: idempotente, mas apenas 1 linha de auditoria
set local role service_role;
select lives_ok(
  $$select public.revoke_child_pending_invite('a0000000-0000-4000-8000-000000000001','c0000000-0000-4000-8000-000000000001')$$,
  'segunda revogacao e idempotente (sem convite pendente)'
);
reset role;
select ok((select count(*) = 1 from private.guardian_audit where action='invite_revoked' and child_id='c0000000-0000-4000-8000-000000000001'), 'revogar duas vezes gera exatamente uma linha de auditoria');

-- reset nao impede reconvite depois (convite aceito segue; novo pendente pode existir)
insert into private.child_invites (id, family_id, child_id, token_hash, expires_at)
values ('10000000-0000-4000-8000-000000000003','f0000000-0000-4000-8000-000000000001','c0000000-0000-4000-8000-000000000001', encode(digest('new-after-reset','sha256'),'hex'), now()+interval '1 day');
select ok((select count(*) = 1 from private.child_invites where child_id='c0000000-0000-4000-8000-000000000001' and used_at is null and revoked_at is null), 'reconvite possivel apos reset (novo pendente existe)');

-- ---------------------------------------------------------------------------
-- Negativos: mesma mensagem NOT_ALLOWED
-- ---------------------------------------------------------------------------

set local role service_role;
select throws_ok(
  $$select public.reset_child_pin('a0000000-0000-4000-8000-000000000002','c0000000-0000-4000-8000-000000000001', decode(repeat('ee',16),'hex'), decode(repeat('ff',32),'hex'), 600000)$$,
  'P0001','NOT_ALLOWED','responsavel de outra familia nao reseta');
select throws_ok(
  $$select public.reset_child_pin('a0000000-0000-4000-8000-000000000001','c0000000-0000-4000-8000-000000000002', decode(repeat('ee',16),'hex'), decode(repeat('ff',32),'hex'), 600000)$$,
  'P0001','NOT_ALLOWED','crianca de outra familia nao reseta');
select throws_ok(
  $$select public.reset_child_pin('a0000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000000', decode(repeat('ee',16),'hex'), decode(repeat('ff',32),'hex'), 600000)$$,
  'P0001','NOT_ALLOWED','crianca inexistente nao reseta');
select throws_ok(
  $$select public.reset_child_pin('a0000000-0000-4000-8000-000000000001','c0000000-0000-4000-8000-000000000003', decode(repeat('ee',16),'hex'), decode(repeat('ff',32),'hex'), 600000)$$,
  'P0001','NOT_ALLOWED','crianca arquivada nao reseta');
select throws_ok(
  $$select public.revoke_child_pending_invite('a0000000-0000-4000-8000-000000000002','c0000000-0000-4000-8000-000000000001')$$,
  'P0001','NOT_ALLOWED','responsavel de outra familia nao revoga convite');
select throws_ok(
  $$select public.revoke_child_pending_invite('a0000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000000')$$,
  'P0001','NOT_ALLOWED','crianca inexistente nao revoga convite');
reset role;

-- estado nao mudou apos negativos
select ok((select pin_hash = decode(repeat('dd',32),'hex') from private.child_credentials where child_id='c0000000-0000-4000-8000-000000000001'), 'negativos nao alteram credencial');

-- ---------------------------------------------------------------------------
-- Auditoria imutavel
-- ---------------------------------------------------------------------------

select throws_ok(
  $$update private.guardian_audit set action='x' where action='pin_reset'$$,
  'P0001','AUDIT_IMMUTABLE','auditoria nao aceita UPDATE');
select throws_ok(
  $$delete from private.guardian_audit where action='pin_reset'$$,
  'P0001','AUDIT_IMMUTABLE','auditoria nao aceita DELETE');

select * from finish();
rollback;
