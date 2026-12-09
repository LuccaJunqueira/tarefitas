-- Etapa 3, B1: comandos da ocorrencia, helpers e pontos.
--
-- Regras desta migration:
--   * toda funcao de escrita valida ator, familia, crianca e estado antes de
--     gravar; a crianca so age na propria ocorrencia;
--   * `answer_step` e `use_shield` recebem `p_request_id` e guardam a resposta
--     anterior em `private.command_requests`, para separar retry de rede de
--     repeticao deliberada;
--   * a resposta do quiz e comparada por `app.answers_match`, que reproduz
--     `answer.ts` (NFC, trim ASCII, minusculas) e nunca devolve o gabarito;
--   * o credito de pontos usa `entry_key` idempotente e acontece na mesma
--     transacao do comando;
--   * o retorno e sempre a projecao de `private.occurrence_payload`, sem
--     gabarito e sem dado de outra familia.

-- ---------------------------------------------------------------------------
-- app.normalize_answer e app.answers_match
-- ---------------------------------------------------------------------------

create function app.normalize_answer(p_value text)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select pg_catalog.lower(
    normalize(
      pg_catalog.btrim(p_value, E' \t\n\r\f\v'),
      NFC
    )
  );
$$;

comment on function app.normalize_answer(text) is
  'NFC + trim de espacos ASCII nas pontas + minusculas; espaco interno e acento preservados.';

revoke all on function app.normalize_answer(text) from public;

