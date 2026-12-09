-- Etapa 3, B2: respostas do responsavel e relancamento.
--
-- Regras desta migration:
--   * toda funcao de escrita valida ator, familia e papel antes de travar a
--     ocorrencia; as seis funcoes novas sao do responsavel da familia;
--   * `approve` credita os pontos da crianca e do responsavel na mesma
--     transacao, com as chaves idempotentes do 0008;
--   * `relaunch` devolve etapas para a crianca mesmo que ja estivessem
--     concluidas. O gatilho do 0004 recusa `completed = true -> false`; a
--     funcao liga `app.relaunching_occurrence` com o id da ocorrencia apenas
--     durante o UPDATE local (`set_config(..., true)`), e desliga em seguida.
--     O cliente autenticado nao tem UPDATE em `occurrence_steps`, entao a
--     variavel nao abre caminho para escrita direta;
--   * `grant_more_time` soma tempo ao limite da ocorrencia ate 4 h no total.
--     A tarefa continua nascendo com no maximo 2 h (0004); o teto maior vale
--     so para a ocorrencia depois da aprovacao manual do responsavel;
--   * erros de regra usam `private.raise_domain_error`, com `message` igual ao
--     codigo estavel do dominio.

-- ---------------------------------------------------------------------------
-- Ajuste do teto de timer da ocorrencia
--
-- O check original (0004) limita `timer_limit_ms` a 2 h, o mesmo teto da
-- versao. `grant_more_time` precisa passar disso para dar sentido ao pedido de
-- mais tempo; a versao continua limitada a 2 h.
-- ---------------------------------------------------------------------------

alter table public.occurrences
  drop constraint occurrences_timer_values_check;

alter table public.occurrences
  add constraint occurrences_timer_values_check check (
    (timer_limit_ms is null or timer_limit_ms between 10000 and 14400000)
    and (timer_accumulated_ms is null or timer_accumulated_ms >= 0)
    and (timer_state is null or timer_state in ('notStarted', 'running', 'paused'))
    and (
      (timer_state = 'running' and timer_started_at is not null)
      or (timer_state is distinct from 'running' and timer_started_at is null)
    )
  );

-- ---------------------------------------------------------------------------
-- Relancamento: unica excecao para etapa concluida voltar a pendente
--
-- O gatilho do 0004 impede a volta; `public.relaunch` liga a variavel apenas
-- durante o UPDATE das etapas e a desliga antes de sair. A variavel carrega o
-- id da ocorrencia, entao uma sobra eventual nao libera outra ocorrencia.
-- ---------------------------------------------------------------------------

create or replace function private.assert_occurrence_step_scope()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_kind text;
  v_version_id uuid;
begin
  select s.kind, s.version_id
  into v_kind, v_version_id
  from public.task_steps s
  where s.id = new.step_id;

  if not found or v_version_id <> new.version_id then
    raise exception 'etapa da ocorrencia nao pertence a versao fixada';
  end if;

  if v_kind <> new.kind then
    raise exception 'kind da etapa da ocorrencia difere da etapa original';
  end if;

  if new.auto_corrected and not exists (
    select 1
    from private.step_answer_keys k
    where k.step_id = new.step_id
  ) then
    raise exception 'correcao automatica exige gabarito';
  end if;

  if tg_op = 'UPDATE' then
    if new.occurrence_id <> old.occurrence_id
      or new.step_id <> old.step_id
      or new.version_id <> old.version_id
      or new.kind <> old.kind
      or new.original_position <> old.original_position
      or new.child_id <> old.child_id
      or new.family_id <> old.family_id
    then
      raise exception 'identidade da etapa da ocorrencia nao muda';
    end if;

    if new.attempts < old.attempts then
      raise exception 'tentativas nao retrocedem';
    end if;

    if new.shield_uses_remaining > old.shield_uses_remaining then
      raise exception 'escudo nao aumenta';
    end if;

    if old.completed
      and not new.completed
      and current_setting('app.relaunching_occurrence', true)
        is distinct from new.occurrence_id::text
    then
      raise exception 'etapa concluida nao volta a pendente';
    end if;
  end if;

  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- private.lock_parent_occurrence
-- ---------------------------------------------------------------------------

create function private.lock_parent_occurrence(p_occurrence_id uuid)
returns public.occurrences
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_occurrence public.occurrences%rowtype;
  v_family_id uuid := app.current_family_id();
