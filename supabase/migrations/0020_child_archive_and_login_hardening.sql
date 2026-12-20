-- Etapa 6 (acesso da crianca): arquivar/restaurar + endurecimento de login.
--
-- Decisoes (aprovadas, com "sim" explicito para ampliar CHECK):
-- - archive_child: operacao de seguranca. Na mesma transacao marca archived_at,
--   revoga convite pendente, apaga sessoes do usuario sintetico e grava auditoria.
--   Idempotente sem efeito real => mesma resposta, sem auditoria.
-- - restore_child: apenas limpa archived_at; NAO reativa convite nem sessoes.
--   Idempotente sem efeito real => mesma resposta, sem auditoria.
-- - guardian_audit.action ampliado para child_archived/child_restored.
-- - Hardening (condicao b): crianca arquivada/anonimizada nao pode iniciar/validar
--   login por PIN (begin/finish_child_login). Mantem service_role-only.
-- - Sem GRANT para anon; archive/restore apenas authenticated.

-- ---------------------------------------------------------------------------
-- Auditoria: amplia CHECK (sem tocar linhas existentes)
-- ---------------------------------------------------------------------------

alter table private.guardian_audit
  drop constraint guardian_audit_action_check;

alter table private.guardian_audit
  add constraint guardian_audit_action_check
  check (action in ('pin_reset', 'invite_revoked', 'child_archived', 'child_restored'));

-- ---------------------------------------------------------------------------
-- archive_child(p_child_id uuid)
-- ---------------------------------------------------------------------------

