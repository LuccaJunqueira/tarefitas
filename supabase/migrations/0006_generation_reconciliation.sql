-- Etapa 3, B5: geracao e reconciliacao de ocorrencias por plano.
--
-- O TypeScript calcula as datas e o plano `create/update/remove`, mas o banco
-- nao aceita a janela do cliente: calcula `today` com `now()` no `time_zone` da
-- familia e usa sempre `[today, today + 13]`. Cada data do plano precisa:
--   * cair nessa janela (recusa retroativa e data alem do fim);
--   * ser `>= starts_on` e pertencer a recorrencia da versao latest (template)
--     ou do grupo (choice_group), via `app.recurrence_matches`.
--
-- O banco deriva titulo, pontos, etapas e opcoes da fonte; nada disso vem do
-- cliente. Inserts usam `ON CONFLICT ... DO NOTHING`, updates so alcancam
-- ocorrencia intocada e a remocao so aceita intocada cuja data deixou de
-- pertencer a recorrencia latest. Tudo na mesma transacao: uma recusa nao
-- deixa escrita parcial.
--
-- Funcoes de escrita ficam em `public` (RPC exposta). O schema `app` e so de
-- helpers `STABLE`; o teste 01_people exige isso de toda funcao de `app`.

-- ---------------------------------------------------------------------------
-- app.recurrence_matches: espelho exato de `matches` do dominio.
--
-- E `STABLE` (nao `IMMUTABLE`) porque o teste global de `app` exige STABLE em
-- toda funcao do schema. A funcao e pura: nao le relogio, tabela nem GUC.
-- Sem GRANT: so `public.apply_generation_plan` (SECURITY DEFINER) a chama e o
-- teste de vetores roda como postgres.
-- ---------------------------------------------------------------------------

create function app.recurrence_matches(
  p_kind text,
  p_due_date date,
  p_weekdays text[],
  p_interval_days integer,
  p_starts_on date,
  p_candidate date
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    case
      when p_starts_on is null or p_candidate is null then false
      when p_candidate < p_starts_on then false
      when p_kind = 'single' then p_candidate = p_due_date
      when p_kind = 'weekly' then
        (array[
          'sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'
        ])[extract(dow from p_candidate)::integer + 1] = any (p_weekdays)
      when p_kind = 'every_n_days' then
        pg_catalog.mod(p_candidate - p_starts_on, p_interval_days) = 0
      else false
    end,
    false
  );
$$;

comment on function app.recurrence_matches(text, date, text[], integer, date, date) is
  'Espelha matches() do dominio: piso em starts_on e a regra do tipo de recorrencia.';

revoke all on function app.recurrence_matches(text, date, text[], integer, date, date)
  from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- public.apply_generation_plan
-- ---------------------------------------------------------------------------

