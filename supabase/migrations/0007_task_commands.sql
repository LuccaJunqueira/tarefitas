-- Etapa 3, B4: criacao, edicao, arquivamento e grupo de escolha.
--
-- Regras desta migration:
--   * toda funcao de escrita valida ator, familia, crianca e escopo antes de
--     gravar; o papel exigido e responsavel da familia;
--   * a edicao e atomica: versao + etapas + gabaritos + plano de reconciliacao
--     na mesma transacao, chamando `public.apply_generation_plan` (0006), para o
--     cliente nao conseguir pular a validacao do plano;
--   * o numero da versao e calculado sob `SELECT ... FOR UPDATE` no template;
--     a chave unica (template_id, version_number) fica como trava final;
--   * erros de regra usam mensagem = codigo estavel do dominio
--     (`INVALID_STEP`, `SHIELD_WITHOUT_ANSWER`, ...), para o adapter mapear sem
--     depender do texto do Postgres. As constraint triggers adiadas continuam
--     existindo como ultima barreira, mas as regras sao checadas aqui antes;
--   * `get_task_edit` e o unico caminho de leitura de `private.step_answer_keys`
--     e so responde ao responsavel da familia. Nenhum outro retorno inclui o
--     gabarito.

-- ---------------------------------------------------------------------------
-- private.raise_domain_error: erro de regra com codigo estavel.
-- ---------------------------------------------------------------------------

create function private.raise_domain_error(p_code text, p_detail text)
returns void
language plpgsql
stable
set search_path = ''
as $$
begin
  raise exception using
    errcode = 'P0001',
    message = p_code,
    detail = p_detail;
end;
$$;

comment on function private.raise_domain_error(text, text) is
  'Levanta erro de regra com message = codigo do dominio e detail legivel.';

revoke all on function private.raise_domain_error(text, text) from public;

-- ---------------------------------------------------------------------------
-- Ajuste da trava adiada do 0004
--
-- `task_versions_consistency` e constraint trigger adiada: roda no fim da
-- transacao, ja com o papel da sessao (`authenticated`), que nao tem USAGE em
-- `private`. A checagem apenas le `private.step_answer_keys` e `public`;
-- executa como dona para que um RPC bem-sucedido nao falhe no commit por
-- permissao de schema.
-- ---------------------------------------------------------------------------

alter function private.assert_version_consistency() security definer;

-- ---------------------------------------------------------------------------
-- private.assert_task_steps: mesma validacao para create_task e apply_task_edit.
--
-- A entrada e a lista de etapas do dominio, sem ids gerados aqui:
--   checklist { kind, title, items: [{ id, label }] }
--   quiz      { kind, question, correctAnswer?, shieldEnabled? }
--   essay     { kind, prompt }
-- ---------------------------------------------------------------------------

create function private.assert_task_steps(p_steps jsonb, p_requires_confirmation boolean)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_step jsonb;
  v_kind text;
  v_shield boolean;
  v_has_essay boolean := false;
begin
  if p_steps is null
    or jsonb_typeof(p_steps) is distinct from 'array'
    or jsonb_array_length(p_steps) = 0
  then
    perform private.raise_domain_error(
      'INVALID_STEP', 'tarefa precisa de pelo menos uma etapa'
    );
  end if;

  for v_step in select value from jsonb_array_elements(p_steps) loop
    if jsonb_typeof(v_step) is distinct from 'object' then
      perform private.raise_domain_error('INVALID_STEP', 'etapa precisa ser objeto');
    end if;

    v_kind := v_step ->> 'kind';

    if v_kind = 'checklist' then
      if btrim(coalesce(v_step ->> 'title', '')) = '' then
        perform private.raise_domain_error('INVALID_STEP', 'checklist precisa de titulo');
      end if;

      if jsonb_typeof(v_step -> 'items') is distinct from 'array'
        or jsonb_array_length(v_step -> 'items') = 0
      then
        perform private.raise_domain_error(
          'INVALID_STEP', 'checklist precisa de pelo menos um item'
        );
      end if;

      if exists (
        select 1
        from jsonb_array_elements(v_step -> 'items') as e
        where jsonb_typeof(e) is distinct from 'object'
          or btrim(coalesce(e ->> 'id', '')) = ''
          or btrim(coalesce(e ->> 'label', '')) = ''
      ) then
        perform private.raise_domain_error(
          'INVALID_STEP', 'item de checklist precisa de id e label nao vazios'
        );
      end if;

      if (
        select count(distinct e ->> 'id')
        from jsonb_array_elements(v_step -> 'items') as e
      ) <> jsonb_array_length(v_step -> 'items') then
        perform private.raise_domain_error(
          'INVALID_STEP', 'itens de checklist precisam ter id unico'
        );
      end if;

    elsif v_kind = 'quiz' then
      if btrim(coalesce(v_step ->> 'question', '')) = '' then
        perform private.raise_domain_error('INVALID_STEP', 'quiz precisa de pergunta');
      end if;

      if v_step ? 'shieldEnabled'
        and jsonb_typeof(v_step -> 'shieldEnabled') is distinct from 'boolean'
      then
        perform private.raise_domain_error(
          'INVALID_STEP', 'shieldEnabled precisa ser booleano'
        );
      end if;

      v_shield := coalesce((v_step ->> 'shieldEnabled')::boolean, false);

      if v_step ? 'correctAnswer' then
        if jsonb_typeof(v_step -> 'correctAnswer') is distinct from 'string'
          or btrim(v_step ->> 'correctAnswer') = ''
        then
          perform private.raise_domain_error(
            'INVALID_STEP', 'correctAnswer precisa ser texto nao vazio'
          );
        end if;
      elsif v_shield then
        perform private.raise_domain_error(
          'SHIELD_WITHOUT_ANSWER', 'escudo exige gabarito no passo de quiz'
        );
      end if;

    elsif v_kind = 'essay' then
      v_has_essay := true;

      if btrim(coalesce(v_step ->> 'prompt', '')) = '' then
        perform private.raise_domain_error('INVALID_STEP', 'dissertativa precisa de enunciado');
      end if;

    else
      perform private.raise_domain_error('INVALID_STEP', 'tipo de etapa desconhecido');
    end if;
  end loop;

  if v_has_essay and not coalesce(p_requires_confirmation, false) then
    perform private.raise_domain_error(
      'ESSAY_REQUIRES_CONFIRMATION', 'tarefa com dissertativa exige confirmacao'
    );
  end if;
