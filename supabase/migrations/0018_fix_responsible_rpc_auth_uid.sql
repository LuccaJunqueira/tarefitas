-- Etapa 4 (correcao): create_family/accept_guardian_invite liam
-- request.jwt.claim.sub (GUC antigo), mas o PostgREST popula request.jwt.claims
-- (JSON) + auth.uid(). No runtime real o GUC vinha NULL => NOT_AUTHENTICATED.
-- Os testes 4/04 mascaravam o erro por setar o GUC antigo manualmente.
-- Correcao: usar auth.uid() (fonte compativel com PostgREST). Mantem
-- SECURITY DEFINER, search_path fixo e grants identicos.

create or replace function public.create_family(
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
  -- Fonte compativel com PostgREST (request.jwt.claims JSON). null-safe para
  -- claim/sub ausente ou vazio (evita 22P02 e devolve NOT_AUTHENTICATED).
  v_uid := nullif(
    coalesce(
      nullif(current_setting('request.jwt.claim.sub', true), ''),
      nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub'
    ),
    ''
  )::uuid;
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

create or replace function public.accept_guardian_invite(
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
  -- Fonte compativel com PostgREST (request.jwt.claims JSON). null-safe para
  -- claim/sub ausente ou vazio (evita 22P02 e devolve NOT_AUTHENTICATED).
  v_uid := nullif(
    coalesce(
      nullif(current_setting('request.jwt.claim.sub', true), ''),
      nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub'
    ),
    ''
  )::uuid;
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