create function app.answers_match(p_correct_answer text, p_answer text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when p_correct_answer is null or p_answer is null then false
    else app.normalize_answer(p_correct_answer) <> ''
      and app.normalize_answer(p_correct_answer) = app.normalize_answer(p_answer)
  end;
$$;

comment on function app.answers_match(text, text) is
  'Compara resposta com gabarito pela mesma regra de answer.ts; gabarito ausente ou vazio nunca casa.';

revoke all on function app.answers_match(text, text) from public;

-- ---------------------------------------------------------------------------
-- private.command_requests
--
-- Fora da Data API, sem GRANT e com RLS sem politica. A chave e
-- (ator, ocorrencia, request_id); `command` e `step_id` impedem reutilizar o
-- mesmo id em outro comando e a resposta guardada e devolvida no replay.
-- ---------------------------------------------------------------------------

create table private.command_requests (
  actor_id uuid not null,
  occurrence_id uuid not null,
  request_id uuid not null,
  command text not null,
  step_id uuid,
  response jsonb not null,
  created_at timestamptz not null default now(),
  constraint command_requests_pkey primary key (actor_id, occurrence_id, request_id),
  constraint command_requests_actor_fkey foreign key (actor_id)
    references public.profiles (id) on delete restrict,
  constraint command_requests_occurrence_fkey foreign key (occurrence_id)
    references public.occurrences (id) on delete restrict,
  constraint command_requests_command_check check (
    command in ('answer_step', 'use_shield') and step_id is not null
  )
);

comment on table private.command_requests is
  'Replay idempotente de answer_step/use_shield por ator, ocorrencia e request_id; sem GRANT.';

alter table private.command_requests enable row level security;

revoke all on table private.command_requests from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- private.lock_child_occurrence
-- ---------------------------------------------------------------------------

create function private.lock_child_occurrence(p_occurrence_id uuid)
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

  if v_child_id is null or v_family_id is null then
    perform private.raise_domain_error(
      'INVALID_ACTOR', 'ator nao e crianca autenticada'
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
  'Trava a ocorrencia e valida crianca, familia e dono para os comandos da crianca.';

revoke all on function private.lock_child_occurrence(uuid) from public;

-- ---------------------------------------------------------------------------
-- private.occurrence_payload
-- ---------------------------------------------------------------------------

create function private.occurrence_payload(p_occurrence_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'occurrenceId', o.id,
    'familyId', o.family_id,
    'childId', o.child_id,
    'sourceType', o.source_type,
    'templateId', coalesce(
      o.template_id,
      (select v.template_id from public.task_versions v where v.id = o.version_id)
    ),
    'choiceGroupId', o.choice_group_id,
    'localDate', o.local_date,
    'title', o.title,
    'scheduledTime', o.scheduled_time,
    'pointsBase', o.points_base,
    'pointsGranted', o.points_granted,
    'status', o.status,
    'waitReason', o.wait_reason,
    'round', o.round,
    'stepOrderMode', o.step_order_mode,
    'requiresConfirmation', o.requires_confirmation,
    'feedback', o.feedback,
    'createdAt', o.created_at,
    'updatedAt', o.updated_at,
    'startedAt', o.started_at,
    'submittedAt', o.submitted_at,
    'finishedAt', o.finished_at,
    'timer', case
      when o.timer_limit_ms is null then null
      else jsonb_build_object(
        'state', o.timer_state,
        'limitMs', o.timer_limit_ms,
        'accumulatedMs', o.timer_accumulated_ms,
        'startedAt', o.timer_started_at
      )
    end,
    'steps', coalesce(
      (
        select jsonb_agg(
          jsonb_build_object(
            'stepId', s.step_id,
            'position', s.position,
            'kind', s.kind,
            'autoCorrected', s.auto_corrected,
            'attempts', s.attempts,
            'shieldUsesRemaining', s.shield_uses_remaining,
            'completed', s.completed,
            'lastAnswer', s.last_answer,
            'lastResult', s.last_result
          )
          order by s.position
        )
        from public.occurrence_steps s
        where s.occurrence_id = o.id
      ),
      '[]'::jsonb
    ),
    'options', coalesce(
      (
        select jsonb_agg(
          jsonb_build_object(
            'templateId', op.template_id,
            'position', op.position
          )
          order by op.position
        )
        from public.occurrence_options op
        where op.occurrence_id = o.id
      ),
      '[]'::jsonb
    )
  )
  from public.occurrences o
  where o.id = p_occurrence_id;
$$;

comment on function private.occurrence_payload(uuid) is
  'Projecao de retorno dos comandos; inclui resposta da propria crianca e nunca o gabarito.';

revoke all on function private.occurrence_payload(uuid) from public;

-- ---------------------------------------------------------------------------
-- private.replay_command e private.store_command
-- ---------------------------------------------------------------------------

create function private.replay_command(
  p_occurrence_id uuid,
  p_request_id uuid,
  p_command text,
  p_step_id uuid
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_actor_id uuid := app.current_profile_id();
  v_request private.command_requests%rowtype;
begin
  if v_actor_id is null then
    perform private.raise_domain_error(
      'INVALID_ACTOR', 'ator nao tem perfil ativo'
    );
  end if;

  select r.* into v_request
  from private.command_requests r
  where r.actor_id = v_actor_id
    and r.occurrence_id = p_occurrence_id
    and r.request_id = p_request_id;

  if not found then
    return null;
  end if;

  if v_request.command <> p_command or v_request.step_id is distinct from p_step_id then
    perform private.raise_domain_error(
      'INVALID_ID', 'request_id ja usado em outro comando ou etapa'
    );
  end if;

  return v_request.response;
end;
$$;

comment on function private.replay_command(uuid, uuid, text, uuid) is
  'Devolve a resposta anterior do mesmo request_id ou null; recusa uso cruzado.';

revoke all on function private.replay_command(uuid, uuid, text, uuid) from public;

create function private.store_command(
  p_occurrence_id uuid,
  p_request_id uuid,
  p_command text,
  p_step_id uuid,
  p_response jsonb
)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_actor_id uuid := app.current_profile_id();
begin
  if v_actor_id is null then
    perform private.raise_domain_error(
      'INVALID_ACTOR', 'ator nao tem perfil ativo'
    );
  end if;

  insert into private.command_requests (
    actor_id, occurrence_id, request_id, command, step_id, response
  )
  values (
    v_actor_id, p_occurrence_id, p_request_id, p_command, p_step_id, p_response
  );
exception
  when unique_violation then
    perform private.raise_domain_error(
      'INVALID_ID', 'request_id ja registrado para esta ocorrencia'
    );
end;
$$;

comment on function private.store_command(uuid, uuid, text, uuid, jsonb) is
  'Grava a resposta do comando para replay; a chave unica e a trava final.';

revoke all on function private.store_command(uuid, uuid, text, uuid, jsonb) from public;

-- ---------------------------------------------------------------------------
-- private.award_child_base e private.award_parent_approve
-- ---------------------------------------------------------------------------

create function private.award_child_base(p_occurrence_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_occurrence public.occurrences%rowtype;
  v_actor_id uuid := app.current_profile_id();
begin
  select o.* into v_occurrence
  from public.occurrences o
  where o.id = p_occurrence_id;

  if not found then
    perform private.raise_domain_error(
      'OCCURRENCE_NOT_FOUND', 'ocorrencia nao encontrada'
    );
  end if;

  if v_occurrence.points_base <= 0 then
    return;
  end if;

  insert into public.point_ledger (
    family_id, child_id, occurrence_id, kind, amount, entry_key, created_by
  )
  values (
    v_occurrence.family_id,
    v_occurrence.child_id,
    v_occurrence.id,
    'child_base',
    v_occurrence.points_base,
    'child_base:' || v_occurrence.id::text,
    v_actor_id
  )
  on conflict on constraint point_ledger_entry_key_key do nothing;
end;
$$;

comment on function private.award_child_base(uuid) is
  'Credita points_base a crianca uma unica vez por ocorrencia.';

revoke all on function private.award_child_base(uuid) from public;

create function private.award_parent_approve(p_occurrence_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_occurrence public.occurrences%rowtype;
  v_template_id uuid;
  v_responsible_id uuid;
  v_actor_id uuid := app.current_profile_id();
  v_points integer;
begin
  select o.* into v_occurrence
  from public.occurrences o
  where o.id = p_occurrence_id;

  if not found then
    perform private.raise_domain_error(
      'OCCURRENCE_NOT_FOUND', 'ocorrencia nao encontrada'
    );
  end if;

  v_template_id := coalesce(
    v_occurrence.template_id,
    (
      select v.template_id
      from public.task_versions v
      where v.id = v_occurrence.version_id
    )
  );

  if v_occurrence.points_base <= 0 or v_template_id is null then
    return;
  end if;

  select t.responsible_id into v_responsible_id
  from public.task_templates t
  where t.id = v_template_id;

  if not found then
    perform private.raise_domain_error(
      'TASK_NOT_FOUND', 'tarefa da ocorrencia nao encontrada'
    );
  end if;

  v_points := greatest(1, floor(v_occurrence.points_base * 0.5)::integer);

  insert into public.point_ledger (
    family_id, profile_id, occurrence_id, kind, amount, entry_key, created_by
  )
  values (
    v_occurrence.family_id,
    v_responsible_id,
    v_occurrence.id,
    'parent_approve',
    v_points,
    'parent_approve:' || v_occurrence.id::text,
    v_actor_id
  )
  on conflict on constraint point_ledger_entry_key_key do nothing;
end;
$$;

comment on function private.award_parent_approve(uuid) is
  'Credita 50% do base ao responsavel, minimo 1, uma unica vez por ocorrencia aprovada.';

revoke all on function private.award_parent_approve(uuid) from public;

-- ---------------------------------------------------------------------------
-- private.pause_timer_if_running
-- ---------------------------------------------------------------------------

create function private.pause_timer_if_running(p_occurrence_id uuid)
returns void
language sql
volatile
security definer
set search_path = ''
as $$
  update public.occurrences
  set timer_state = 'paused',
      timer_accumulated_ms = timer_accumulated_ms
        + greatest(
          0,
          floor(
            extract(epoch from (now() - timer_started_at)) * 1000
          )::integer
        ),
      timer_started_at = null
  where id = p_occurrence_id
    and timer_state = 'running';
$$;

comment on function private.pause_timer_if_running(uuid) is
  'Pausa o timer em execucao somando o tempo decorrido; nao mexe em ocorrencia sem timer.';

revoke all on function private.pause_timer_if_running(uuid) from public;

-- ---------------------------------------------------------------------------
-- public.start_occurrence
-- ---------------------------------------------------------------------------

create function public.start_occurrence(p_occurrence_id uuid)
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
  v_occurrence := private.lock_child_occurrence(p_occurrence_id);

  if v_occurrence.status in ('aprovada', 'cancelada') then
    perform private.raise_domain_error(
      'INVALID_TRANSITION', 'esta ocorrencia ja terminou'
    );
  end if;

  if v_occurrence.status = 'emAndamento' then
    return private.occurrence_payload(p_occurrence_id);
  end if;

  if v_occurrence.status <> 'pendente' then
    perform private.raise_domain_error(
      'INVALID_TRANSITION', 'so e possivel comecar uma ocorrencia pendente'
    );
  end if;

  if v_occurrence.source_type = 'choice_group'
    and v_occurrence.version_id is null
  then
    perform private.raise_domain_error(
      'INVALID_TRANSITION', 'escolha uma opcao antes de comecar'
    );
  end if;

  update public.occurrences
  set status = 'emAndamento',
      started_at = v_now,
      timer_state = case
        when timer_state = 'notStarted' then 'running' else timer_state
      end,
      timer_started_at = case
        when timer_state = 'notStarted' then v_now else timer_started_at
      end
  where id = p_occurrence_id;

  insert into public.occurrence_events (
    family_id, child_id, occurrence_id, type, actor_id
  )
  values (
    v_occurrence.family_id, v_occurrence.child_id, p_occurrence_id,
    'OccurrenceStarted', app.current_profile_id()
  );

  return private.occurrence_payload(p_occurrence_id);
end;
$$;

comment on function public.start_occurrence(uuid) is
  'Inicia a ocorrencia da crianca; repetir em emAndamento devolve o estado sem evento.';

revoke all on function public.start_occurrence(uuid) from public, anon, authenticated;
grant execute on function public.start_occurrence(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- public.answer_step
-- ---------------------------------------------------------------------------

create function public.answer_step(
  p_occurrence_id uuid,
  p_step_id uuid,
  p_answer text,
  p_request_id uuid
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_occurrence public.occurrences%rowtype;
  v_step public.occurrence_steps%rowtype;
  v_answer text := coalesce(p_answer, '');
  v_trimmed text := btrim(coalesce(p_answer, ''), E' \t\n\r\f\v');
  v_correct boolean := false;
  v_replay jsonb;
  v_response jsonb;
begin
  v_occurrence := private.lock_child_occurrence(p_occurrence_id);

  if p_request_id is null then
    perform private.raise_domain_error(
      'INVALID_ID', 'request_id obrigatorio para responder'
    );
  end if;

  v_replay := private.replay_command(
    p_occurrence_id, p_request_id, 'answer_step', p_step_id
  );

  if v_replay is not null then
    return v_replay;
  end if;

  if v_occurrence.status <> 'emAndamento' then
    perform private.raise_domain_error(
      'INVALID_TRANSITION', 'responder exige uma ocorrencia em andamento'
    );
  end if;

  select s.* into v_step
  from public.occurrence_steps s
  where s.occurrence_id = p_occurrence_id
    and s.step_id = p_step_id;

  if not found then
    perform private.raise_domain_error(
      'STEP_NOT_FOUND', 'etapa nao encontrada nesta ocorrencia'
    );
  end if;

  if v_step.completed then
    perform private.raise_domain_error(
      'INVALID_TRANSITION', 'esta etapa ja foi concluida'
    );
  end if;

  if v_step.kind = 'quiz' and v_step.auto_corrected then
    select app.answers_match(k.correct_answer, v_answer)
    into v_correct
    from private.step_answer_keys k
    where k.step_id = p_step_id;

    v_correct := coalesce(v_correct, false);
  end if;

  if v_step.kind <> 'quiz' or not v_step.auto_corrected then
    update public.occurrence_steps
    set attempts = attempts + 1,
        completed = true,
        last_answer = case
          when v_trimmed <> '' then v_answer else last_answer
        end
    where occurrence_id = p_occurrence_id
      and step_id = p_step_id;

    insert into public.occurrence_events (
      family_id, child_id, occurrence_id, type, actor_id, step_id, detail
    )
    values (
      v_occurrence.family_id, v_occurrence.child_id, p_occurrence_id,
      'StepAnswered', app.current_profile_id(), p_step_id, 'completed'
    );
  elsif v_correct then
    update public.occurrence_steps
    set attempts = attempts + 1,
        completed = true,
        last_answer = v_answer,
        last_result = 'correct'
    where occurrence_id = p_occurrence_id
      and step_id = p_step_id;

    insert into public.occurrence_events (
      family_id, child_id, occurrence_id, type, actor_id, step_id, detail
    )
    values (
      v_occurrence.family_id, v_occurrence.child_id, p_occurrence_id,
      'StepAnswered', app.current_profile_id(), p_step_id, 'correct'
    );
  elsif v_step.shield_uses_remaining > 0 then
    update public.occurrence_steps
    set attempts = attempts + 1,
        shield_uses_remaining = shield_uses_remaining - 1,
        last_answer = v_answer,
        last_result = 'wrong'
    where occurrence_id = p_occurrence_id
      and step_id = p_step_id;

    insert into public.occurrence_events (
      family_id, child_id, occurrence_id, type, actor_id, step_id, detail
    )
    values
      (
        v_occurrence.family_id, v_occurrence.child_id, p_occurrence_id,
        'StepAnswered', app.current_profile_id(), p_step_id, 'wrong'
      ),
      (
        v_occurrence.family_id, v_occurrence.child_id, p_occurrence_id,
        'ShieldUsed', app.current_profile_id(), p_step_id, 'step'
      );
  else
    update public.occurrence_steps
    set attempts = attempts + 1,
        last_answer = v_answer,
        last_result = 'wrong'
    where occurrence_id = p_occurrence_id
      and step_id = p_step_id;

    perform private.pause_timer_if_running(p_occurrence_id);

    update public.occurrences
    set status = 'aguardandoResponsavel',
        wait_reason = 'respostaIncorreta'
    where id = p_occurrence_id;

    insert into public.occurrence_events (
      family_id, child_id, occurrence_id, type, actor_id, step_id, detail
    )
    values (
      v_occurrence.family_id, v_occurrence.child_id, p_occurrence_id,
      'StepAnswered', app.current_profile_id(), p_step_id, 'wrong'
    );
  end if;

  v_response := private.occurrence_payload(p_occurrence_id);

  perform private.store_command(
    p_occurrence_id, p_request_id, 'answer_step', p_step_id, v_response
  );

  return v_response;
end;
$$;

comment on function public.answer_step(uuid, uuid, text, uuid) is
  'Corrige e grava a resposta da crianca; replay por request_id e nunca devolve o gabarito.';

revoke all on function public.answer_step(uuid, uuid, text, uuid)
  from public, anon, authenticated;
grant execute on function public.answer_step(uuid, uuid, text, uuid)
  to authenticated;

-- ---------------------------------------------------------------------------
-- public.use_shield
-- ---------------------------------------------------------------------------

create function public.use_shield(
  p_occurrence_id uuid,
  p_step_id uuid,
  p_request_id uuid
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_occurrence public.occurrences%rowtype;
  v_step public.occurrence_steps%rowtype;
  v_replay jsonb;
  v_response jsonb;
begin
  v_occurrence := private.lock_child_occurrence(p_occurrence_id);

  if p_request_id is null then
    perform private.raise_domain_error(
      'INVALID_ID', 'request_id obrigatorio para usar o escudo'
    );
  end if;

  v_replay := private.replay_command(
    p_occurrence_id, p_request_id, 'use_shield', p_step_id
  );

  if v_replay is not null then
    return v_replay;
  end if;

  if not (
    v_occurrence.status = 'emAndamento'
    or (
      v_occurrence.status = 'aguardandoResponsavel'
      and v_occurrence.wait_reason = 'respostaIncorreta'
    )
  ) then
    perform private.raise_domain_error(
      'INVALID_TRANSITION',
      'escudo so e usado durante a tarefa ou apos uma resposta incorreta'
    );
  end if;

  select s.* into v_step
  from public.occurrence_steps s
  where s.occurrence_id = p_occurrence_id
    and s.step_id = p_step_id;

  if not found then
    perform private.raise_domain_error(
      'STEP_NOT_FOUND', 'etapa nao encontrada nesta ocorrencia'
    );
  end if;

  if v_step.kind <> 'quiz' then
    perform private.raise_domain_error(
      'INVALID_STEP', 'escudo so existe em passo de quiz'
    );
  end if;

  if v_step.shield_uses_remaining <= 0 then
    perform private.raise_domain_error(
      'SHIELD_NOT_AVAILABLE', 'nao ha escudo disponivel para esta etapa'
    );
  end if;

  update public.occurrence_steps
  set shield_uses_remaining = shield_uses_remaining - 1
  where occurrence_id = p_occurrence_id
    and step_id = p_step_id;

  if v_occurrence.status = 'aguardandoResponsavel' then
    update public.occurrences
    set status = 'emAndamento',
        wait_reason = null
    where id = p_occurrence_id;
  end if;

  insert into public.occurrence_events (
    family_id, child_id, occurrence_id, type, actor_id, step_id, detail
  )
  values (
    v_occurrence.family_id, v_occurrence.child_id, p_occurrence_id,
    'ShieldUsed', app.current_profile_id(), p_step_id, 'step'
  );

  v_response := private.occurrence_payload(p_occurrence_id);

  perform private.store_command(
    p_occurrence_id, p_request_id, 'use_shield', p_step_id, v_response
  );

  return v_response;
end;
$$;

comment on function public.use_shield(uuid, uuid, uuid) is
  'Consome o escudo da etapa e devolve a ocorrencia; sem estoque no schema ate a Etapa 8.';

revoke all on function public.use_shield(uuid, uuid, uuid)
  from public, anon, authenticated;
grant execute on function public.use_shield(uuid, uuid, uuid)
  to authenticated;

-- ---------------------------------------------------------------------------
-- public.get_choice_group_options
-- ---------------------------------------------------------------------------

create function public.get_choice_group_options(p_occurrence_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_occurrence public.occurrences%rowtype;
  v_options jsonb;
begin
  select o.* into v_occurrence
  from public.occurrences o
  where o.id = p_occurrence_id
    and o.family_id = app.current_family_id();

  if not found then
    perform private.raise_domain_error(
      'OCCURRENCE_NOT_FOUND', 'ocorrencia nao encontrada na familia'
    );
  end if;

  if app.current_child_id() is not null then
    if v_occurrence.child_id <> app.current_child_id() then
      perform private.raise_domain_error(
        'ROLE_NOT_ALLOWED', 'esta ocorrencia nao e desta crianca'
      );
    end if;
  elsif not app.is_parent() then
    perform private.raise_domain_error(
      'ROLE_NOT_ALLOWED', 'ator nao pode ler as opcoes desta ocorrencia'
    );
  end if;

  if v_occurrence.source_type <> 'choice_group' then
    perform private.raise_domain_error(
      'INVALID_CHOICE_GROUP', 'esta ocorrencia nao e um grupo de escolha'
    );
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'templateId', op.template_id,
        'position', op.position,
        'title', v.title,
        'icon', v.icon,
        'category', v.category,
        'pointsBase', v.points_base,
        'requiresConfirmation', v.requires_confirmation,
        'timerLimitMs', v.timer_limit_ms
      )
      order by op.position
    ),
    '[]'::jsonb
  )
  into v_options
  from public.occurrence_options op
  left join lateral (
    select tv.title, tv.icon, tv.category, tv.points_base,
           tv.requires_confirmation, tv.timer_limit_ms
    from public.task_versions tv
    where tv.template_id = op.template_id
    order by tv.version_number desc
    limit 1
  ) v on true
  where op.occurrence_id = p_occurrence_id;

  return v_options;
end;
$$;

comment on function public.get_choice_group_options(uuid) is
  'Opcoes do grupo com os dados da versao mais recente; so para a crianca dona ou responsavel da familia.';

revoke all on function public.get_choice_group_options(uuid)
  from public, anon, authenticated;
grant execute on function public.get_choice_group_options(uuid)
  to authenticated;

-- ---------------------------------------------------------------------------
-- public.choose_option
-- ---------------------------------------------------------------------------

create function public.choose_option(
  p_occurrence_id uuid,
  p_template_id uuid
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_occurrence public.occurrences%rowtype;
  v_version public.task_versions%rowtype;
  v_chosen_template_id uuid;
begin
  v_occurrence := private.lock_child_occurrence(p_occurrence_id);

  if p_template_id is null then
    perform private.raise_domain_error(
      'INVALID_ID', 'a opcao escolhida precisa de template'
    );
  end if;

  if v_occurrence.source_type <> 'choice_group' then
    perform private.raise_domain_error(
      'INVALID_TRANSITION', 'esta ocorrencia nao e um grupo de escolha'
    );
  end if;

  if v_occurrence.status <> 'pendente' then
    perform private.raise_domain_error(
      'INVALID_TRANSITION', 'a escolha so acontece antes de comecar'
    );
  end if;

  if v_occurrence.version_id is not null then
    select v.template_id into v_chosen_template_id
    from public.task_versions v
    where v.id = v_occurrence.version_id;

    if v_chosen_template_id = p_template_id then
      return private.occurrence_payload(p_occurrence_id);
    end if;

    perform private.raise_domain_error(
      'INVALID_TRANSITION', 'a opcao desta ocorrencia ja foi escolhida'
    );
  end if;

  if not exists (
    select 1
    from public.occurrence_options op
    where op.occurrence_id = p_occurrence_id
      and op.template_id = p_template_id
  ) then
    perform private.raise_domain_error(
      'INVALID_CHOICE_GROUP', 'opcao escolhida nao pertence ao grupo'
    );
  end if;

  select v.* into v_version
  from public.task_versions v
  where v.template_id = p_template_id
  order by v.version_number desc
  limit 1;

  if not found then
    perform private.raise_domain_error(
      'VERSION_NOT_FOUND', 'a opcao escolhida nao tem versao'
    );
  end if;

  update public.occurrences
  set version_id = v_version.id,
      title = v_version.title,
      scheduled_time = v_version.scheduled_time,
      points_base = v_version.points_base,
      requires_confirmation = v_version.requires_confirmation,
      step_order_mode = v_version.step_order_mode,
      timer_limit_ms = v_version.timer_limit_ms,
      timer_state = case
        when v_version.timer_limit_ms is null then null else 'notStarted'
      end,
      timer_accumulated_ms = case
        when v_version.timer_limit_ms is null then null else 0
      end,
      timer_started_at = null
  where id = p_occurrence_id;

  insert into public.occurrence_steps (
    family_id, child_id, occurrence_id, step_id, version_id, position,
    original_position, kind, auto_corrected, shield_uses_remaining
  )
  select
    v_occurrence.family_id, v_occurrence.child_id, p_occurrence_id, s.id,
    v_version.id, s.position, s.position, s.kind,
    (
      s.kind = 'quiz' and exists (
        select 1 from private.step_answer_keys k where k.step_id = s.id
      )
    ),
    case
      when s.kind = 'quiz'
        and s.shield_enabled
        and exists (
          select 1 from private.step_answer_keys k where k.step_id = s.id
        )
      then 1
      else 0
    end
  from public.task_steps s
  where s.version_id = v_version.id;

  insert into public.occurrence_events (
    family_id, child_id, occurrence_id, type, actor_id
  )
  values (
    v_occurrence.family_id, v_occurrence.child_id, p_occurrence_id,
    'OptionChosen', app.current_profile_id()
  );

  return private.occurrence_payload(p_occurrence_id);
end;
$$;

comment on function public.choose_option(uuid, uuid) is
  'Fixa a opcao e a versao da ocorrencia de grupo; repetir a mesma opcao devolve o estado sem evento.';

revoke all on function public.choose_option(uuid, uuid)
  from public, anon, authenticated;
grant execute on function public.choose_option(uuid, uuid)
  to authenticated;

-- ---------------------------------------------------------------------------
-- public.reorder_steps
-- ---------------------------------------------------------------------------

create function public.reorder_steps(
  p_occurrence_id uuid,
  p_step_order uuid[]
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_occurrence public.occurrences%rowtype;
  v_current uuid[];
  v_count integer;
begin
  v_occurrence := private.lock_child_occurrence(p_occurrence_id);

  if v_occurrence.status not in ('pendente', 'emAndamento') then
    perform private.raise_domain_error(
      'INVALID_TRANSITION', 'a ordem so muda antes do envio'
    );
  end if;

  if v_occurrence.step_order_mode <> 'child' then
    perform private.raise_domain_error(
      'INVALID_STEP_ORDER', 'esta tarefa tem ordem fixa definida pelo responsavel'
    );
  end if;

  select array_agg(s.step_id order by s.position), count(*)
  into v_current, v_count
  from public.occurrence_steps s
  where s.occurrence_id = p_occurrence_id;

  if p_step_order is null
    or cardinality(p_step_order) <> v_count
    or array_position(p_step_order, null) is not null
    or (
      select count(distinct x)
      from unnest(p_step_order) as x
    ) <> v_count
    or (
      select count(*)
      from public.occurrence_steps s
      where s.occurrence_id = p_occurrence_id
        and s.step_id = any (p_step_order)
    ) <> v_count
  then
    perform private.raise_domain_error(
      'INVALID_STEP_ORDER', 'a nova ordem precisa conter cada etapa exatamente uma vez'
    );
  end if;

  if v_current = p_step_order then
    return private.occurrence_payload(p_occurrence_id);
  end if;

  update public.occurrence_steps
  set position = position + 1000
  where occurrence_id = p_occurrence_id;

  for v_index in 1..v_count loop
    update public.occurrence_steps
    set position = v_index
    where occurrence_id = p_occurrence_id
      and step_id = p_step_order[v_index];
  end loop;

  insert into public.occurrence_events (
    family_id, child_id, occurrence_id, type, actor_id
  )
  values (
    v_occurrence.family_id, v_occurrence.child_id, p_occurrence_id,
    'StepsReordered', app.current_profile_id()
  );

  return private.occurrence_payload(p_occurrence_id);
end;
$$;

comment on function public.reorder_steps(uuid, uuid[]) is
  'Reordena as etapas da crianca em duas fases; a ordem ja aplicada devolve o estado sem evento.';

revoke all on function public.reorder_steps(uuid, uuid[])
  from public, anon, authenticated;
grant execute on function public.reorder_steps(uuid, uuid[])
  to authenticated;

-- ---------------------------------------------------------------------------
-- public.pause_timer e public.resume_timer
-- ---------------------------------------------------------------------------

create function public.pause_timer(
  p_occurrence_id uuid,
  p_reason text
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_occurrence public.occurrences%rowtype;
begin
  v_occurrence := private.lock_child_occurrence(p_occurrence_id);

  if v_occurrence.status <> 'emAndamento' then
    perform private.raise_domain_error(
      'INVALID_TRANSITION', 'so e possivel pausar uma tarefa em andamento'
    );
  end if;

  if p_reason not in ('appExit', 'help', 'timeRequest') then
    perform private.raise_domain_error(
      'INVALID_ID', 'motivo de pausa desconhecido'
    );
  end if;

  if v_occurrence.timer_state is null
    or v_occurrence.timer_state = 'notStarted'
  then
    perform private.raise_domain_error(
      'TIMER_NOT_RUNNING', 'o timer nao esta rodando'
    );
  end if;

  if v_occurrence.timer_state = 'paused' then
    return private.occurrence_payload(p_occurrence_id);
  end if;

  perform private.pause_timer_if_running(p_occurrence_id);

  insert into public.occurrence_events (
    family_id, child_id, occurrence_id, type, actor_id, detail
  )
  values (
    v_occurrence.family_id, v_occurrence.child_id, p_occurrence_id,
    'TimerPaused', app.current_profile_id(), p_reason
  );

  return private.occurrence_payload(p_occurrence_id);
end;
$$;

comment on function public.pause_timer(uuid, text) is
  'Pausa o timer em andamento; repetir com o timer ja pausado devolve o estado sem evento.';

revoke all on function public.pause_timer(uuid, text)
  from public, anon, authenticated;
grant execute on function public.pause_timer(uuid, text)
  to authenticated;

create function public.resume_timer(p_occurrence_id uuid)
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
  v_occurrence := private.lock_child_occurrence(p_occurrence_id);

  if v_occurrence.status <> 'emAndamento' then
    perform private.raise_domain_error(
      'INVALID_TRANSITION', 'so e possivel retomar uma tarefa em andamento'
    );
  end if;

  if v_occurrence.timer_state is null
    or v_occurrence.timer_state = 'notStarted'
  then
    perform private.raise_domain_error(
      'TIMER_NOT_PAUSED', 'o timer nao esta pausado'
    );
  end if;

  if v_occurrence.timer_state = 'running' then
    return private.occurrence_payload(p_occurrence_id);
  end if;

  update public.occurrences
  set timer_state = 'running',
      timer_started_at = v_now
  where id = p_occurrence_id;

  insert into public.occurrence_events (
    family_id, child_id, occurrence_id, type, actor_id
  )
  values (
    v_occurrence.family_id, v_occurrence.child_id, p_occurrence_id,
    'TimerResumed', app.current_profile_id()
  );

  return private.occurrence_payload(p_occurrence_id);
end;
$$;

comment on function public.resume_timer(uuid) is
  'Retoma o timer pausado; repetir com o timer ja rodando devolve o estado sem evento.';

revoke all on function public.resume_timer(uuid)
  from public, anon, authenticated;
grant execute on function public.resume_timer(uuid)
  to authenticated;

-- ---------------------------------------------------------------------------
-- public.submit_occurrence
-- ---------------------------------------------------------------------------

create function public.submit_occurrence(p_occurrence_id uuid)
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

  if v_occurrence.timer_limit_ms is not null then
    if v_occurrence.timer_state = 'running' then
      v_expired := (
        v_occurrence.timer_accumulated_ms
        + greatest(
          0,
          floor(
            extract(epoch from (v_now - v_occurrence.timer_started_at)) * 1000
          )::integer
        )
      ) >= v_occurrence.timer_limit_ms;
    elsif v_occurrence.timer_state = 'paused' then
      v_expired := v_occurrence.timer_accumulated_ms
        >= v_occurrence.timer_limit_ms;
    end if;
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
  'Envia a ocorrencia; sem confirmacao aprova e credita os pontos na mesma transacao, com replay pelo estado.';

revoke all on function public.submit_occurrence(uuid)
  from public, anon, authenticated;
grant execute on function public.submit_occurrence(uuid)
  to authenticated;

-- ---------------------------------------------------------------------------
-- public.request_help e public.request_more_time
-- ---------------------------------------------------------------------------

create function public.request_help(p_occurrence_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_occurrence public.occurrences%rowtype;
begin
  v_occurrence := private.lock_child_occurrence(p_occurrence_id);

  if v_occurrence.status = 'aguardandoResponsavel'
    and v_occurrence.wait_reason = 'pedidoDeAjuda'
  then
    return private.occurrence_payload(p_occurrence_id);
  end if;

  if v_occurrence.status not in ('pendente', 'emAndamento') then
    perform private.raise_domain_error(
      'INVALID_TRANSITION', 'pedido de ajuda so antes de terminar'
    );
  end if;

  perform private.pause_timer_if_running(p_occurrence_id);

  update public.occurrences
  set status = 'aguardandoResponsavel',
      wait_reason = 'pedidoDeAjuda'
  where id = p_occurrence_id;

  insert into public.occurrence_events (
    family_id, child_id, occurrence_id, type, actor_id
  )
  values (
    v_occurrence.family_id, v_occurrence.child_id, p_occurrence_id,
    'HelpRequested', app.current_profile_id()
  );

  return private.occurrence_payload(p_occurrence_id);
end;
$$;

comment on function public.request_help(uuid) is
  'Pede ajuda ao responsavel e pausa o timer; repetir o pedido devolve o estado sem evento.';

revoke all on function public.request_help(uuid)
  from public, anon, authenticated;
grant execute on function public.request_help(uuid)
  to authenticated;

create function public.request_more_time(p_occurrence_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_occurrence public.occurrences%rowtype;
begin
  v_occurrence := private.lock_child_occurrence(p_occurrence_id);

  if v_occurrence.status = 'aguardandoResponsavel'
    and v_occurrence.wait_reason = 'pedidoDeTempo'
  then
    return private.occurrence_payload(p_occurrence_id);
  end if;

  if v_occurrence.status not in ('pendente', 'emAndamento') then
    perform private.raise_domain_error(
      'INVALID_TRANSITION', 'pedido de tempo so antes de terminar'
    );
  end if;

  perform private.pause_timer_if_running(p_occurrence_id);

  update public.occurrences
  set status = 'aguardandoResponsavel',
      wait_reason = 'pedidoDeTempo'
  where id = p_occurrence_id;

  insert into public.occurrence_events (
    family_id, child_id, occurrence_id, type, actor_id
  )
  values (
    v_occurrence.family_id, v_occurrence.child_id, p_occurrence_id,
    'MoreTimeRequested', app.current_profile_id()
  );

  return private.occurrence_payload(p_occurrence_id);
end;
$$;

comment on function public.request_more_time(uuid) is
  'Pede mais tempo ao responsavel e pausa o timer; repetir o pedido devolve o estado sem evento.';

revoke all on function public.request_more_time(uuid)
  from public, anon, authenticated;
grant execute on function public.request_more_time(uuid)
  to authenticated;