end;
$$;

comment on function private.assert_task_steps(jsonb, boolean) is
  'Checa forma das etapas e regras de escudo/dissertativa com codigos do dominio.';

revoke all on function private.assert_task_steps(jsonb, boolean) from public;

-- ---------------------------------------------------------------------------
-- private.insert_task_steps: gera ids novos e grava etapas + gabaritos.
-- ---------------------------------------------------------------------------

create function private.insert_task_steps(
  p_version_id uuid,
  p_family_id uuid,
  p_child_id uuid,
  p_steps jsonb
)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_step jsonb;
  v_kind text;
  v_step_id uuid;
  v_position integer := 0;
begin
  for v_step in select value from jsonb_array_elements(p_steps) loop
    v_position := v_position + 1;
    v_step_id := gen_random_uuid();
    v_kind := v_step ->> 'kind';

    insert into public.task_steps (
      id, family_id, child_id, version_id, position, kind, title, question,
      prompt, checklist_items, shield_enabled
    )
    values (
      v_step_id,
      p_family_id,
      p_child_id,
      p_version_id,
      v_position,
      v_kind,
      case when v_kind = 'checklist' then v_step ->> 'title' end,
      case when v_kind = 'quiz' then v_step ->> 'question' end,
      case when v_kind = 'essay' then v_step ->> 'prompt' end,
      case when v_kind = 'checklist' then v_step -> 'items' end,
      case when v_kind = 'quiz'
        then coalesce((v_step ->> 'shieldEnabled')::boolean, false)
        else false
      end
    );

    if v_kind = 'quiz' and v_step ? 'correctAnswer' then
      insert into private.step_answer_keys (step_id, correct_answer)
      values (v_step_id, v_step ->> 'correctAnswer');
    end if;
  end loop;
end;
$$;

comment on function private.insert_task_steps(uuid, uuid, uuid, jsonb) is
  'Insere etapas de uma versao com ids novos e grava o gabarito em private.';

revoke all on function private.insert_task_steps(uuid, uuid, uuid, jsonb) from public;

-- ---------------------------------------------------------------------------
-- public.create_task
-- ---------------------------------------------------------------------------

