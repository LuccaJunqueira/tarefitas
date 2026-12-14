-- Etapa 4, passo 7 (0015): RPCs do responsavel.
--
-- Funcoes de escrita para o fluxo autenticado do responsavel (familia, crianca,
-- convites). Todas SECURITY DEFINER, search_path fixo, sem EXECUTE para
-- PUBLIC/anon/service_role; apenas authenticated.
--
-- O token do convite e gerado aqui (alta entropia), guardado so como hash
-- SHA-256 e devolvido uma unica vez. Nenhum token nem PIN em texto e gravado.

-- ---------------------------------------------------------------------------
-- create_family
-- ---------------------------------------------------------------------------

create function public.create_family(
  p_name text,
  p_time_zone text,
  p_display_name text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid;
  v_family_id uuid;
  v_profile_id uuid;
begin
  v_uid := nullif(nullif(current_setting('request.jwt.claim.sub', true), ''), 'null')::uuid;
  if v_uid is null then
    perform private.raise_domain_error('NOT_AUTHENTICATED', 'usuario nao autenticado');
  end if;

  if p_name is null or btrim(p_name) = '' or p_display_name is null or btrim(p_display_name) = '' then
    perform private.raise_domain_error('INVALID_NAME', 'nome invalido');
  end if;

  if p_time_zone is null or btrim(p_time_zone) = '' or not exists (
    select 1 from pg_timezone_names t where t.name = p_time_zone
  ) then
    perform private.raise_domain_error('INVALID_TIME_ZONE', 'fuso horario invalido');
  end if;

  -- Serializa criacoes concorrentes do mesmo usuario (evita corrida com a unique).
  perform pg_advisory_xact_lock(hashtext('create_family:' || v_uid::text));

  if exists (select 1 from public.profiles p where p.user_id = v_uid) then
    perform private.raise_domain_error('ALREADY_HAS_FAMILY', 'usuario ja possui familia');
  end if;

  insert into public.families (name, time_zone)
  values (btrim(p_name), p_time_zone)
  returning id into v_family_id;

  insert into public.profiles (user_id, family_id, role, display_name)
  values (v_uid, v_family_id, 'parent', btrim(p_display_name))
  returning id into v_profile_id;

  insert into public.preferences (family_id, profile_id, updated_by)
  values (v_family_id, null, v_profile_id);

  return v_family_id;
end;
$$;

comment on function public.create_family(text, text, text) is
  'Cria familia, perfil do responsavel e preferencias padrao. Uma familia por usuario.';

alter function public.create_family(text, text, text) owner to postgres;
revoke all on function public.create_family(text, text, text) from public, anon, authenticated, service_role;
grant execute on function public.create_family(text, text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- create_child
-- ---------------------------------------------------------------------------

create function public.create_child(
  p_display_name text,
  p_avatar_key text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_family_id uuid;
  v_actor_profile_id uuid;
  v_child_id uuid;
  v_child_profile_id uuid;
begin
  if not app.is_parent() then
    perform private.raise_domain_error('ROLE_NOT_ALLOWED', 'apenas responsavel');
  end if;

  v_family_id := app.current_family_id();
  v_actor_profile_id := app.current_profile_id();
  if v_family_id is null or v_actor_profile_id is null then
    perform private.raise_domain_error('ROLE_NOT_ALLOWED', 'responsavel sem familia');
  end if;

  if p_display_name is null or btrim(p_display_name) = '' then
    perform private.raise_domain_error('INVALID_NAME', 'nome invalido');
  end if;

  insert into public.children (family_id, display_name, avatar_key)
  values (v_family_id, btrim(p_display_name), nullif(btrim(coalesce(p_avatar_key, '')), ''))
  returning id into v_child_id;

  insert into public.profiles (user_id, family_id, role, display_name, child_id)
  values (null, v_family_id, 'child', btrim(p_display_name), v_child_id)
  returning id into v_child_profile_id;

  insert into public.preferences (family_id, profile_id, updated_by)
  values (v_family_id, v_child_profile_id, v_actor_profile_id);

  return v_child_id;
end;
$$;

comment on function public.create_child(text, text) is
  'Cria crianca, perfil child (sem user_id) e preferencias na familia do responsavel.';

alter function public.create_child(text, text) owner to postgres;
revoke all on function public.create_child(text, text) from public, anon, authenticated, service_role;
grant execute on function public.create_child(text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- create_child_invite
-- ---------------------------------------------------------------------------

create function public.create_child_invite(p_child_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_family_id uuid;
  v_actor_profile_id uuid;
  v_child record;
  v_token text;
  v_hash text;
  v_expires_at timestamptz;
begin
  if not app.is_parent() then
    perform private.raise_domain_error('ROLE_NOT_ALLOWED', 'apenas responsavel');
  end if;

  v_family_id := app.current_family_id();
  v_actor_profile_id := app.current_profile_id();
  if v_family_id is null or v_actor_profile_id is null then
    perform private.raise_domain_error('ROLE_NOT_ALLOWED', 'responsavel sem familia');
  end if;

  if p_child_id is null then
    perform private.raise_domain_error('INVALID_ID', 'crianca invalida');
  end if;

  select c.id, c.family_id, c.archived_at, c.anonymized_at
    into v_child
    from public.children c
   where c.id = p_child_id
   for update;

  if not found then
    perform private.raise_domain_error('INVALID_ID', 'crianca invalida');
  end if;

  if v_child.family_id <> v_family_id then
    perform private.raise_domain_error('FAMILY_MISMATCH', 'crianca de outra familia');
  end if;

  if v_child.archived_at is not null or v_child.anonymized_at is not null then
    perform private.raise_domain_error('INVALID_ID', 'crianca indisponivel');
  end if;

  -- Revoga convite pendente anterior (se houver) antes de criar o novo.
  update private.child_invites
     set revoked_at = now()
   where child_id = p_child_id
     and used_at is null
     and revoked_at is null;

  v_token := encode(extensions.gen_random_bytes(32), 'hex');
  v_hash := encode(extensions.digest(convert_to(v_token, 'utf8'), 'sha256'), 'hex');
  v_expires_at := now() + interval '48 hours';

  insert into private.child_invites (family_id, child_id, token_hash, expires_at, created_by)
  values (v_family_id, p_child_id, v_hash, v_expires_at, v_actor_profile_id);

  return jsonb_build_object('token', v_token, 'expires_at', v_expires_at);
end;
$$;

comment on function public.create_child_invite(uuid) is
  'Gera convite de crianca (token unico, so hash gravado) e revoga pendente anterior.';

alter function public.create_child_invite(uuid) owner to postgres;
revoke all on function public.create_child_invite(uuid) from public, anon, authenticated, service_role;
grant execute on function public.create_child_invite(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- create_guardian_invite
-- ---------------------------------------------------------------------------

create function public.create_guardian_invite()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_family_id uuid;
  v_actor_profile_id uuid;
  v_token text;
  v_hash text;
  v_expires_at timestamptz;
begin
  if not app.is_parent() then
    perform private.raise_domain_error('ROLE_NOT_ALLOWED', 'apenas responsavel');
  end if;

  v_family_id := app.current_family_id();
  v_actor_profile_id := app.current_profile_id();
  if v_family_id is null or v_actor_profile_id is null then
    perform private.raise_domain_error('ROLE_NOT_ALLOWED', 'responsavel sem familia');
  end if;

  v_token := encode(extensions.gen_random_bytes(32), 'hex');
  v_hash := encode(extensions.digest(convert_to(v_token, 'utf8'), 'sha256'), 'hex');
  v_expires_at := now() + interval '48 hours';

  insert into private.guardian_invites (family_id, created_by, token_hash, expires_at)
  values (v_family_id, v_actor_profile_id, v_hash, v_expires_at);

  return jsonb_build_object('token', v_token, 'expires_at', v_expires_at);
end;
$$;

comment on function public.create_guardian_invite() is
  'Gera convite de responsavel para a familia atual; varios pendentes permitidos.';

alter function public.create_guardian_invite() owner to postgres;
revoke all on function public.create_guardian_invite() from public, anon, authenticated, service_role;
grant execute on function public.create_guardian_invite() to authenticated;

-- ---------------------------------------------------------------------------
-- accept_guardian_invite
-- ---------------------------------------------------------------------------

create function public.accept_guardian_invite(
  p_token text,
  p_display_name text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid;
  v_hash text;
  v_invite record;
  v_profile_id uuid;
begin
  v_uid := nullif(nullif(current_setting('request.jwt.claim.sub', true), ''), 'null')::uuid;
  if v_uid is null then
    perform private.raise_domain_error('NOT_AUTHENTICATED', 'usuario nao autenticado');
  end if;

  if p_display_name is null or btrim(p_display_name) = '' then
    perform private.raise_domain_error('INVALID_NAME', 'nome invalido');
  end if;

  -- Serializa aceites concorrentes do mesmo usuario (duas abas / dois convites).
  perform pg_advisory_xact_lock(hashtext('accept_guardian_invite:' || v_uid::text));

  if exists (select 1 from public.profiles p where p.user_id = v_uid) then
    perform private.raise_domain_error('ALREADY_HAS_FAMILY', 'usuario ja possui familia');
  end if;

  if p_token is null or btrim(p_token) = '' then
    perform private.raise_domain_error('INVITE_INVALID', 'convite invalido');
  end if;

  v_hash := encode(extensions.digest(convert_to(p_token, 'utf8'), 'sha256'), 'hex');

  select i.id, i.family_id, i.used_at, i.revoked_at, i.expires_at
    into v_invite
    from private.guardian_invites i
   where i.token_hash = v_hash
   for update;

  -- Mensagem/codigo unico para inexistente, usado, revogado ou expirado.
  if not found
     or v_invite.used_at is not null
     or v_invite.revoked_at is not null
     or v_invite.expires_at <= now() then
    perform private.raise_domain_error('INVITE_INVALID', 'convite invalido');
  end if;

  insert into public.profiles (user_id, family_id, role, display_name)
  values (v_uid, v_invite.family_id, 'parent', btrim(p_display_name))
  returning id into v_profile_id;

  update private.guardian_invites
     set used_at = now()
   where id = v_invite.id;

  return v_invite.family_id;
end;
$$;

comment on function public.accept_guardian_invite(text, text) is
  'Aceita convite de responsavel (uso unico) e cria perfil na familia do convite.';

alter function public.accept_guardian_invite(text, text) owner to postgres;
revoke all on function public.accept_guardian_invite(text, text) from public, anon, authenticated, service_role;
grant execute on function public.accept_guardian_invite(text, text) to authenticated;