begin
  if p_occurrence_id is null then
    perform private.raise_domain_error('INVALID_ID', 'ocorrencia precisa de id');
  end if;

  if not app.is_parent() or v_family_id is null then
    perform private.raise_domain_error(
      'ROLE_NOT_ALLOWED', 'ator nao e responsavel da familia'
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

  return v_occurrence;
end;
$$;

comment on function private.lock_parent_occurrence(uuid) is
  'Trava a ocorrencia e valida responsavel e familia para os comandos do responsavel.';

revoke all on function private.lock_parent_occurrence(uuid) from public;

-- ---------------------------------------------------------------------------
-- public.respond_to_help
-- ---------------------------------------------------------------------------

create function public.respond_to_help(
  p_occurrence_id uuid,
  p_feedback text default null
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_occurrence public.occurrences%rowtype;
  v_now timestamptz := now();
begin
  v_occurrence := private.lock_parent_occurrence(p_occurrence_id);

  if v_occurrence.status <> 'aguardandoResponsavel'
    or v_occurrence.wait_reason <> 'pedidoDeAjuda'
  then
    perform private.raise_domain_error(
      'INVALID_TRANSITION', 'nao ha pedido de ajuda aguardando resposta'
    );
  end if;

  update public.occurrences
  set status = 'emAndamento',
      wait_reason = null,
      started_at = coalesce(started_at, v_now),
      feedback = p_feedback,
      timer_state = case
        when timer_state in ('paused', 'notStarted') then 'running'
        else timer_state
      end,
      timer_started_at = case
        when timer_state in ('paused', 'notStarted') then v_now
        else timer_started_at
      end
  where id = p_occurrence_id;

  insert into public.occurrence_events (
    family_id, child_id, occurrence_id, type, actor_id, feedback
  )
  values (
    v_occurrence.family_id, v_occurrence.child_id, p_occurrence_id,
    'HelpAnswered', app.current_profile_id(), p_feedback
  );

  return private.occurrence_payload(p_occurrence_id);
end;
$$;

comment on function public.respond_to_help(uuid, text) is
  'Responde a ajuda: volta a emAndamento, nao refaz etapa, nao muda round e retoma ou inicia o timer.';

revoke all on function public.respond_to_help(uuid, text)
  from public, anon, authenticated;
grant execute on function public.respond_to_help(uuid, text)
  to authenticated;

-- ---------------------------------------------------------------------------
-- public.relaunch
-- ---------------------------------------------------------------------------

create function public.relaunch(
  p_occurrence_id uuid,
  p_step_ids uuid[] default null,
  p_feedback text default null
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_occurrence public.occurrences%rowtype;
  v_now timestamptz := now();
  v_redo uuid[];
  v_step_count integer;
begin
  v_occurrence := private.lock_parent_occurrence(p_occurrence_id);

  if v_occurrence.status <> 'aguardandoResponsavel'
    or v_occurrence.wait_reason is null
    or v_occurrence.wait_reason not in ('exigida', 'dissertativa', 'respostaIncorreta')
  then
    perform private.raise_domain_error(
      'INVALID_TRANSITION', 'esta ocorrencia nao pode ser lancada novamente'
    );
  end if;

  if v_occurrence.wait_reason = 'respostaIncorreta' then
    select coalesce(array_agg(s.step_id), '{}'::uuid[])
    into v_redo
    from public.occurrence_steps s
    where s.occurrence_id = p_occurrence_id
      and s.last_result = 'wrong';
  else
    select count(*)::integer
    into v_step_count
    from public.occurrence_steps s
    where s.occurrence_id = p_occurrence_id;

    if v_step_count = 1 then
      select array_agg(s.step_id)
      into v_redo
      from public.occurrence_steps s
      where s.occurrence_id = p_occurrence_id;
    else
      if p_step_ids is null or cardinality(p_step_ids) = 0 then
        perform private.raise_domain_error(
          'INVALID_STEP_SELECTION', 'escolha ao menos uma etapa para refazer'
        );
      end if;

      if (
        select count(distinct x)
        from unnest(p_step_ids) as x
      ) <> cardinality(p_step_ids) then
        perform private.raise_domain_error(
          'INVALID_STEP_SELECTION', 'a selecao contem etapa repetida'
        );
      end if;

      if exists (
        select 1
        from unnest(p_step_ids) as x
        where not exists (
          select 1
          from public.occurrence_steps s
          where s.occurrence_id = p_occurrence_id
            and s.step_id = x
        )
      ) then
        perform private.raise_domain_error(
          'INVALID_STEP_SELECTION', 'a selecao contem etapa de outra ocorrencia'
        );
      end if;

      v_redo := p_step_ids;
    end if;
  end if;

  begin
    perform set_config(
      'app.relaunching_occurrence', p_occurrence_id::text, true
    );

    update public.occurrence_steps
    set completed = false,
        last_answer = null,
        last_result = null
    where occurrence_id = p_occurrence_id
      and step_id = any(v_redo);
  exception
    when others then
      perform set_config('app.relaunching_occurrence', '', true);
      raise;
  end;

  perform set_config('app.relaunching_occurrence', '', true);

  update public.occurrences
  set status = 'emAndamento',
      wait_reason = null,
      round = round + 1,
      feedback = p_feedback,
      timer_state = case
        when timer_state = 'paused' then 'running'
        else timer_state
      end,
      timer_started_at = case
        when timer_state = 'paused' then v_now
        else timer_started_at
      end
  where id = p_occurrence_id;

  insert into public.occurrence_events (
    family_id, child_id, occurrence_id, type, actor_id, feedback
  )
  values (
    v_occurrence.family_id, v_occurrence.child_id, p_occurrence_id,
    'OccurrenceRelaunched', app.current_profile_id(), p_feedback
  );

  return private.occurrence_payload(p_occurrence_id);
end;
$$;

comment on function public.relaunch(uuid, uuid[], text) is
  'Relanca a ocorrencia: round + 1, refaz so as etapas escolhidas e preserva tentativas e escudo.';

revoke all on function public.relaunch(uuid, uuid[], text)
  from public, anon, authenticated;
grant execute on function public.relaunch(uuid, uuid[], text)
  to authenticated;

-- ---------------------------------------------------------------------------
-- public.approve
-- ---------------------------------------------------------------------------

create function public.approve(p_occurrence_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_occurrence public.occurrences%rowtype;
  v_now timestamptz := now();
begin
  v_occurrence := private.lock_parent_occurrence(p_occurrence_id);

  if v_occurrence.status = 'aprovada' then
    return private.occurrence_payload(p_occurrence_id);
  end if;

  if v_occurrence.status = 'cancelada' then
    perform private.raise_domain_error(
      'INVALID_TRANSITION', 'esta ocorrencia ja terminou'
    );
  end if;

  if v_occurrence.status <> 'aguardandoResponsavel'
    or v_occurrence.wait_reason not in ('exigida', 'dissertativa')
  then
    perform private.raise_domain_error(
      'INVALID_TRANSITION', 'responder errado nunca permite aprovar'
    );
  end if;

  perform private.pause_timer_if_running(p_occurrence_id);

  update public.occurrences
  set status = 'aprovada',
      wait_reason = null,
      finished_at = v_now,
      points_granted = points_base
  where id = p_occurrence_id;

  insert into public.occurrence_events (
    family_id, child_id, occurrence_id, type, actor_id
  )
  values (
    v_occurrence.family_id, v_occurrence.child_id, p_occurrence_id,
    'OccurrenceApproved', app.current_profile_id()
  );

  perform private.award_child_base(p_occurrence_id);
  perform private.award_parent_approve(p_occurrence_id);

  return private.occurrence_payload(p_occurrence_id);
end;
$$;

comment on function public.approve(uuid) is
  'Aprova a espera exigida ou dissertativa, credita crianca e responsavel e e no-op quando ja aprovada.';

revoke all on function public.approve(uuid)
  from public, anon, authenticated;
grant execute on function public.approve(uuid)
  to authenticated;

-- ---------------------------------------------------------------------------
-- public.cancel
-- ---------------------------------------------------------------------------

create function public.cancel(p_occurrence_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_occurrence public.occurrences%rowtype;
  v_now timestamptz := now();
begin
  v_occurrence := private.lock_parent_occurrence(p_occurrence_id);

  if v_occurrence.status = 'cancelada' then
    return private.occurrence_payload(p_occurrence_id);
  end if;

  if v_occurrence.status = 'aprovada' then
    perform private.raise_domain_error(
      'INVALID_TRANSITION', 'esta ocorrencia ja terminou'
    );
  end if;

  perform private.pause_timer_if_running(p_occurrence_id);

  update public.occurrences
  set status = 'cancelada',
      wait_reason = null,
      finished_at = v_now
  where id = p_occurrence_id;

  insert into public.occurrence_events (
    family_id, child_id, occurrence_id, type, actor_id
  )
  values (
    v_occurrence.family_id, v_occurrence.child_id, p_occurrence_id,
    'OccurrenceCancelled', app.current_profile_id()
  );

  return private.occurrence_payload(p_occurrence_id);
end;
$$;

comment on function public.cancel(uuid) is
  'Cancela ocorrencia nao terminal sem pontos; repetir depois do commit devolve o estado.';

revoke all on function public.cancel(uuid)
  from public, anon, authenticated;
grant execute on function public.cancel(uuid)
  to authenticated;

-- ---------------------------------------------------------------------------
-- public.grant_more_time e public.deny_more_time
-- ---------------------------------------------------------------------------

create function public.grant_more_time(
  p_occurrence_id uuid,
  p_extra_ms integer
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_occurrence public.occurrences%rowtype;
  v_now timestamptz := now();
begin
  v_occurrence := private.lock_parent_occurrence(p_occurrence_id);

  if v_occurrence.status <> 'aguardandoResponsavel'
    or v_occurrence.wait_reason <> 'pedidoDeTempo'
  then
    perform private.raise_domain_error(
      'INVALID_TRANSITION', 'nao ha pedido de tempo aguardando resposta'
    );
  end if;

  if p_extra_ms is null or p_extra_ms <= 0 then
    perform private.raise_domain_error(
      'INVALID_EXTRA_TIME', 'tempo extra precisa ser um inteiro positivo'
    );
  end if;

  if v_occurrence.timer_limit_ms is null then
    perform private.raise_domain_error(
      'INVALID_TRANSITION', 'esta tarefa nao tem timer'
    );
  end if;

  if v_occurrence.timer_limit_ms::bigint + p_extra_ms > 14400000 then
    perform private.raise_domain_error(
      'INVALID_EXTRA_TIME', 'o limite total da ocorrencia e 4 horas'
    );
  end if;

  update public.occurrences
  set timer_limit_ms = timer_limit_ms + p_extra_ms,
      timer_state = case
        when timer_state = 'paused' then 'running'
        else timer_state
      end,
      timer_started_at = case
        when timer_state = 'paused' then v_now
        else timer_started_at
      end,
      status = 'emAndamento',
      wait_reason = null
  where id = p_occurrence_id;

  insert into public.occurrence_events (
    family_id, child_id, occurrence_id, type, actor_id
  )
  values (
    v_occurrence.family_id, v_occurrence.child_id, p_occurrence_id,
    'MoreTimeGranted', app.current_profile_id()
  );

  return private.occurrence_payload(p_occurrence_id);
end;
$$;

comment on function public.grant_more_time(uuid, integer) is
  'Soma tempo ao limite da ocorrencia (total ate 4 h), retoma o timer pausado e volta a emAndamento.';

revoke all on function public.grant_more_time(uuid, integer)
  from public, anon, authenticated;
grant execute on function public.grant_more_time(uuid, integer)
  to authenticated;

create function public.deny_more_time(p_occurrence_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_occurrence public.occurrences%rowtype;
  v_now timestamptz := now();
begin
  v_occurrence := private.lock_parent_occurrence(p_occurrence_id);

  if v_occurrence.status <> 'aguardandoResponsavel'
    or v_occurrence.wait_reason <> 'pedidoDeTempo'
  then
    perform private.raise_domain_error(
      'INVALID_TRANSITION', 'nao ha pedido de tempo aguardando resposta'
    );
  end if;

  update public.occurrences
  set status = 'emAndamento',
      wait_reason = null,
      timer_state = case
        when timer_state = 'paused' then 'running'
        else timer_state
      end,
      timer_started_at = case
        when timer_state = 'paused' then v_now
        else timer_started_at
      end
  where id = p_occurrence_id;

  insert into public.occurrence_events (
    family_id, child_id, occurrence_id, type, actor_id
  )
  values (
    v_occurrence.family_id, v_occurrence.child_id, p_occurrence_id,
    'MoreTimeDenied', app.current_profile_id()
  );

  return private.occurrence_payload(p_occurrence_id);
end;
$$;

comment on function public.deny_more_time(uuid) is
  'Nega o pedido de tempo: volta a emAndamento e retoma o timer pausado, sem mudar o limite.';

revoke all on function public.deny_more_time(uuid)
  from public, anon, authenticated;
grant execute on function public.deny_more_time(uuid)
  to authenticated;