create function public.create_task(
  p_template_id uuid,
  p_version_id uuid,
  p_child_id uuid,
  p_title text,
  p_icon text,
  p_category text,
  p_step_order_mode text,
  p_recurrence_kind text,
  p_recurrence_due_date date,
  p_recurrence_weekdays text[],
  p_recurrence_interval_days integer,
  p_starts_on date,
  p_scheduled_time time,
  p_requires_confirmation boolean,
  p_points_base integer,
  p_timer_limit_ms integer,
  p_steps jsonb
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_family_id uuid;
  v_responsible_id uuid;
  v_template public.task_templates%rowtype;
  v_version public.task_versions%rowtype;
  v_points integer;
begin
  if not app.is_parent() then
    perform private.raise_domain_error(
      'ROLE_NOT_ALLOWED', 'ator nao e responsavel da familia'
    );
  end if;

  v_family_id := app.current_family_id();
  v_responsible_id := app.current_profile_id();

  if v_family_id is null or v_responsible_id is null then
    perform private.raise_domain_error(
      'ROLE_NOT_ALLOWED', 'ator nao e responsavel da familia'
    );
  end if;

  if p_template_id is null or p_version_id is null then
    perform private.raise_domain_error('INVALID_ID', 'tarefa e versao precisam de id');
  end if;

  if not exists (
    select 1 from public.children c
    where c.id = p_child_id and c.family_id = v_family_id
  ) then
    perform private.raise_domain_error(
      'FAMILY_MISMATCH', 'crianca nao pertence a familia do ator'
    );
  end if;

  -- Reenvio do mesmo create: devolve o que ja existe sem duplicar.
  select t.* into v_template
  from public.task_templates t
  where t.id = p_template_id;

  if found then
    if v_template.family_id <> v_family_id or v_template.child_id <> p_child_id then
      perform private.raise_domain_error('INVALID_ID', 'id de tarefa ja pertence a outro escopo');
    end if;

    select v.* into v_version
    from public.task_versions v
    where v.id = p_version_id and v.template_id = p_template_id;

    if not found then
      perform private.raise_domain_error('INVALID_ID', 'id de versao ja usado em outro escopo');
    end if;

    return jsonb_build_object(
      'templateId', p_template_id,
      'versionId', p_version_id,
      'versionNumber', v_version.version_number,
      'created', false
    );
  end if;

  if exists (select 1 from public.task_versions v where v.id = p_version_id) then
    perform private.raise_domain_error('INVALID_ID', 'id de versao ja usado em outro escopo');
  end if;

  if btrim(coalesce(p_title, '')) = ''
    or btrim(coalesce(p_icon, '')) = ''
    or btrim(coalesce(p_category, '')) = ''
  then
    perform private.raise_domain_error(
      'INVALID_STEP', 'titulo, icone e categoria nao podem ficar vazios'
    );
  end if;

  if p_step_order_mode is null or p_step_order_mode not in ('fixed', 'child') then
    perform private.raise_domain_error('INVALID_STEP', 'modo de ordem das etapas invalido');
  end if;

  if not app.recurrence_fields_valid(
    p_recurrence_kind,
    p_recurrence_due_date,
    p_recurrence_weekdays,
    p_recurrence_interval_days,
    p_starts_on
  ) then
    perform private.raise_domain_error('INVALID_RECURRENCE', 'campos de recorrencia invalidos');
  end if;

  if p_points_base is null or p_points_base < 0 then
    perform private.raise_domain_error(
      'INVALID_POINTS', 'pontos precisam ser inteiro maior ou igual a zero'
    );
  end if;

  if p_timer_limit_ms is not null
    and p_timer_limit_ms not between 10000 and 7200000
  then
    perform private.raise_domain_error(
      'INVALID_TIMER_LIMIT', 'tempo limite precisa ficar entre 10 s e 2 h'
    );
  end if;

  perform private.assert_task_steps(p_steps, p_requires_confirmation);

  insert into public.task_templates (id, family_id, child_id, responsible_id)
  values (p_template_id, v_family_id, p_child_id, v_responsible_id);

  insert into public.task_versions (
    id, family_id, template_id, child_id, version_number, title, icon, category,
    step_order_mode, recurrence_kind, recurrence_due_date, recurrence_weekdays,
    recurrence_interval_days, starts_on, scheduled_time, requires_confirmation,
    points_base, timer_limit_ms, modified_by
  )
  values (
    p_version_id, v_family_id, p_template_id, p_child_id, 1, p_title, p_icon,
    p_category, p_step_order_mode, p_recurrence_kind, p_recurrence_due_date,
    p_recurrence_weekdays, p_recurrence_interval_days, p_starts_on,
    p_scheduled_time, coalesce(p_requires_confirmation, false), p_points_base,
    p_timer_limit_ms, v_responsible_id
  );

  perform private.insert_task_steps(p_version_id, v_family_id, p_child_id, p_steps);

  -- 25% do base ao responsavel, minimo 1, com chave idempotente pelo template.
  v_points := greatest(1, floor(p_points_base * 0.25)::integer);

  insert into public.point_ledger (
    family_id, profile_id, kind, amount, entry_key, created_by
  )
  values (
    v_family_id, v_responsible_id, 'parent_create', v_points,
    'parent_create:' || p_template_id::text, v_responsible_id
  )
  on conflict on constraint point_ledger_entry_key_key do nothing;

  return jsonb_build_object(
    'templateId', p_template_id,
    'versionId', p_version_id,
    'versionNumber', 1,
    'created', true
  );
end;
$$;

comment on function public.create_task(uuid, uuid, uuid, text, text, text, text, text, date, text[], integer, date, time, boolean, integer, integer, jsonb) is
  'Cria template, versao 1, etapas e gabaritos; reenvio com os mesmos ids nao duplica e nao devolve gabarito.';

revoke all on function public.create_task(uuid, uuid, uuid, text, text, text, text, text, date, text[], integer, date, time, boolean, integer, integer, jsonb)
  from public, anon, authenticated;
grant execute on function public.create_task(uuid, uuid, uuid, text, text, text, text, text, date, text[], integer, date, time, boolean, integer, integer, jsonb)
  to authenticated;

-- ---------------------------------------------------------------------------
-- public.apply_task_edit
-- ---------------------------------------------------------------------------

create function public.apply_task_edit(
  p_template_id uuid,
  p_version_id uuid,
  p_edits jsonb,
  p_create date[],
  p_update date[],
  p_remove uuid[]
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_family_id uuid;
  v_responsible_id uuid;
  v_template public.task_templates%rowtype;
  v_previous public.task_versions%rowtype;
  v_existing public.task_versions%rowtype;
  v_new_version_id uuid;
  v_version_number integer;
  v_title text;
  v_icon text;
  v_category text;
  v_step_order_mode text;
  v_kind text;
  v_due_date date;
  v_weekdays text[];
  v_interval_days integer;
  v_starts_on date;
  v_scheduled_time time;
  v_requires_confirmation boolean;
  v_points_base integer;
  v_timer_limit_ms integer;
  v_steps jsonb;
  v_plan jsonb;
  v_time_zone text;
  v_today date;
  v_window_end date;
  v_kept_touched integer;
  v_old_step record;
  v_new_step_id uuid;
begin
  if not app.is_parent() then
    perform private.raise_domain_error(
      'ROLE_NOT_ALLOWED', 'ator nao e responsavel da familia'
    );
  end if;

  v_family_id := app.current_family_id();
  v_responsible_id := app.current_profile_id();

  if v_family_id is null or v_responsible_id is null then
    perform private.raise_domain_error(
      'ROLE_NOT_ALLOWED', 'ator nao e responsavel da familia'
    );
  end if;

  -- Trava a corrida de duas edicoes: o numero da proxima versao so e lido
  -- depois deste lock, entao a segunda transacao ve a versao da primeira.
  select t.* into v_template
  from public.task_templates t
  where t.id = p_template_id
    and t.family_id = v_family_id
  for update;

  if not found then
    perform private.raise_domain_error('TASK_NOT_FOUND', 'tarefa nao encontrada na familia');
  end if;

  if v_template.archived_at is not null then
    perform private.raise_domain_error('INVALID_COMMAND', 'tarefa arquivada nao pode ser editada');
  end if;

  -- Reenvio da mesma edicao: a versao ja foi gravada e o plano ja foi aplicado
  -- na primeira chamada; esta chamada nao muda nada.
  if p_version_id is not null then
    select v.* into v_existing
    from public.task_versions v
    where v.id = p_version_id;

    if found then
      if v_existing.template_id <> p_template_id then
        perform private.raise_domain_error(
          'INVALID_ID', 'id de versao ja usado em outro escopo'
        );
      end if;

      return jsonb_build_object(
        'versionId', v_existing.id,
        'versionNumber', v_existing.version_number,
        'created', 0,
        'updated', 0,
        'removed', 0,
        'keptTouched', 0
      );
    end if;
  end if;

  select v.* into v_previous
  from public.task_versions v
  where v.template_id = p_template_id
  order by v.version_number desc
  limit 1;

  if not found then
    perform private.raise_domain_error('VERSION_NOT_FOUND', 'tarefa sem versao');
  end if;

  if p_edits is null or jsonb_typeof(p_edits) is distinct from 'object' then
    perform private.raise_domain_error('INVALID_COMMAND', 'edicao precisa ser objeto');
  end if;

  v_title := coalesce(p_edits ->> 'title', v_previous.title);
  v_icon := coalesce(p_edits ->> 'icon', v_previous.icon);
  v_category := coalesce(p_edits ->> 'category', v_previous.category);
  v_step_order_mode := coalesce(
    p_edits ->> 'stepOrderMode', v_previous.step_order_mode
  );

  if btrim(coalesce(v_title, '')) = ''
    or btrim(coalesce(v_icon, '')) = ''
    or btrim(coalesce(v_category, '')) = ''
  then
    perform private.raise_domain_error(
      'INVALID_STEP', 'titulo, icone e categoria nao podem ficar vazios'
    );
  end if;

  if v_step_order_mode not in ('fixed', 'child') then
    perform private.raise_domain_error('INVALID_STEP', 'modo de ordem das etapas invalido');
  end if;

  if p_edits ? 'requiresConfirmation' then
    if jsonb_typeof(p_edits -> 'requiresConfirmation') is distinct from 'boolean' then
      perform private.raise_domain_error(
        'INVALID_COMMAND', 'requiresConfirmation precisa ser booleano'
      );
    end if;
    v_requires_confirmation := (p_edits ->> 'requiresConfirmation')::boolean;
  else
    v_requires_confirmation := v_previous.requires_confirmation;
  end if;

  if p_edits ? 'pointsBase' then
    if jsonb_typeof(p_edits -> 'pointsBase') is distinct from 'number'
      or (p_edits ->> 'pointsBase')::numeric
        <> trunc((p_edits ->> 'pointsBase')::numeric)
    then
      perform private.raise_domain_error(
        'INVALID_POINTS', 'pontos precisam ser inteiro maior ou igual a zero'
      );
    end if;
    v_points_base := (p_edits ->> 'pointsBase')::integer;
  else
    v_points_base := v_previous.points_base;
  end if;

  if v_points_base is null or v_points_base < 0 then
    perform private.raise_domain_error(
      'INVALID_POINTS', 'pontos precisam ser inteiro maior ou igual a zero'
    );
  end if;

  if p_edits ? 'timerLimitMs' then
    if jsonb_typeof(p_edits -> 'timerLimitMs') = 'null' then
      v_timer_limit_ms := null;
    else
      if jsonb_typeof(p_edits -> 'timerLimitMs') is distinct from 'number'
        or (p_edits ->> 'timerLimitMs')::numeric
          <> trunc((p_edits ->> 'timerLimitMs')::numeric)
      then
        perform private.raise_domain_error(
          'INVALID_TIMER_LIMIT', 'tempo limite precisa ser inteiro em ms'
        );
      end if;
      v_timer_limit_ms := (p_edits ->> 'timerLimitMs')::integer;
    end if;
  else
    v_timer_limit_ms := v_previous.timer_limit_ms;
  end if;

  if v_timer_limit_ms is not null
    and v_timer_limit_ms not between 10000 and 7200000
  then
    perform private.raise_domain_error(
      'INVALID_TIMER_LIMIT', 'tempo limite precisa ficar entre 10 s e 2 h'
    );
  end if;

  if p_edits ? 'scheduledTime' then
    if jsonb_typeof(p_edits -> 'scheduledTime') = 'null' then
      v_scheduled_time := null;
    else
      if jsonb_typeof(p_edits -> 'scheduledTime') is distinct from 'string'
        or not pg_catalog.pg_input_is_valid(p_edits ->> 'scheduledTime', 'time')
      then
        perform private.raise_domain_error('INVALID_TIME', 'horario invalido');
      end if;
      v_scheduled_time := (p_edits ->> 'scheduledTime')::time;
    end if;
  else
    v_scheduled_time := v_previous.scheduled_time;
  end if;

  if p_edits ? 'startsOn' then
    if jsonb_typeof(p_edits -> 'startsOn') is distinct from 'string'
      or not pg_catalog.pg_input_is_valid(p_edits ->> 'startsOn', 'date')
    then
      perform private.raise_domain_error('INVALID_DATE', 'data de inicio invalida');
    end if;
    v_starts_on := (p_edits ->> 'startsOn')::date;
  else
    v_starts_on := v_previous.starts_on;
  end if;

  v_kind := v_previous.recurrence_kind;
  v_due_date := v_previous.recurrence_due_date;
  v_weekdays := v_previous.recurrence_weekdays;
  v_interval_days := v_previous.recurrence_interval_days;

  -- `edits.recurrence`, quando vem, substitui a recorrencia inteira (mesma
  -- semantica de `nextTaskVersion`); campos ausentes viram nulos.
  if p_edits ? 'recurrence' then
    if jsonb_typeof(p_edits -> 'recurrence') is distinct from 'object' then
      perform private.raise_domain_error('INVALID_RECURRENCE', 'recorrencia precisa ser objeto');
    end if;

    if jsonb_typeof(p_edits -> 'recurrence' -> 'kind') is distinct from 'string' then
      perform private.raise_domain_error('INVALID_RECURRENCE', 'tipo de recorrencia invalido');
    end if;

    v_kind := p_edits -> 'recurrence' ->> 'kind';
    v_due_date := null;
    v_weekdays := null;
    v_interval_days := null;

    if p_edits -> 'recurrence' ? 'dueDate'
      and jsonb_typeof(p_edits -> 'recurrence' -> 'dueDate') <> 'null'
    then
      if jsonb_typeof(p_edits -> 'recurrence' -> 'dueDate') is distinct from 'string'
        or not pg_catalog.pg_input_is_valid(
          p_edits -> 'recurrence' ->> 'dueDate', 'date'
        )
      then
        perform private.raise_domain_error('INVALID_DATE', 'data da recorrencia invalida');
      end if;
      v_due_date := (p_edits -> 'recurrence' ->> 'dueDate')::date;
    end if;

    if p_edits -> 'recurrence' ? 'weekdays'
      and jsonb_typeof(p_edits -> 'recurrence' -> 'weekdays') <> 'null'
    then
      if jsonb_typeof(p_edits -> 'recurrence' -> 'weekdays') is distinct from 'array'
        or exists (
          select 1
          from jsonb_array_elements(p_edits -> 'recurrence' -> 'weekdays') as d
          where jsonb_typeof(d) is distinct from 'string'
        )
      then
        perform private.raise_domain_error('INVALID_RECURRENCE', 'dias da semana invalidos');
      end if;

      v_weekdays := array(
        select jsonb_array_elements_text(p_edits -> 'recurrence' -> 'weekdays')
      );
    end if;

    if p_edits -> 'recurrence' ? 'intervalDays'
      and jsonb_typeof(p_edits -> 'recurrence' -> 'intervalDays') <> 'null'
    then
      if jsonb_typeof(p_edits -> 'recurrence' -> 'intervalDays') is distinct from 'number'
        or (p_edits -> 'recurrence' ->> 'intervalDays')::numeric
          <> trunc((p_edits -> 'recurrence' ->> 'intervalDays')::numeric)
      then
        perform private.raise_domain_error('INVALID_RECURRENCE', 'intervalo invalido');
      end if;

      v_interval_days := (p_edits -> 'recurrence' ->> 'intervalDays')::integer;
    end if;
  end if;

  if not app.recurrence_fields_valid(
    v_kind, v_due_date, v_weekdays, v_interval_days, v_starts_on
  ) then
    perform private.raise_domain_error('INVALID_RECURRENCE', 'campos de recorrencia invalidos');
  end if;

  if p_edits ? 'steps' then
    v_steps := p_edits -> 'steps';
    perform private.assert_task_steps(v_steps, v_requires_confirmation);
  end if;

  -- A versao nova e inserida antes das etapas; a constraint trigger adiada
  -- valida o conjunto no fim da transacao. A forma ja foi checada acima.
  v_new_version_id := coalesce(p_version_id, gen_random_uuid());

  if exists (select 1 from public.task_versions v where v.id = v_new_version_id) then
    perform private.raise_domain_error('INVALID_ID', 'id de versao ja usado em outro escopo');
  end if;

  v_version_number := v_previous.version_number + 1;

  insert into public.task_versions (
    id, family_id, template_id, child_id, version_number, title, icon, category,
    step_order_mode, recurrence_kind, recurrence_due_date, recurrence_weekdays,
    recurrence_interval_days, starts_on, scheduled_time, requires_confirmation,
    points_base, timer_limit_ms, modified_by
  )
  values (
    v_new_version_id, v_family_id, p_template_id, v_template.child_id,
    v_version_number, v_title, v_icon, v_category, v_step_order_mode, v_kind,
    v_due_date, v_weekdays, v_interval_days, v_starts_on, v_scheduled_time,
    v_requires_confirmation, v_points_base, v_timer_limit_ms, v_responsible_id
  );

  if p_edits ? 'steps' then
    perform private.insert_task_steps(
      v_new_version_id, v_family_id, v_template.child_id, v_steps
    );
  else
    -- Edicao sem mexer nas etapas reaproveita a forma anterior, mas com ids
    -- novos (o id da etapa pertence a versao) e copiando o gabarito.
    for v_old_step in
      select s.*
      from public.task_steps s
      where s.version_id = v_previous.id
      order by s.position
    loop
      v_new_step_id := gen_random_uuid();

      insert into public.task_steps (
        id, family_id, child_id, version_id, position, kind, title, question,
        prompt, checklist_items, shield_enabled
      )
      values (
        v_new_step_id, v_family_id, v_template.child_id, v_new_version_id,
        v_old_step.position, v_old_step.kind, v_old_step.title,
        v_old_step.question, v_old_step.prompt, v_old_step.checklist_items,
        v_old_step.shield_enabled
      );

      insert into private.step_answer_keys (step_id, correct_answer)
      select v_new_step_id, k.correct_answer
      from private.step_answer_keys k
      where k.step_id = v_old_step.id;
    end loop;
  end if;

  -- Mesma logica do 0006: valida janela/recorrencia latest, atualiza so
  -- intocada, remove so intocada que deixou de pertencer e nunca aceita
  -- plano do cliente sem recomputar a janela e a recorrencia.
  v_plan := public.apply_generation_plan(
    v_template.child_id, 'template', p_template_id, p_create, p_update, p_remove
  );

  select f.time_zone into v_time_zone
  from public.families f
  where f.id = v_family_id;

  v_today := (now() at time zone v_time_zone)::date;
  v_window_end := v_today + 13;

  -- Tocadas da janela cuja data saiu da recorrencia nova: nao entram no update
  -- (o banco so atualiza intocada) e nao podem ser removidas (`remove` de
  -- tocada e recusado), entao ficam como estao. Espelha `keptTouched` do
  -- dominio: tocada + data fora da recorrencia nova.
  select count(*) into v_kept_touched
  from public.occurrences o
  where o.source_type = 'template'
    and o.template_id = p_template_id
    and o.child_id = v_template.child_id
    and o.local_date between v_today and v_window_end
    and not private.occurrence_is_untouched(o.id)
    and not app.recurrence_matches(
      v_kind, v_due_date, v_weekdays, v_interval_days, v_starts_on, o.local_date
    );

  return jsonb_build_object(
    'versionId', v_new_version_id,
    'versionNumber', v_version_number,
    'created', (v_plan ->> 'created')::integer,
    'updated', (v_plan ->> 'updated')::integer,
    'removed', (v_plan ->> 'removed')::integer,
    'keptTouched', v_kept_touched
  );
end;
$$;

comment on function public.apply_task_edit(uuid, uuid, jsonb, date[], date[], uuid[]) is
  'Cria a proxima versao e aplica o plano de reconciliacao na mesma transacao, sob lock do template e sem devolver gabarito.';

revoke all on function public.apply_task_edit(uuid, uuid, jsonb, date[], date[], uuid[])
  from public, anon, authenticated;
grant execute on function public.apply_task_edit(uuid, uuid, jsonb, date[], date[], uuid[])
  to authenticated;

-- ---------------------------------------------------------------------------
-- public.archive_task
--
-- Decisao deste recorte: arquivar para a geracao futura e preserva as
-- ocorrencias futuras ja geradas ("ficam e expiram" com a data). A limpeza
-- delas fica para a Etapa 6, junto com o efeito em grupos que usam a tarefa.
-- ---------------------------------------------------------------------------

create function public.archive_task(p_template_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_family_id uuid;
begin
  if not app.is_parent() then
    perform private.raise_domain_error(
      'ROLE_NOT_ALLOWED', 'ator nao e responsavel da familia'
    );
  end if;

  v_family_id := app.current_family_id();

  if v_family_id is null then
    perform private.raise_domain_error(
      'ROLE_NOT_ALLOWED', 'ator nao e responsavel da familia'
    );
  end if;

  update public.task_templates
  set archived_at = now()
  where id = p_template_id
    and family_id = v_family_id
    and archived_at is null;

  if found then
    return jsonb_build_object(
      'templateId', p_template_id, 'archived', true, 'changed', true
    );
  end if;

  if exists (
    select 1 from public.task_templates t
    where t.id = p_template_id
      and t.family_id = v_family_id
      and t.archived_at is not null
  ) then
    return jsonb_build_object(
      'templateId', p_template_id, 'archived', true, 'changed', false
    );
  end if;

  perform private.raise_domain_error('TASK_NOT_FOUND', 'tarefa nao encontrada na familia');

  -- Inalcancavel: raise_domain_error sempre levanta. Explicito para o lint.
  return null;
end;
$$;

comment on function public.archive_task(uuid) is
  'Arquiva a tarefa para a geracao futura; ocorrencias futuras ja geradas ficam e expiram.';

revoke all on function public.archive_task(uuid) from public, anon, authenticated;
grant execute on function public.archive_task(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- public.create_choice_group
-- ---------------------------------------------------------------------------

create function public.create_choice_group(
  p_group_id uuid,
  p_child_id uuid,
  p_template_ids uuid[],
  p_recurrence_kind text,
  p_recurrence_due_date date,
  p_recurrence_weekdays text[],
  p_recurrence_interval_days integer,
  p_starts_on date,
  p_scheduled_time time
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_family_id uuid;
  v_responsible_id uuid;
  v_group public.choice_groups%rowtype;
  v_template_id uuid;
  v_position integer := 0;
begin
  if not app.is_parent() then
    perform private.raise_domain_error(
      'ROLE_NOT_ALLOWED', 'ator nao e responsavel da familia'
    );
  end if;

  v_family_id := app.current_family_id();
  v_responsible_id := app.current_profile_id();

  if v_family_id is null or v_responsible_id is null then
    perform private.raise_domain_error(
      'ROLE_NOT_ALLOWED', 'ator nao e responsavel da familia'
    );
  end if;

  if p_group_id is null then
    perform private.raise_domain_error('INVALID_ID', 'grupo precisa de id');
  end if;

  if not exists (
    select 1 from public.children c
    where c.id = p_child_id and c.family_id = v_family_id
  ) then
    perform private.raise_domain_error(
      'FAMILY_MISMATCH', 'crianca nao pertence a familia do ator'
    );
  end if;

  select g.* into v_group
  from public.choice_groups g
  where g.id = p_group_id;

  if found then
    if v_group.family_id <> v_family_id or v_group.child_id <> p_child_id then
      perform private.raise_domain_error('INVALID_ID', 'id de grupo ja pertence a outro escopo');
    end if;

    return jsonb_build_object('groupId', p_group_id, 'changed', false);
  end if;

  if p_template_ids is null
    or cardinality(p_template_ids) < 1
    or cardinality(p_template_ids) > 3
  then
    perform private.raise_domain_error(
      'INVALID_CHOICE_GROUP', 'grupo de escolha precisa de 1 a 3 opcoes'
    );
  end if;

  if cardinality(p_template_ids) <> (
    select count(distinct t)::integer from unnest(p_template_ids) as t
  ) then
    perform private.raise_domain_error(
      'INVALID_CHOICE_GROUP', 'opcoes do grupo precisam ser distintas'
    );
  end if;

  -- Todas as opcoes precisam ser tarefas nao arquivadas da mesma familia,
  -- crianca e responsavel do ator.
  if exists (
    select 1
    from unnest(p_template_ids) as ids(id)
    where not exists (
      select 1
      from public.task_templates t
      where t.id = ids.id
        and t.family_id = v_family_id
        and t.child_id = p_child_id
        and t.responsible_id = v_responsible_id
        and t.archived_at is null
    )
  ) then
    perform private.raise_domain_error(
      'INVALID_CHOICE_GROUP',
      'opcoes precisam ser tarefas nao arquivadas da mesma familia, crianca e responsavel'
    );
  end if;

  if not app.recurrence_fields_valid(
    p_recurrence_kind,
    p_recurrence_due_date,
    p_recurrence_weekdays,
    p_recurrence_interval_days,
    p_starts_on
  ) then
    perform private.raise_domain_error('INVALID_RECURRENCE', 'campos de recorrencia invalidos');
  end if;

  insert into public.choice_groups (
    id, family_id, child_id, responsible_id, recurrence_kind,
    recurrence_due_date, recurrence_weekdays, recurrence_interval_days,
    starts_on, scheduled_time
  )
  values (
    p_group_id, v_family_id, p_child_id, v_responsible_id, p_recurrence_kind,
    p_recurrence_due_date, p_recurrence_weekdays, p_recurrence_interval_days,
    p_starts_on, p_scheduled_time
  );

  for v_template_id in
    select value from unnest(p_template_ids) with ordinality as t(value, ord)
    order by t.ord
  loop
    v_position := v_position + 1;

    insert into public.choice_group_options (group_id, template_id, position)
    values (p_group_id, v_template_id, v_position);
  end loop;

  return jsonb_build_object('groupId', p_group_id, 'changed', true);
end;
$$;

comment on function public.create_choice_group(uuid, uuid, uuid[], text, date, text[], integer, date, time) is
  'Cria grupo de 1 a 3 tarefas nao arquivadas da mesma familia, crianca e responsavel.';

revoke all on function public.create_choice_group(uuid, uuid, uuid[], text, date, text[], integer, date, time)
  from public, anon, authenticated;
grant execute on function public.create_choice_group(uuid, uuid, uuid[], text, date, text[], integer, date, time)
  to authenticated;

-- ---------------------------------------------------------------------------
-- public.get_task_edit
--
-- Unico caminho de leitura do gabarito. So responde ao responsavel da familia;
-- a crianca e o anonimo nao executam. O retorno inclui `correctAnswer` apenas
-- nas etapas quiz que o possuem.
-- ---------------------------------------------------------------------------

create function public.get_task_edit(p_template_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_family_id uuid;
  v_template public.task_templates%rowtype;
  v_version public.task_versions%rowtype;
  v_steps jsonb;
begin
  if not app.is_parent() then
    perform private.raise_domain_error(
      'ROLE_NOT_ALLOWED', 'ator nao e responsavel da familia'
    );
  end if;

  v_family_id := app.current_family_id();

  if v_family_id is null then
    perform private.raise_domain_error(
      'ROLE_NOT_ALLOWED', 'ator nao e responsavel da familia'
    );
  end if;

  select t.* into v_template
  from public.task_templates t
  where t.id = p_template_id
    and t.family_id = v_family_id;

  if not found then
    perform private.raise_domain_error('TASK_NOT_FOUND', 'tarefa nao encontrada na familia');
  end if;

  select v.* into v_version
  from public.task_versions v
  where v.template_id = p_template_id
  order by v.version_number desc
  limit 1;

  if not found then
    perform private.raise_domain_error('VERSION_NOT_FOUND', 'tarefa sem versao');
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', s.id,
        'kind', s.kind,
        'title', s.title,
        'question', s.question,
        'prompt', s.prompt,
        'items', s.checklist_items,
        'shieldEnabled', s.shield_enabled,
        'correctAnswer', k.correct_answer
      )
      order by s.position
    ),
    '[]'::jsonb
  )
  into v_steps
  from public.task_steps s
  left join private.step_answer_keys k on k.step_id = s.id
  where s.version_id = v_version.id;

  return jsonb_build_object(
    'templateId', v_template.id,
    'familyId', v_template.family_id,
    'childId', v_template.child_id,
    'responsibleId', v_template.responsible_id,
    'archivedAt', v_template.archived_at,
    'version', jsonb_build_object(
      'versionId', v_version.id,
      'versionNumber', v_version.version_number,
      'title', v_version.title,
      'icon', v_version.icon,
      'category', v_version.category,
      'stepOrderMode', v_version.step_order_mode,
      'recurrence', jsonb_build_object(
        'kind', v_version.recurrence_kind,
        'dueDate', v_version.recurrence_due_date,
        'weekdays', to_jsonb(v_version.recurrence_weekdays),
        'intervalDays', v_version.recurrence_interval_days
      ),
      'startsOn', v_version.starts_on,
      'scheduledTime', v_version.scheduled_time,
      'requiresConfirmation', v_version.requires_confirmation,
      'pointsBase', v_version.points_base,
      'timerLimitMs', v_version.timer_limit_ms,
      'steps', v_steps
    )
  );
end;
$$;

comment on function public.get_task_edit(uuid) is
  'Versao latest para edicao, com gabarito, somente para o responsavel da familia.';

revoke all on function public.get_task_edit(uuid) from public, anon, authenticated;
grant execute on function public.get_task_edit(uuid) to authenticated;
