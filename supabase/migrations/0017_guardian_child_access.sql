-- Etapa 4, passo 10: reset de PIN e revogacao de convite pendente da crianca.
--
-- Duas RPCs server-only (service_role). A autorizacao fica na RPC: o
-- p_actor_user_id precisa ser responsavel da mesma familia da crianca. Mesma
-- mensagem para inexistente, arquivada, outra familia ou ator invalido (sem
-- oraculo). O PIN nunca entra aqui, so o material derivado.
--
-- Auditoria em private.guardian_audit (somente INSERT): quem fez o que,
-- quando, sem PIN/hash/token. Nao vai para notifications (sininho).

-- ---------------------------------------------------------------------------
-- Auditoria de acoes do responsavel sobre acesso da crianca
-- ---------------------------------------------------------------------------

create table private.guardian_audit (
  id uuid not null default gen_random_uuid(),
  family_id uuid not null,
  actor_profile_id uuid not null,
  child_id uuid not null,
  action text not null,
  created_at timestamptz not null default now(),
  constraint guardian_audit_pkey primary key (id),
  constraint guardian_audit_action_check
    check (action in ('pin_reset', 'invite_revoked')),
  constraint guardian_audit_family_fkey
    foreign key (family_id) references public.families (id) on delete cascade,
  constraint guardian_audit_actor_fkey
    foreign key (actor_profile_id) references public.profiles (id) on delete cascade,
  constraint guardian_audit_child_fkey
    foreign key (child_id) references public.children (id) on delete cascade
);

create index guardian_audit_family_id_idx
  on private.guardian_audit (family_id, created_at desc);

alter table private.guardian_audit enable row level security;
alter table private.guardian_audit force row level security;

revoke all on table private.guardian_audit from anon, authenticated;
grant insert, select on table private.guardian_audit to service_role;

create function private.guardian_audit_block_mutation()
returns trigger
language plpgsql
as $$
begin
  raise exception using
    errcode = 'P0001',
    message = 'AUDIT_IMMUTABLE',
    detail = 'auditoria nao permite alteracao ou remocao';
end;
$$;

revoke all on function private.guardian_audit_block_mutation()
  from public, anon, authenticated, service_role;

create trigger guardian_audit_immutable
before update or delete on private.guardian_audit
for each row execute function private.guardian_audit_block_mutation();

-- ---------------------------------------------------------------------------
-- reset_child_pin: troca credencial + zera tentativas/bloqueio + revoga sessoes
-- ---------------------------------------------------------------------------

create function public.reset_child_pin(
  p_actor_user_id uuid,
  p_child_id uuid,
  p_pin_salt bytea,
  p_pin_hash bytea,
  p_pin_iterations integer
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor_profile_id uuid;
  v_family_id uuid;
  v_child_user_id uuid;
begin
  if p_actor_user_id is null or p_child_id is null then
    perform private.raise_domain_error('NOT_ALLOWED', 'operacao nao permitida');
  end if;

  if p_pin_salt is null or octet_length(p_pin_salt) < 16
     or p_pin_hash is null or octet_length(p_pin_hash) <> 32
     or p_pin_iterations is null or p_pin_iterations < 100000 then
    perform private.raise_domain_error('NOT_ALLOWED', 'operacao nao permitida');
  end if;

  select p.id, p.family_id
    into v_actor_profile_id, v_family_id
  from public.profiles p
  where p.user_id = p_actor_user_id
    and p.role = 'parent'
    and p.anonymized_at is null
  for update;

  if not found then
    perform private.raise_domain_error('NOT_ALLOWED', 'operacao nao permitida');
  end if;

  -- trava a crianca da mesma familia; inexistente/arquivada/outra familia => mesmo erro
  perform 1
  from public.children c
  where c.id = p_child_id
    and c.family_id = v_family_id
    and c.archived_at is null
    and c.anonymized_at is null
  for update;

  if not found then
    perform private.raise_domain_error('NOT_ALLOWED', 'operacao nao permitida');
  end if;

  select p.user_id
    into v_child_user_id
  from public.profiles p
  where p.child_id = p_child_id
    and p.family_id = v_family_id
    and p.role = 'child'
    and p.anonymized_at is null
  for update;

  if not found then
    perform private.raise_domain_error('NOT_ALLOWED', 'operacao nao permitida');
  end if;

  insert into private.child_credentials (
    child_id, pin_salt, pin_hash, pin_iterations,
    failed_attempts, blocked_until, last_success_at, updated_at
  )
  values (
    p_child_id, p_pin_salt, p_pin_hash, p_pin_iterations,
    0, null, null, now()
  )
  on conflict (child_id) do update
    set pin_salt = excluded.pin_salt,
        pin_hash = excluded.pin_hash,
        pin_iterations = excluded.pin_iterations,
        failed_attempts = 0,
        blocked_until = null,
        updated_at = now();

  if v_child_user_id is not null then
    delete from auth.sessions s where s.user_id = v_child_user_id;
  end if;

  insert into private.guardian_audit (family_id, actor_profile_id, child_id, action)
  values (v_family_id, v_actor_profile_id, p_child_id, 'pin_reset');
end;
$$;

comment on function public.reset_child_pin(uuid, uuid, bytea, bytea, integer) is
  'Responsavel redefine PIN da crianca da mesma familia: zera tentativas/bloqueio, troca credencial e revoga sessoes atomicamente.';

revoke all on function public.reset_child_pin(uuid, uuid, bytea, bytea, integer)
  from public, anon, authenticated, service_role;
grant execute on function public.reset_child_pin(uuid, uuid, bytea, bytea, integer) to service_role;

-- ---------------------------------------------------------------------------
-- revoke_child_pending_invite: revoga convite pendente (nao toca aceito)
-- ---------------------------------------------------------------------------

create function public.revoke_child_pending_invite(p_actor_user_id uuid, p_child_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor_profile_id uuid;
  v_family_id uuid;
begin
  if p_actor_user_id is null or p_child_id is null then
    perform private.raise_domain_error('NOT_ALLOWED', 'operacao nao permitida');
  end if;

  select p.id, p.family_id
    into v_actor_profile_id, v_family_id
  from public.profiles p
  where p.user_id = p_actor_user_id
    and p.role = 'parent'
    and p.anonymized_at is null
  for update;

  if not found then
    perform private.raise_domain_error('NOT_ALLOWED', 'operacao nao permitida');
  end if;

  perform 1
  from public.children c
  where c.id = p_child_id
    and c.family_id = v_family_id
    and c.archived_at is null
    and c.anonymized_at is null
  for update;

  if not found then
    perform private.raise_domain_error('NOT_ALLOWED', 'operacao nao permitida');
  end if;

  update private.child_invites
     set revoked_at = now()
   where child_id = p_child_id
     and family_id = v_family_id
     and used_at is null
     and revoked_at is null;

  -- Auditoria so quando houve revogacao de fato (idempotente no estado/resposta,
  -- mas nao registra fato falso nem duplica por clique repetido).
  if found then
    insert into private.guardian_audit (family_id, actor_profile_id, child_id, action)
    values (v_family_id, v_actor_profile_id, p_child_id, 'invite_revoked');
  end if;
end;
$$;

comment on function public.revoke_child_pending_invite(uuid, uuid) is
  'Responsavel revoga convite pendente da crianca da mesma familia; convite ja aceito nao e alterado.';

revoke all on function public.revoke_child_pending_invite(uuid, uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.revoke_child_pending_invite(uuid, uuid) to service_role;
