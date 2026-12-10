-- Etapa 3, B3: alinhamento pontual ao contrato de transicoes.
--
-- Regras desta migration:
--   * `private.lock_child_occurrence` distingue ator sem perfil de ator
--     autenticado que nao e crianca. O pai chamando comando de crianca passa a
--     receber ROLE_NOT_ALLOWED (contrato), sem revelar ocorrencia de outra
--     familia, que continua OCCURRENCE_NOT_FOUND;
--   * `app.is_late` e pura: recebe status, data local e hoje, sem relogio;
--   * `private.timer_remaining_ms` e pura e recebe o instante explicito. O
--     submit passa a usa-la no bloco de expiracao, sem mudar o resto do corpo.
--
-- Sem GRANT novo em `app`: `is_late` e auxiliar de servidor/teste por enquanto.

-- ---------------------------------------------------------------------------
-- private.lock_child_occurrence
-- ---------------------------------------------------------------------------

create or replace function private.lock_child_occurrence(p_occurrence_id uuid)
returns public.occurrences
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_occurrence public.occurrences%rowtype;
  v_child_id uuid := app.current_child_id();
  v_family_id uuid := app.current_family_id();
begin
  if p_occurrence_id is null then
    perform private.raise_domain_error('INVALID_ID', 'ocorrencia precisa de id');
  end if;

  if v_child_id is null then
    if app.current_profile_id() is not null then
      perform private.raise_domain_error(
        'ROLE_NOT_ALLOWED', 'ator nao e crianca autenticada'
      );
    end if;

    perform private.raise_domain_error(
      'INVALID_ACTOR', 'ator nao tem perfil ativo'
    );
  end if;

  if v_family_id is null then
    perform private.raise_domain_error(
      'INVALID_ACTOR', 'ator nao tem perfil ativo'
    );
  end if;

  select o.* into v_occurrence
  from public.occurrences o
  where o.id = p_occurrence_id
    and o.family_id = v_family_id
  for update;

  if not found then
    perform private.raise_domain_error(
      'OCCURRENCE_NOT_FOUND', 'ocorrencia nao encontrada na familia'
    );
  end if;

  if v_occurrence.child_id <> v_child_id then
    perform private.raise_domain_error(
      'ROLE_NOT_ALLOWED', 'esta ocorrencia nao e desta crianca'
    );
  end if;

  return v_occurrence;
end;
$$;

comment on function private.lock_child_occurrence(uuid) is
  'Trava a ocorrencia e valida crianca, familia e dono; pai autenticado recebe ROLE_NOT_ALLOWED.';

-- ---------------------------------------------------------------------------
-- app.is_late
-- ---------------------------------------------------------------------------

create function app.is_late(
  p_status text,
  p_local_date date,
  p_today date
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    p_status in ('pendente', 'emAndamento') and p_today > p_local_date,
    false
  );
$$;

comment on function app.is_late(text, date, date) is
  'Regra isLate do dominio: so pendente/emAndamento e so quando o dia local ja passou (pura, sem relogio).';

revoke all on function app.is_late(text, date, date) from public;

-- ---------------------------------------------------------------------------
-- private.timer_remaining_ms
-- ---------------------------------------------------------------------------

create function private.timer_remaining_ms(
  p_limit_ms integer,
  p_accumulated_ms integer,
  p_state text,
  p_started_at timestamptz,
  p_now timestamptz
)
returns integer
language sql
immutable
set search_path = ''
as $$
  select case
    when p_limit_ms is null then null
    else greatest(
      0,
      p_limit_ms - (
        coalesce(p_accumulated_ms, 0)
        + case
            when p_state = 'running' and p_started_at is not null
            then greatest(
              0,
              floor(extract(epoch from (p_now - p_started_at)) * 1000)::integer
            )
            else 0
          end
      )
    )
  end;
$$;

comment on function private.timer_remaining_ms(integer, integer, text, timestamptz, timestamptz) is
  'Tempo restante do timer com instante explicito; pura, sem now(), para provar o vetor do contrato.';

