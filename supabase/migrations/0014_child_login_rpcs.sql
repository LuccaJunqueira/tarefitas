-- Etapa 4, passo 6: RPCs server-only do login da crianca.
--
-- As tres funcoes ficam em `public` porque a Edge chama pelo PostgREST, mas o
-- EXECUTE e so de `service_role`: `anon` e `authenticated` nao alcancam. Sao
-- SECURITY DEFINER (dona postgres) porque escrevem em `private` e em
-- `auth.sessions`/`public.notifications`, onde os papeis da API nao tem
-- privilegio depois da 0012.
--
-- Regra de bloqueio: a tentativa e contada no `begin` antes da comparacao,
-- mas o `blocked_until` so e gravado no `finish` quando o hash nao confere.
-- Assim o 5o PIN certo ainda entra e zera o contador; o 5o errado bloqueia
-- 15 min, e do 10o erro em diante o bloqueio e de 1 h. Tentativa durante o
-- bloqueio nao incrementa nem e comparada.

-- ---------------------------------------------------------------------------
-- begin_child_login: incrementa e devolve salt/iteracoes, nunca o hash
-- ---------------------------------------------------------------------------

create function public.begin_child_login(p_child_id uuid)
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
  -- Um unico UPDATE ... RETURNING: a linha e travada e o contador sobe antes
  -- de qualquer comparacao. O fallback abaixo e somente leitura e so roda
  -- quando nada foi atualizado (bloqueado ou credencial inexistente).
  return query
  update private.child_credentials c
     set failed_attempts = c.failed_attempts + 1,
         updated_at = now()
   where c.child_id = p_child_id
     and (c.blocked_until is null or c.blocked_until <= now())
  returning c.pin_salt, c.pin_iterations, c.blocked_until;

  if found then
    return;
  end if;

  return query
  select c.pin_salt, c.pin_iterations, c.blocked_until
  from private.child_credentials c
  where c.child_id = p_child_id;
end;
$$;

comment on function public.begin_child_login(uuid) is
  'Conta a tentativa de PIN e devolve salt, iteracoes e bloqueio; nunca devolve o hash.';

revoke all on function public.begin_child_login(uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.begin_child_login(uuid) to service_role;

-- ---------------------------------------------------------------------------
-- finish_child_login: compara em tempo fixo, zera no acerto e bloqueia no erro
-- ---------------------------------------------------------------------------

create function public.finish_child_login(p_child_id uuid, p_derived bytea)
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
begin
  select c.pin_hash, c.blocked_until, c.failed_attempts
    into v_hash, v_blocked, v_attempts
  from private.child_credentials c
  where c.child_id = p_child_id
  for update;

  if not found then
    return query select 'missing'::text, null::timestamptz;
    return;
  end if;

  -- PIN certo durante bloqueio continua recusado e nao zera o contador.
  if v_blocked is not null and v_blocked > now() then
    return query select 'blocked'::text, v_blocked;
    return;
  end if;

  -- Comparacao em tempo fixo (melhor esforco em SQL): XOR acumulado nos 32
  -- bytes e a diferenca de comprimento entra no acumulador, para nunca dar
  -- falso positivo por prefixo. Nao usa `=`. `get_byte` fora do comprimento
  -- levanta erro, entao o laco so le os bytes que existem nos dois lados.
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

  -- Aviso ao responsavel gravado na mesma transacao do bloqueio. Um aviso nao
  -- lido do mesmo tipo/crianca evita duplicata em retry da Edge.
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
  'Compara o PIN em tempo fixo, zera no acerto e grava bloqueio e aviso no erro que estoura o limite.';

revoke all on function public.finish_child_login(uuid, bytea)
  from public, anon, authenticated, service_role;
grant execute on function public.finish_child_login(uuid, bytea) to service_role;

-- ---------------------------------------------------------------------------
-- revoke_child_sessions: apaga as sessoes do usuario sintetico da crianca
-- ---------------------------------------------------------------------------

create function public.revoke_child_sessions(p_child_id uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid;
  v_deleted integer;
begin
  select p.user_id
    into v_user_id
  from public.profiles p
  where p.child_id = p_child_id
    and p.role = 'child';

  if v_user_id is null then
    return 0;
  end if;

  delete from auth.sessions s
  where s.user_id = v_user_id;

  get diagnostics v_deleted = row_count;
  return v_deleted;
end;
$$;

comment on function public.revoke_child_sessions(uuid) is
  'Apaga as sessoes do usuario sintetico da crianca; nao revoga JWT ja emitido.';

revoke all on function public.revoke_child_sessions(uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.revoke_child_sessions(uuid) to service_role;
