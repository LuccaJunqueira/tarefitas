-- Etapa 4, passo 8 (0016): conclusao atomica do convite da crianca.
--
-- Chamada pela Edge Function `accept-child-invite` com `service_role`, depois
-- de o usuario sintetico ter sido criado no Auth. A RPC so recebe material de
-- PIN ja derivado na Edge: salt, hash e iteracoes. Nenhum PIN em texto entra
-- no banco.
--
-- A linha do convite e travada com FOR UPDATE: expirado, revogado, usado,
-- filho errado e hash inexistente devolvem o mesmo `INVITE_INVALID`. O retry
-- da Edge com o mesmo (token, usuario) e idempotente; com usuario diferente,
-- o segundo uso e recusado.
--
-- No reconvite o usuario sintetico e reutilizado: a credencial e substituida,
-- tentativas e bloqueio zeram, e as sessoes antigas sao apagadas na mesma
-- transacao.

create function public.complete_child_invite(
  p_token_hash text,
  p_child_id uuid,
  p_user_id uuid,
  p_pin_salt bytea,
  p_pin_hash bytea,
  p_pin_iterations integer default 600000
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_invite private.child_invites%rowtype;
  v_profile public.profiles%rowtype;
  v_reused boolean;
  v_used_at timestamptz;
begin
  if p_token_hash is null or btrim(p_token_hash) = ''
     or p_child_id is null or p_user_id is null then
    perform private.raise_domain_error('INVITE_INVALID', 'convite invalido');
  end if;

  if p_pin_salt is null or octet_length(p_pin_salt) < 16
     or p_pin_hash is null or octet_length(p_pin_hash) < 32
     or p_pin_iterations is null
     or p_pin_iterations < 100000 or p_pin_iterations > 1000000 then
    perform private.raise_domain_error('INVALID_PIN_MATERIAL', 'material de PIN invalido');
  end if;

  select i.* into v_invite
  from private.child_invites i
  where i.token_hash = p_token_hash
  for update;

  if not found then
    perform private.raise_domain_error('INVITE_INVALID', 'convite invalido');
  end if;

  if v_invite.child_id <> p_child_id then
    perform private.raise_domain_error('INVITE_INVALID', 'convite invalido');
  end if;

  -- A Edge pode ter morrido entre o consumo e o generateLink. O mesmo par
  -- (token, usuario) nao reconsumo o convite nem redefine a credencial.
  if v_invite.used_at is not null then
    select p.* into v_profile
    from public.profiles p
    where p.child_id = p_child_id
      and p.role = 'child'
      and p.family_id = v_invite.family_id;

    if found and v_profile.user_id = p_user_id then
      return jsonb_build_object(
        'child_id', p_child_id,
        'family_id', v_invite.family_id,
        'reused_user', true,
        'used_at', v_invite.used_at,
        'idempotent', true
      );
    end if;

    perform private.raise_domain_error('INVITE_INVALID', 'convite invalido');
  end if;

  if v_invite.revoked_at is not null or v_invite.expires_at <= now() then
    perform private.raise_domain_error('INVITE_INVALID', 'convite invalido');
  end if;

  if not exists (
    select 1
    from public.children c
    where c.id = p_child_id
      and c.family_id = v_invite.family_id
      and c.archived_at is null
      and c.anonymized_at is null
  ) then
    perform private.raise_domain_error('INVITE_INVALID', 'convite invalido');
  end if;

  select p.* into v_profile
  from public.profiles p
  where p.child_id = p_child_id
    and p.role = 'child'
    and p.family_id = v_invite.family_id;

  if not found then
    perform private.raise_domain_error('INVITE_INVALID', 'convite invalido');
  end if;

  v_reused := v_profile.user_id is not null;

  if v_reused and v_profile.user_id <> p_user_id then
    perform private.raise_domain_error('INVITE_INVALID', 'convite invalido');
  end if;

  if exists (
    select 1
    from public.profiles p
    where p.user_id = p_user_id
      and p.id <> v_profile.id
  ) then
    perform private.raise_domain_error('INVITE_INVALID', 'convite invalido');
  end if;

  if not v_reused then
    update public.profiles p
       set user_id = p_user_id,
           updated_at = now()
     where p.id = v_profile.id;
  end if;

  insert into private.child_credentials (
    child_id, pin_salt, pin_hash, pin_iterations,
    failed_attempts, blocked_until, last_success_at
  ) values (
    p_child_id, p_pin_salt, p_pin_hash, p_pin_iterations,
    0, null, null
  )
  on conflict (child_id) do update
     set pin_salt = excluded.pin_salt,
         pin_hash = excluded.pin_hash,
         pin_iterations = excluded.pin_iterations,
         failed_attempts = 0,
         blocked_until = null,
         last_success_at = null,
         updated_at = now();

  delete from auth.sessions s
  where s.user_id = p_user_id;

  v_used_at := now();
  update private.child_invites
     set used_at = v_used_at
   where id = v_invite.id;

  return jsonb_build_object(
    'child_id', p_child_id,
    'family_id', v_invite.family_id,
    'reused_user', v_reused,
    'used_at', v_used_at,
    'idempotent', false
  );
end;
$$;

comment on function public.complete_child_invite(text, uuid, uuid, bytea, bytea, integer) is
  'Consome o convite da crianca, liga o usuario sintetico, grava a credencial e encerra sessoes; retry com o mesmo usuario e idempotente.';

alter function public.complete_child_invite(text, uuid, uuid, bytea, bytea, integer) owner to postgres;
revoke all on function public.complete_child_invite(text, uuid, uuid, bytea, bytea, integer)
  from public, anon, authenticated, service_role;
grant execute on function public.complete_child_invite(text, uuid, uuid, bytea, bytea, integer) to service_role;