create function public.archive_child(p_child_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor_profile_id uuid;
  v_family_id uuid;
  v_child_user_id uuid;
  v_archived_at timestamptz;
begin
  if not app.is_parent() then
    perform private.raise_domain_error('ROLE_NOT_ALLOWED', 'apenas responsavel');
  end if;

  v_family_id := app.current_family_id();
  v_actor_profile_id := app.current_profile_id();
  if v_family_id is null or v_actor_profile_id is null or p_child_id is null then
    perform private.raise_domain_error('NOT_ALLOWED', 'operacao nao permitida');
  end if;

  -- trava a crianca da mesma familia (inclui ja arquivada para idempotencia sem oraculo)
  select c.archived_at
    into v_archived_at
  from public.children c
  where c.id = p_child_id
    and c.family_id = v_family_id
    and c.anonymized_at is null
  for update;

  if not found then
    perform private.raise_domain_error('NOT_ALLOWED', 'operacao nao permitida');
  end if;

  -- efeito real so quando ainda nao arquivada
  if v_archived_at is not null then
    return jsonb_build_object('childId', p_child_id, 'archived', true, 'changed', false);
  end if;

  select p.user_id
    into v_child_user_id
  from public.profiles p
  where p.child_id = p_child_id
    and p.family_id = v_family_id
    and p.role = 'child'
    and p.anonymized_at is null
  for update;

  update public.children
     set archived_at = now(),
         updated_at = now()
   where id = p_child_id
     and family_id = v_family_id
     and archived_at is null;

  if not found then
    -- corrida: outro ator arquivou entre o SELECT e o UPDATE
    return jsonb_build_object('childId', p_child_id, 'archived', true, 'changed', false);
  end if;

  update private.child_invites
     set revoked_at = now()
   where child_id = p_child_id
     and family_id = v_family_id
     and used_at is null
     and revoked_at is null;

  if v_child_user_id is not null then
    delete from auth.sessions s where s.user_id = v_child_user_id;
  end if;

  insert into private.guardian_audit (family_id, actor_profile_id, child_id, action)
  values (v_family_id, v_actor_profile_id, p_child_id, 'child_archived');

  return jsonb_build_object('childId', p_child_id, 'archived', true, 'changed', true);
end;
$$;

comment on function public.archive_child(uuid) is
  'Responsavel arquiva crianca da mesma familia: marca archived_at, revoga convite pendente, apaga sessoes e registra auditoria. Idempotente sem efeito real.';

alter function public.archive_child(uuid) owner to postgres;
revoke all on function public.archive_child(uuid) from public, anon, authenticated, service_role;
grant execute on function public.archive_child(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- restore_child(p_child_id uuid)
-- ---------------------------------------------------------------------------

create function public.restore_child(p_child_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor_profile_id uuid;
  v_family_id uuid;
  v_archived_at timestamptz;
begin
  if not app.is_parent() then
    perform private.raise_domain_error('ROLE_NOT_ALLOWED', 'apenas responsavel');
  end if;

  v_family_id := app.current_family_id();
  v_actor_profile_id := app.current_profile_id();
  if v_family_id is null or v_actor_profile_id is null or p_child_id is null then
    perform private.raise_domain_error('NOT_ALLOWED', 'operacao nao permitida');
  end if;

  select c.archived_at
    into v_archived_at
  from public.children c
  where c.id = p_child_id
    and c.family_id = v_family_id
    and c.anonymized_at is null
  for update;

  if not found then
    perform private.raise_domain_error('NOT_ALLOWED', 'operacao nao permitida');
  end if;

  if v_archived_at is null then
    return jsonb_build_object('childId', p_child_id, 'archived', false, 'changed', false);
  end if;

  update public.children
     set archived_at = null,
         updated_at = now()
   where id = p_child_id
     and family_id = v_family_id
     and archived_at is not null;

  if not found then
    return jsonb_build_object('childId', p_child_id, 'archived', false, 'changed', false);
  end if;

  insert into private.guardian_audit (family_id, actor_profile_id, child_id, action)
  values (v_family_id, v_actor_profile_id, p_child_id, 'child_restored');

  return jsonb_build_object('childId', p_child_id, 'archived', false, 'changed', true);
end;
$$;

comment on function public.restore_child(uuid) is
  'Responsavel restaura crianca arquivada da mesma familia: apenas limpa archived_at; nao reativa convite nem sessoes. Idempotente sem efeito real.';

alter function public.restore_child(uuid) owner to postgres;
revoke all on function public.restore_child(uuid) from public, anon, authenticated, service_role;
grant execute on function public.restore_child(uuid) to authenticated;


-- ---------------------------------------------------------------------------
-- Hardening (condicao b): crianca arquivada/anonimizada nao pode iniciar/validar
-- login por PIN. Mantem service_role-only; sem ampliar authenticated.
-- ---------------------------------------------------------------------------

create or replace function public.begin_child_login(p_child_id uuid)
returns table (
  pin_salt bytea,
  pin_iterations integer,
  blocked_until timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (
    select 1 from public.children c
    where c.id = p_child_id
      and (c.archived_at is not null or c.anonymized_at is not null)
  ) then
    return;
  end if;

  return query
  update private.child_credentials c
     set failed_attempts = c.failed_attempts + 1,
         updated_at = now()
   where c.child_id = p_child_id
     and (c.blocked_until is null or c.blocked_until <= now())
     and exists (
       select 1 from public.children ch
       where ch.id = c.child_id
         and ch.archived_at is null
         and ch.anonymized_at is null
     )
  returning c.pin_salt, c.pin_iterations, c.blocked_until;

  if found then
    return;
  end if;

  return query
  select c.pin_salt, c.pin_iterations, c.blocked_until
  from private.child_credentials c
  join public.children ch on ch.id = c.child_id
  where c.child_id = p_child_id
    and ch.archived_at is null
    and ch.anonymized_at is null;
end;
$$;

comment on function public.begin_child_login(uuid) is
  'Conta a tentativa de PIN e devolve salt, iteracoes e bloqueio; nunca devolve o hash. Nao atende crianca arquivada/anonimizada.';

revoke all on function public.begin_child_login(uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.begin_child_login(uuid) to service_role;

create or replace function public.finish_child_login(p_child_id uuid, p_derived bytea)
returns table (
  status text,
  blocked_until timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hash bytea;
  v_blocked timestamptz;
  v_attempts integer;
  v_hash_len integer;
  v_derived_len integer;
  v_diff integer;
  v_i integer;
  v_new_block timestamptz;
  v_archived boolean;
begin
  select (c.archived_at is not null or c.anonymized_at is not null)
    into v_archived
  from public.children c
  where c.id = p_child_id;

  if v_archived is distinct from false then
    return query select 'missing'::text, null::timestamptz;
    return;
  end if;

  select c.pin_hash, c.blocked_until, c.failed_attempts
    into v_hash, v_blocked, v_attempts
  from private.child_credentials c
  where c.child_id = p_child_id
  for update;

  if not found then
    return query select 'missing'::text, null::timestamptz;
    return;
  end if;

  if v_blocked is not null and v_blocked > now() then
    return query select 'blocked'::text, v_blocked;
    return;
  end if;

  v_hash_len := octet_length(v_hash);
  v_derived_len := octet_length(coalesce(p_derived, ''::bytea));
  v_diff := coalesce(abs(v_hash_len - v_derived_len), 1);

  for v_i in 0 .. v_hash_len - 1 loop
    if v_i < v_derived_len then
      v_diff := v_diff | (get_byte(v_hash, v_i) # get_byte(p_derived, v_i));
    else
      v_diff := v_diff | get_byte(v_hash, v_i);
    end if;
  end loop;

  if v_diff = 0 then
    update private.child_credentials
       set failed_attempts = 0,
           blocked_until = null,
           last_success_at = now(),
           updated_at = now()
     where child_id = p_child_id;

    return query select 'ok'::text, null::timestamptz;
    return;
  end if;

  v_new_block := case
    when v_attempts >= 10 then now() + interval '1 hour'
    when v_attempts >= 5 then now() + interval '15 minutes'
    else null
  end;

  update private.child_credentials
     set blocked_until = v_new_block,
         updated_at = now()
   where child_id = p_child_id;

  if v_new_block is not null then
    insert into public.notifications (family_id, recipient_id, child_id, kind)
    select c.family_id, p.id, c.id, 'pin_blocked'
    from public.children c
    join public.profiles p on p.family_id = c.family_id
    where c.id = p_child_id
      and p.role = 'parent'
      and p.anonymized_at is null
      and not exists (
        select 1
        from public.notifications n
        where n.recipient_id = p.id
          and n.child_id = c.id
          and n.kind = 'pin_blocked'
          and n.read_at is null
      );
  end if;

  return query
  select
    case when v_new_block is null then 'invalid' else 'blocked' end,
    v_new_block;
end;
$$;

comment on function public.finish_child_login(uuid, bytea) is
  'Compara o PIN em tempo fixo, zera no acerto e grava bloqueio e aviso no erro que estoura o limite. Nao atende crianca arquivada/anonimizada.';

revoke all on function public.finish_child_login(uuid, bytea)
  from public, anon, authenticated, service_role;
grant execute on function public.finish_child_login(uuid, bytea) to service_role;