revoke all on function private.timer_remaining_ms(integer, integer, text, timestamptz, timestamptz)
  from public;

-- ---------------------------------------------------------------------------
-- public.submit_occurrence (so o bloco de expiracao muda)
-- ---------------------------------------------------------------------------

create or replace function public.submit_occurrence(p_occurrence_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_occurrence public.occurrences%rowtype;
  v_now timestamptz := now();
  v_expired boolean := false;
  v_wait_reason text;
begin
  v_occurrence := private.lock_child_occurrence(p_occurrence_id);

  if v_occurrence.status = 'aprovada' then
    return private.occurrence_payload(p_occurrence_id);
  end if;

  if v_occurrence.status = 'aguardandoResponsavel'
    and v_occurrence.wait_reason in ('exigida', 'dissertativa')
  then
    return private.occurrence_payload(p_occurrence_id);
  end if;

  if v_occurrence.status = 'cancelada' then
    perform private.raise_domain_error(
      'INVALID_TRANSITION', 'esta ocorrencia ja terminou'
    );
  end if;

  if v_occurrence.status <> 'emAndamento' then
    perform private.raise_domain_error(
      'INVALID_TRANSITION', 'so e possivel enviar uma tarefa em andamento'
    );
  end if;

  if v_occurrence.timer_limit_ms is not null
    and v_occurrence.timer_state in ('running', 'paused')
  then
    v_expired := private.timer_remaining_ms(
      v_occurrence.timer_limit_ms,
      v_occurrence.timer_accumulated_ms,
      v_occurrence.timer_state,
      v_occurrence.timer_started_at,
      v_now
    ) <= 0;
  end if;

  if not v_expired and exists (
    select 1
    from public.occurrence_steps s
    where s.occurrence_id = p_occurrence_id
      and not s.completed
  ) then
    perform private.raise_domain_error(
      'INCOMPLETE_STEPS', 'ainda ha etapas sem concluir'
    );
  end if;

  perform private.pause_timer_if_running(p_occurrence_id);

  if v_occurrence.requires_confirmation then
    select case
      when exists (
        select 1
        from public.occurrence_steps s
        where s.occurrence_id = p_occurrence_id
          and s.kind = 'essay'
      ) then 'dissertativa'
      else 'exigida'
    end
    into v_wait_reason;

    update public.occurrences
    set status = 'aguardandoResponsavel',
        wait_reason = v_wait_reason,
        submitted_at = v_now
    where id = p_occurrence_id;

    insert into public.occurrence_events (
      family_id, child_id, occurrence_id, type, actor_id
    )
    values (
      v_occurrence.family_id, v_occurrence.child_id, p_occurrence_id,
      'OccurrenceSubmitted', app.current_profile_id()
    );
  else
    update public.occurrences
    set status = 'aprovada',
        wait_reason = null,
        submitted_at = v_now,
        finished_at = v_now,
        points_granted = points_base
    where id = p_occurrence_id;

    insert into public.occurrence_events (
      family_id, child_id, occurrence_id, type, actor_id
    )
    values
      (
        v_occurrence.family_id, v_occurrence.child_id, p_occurrence_id,
        'OccurrenceSubmitted', app.current_profile_id()
      ),
      (
        v_occurrence.family_id, v_occurrence.child_id, p_occurrence_id,
        'OccurrenceApproved', app.current_profile_id()
      );

    perform private.award_child_base(p_occurrence_id);
    perform private.award_parent_approve(p_occurrence_id);
  end if;

  return private.occurrence_payload(p_occurrence_id);
end;
$$;

comment on function public.submit_occurrence(uuid) is
  'Envia a ocorrencia; expiracao usa private.timer_remaining_ms com instante explicito; sem confirmacao aprova e credita na mesma transacao.';

revoke all on function public.submit_occurrence(uuid)
  from public, anon, authenticated;
grant execute on function public.submit_occurrence(uuid)
  to authenticated;