create function public.apply_generation_plan(
  p_child_id uuid,
  p_source_type text,
  p_source_id uuid,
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
  v_time_zone text;
  v_today date;
  v_window_end date;
  v_child public.children%rowtype;
  v_template public.task_templates%rowtype;
  v_group public.choice_groups%rowtype;
  v_version public.task_versions%rowtype;
  v_kind text;
  v_due_date date;
  v_weekdays text[];
  v_interval_days integer;
  v_starts_on date;
  v_date date;
  v_occurrence_id uuid;
  v_occurrence_version uuid;
  v_remove_date date;
  v_remove_family uuid;
  v_remove_child uuid;
  v_remove_source uuid;
  v_remove_type text;
  v_created integer := 0;
  v_updated integer := 0;
  v_removed integer := 0;
begin
  if not app.is_parent() then
    raise exception 'ator nao e responsavel da familia';
  end if;

  v_family_id := app.current_family_id();

  if v_family_id is null then
    raise exception 'ator nao e responsavel da familia';
  end if;

  select f.time_zone into v_time_zone
  from public.families f
  where f.id = v_family_id;

  if not found then
    raise exception 'familia do ator nao existe';
  end if;

  v_today := (now() at time zone v_time_zone)::date;
  v_window_end := v_today + 13;

  select c.* into v_child
  from public.children c
  where c.id = p_child_id
    and c.family_id = v_family_id;

  if not found then
    raise exception 'crianca nao pertence a familia do ator';
  end if;

  -- Crianca anonimizada ou arquivada nao gera ocorrencia nova. O plano inteiro
  -- vira no-op, sem validar datas, para o adapter poder reenviar em seguranca.
  if v_child.archived_at is not null or v_child.anonymized_at is not null then
    return jsonb_build_object('created', 0, 'updated', 0, 'removed', 0);
  end if;

  if p_source_type = 'template' then
    select t.* into v_template
    from public.task_templates t
    where t.id = p_source_id
      and t.family_id = v_family_id
      and t.child_id = p_child_id;

    if not found then
      raise exception 'tarefa nao pertence a familia e crianca do plano';
    end if;

    if v_template.archived_at is not null then
      return jsonb_build_object('created', 0, 'updated', 0, 'removed', 0);
    end if;

    select v.* into v_version
    from public.task_versions v
    where v.template_id = p_source_id
    order by v.version_number desc
    limit 1;

    if not found then
      raise exception 'tarefa do plano nao tem versao';
    end if;

    v_kind := v_version.recurrence_kind;
    v_due_date := v_version.recurrence_due_date;
    v_weekdays := v_version.recurrence_weekdays;
    v_interval_days := v_version.recurrence_interval_days;
    v_starts_on := v_version.starts_on;
  elsif p_source_type = 'choice_group' then
    select g.* into v_group
    from public.choice_groups g
    where g.id = p_source_id
      and g.family_id = v_family_id
      and g.child_id = p_child_id;

    if not found then
      raise exception 'grupo nao pertence a familia e crianca do plano';
    end if;

    if v_group.archived_at is not null then
      return jsonb_build_object('created', 0, 'updated', 0, 'removed', 0);
    end if;

    if coalesce(pg_catalog.cardinality(p_update), 0) > 0 then
      raise exception 'grupo de escolha nao aceita atualizacao de versao';
    end if;

    v_kind := v_group.recurrence_kind;
    v_due_date := v_group.recurrence_due_date;
    v_weekdays := v_group.recurrence_weekdays;
    v_interval_days := v_group.recurrence_interval_days;
    v_starts_on := v_group.starts_on;
  else
    raise exception 'tipo de fonte desconhecido: %', p_source_type;
  end if;

  if coalesce(p_create, '{}'::date[]) && coalesce(p_update, '{}'::date[]) then
    raise exception 'a mesma data nao pode estar em create e update';
  end if;

  -- Valida o plano inteiro antes de qualquer escrita.
  foreach v_date in array coalesce(p_create, '{}'::date[]) loop
    if v_date is null then
      raise exception 'data nula no plano de geracao';
    end if;

    if v_date < v_today or v_date > v_window_end then
      raise exception 'data % fora da janela de geracao', v_date;
    end if;

    if not app.recurrence_matches(
      v_kind, v_due_date, v_weekdays, v_interval_days, v_starts_on, v_date
    ) then
      raise exception 'data % nao pertence a recorrencia latest', v_date;
    end if;
  end loop;

  foreach v_date in array coalesce(p_update, '{}'::date[]) loop
    if v_date is null then
      raise exception 'data nula no plano de atualizacao';
    end if;

    if v_date < v_today or v_date > v_window_end then
      raise exception 'data % fora da janela de geracao', v_date;
    end if;

    if not app.recurrence_matches(
      v_kind, v_due_date, v_weekdays, v_interval_days, v_starts_on, v_date
    ) then
      raise exception 'data % nao pertence a recorrencia latest', v_date;
    end if;
  end loop;

  foreach v_occurrence_id in array coalesce(p_remove, '{}'::uuid[]) loop
    if v_occurrence_id is null then
      raise exception 'id nulo no plano de remocao';
    end if;

    select o.local_date, o.family_id, o.child_id, o.source_type,
           coalesce(o.template_id, o.choice_group_id)
    into v_remove_date, v_remove_family, v_remove_child, v_remove_type,
         v_remove_source
    from public.occurrences o
    where o.id = v_occurrence_id;

    -- Fora do escopo do plano (inexistente, outra familia, outra fonte/crianca)
    -- e ignorado sem revelar se o id existe: a resposta e a mesma nos tres
    -- casos, para um id de outra familia nao servir de oraculo.
    if not found
      or v_remove_family <> v_family_id
      or v_remove_child <> p_child_id
      or v_remove_type <> p_source_type
      or v_remove_source <> p_source_id
    then
      continue;
    end if;

    if v_remove_date < v_today or v_remove_date > v_window_end then
      raise exception 'ocorrencia % fora da janela de geracao', v_occurrence_id;
    end if;

    if app.recurrence_matches(
      v_kind, v_due_date, v_weekdays, v_interval_days, v_starts_on, v_remove_date
    ) then
      raise exception 'ocorrencia % ainda pertence a recorrencia latest',
        v_occurrence_id;
    end if;
  end loop;

  -- -------------------------------------------------------------------------
  -- Inserts
  -- -------------------------------------------------------------------------

  foreach v_date in array coalesce(p_create, '{}'::date[]) loop
    v_occurrence_id := null;

    if p_source_type = 'template' then
      insert into public.occurrences (
        family_id, child_id, source_type, template_id, choice_group_id,
        version_id, local_date, title, scheduled_time, points_base,
        step_order_mode, requires_confirmation, timer_limit_ms, timer_state,
        timer_accumulated_ms
      )
      values (
        v_family_id, p_child_id, 'template', p_source_id, null,
        v_version.id, v_date, v_version.title, v_version.scheduled_time,
        v_version.points_base, v_version.step_order_mode,
        v_version.requires_confirmation, v_version.timer_limit_ms,
        case when v_version.timer_limit_ms is null then null else 'notStarted' end,
        case when v_version.timer_limit_ms is null then null else 0 end
      )
      on conflict on constraint occurrences_idempotency_key do nothing
      returning id into v_occurrence_id;

      if v_occurrence_id is not null then
        v_created := v_created + 1;

        insert into public.occurrence_steps (
          family_id, child_id, occurrence_id, step_id, version_id, position,
          original_position, kind, auto_corrected, shield_uses_remaining
        )
        select
          v_family_id, p_child_id, v_occurrence_id, s.id, v_version.id,
          s.position, s.position, s.kind,
          (s.kind = 'quiz' and exists (
            select 1 from private.step_answer_keys k where k.step_id = s.id
          )),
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
      end if;
    else
      insert into public.occurrences (
        family_id, child_id, source_type, template_id, choice_group_id,
        version_id, local_date, title, scheduled_time, points_base,
        step_order_mode, requires_confirmation
      )
      values (
        v_family_id, p_child_id, 'choice_group', null, p_source_id,
        null, v_date, 'Escolha uma atividade', v_group.scheduled_time, 0, 'fixed', false
      )
      on conflict on constraint occurrences_idempotency_key do nothing
      returning id into v_occurrence_id;

      if v_occurrence_id is not null then
        v_created := v_created + 1;

        insert into public.occurrence_options (
          family_id, child_id, occurrence_id, template_id, position
        )
        select v_family_id, p_child_id, v_occurrence_id, o.template_id, o.position
        from public.choice_group_options o
        where o.group_id = p_source_id;
      end if;
    end if;
  end loop;

  -- -------------------------------------------------------------------------
  -- Updates: so template, so intocada e so quando a versao muda.
  -- -------------------------------------------------------------------------

  if p_source_type = 'template' then
    foreach v_date in array coalesce(p_update, '{}'::date[]) loop
      v_occurrence_id := null;
      v_occurrence_version := null;

      select o.id, o.version_id into v_occurrence_id, v_occurrence_version
      from public.occurrences o
      where o.source_type = 'template'
        and o.template_id = p_source_id
        and o.child_id = p_child_id
        and o.local_date = v_date
      for update;

      if v_occurrence_id is null then
        raise exception 'ocorrencia da data % nao existe', v_date;
      end if;

      if not private.occurrence_is_untouched(v_occurrence_id) then
        continue;
      end if;

      if v_occurrence_version = v_version.id then
        continue;
      end if;

      -- A ocorrencia ainda nao comecou: as etapas antigas podem ser trocadas
      -- pelas da versao nova. O DELETE de etapa segue o mesmo caminho
      -- controlado usado por `private.delete_untouched_occurrence`.
      perform set_config('app.deleting_untouched', 'on', true);
      begin
        delete from public.occurrence_steps
        where occurrence_id = v_occurrence_id;
      exception when others then
        perform set_config('app.deleting_untouched', 'off', true);
        raise;
      end;
      perform set_config('app.deleting_untouched', 'off', true);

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
      where id = v_occurrence_id;

      insert into public.occurrence_steps (
        family_id, child_id, occurrence_id, step_id, version_id, position,
        original_position, kind, auto_corrected, shield_uses_remaining
      )
      select
        v_family_id, p_child_id, v_occurrence_id, s.id, v_version.id,
        s.position, s.position, s.kind,
        (s.kind = 'quiz' and exists (
          select 1 from private.step_answer_keys k where k.step_id = s.id
        )),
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

      v_updated := v_updated + 1;
    end loop;
  end if;

  -- -------------------------------------------------------------------------
  -- Removes: valida-se acima; so apaga o que continua intocada.
  -- -------------------------------------------------------------------------

  foreach v_occurrence_id in array coalesce(p_remove, '{}'::uuid[]) loop
    select o.family_id, o.child_id, o.source_type,
           coalesce(o.template_id, o.choice_group_id)
    into v_remove_family, v_remove_child, v_remove_type, v_remove_source
    from public.occurrences o
    where o.id = v_occurrence_id;

    -- Ja removida numa chamada anterior ou fora do escopo: o plano pode ser
    -- reenviado e o id nao pode servir de oraculo. Mesma resposta dos dois
    -- casos; so ocorrencia que ainda existe no escopo do plano pode falhar.
    if not found
      or v_remove_family <> v_family_id
      or v_remove_child <> p_child_id
      or v_remove_type <> p_source_type
      or v_remove_source <> p_source_id
    then
      continue;
    end if;

    if not private.occurrence_is_untouched(v_occurrence_id) then
      raise exception 'ocorrencia % nao esta intocada', v_occurrence_id;
    end if;

    if private.delete_untouched_occurrence(v_occurrence_id) then
      v_removed := v_removed + 1;
    end if;
  end loop;

  return jsonb_build_object(
    'created', v_created,
    'updated', v_updated,
    'removed', v_removed
  );
end;
$$;

comment on function public.apply_generation_plan(uuid, text, uuid, date[], date[], uuid[]) is
  'Aplica create/update/remove com a janela do relogio/fuso da familia; deriva snapshots da fonte e so toca ocorrencia intocada.';

revoke all on function public.apply_generation_plan(uuid, text, uuid, date[], date[], uuid[])
  from public, anon, authenticated;
grant execute on function public.apply_generation_plan(uuid, text, uuid, date[], date[], uuid[])
  to authenticated;

-- ---------------------------------------------------------------------------
-- public.delete_untouched
--
-- Usado tambem pela edicao de tarefa: recebe ids, recusa qualquer data
-- anterior a hoje e remove so o que ainda esta intocada. Devolve os ids
-- realmente removidos, porque tocada/missing ficam de fora.
-- ---------------------------------------------------------------------------

create function public.delete_untouched(p_ids uuid[])
returns uuid[]
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_family_id uuid;
  v_time_zone text;
  v_today date;
  v_id uuid;
  v_date date;
  v_occurrence_family uuid;
  v_removed uuid[] := '{}'::uuid[];
begin
  if not app.is_parent() then
    raise exception 'ator nao e responsavel da familia';
  end if;

  v_family_id := app.current_family_id();

  if v_family_id is null then
    raise exception 'ator nao e responsavel da familia';
  end if;

  select f.time_zone into v_time_zone
  from public.families f
  where f.id = v_family_id;

  if not found then
    raise exception 'familia do ator nao existe';
  end if;

  v_today := (now() at time zone v_time_zone)::date;

  foreach v_id in array coalesce(p_ids, '{}'::uuid[]) loop
    if v_id is null then
      continue;
    end if;

    select o.local_date, o.family_id into v_date, v_occurrence_family
    from public.occurrences o
    where o.id = v_id;

    if not found then
      continue;
    end if;

    if v_occurrence_family <> v_family_id then
      raise exception 'ocorrencia % nao pertence a familia do ator', v_id;
    end if;

    if v_date < v_today then
      raise exception 'data passada nao pode ser apagada: %', v_id;
    end if;

    if private.delete_untouched_occurrence(v_id) then
      v_removed := pg_catalog.array_append(v_removed, v_id);
    end if;
  end loop;

  return v_removed;
end;
$$;

comment on function public.delete_untouched(uuid[]) is
  'Remove ocorrencias futuras ainda intocadas; recusa data passada e devolve os ids realmente removidos.';

revoke all on function public.delete_untouched(uuid[]) from public, anon, authenticated;
grant execute on function public.delete_untouched(uuid[]) to authenticated;
