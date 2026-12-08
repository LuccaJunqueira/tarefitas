-- Etapa 3, A5 (bloco 2): tarefas, ocorrencias e livro-razao de pontos.
--
-- Tudo nasce nesta migration: tabelas, constraints, triggers, RLS,
-- REVOKE ALL FROM PUBLIC/anon/authenticated por tabela e os GRANT de leitura.
-- `private.step_answer_keys` fica sem politica e sem GRANT; o gabarito nunca
-- entra em `public` nem em VIEW.
--
-- `child_id` e denormalizado nas tabelas filhas com FK composta para que a
-- politica da crianca compare a coluna direto, sem JOIN por linha. As regras
-- que dependem de mais de uma tabela usam constraint trigger adiado, para
-- aceitar a criacao de versao + etapas + gabarito na mesma transacao.

-- ---------------------------------------------------------------------------
-- Helper de recorrencia (precisa existir antes dos CHECKs das tabelas)
-- ---------------------------------------------------------------------------

create function app.recurrence_fields_valid(
  p_kind text,
  p_due_date date,
  p_weekdays text[],
  p_interval_days integer,
  p_starts_on date
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    case
      when p_starts_on is null then false
      when p_kind = 'single' then
        p_due_date is not null
        and p_weekdays is null
        and p_interval_days is null
      when p_kind = 'weekly' then
        p_due_date is null
        and p_interval_days is null
        and p_weekdays is not null
        and pg_catalog.cardinality(p_weekdays) between 1 and 7
        and p_weekdays <@ array['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat']::text[]
        and pg_catalog.array_position(p_weekdays, null::text) is null
        and pg_catalog.cardinality(p_weekdays) = (
          select pg_catalog.count(distinct d)
          from pg_catalog.unnest(p_weekdays) as d
        )
      when p_kind = 'every_n_days' then
        p_due_date is null
        and p_weekdays is null
        and p_interval_days in (15, 30)
      else false
    end,
    false
  );
$$;

comment on function app.recurrence_fields_valid(text, date, text[], integer, date) is
  'Campos de recorrencia tipados: so o campo do tipo escolhido fica preenchido.';

revoke all on function app.recurrence_fields_valid(text, date, text[], integer, date) from public;

-- ---------------------------------------------------------------------------
-- Tarefas
-- ---------------------------------------------------------------------------

create table public.task_templates (
  id uuid not null default gen_random_uuid(),
  family_id uuid not null,
  child_id uuid not null,
  responsible_id uuid not null,
  created_at timestamptz not null default now(),
  archived_at timestamptz,
  constraint task_templates_pkey primary key (id),
  constraint task_templates_id_family_key unique (id, family_id),
  constraint task_templates_id_child_family_key unique (id, child_id, family_id),
  constraint task_templates_family_fkey foreign key (family_id)
    references public.families (id) on delete restrict,
  constraint task_templates_child_family_fkey foreign key (child_id, family_id)
    references public.children (id, family_id) on delete restrict,
  constraint task_templates_responsible_family_fkey foreign key (responsible_id, family_id)
    references public.profiles (id, family_id) on delete restrict
);

comment on table public.task_templates is
  'Identidade estavel da tarefa; arquiva, nunca apaga. Coerencia de escopo por trigger.';

create table public.task_versions (
  id uuid not null default gen_random_uuid(),
  family_id uuid not null,
  template_id uuid not null,
  child_id uuid not null,
  version_number integer not null,
  title text not null,
  icon text not null,
  category text not null,
  step_order_mode text not null,
  recurrence_kind text not null,
  recurrence_due_date date,
  recurrence_weekdays text[],
  recurrence_interval_days integer,
  starts_on date not null,
  scheduled_time time,
  requires_confirmation boolean not null default false,
  points_base integer not null,
  timer_limit_ms integer,
  modified_by uuid not null,
  created_at timestamptz not null default now(),
  constraint task_versions_pkey primary key (id),
  constraint task_versions_id_family_key unique (id, family_id),
  constraint task_versions_id_template_key unique (id, template_id),
  constraint task_versions_id_child_family_key unique (id, child_id, family_id),
  constraint task_versions_template_version_key unique (template_id, version_number),
  constraint task_versions_family_fkey foreign key (family_id)
    references public.families (id) on delete restrict,
  constraint task_versions_template_scope_fkey
    foreign key (template_id, child_id, family_id)
    references public.task_templates (id, child_id, family_id) on delete restrict,
  constraint task_versions_modified_by_family_fkey foreign key (modified_by, family_id)
    references public.profiles (id, family_id) on delete restrict,
  constraint task_versions_version_number_check check (version_number >= 1),
  constraint task_versions_title_check check (btrim(title) <> ''),
  constraint task_versions_icon_check check (btrim(icon) <> ''),
  constraint task_versions_category_check check (btrim(category) <> ''),
  constraint task_versions_step_order_mode_check check (step_order_mode in ('fixed', 'child')),
  constraint task_versions_recurrence_kind_check check (
    recurrence_kind in ('single', 'weekly', 'every_n_days')
  ),
  constraint task_versions_recurrence_fields_check check (
    app.recurrence_fields_valid(
      recurrence_kind,
      recurrence_due_date,
      recurrence_weekdays,
      recurrence_interval_days,
      starts_on
    )
  ),
  constraint task_versions_points_base_check check (points_base >= 0),
  constraint task_versions_timer_limit_check check (
    timer_limit_ms is null or timer_limit_ms between 10000 and 7200000
  )
);

comment on table public.task_versions is
  'Versao imutavel da tarefa; editar cria a proxima. UPDATE/DELETE/TRUNCATE recusados.';

create table public.task_steps (
  id uuid not null default gen_random_uuid(),
  family_id uuid not null,
  child_id uuid not null,
  version_id uuid not null,
  position integer not null,
  kind text not null,
  title text,
  question text,
  prompt text,
  checklist_items jsonb,
  shield_enabled boolean not null default false,
  created_at timestamptz not null default now(),
  constraint task_steps_pkey primary key (id),
  constraint task_steps_id_version_key unique (id, version_id),
  constraint task_steps_version_position_key unique (version_id, position),
  constraint task_steps_family_fkey foreign key (family_id)
    references public.families (id) on delete restrict,
  constraint task_steps_version_scope_fkey
    foreign key (version_id, child_id, family_id)
    references public.task_versions (id, child_id, family_id) on delete restrict,
  constraint task_steps_position_check check (position >= 1),
  constraint task_steps_kind_check check (kind in ('checklist', 'quiz', 'essay')),
  constraint task_steps_shape_check check (
    (kind = 'checklist'
      and title is not null and btrim(title) <> ''
      and question is null and prompt is null and checklist_items is not null)
    or (kind = 'quiz'
      and title is null
      and question is not null and btrim(question) <> ''
      and prompt is null and checklist_items is null)
    or (kind = 'essay'
      and title is null and question is null
      and prompt is not null and btrim(prompt) <> ''
      and checklist_items is null)
  ),
  constraint task_steps_checklist_items_shape_check check (
    checklist_items is null
    or (jsonb_typeof(checklist_items) = 'array' and jsonb_array_length(checklist_items) >= 1)
  ),
  constraint task_steps_shield_check check (not shield_enabled or kind = 'quiz')
);

comment on table public.task_steps is
  'Etapas imutaveis da versao. O quiz guarda pergunta e escudo; o gabarito fica em private.';

create table private.step_answer_keys (
  step_id uuid not null,
  correct_answer text not null,
  created_at timestamptz not null default now(),
  constraint step_answer_keys_pkey primary key (step_id),
  constraint step_answer_keys_step_fkey foreign key (step_id)
    references public.task_steps (id) on delete restrict,
  constraint step_answer_keys_answer_check check (btrim(correct_answer) <> '')
);

comment on table private.step_answer_keys is
  'Gabarito 1:1 de etapa quiz. Fora da Data API, sem politica e sem GRANT.';

-- ---------------------------------------------------------------------------
-- "Eu escolho"
-- ---------------------------------------------------------------------------

create table public.choice_groups (
  id uuid not null default gen_random_uuid(),
  family_id uuid not null,
  child_id uuid not null,
  responsible_id uuid not null,
  recurrence_kind text not null,
  recurrence_due_date date,
  recurrence_weekdays text[],
  recurrence_interval_days integer,
  starts_on date not null,
  scheduled_time time,
  created_at timestamptz not null default now(),
  archived_at timestamptz,
  constraint choice_groups_pkey primary key (id),
  constraint choice_groups_id_family_key unique (id, family_id),
  constraint choice_groups_id_child_family_key unique (id, child_id, family_id),
  constraint choice_groups_family_fkey foreign key (family_id)
    references public.families (id) on delete restrict,
  constraint choice_groups_child_family_fkey foreign key (child_id, family_id)
    references public.children (id, family_id) on delete restrict,
  constraint choice_groups_responsible_family_fkey foreign key (responsible_id, family_id)
    references public.profiles (id, family_id) on delete restrict,
  constraint choice_groups_recurrence_kind_check check (
    recurrence_kind in ('single', 'weekly', 'every_n_days')
  ),
  constraint choice_groups_recurrence_fields_check check (
    app.recurrence_fields_valid(
      recurrence_kind,
      recurrence_due_date,
      recurrence_weekdays,
      recurrence_interval_days,
      starts_on
    )
  )
);

comment on table public.choice_groups is
  'Grupo de 1 a 3 tarefas da mesma familia, crianca e responsavel.';

create table public.choice_group_options (
  group_id uuid not null,
  template_id uuid not null,
  position integer not null,
  created_at timestamptz not null default now(),
  constraint choice_group_options_pkey primary key (group_id, template_id),
  constraint choice_group_options_group_position_key unique (group_id, position),
  constraint choice_group_options_group_fkey foreign key (group_id)
    references public.choice_groups (id) on delete restrict,
  constraint choice_group_options_template_fkey foreign key (template_id)
    references public.task_templates (id) on delete restrict,
  constraint choice_group_options_position_check check (position between 1 and 3)
);

comment on table public.choice_group_options is
  'Opcoes do grupo; 1 a 3 por posicao. Imutaveis depois que o grupo tem ocorrencia.';

create table public.occurrences (
  id uuid not null default gen_random_uuid(),
  family_id uuid not null,
  child_id uuid not null,
  source_type text not null,
  template_id uuid,
  choice_group_id uuid,
  version_id uuid,
  local_date date not null,
  title text not null,
  scheduled_time time,
  points_base integer not null default 0,
  points_granted integer not null default 0,
  status text not null default 'pendente',
  wait_reason text,
  round integer not null default 1,
  step_order_mode text not null,
  requires_confirmation boolean not null default false,
  timer_limit_ms integer,
  timer_state text,
  timer_accumulated_ms integer,
  timer_started_at timestamptz,
  feedback text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  started_at timestamptz,
  submitted_at timestamptz,
  finished_at timestamptz,
  constraint occurrences_pkey primary key (id),
  constraint occurrences_id_family_key unique (id, family_id),
  constraint occurrences_id_child_family_key unique (id, child_id, family_id),
  constraint occurrences_id_version_key unique (id, version_id),
  constraint occurrences_idempotency_key unique nulls not distinct (
    template_id, choice_group_id, child_id, local_date
  ),
  constraint occurrences_family_fkey foreign key (family_id)
    references public.families (id) on delete restrict,
  constraint occurrences_child_family_fkey foreign key (child_id, family_id)
    references public.children (id, family_id) on delete restrict,
  constraint occurrences_template_scope_fkey
    foreign key (template_id, child_id, family_id)
    references public.task_templates (id, child_id, family_id) on delete restrict,
  constraint occurrences_group_scope_fkey
    foreign key (choice_group_id, child_id, family_id)
    references public.choice_groups (id, child_id, family_id) on delete restrict,
  constraint occurrences_version_template_fkey
    foreign key (version_id, template_id)
    references public.task_versions (id, template_id) on delete restrict,
  constraint occurrences_version_scope_fkey
    foreign key (version_id, child_id, family_id)
    references public.task_versions (id, child_id, family_id) on delete restrict,
  constraint occurrences_source_check check (
    (source_type = 'template' and template_id is not null and choice_group_id is null)
    or (source_type = 'choice_group' and choice_group_id is not null and template_id is null)
  ),
  constraint occurrences_template_version_check check (
    source_type <> 'template' or version_id is not null
  ),
  constraint occurrences_title_check check (btrim(title) <> ''),
  constraint occurrences_points_check check (
    points_base >= 0
    and points_granted >= 0
    and (points_granted = 0 or status = 'aprovada')
    and (status <> 'aprovada' or points_granted = points_base)
    and (status <> 'cancelada' or points_granted = 0)
  ),
  constraint occurrences_status_check check (
    status in ('pendente', 'emAndamento', 'aguardandoResponsavel', 'aprovada', 'cancelada')
  ),
  constraint occurrences_wait_reason_check check (
    (status = 'aguardandoResponsavel'
      and wait_reason is not null
      and wait_reason in (
        'exigida', 'dissertativa', 'respostaIncorreta', 'pedidoDeAjuda', 'pedidoDeTempo'
      ))
    or (status <> 'aguardandoResponsavel' and wait_reason is null)
  ),
  constraint occurrences_round_check check (round >= 1),
  constraint occurrences_step_order_mode_check check (step_order_mode in ('fixed', 'child')),
  constraint occurrences_timer_shape_check check (
    (timer_limit_ms is null
      and timer_state is null
      and timer_accumulated_ms is null
      and timer_started_at is null)
    or (timer_limit_ms is not null
      and timer_state is not null
      and timer_accumulated_ms is not null)
  ),
  constraint occurrences_timer_values_check check (
    (timer_limit_ms is null or timer_limit_ms between 10000 and 7200000)
    and (timer_accumulated_ms is null or timer_accumulated_ms >= 0)
    and (timer_state is null or timer_state in ('notStarted', 'running', 'paused'))
    and (
      (timer_state = 'running' and timer_started_at is not null)
      or (timer_state is distinct from 'running' and timer_started_at is null)
    )
  ),
  constraint occurrences_timestamps_check check (
    (wait_reason is distinct from 'exigida' or submitted_at is not null)
    and (wait_reason is distinct from 'dissertativa' or submitted_at is not null)
    and (status not in ('aprovada', 'cancelada') or finished_at is not null)
  )
);

comment on table public.occurrences is
  'Uma linha por fonte e data local; idempotencia com NULLS NOT DISTINCT.';

create table public.occurrence_options (
  family_id uuid not null,
  child_id uuid not null,
  occurrence_id uuid not null,
  template_id uuid not null,
  position integer not null,
  created_at timestamptz not null default now(),
  constraint occurrence_options_pkey primary key (occurrence_id, template_id),
  constraint occurrence_options_occurrence_position_key unique (occurrence_id, position),
  constraint occurrence_options_family_fkey foreign key (family_id)
    references public.families (id) on delete restrict,
  constraint occurrence_options_occurrence_scope_fkey
    foreign key (occurrence_id, child_id, family_id)
    references public.occurrences (id, child_id, family_id) on delete restrict,
  constraint occurrence_options_template_scope_fkey
    foreign key (template_id, child_id, family_id)
    references public.task_templates (id, child_id, family_id) on delete restrict,
  constraint occurrence_options_position_check check (position between 1 and 3)
);

comment on table public.occurrence_options is
  'Snapshot das opcoes do grupo; UPDATE/TRUNCATE recusados. DELETE so pelo caminho controlado de intocadas.';

create table public.occurrence_steps (
  family_id uuid not null,
  child_id uuid not null,
  occurrence_id uuid not null,
  step_id uuid not null,
  version_id uuid not null,
  position integer not null,
  original_position integer not null,
  kind text not null,
  auto_corrected boolean not null default false,
  attempts integer not null default 0,
  shield_uses_remaining integer not null default 0,
  completed boolean not null default false,
  last_answer text,
  last_result text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint occurrence_steps_pkey primary key (occurrence_id, step_id),
  constraint occurrence_steps_occurrence_position_key unique (occurrence_id, position),
  constraint occurrence_steps_occurrence_original_key unique (occurrence_id, original_position),
  constraint occurrence_steps_family_fkey foreign key (family_id)
    references public.families (id) on delete restrict,
  constraint occurrence_steps_occurrence_scope_fkey
    foreign key (occurrence_id, child_id, family_id)
    references public.occurrences (id, child_id, family_id) on delete restrict,
  constraint occurrence_steps_occurrence_version_fkey
    foreign key (occurrence_id, version_id)
    references public.occurrences (id, version_id) on delete restrict,
  constraint occurrence_steps_step_version_fkey
    foreign key (step_id, version_id)
    references public.task_steps (id, version_id) on delete restrict,
  constraint occurrence_steps_position_check check (position >= 1 and original_position >= 1),
  constraint occurrence_steps_kind_check check (kind in ('checklist', 'quiz', 'essay')),
  constraint occurrence_steps_auto_corrected_check check (not auto_corrected or kind = 'quiz'),
  constraint occurrence_steps_attempts_check check (attempts >= 0),
  constraint occurrence_steps_shield_check check (shield_uses_remaining between 0 and 1),
  constraint occurrence_steps_shield_kind_check check (
    shield_uses_remaining = 0 or kind = 'quiz'
  ),
  constraint occurrence_steps_last_result_check check (
    last_result is null
    or (kind = 'quiz' and auto_corrected and last_result in ('correct', 'wrong'))
  ),
  constraint occurrence_steps_correct_completed_check check (
    last_result is distinct from 'correct' or completed
  )
);

comment on table public.occurrence_steps is
  'Execucao e resposta por etapa; guarda last_answer, nunca o gabarito.';

create table public.occurrence_events (
  id uuid not null default gen_random_uuid(),
  family_id uuid not null,
  child_id uuid not null,
  occurrence_id uuid not null,
  type text not null,
  actor_id uuid not null,
  step_id uuid,
  feedback text,
  detail text,
  created_at timestamptz not null default now(),
  constraint occurrence_events_pkey primary key (id),
  constraint occurrence_events_family_fkey foreign key (family_id)
    references public.families (id) on delete restrict,
  constraint occurrence_events_occurrence_scope_fkey
    foreign key (occurrence_id, child_id, family_id)
    references public.occurrences (id, child_id, family_id) on delete restrict,
  constraint occurrence_events_actor_family_fkey foreign key (actor_id, family_id)
    references public.profiles (id, family_id) on delete restrict,
  constraint occurrence_events_step_fkey foreign key (step_id)
    references public.task_steps (id) on delete restrict,
  constraint occurrence_events_type_check check (
    type in (
      'OccurrenceStarted', 'StepAnswered', 'ShieldUsed', 'OptionChosen',
      'StepsReordered', 'TimerPaused', 'TimerResumed', 'OccurrenceSubmitted',
      'HelpRequested', 'HelpAnswered', 'MoreTimeRequested', 'MoreTimeGranted',
      'MoreTimeDenied', 'OccurrenceRelaunched', 'OccurrenceApproved',
      'OccurrenceCancelled'
    )
  ),
  constraint occurrence_events_detail_check check (
    detail is null
    or detail in ('completed', 'correct', 'wrong', 'step', 'stock', 'appExit', 'help', 'timeRequest')
  )
);

comment on table public.occurrence_events is
  'Log so de insercao, exceto limpeza de feedback na anonimizacao e DELETE no caminho controlado de intocadas; guarda step_id e detail, nunca last_answer.';

create table public.point_ledger (
  id uuid not null default gen_random_uuid(),
  family_id uuid not null,
  child_id uuid,
  profile_id uuid,
  occurrence_id uuid,
  kind text not null,
  amount integer not null,
  entry_key text not null,
  created_at timestamptz not null default now(),
  created_by uuid,
  constraint point_ledger_pkey primary key (id),
  constraint point_ledger_entry_key_key unique (entry_key),
  constraint point_ledger_family_fkey foreign key (family_id)
    references public.families (id) on delete restrict,
  constraint point_ledger_child_family_fkey foreign key (child_id, family_id)
    references public.children (id, family_id) on delete restrict,
  constraint point_ledger_profile_family_fkey foreign key (profile_id, family_id)
    references public.profiles (id, family_id) on delete restrict,
  constraint point_ledger_occurrence_family_fkey foreign key (occurrence_id, family_id)
    references public.occurrences (id, family_id) on delete restrict,
  constraint point_ledger_created_by_fkey foreign key (created_by)
    references public.profiles (id) on delete set null,
  constraint point_ledger_beneficiary_check check (num_nonnulls(child_id, profile_id) = 1),
  constraint point_ledger_kind_check check (
    kind in ('child_base', 'parent_approve', 'parent_create', 'store_spend', 'adjustment')
  ),
  constraint point_ledger_amount_check check (
    amount <> 0
    and (kind <> 'store_spend' or amount < 0)
    and (kind not in ('child_base', 'parent_approve', 'parent_create') or amount > 0)
  ),
  constraint point_ledger_occurrence_check check (
    (kind in ('child_base', 'parent_approve') and occurrence_id is not null)
    or (kind in ('parent_create', 'store_spend', 'adjustment') and occurrence_id is null)
  ),
  constraint point_ledger_child_base_check check (kind <> 'child_base' or child_id is not null),
  constraint point_ledger_parent_create_check check (
    kind <> 'parent_create' or profile_id is not null
  ),
  constraint point_ledger_entry_key_check check (btrim(entry_key) <> '')
);

comment on table public.point_ledger is
  'Livro-razao so de insercao; saldo e soma. entry_key e a trava de idempotencia.';

-- ---------------------------------------------------------------------------
-- Indices de leitura e de FK
-- ---------------------------------------------------------------------------

create index task_templates_family_id_idx on public.task_templates (family_id);
create index task_templates_child_id_idx on public.task_templates (child_id);
create index task_templates_responsible_id_idx on public.task_templates (responsible_id);

create index task_versions_family_id_idx on public.task_versions (family_id);
create index task_versions_child_id_idx on public.task_versions (child_id);
create index task_versions_template_id_idx on public.task_versions (template_id);
create index task_versions_modified_by_idx on public.task_versions (modified_by);

create index task_steps_family_id_idx on public.task_steps (family_id);
create index task_steps_child_id_idx on public.task_steps (child_id);
create index task_steps_version_id_idx on public.task_steps (version_id);

create index choice_groups_family_id_idx on public.choice_groups (family_id);
create index choice_groups_child_id_idx on public.choice_groups (child_id);
create index choice_groups_responsible_id_idx on public.choice_groups (responsible_id);
create index choice_group_options_template_id_idx on public.choice_group_options (template_id);

create index occurrences_family_date_idx on public.occurrences (family_id, local_date);
create index occurrences_child_date_idx on public.occurrences (child_id, local_date);
create index occurrences_template_id_idx on public.occurrences (template_id);
create index occurrences_choice_group_id_idx on public.occurrences (choice_group_id);
create index occurrences_version_id_idx on public.occurrences (version_id);
create index occurrences_status_idx on public.occurrences (status);

create index occurrence_options_family_id_idx on public.occurrence_options (family_id);
create index occurrence_options_child_id_idx on public.occurrence_options (child_id);
create index occurrence_options_template_id_idx on public.occurrence_options (template_id);

create index occurrence_steps_family_id_idx on public.occurrence_steps (family_id);
create index occurrence_steps_child_id_idx on public.occurrence_steps (child_id);
create index occurrence_steps_step_id_idx on public.occurrence_steps (step_id);
create index occurrence_steps_version_id_idx on public.occurrence_steps (version_id);

create index occurrence_events_occurrence_created_idx
  on public.occurrence_events (occurrence_id, created_at);
create index occurrence_events_family_id_idx on public.occurrence_events (family_id);
create index occurrence_events_child_id_idx on public.occurrence_events (child_id);
create index occurrence_events_actor_id_idx on public.occurrence_events (actor_id);
create index occurrence_events_step_id_idx on public.occurrence_events (step_id);

create index point_ledger_family_id_idx on public.point_ledger (family_id);
create index point_ledger_child_created_idx on public.point_ledger (child_id, created_at);
create index point_ledger_profile_id_idx on public.point_ledger (profile_id);
create index point_ledger_occurrence_id_idx on public.point_ledger (occurrence_id);

-- ---------------------------------------------------------------------------
-- Helpers de dominio usados por CHECK e por politica
--
-- Continuam em `app`, com SECURITY DEFINER, STABLE, search_path vazio e nomes
-- qualificados, como os helpers da 0003. Trigger functions ficam em `private`
-- porque sao VOLATILE e o teste 01_people exige STABLE em todo `app`.
-- ---------------------------------------------------------------------------

create function app.can_access_choice_group(p_group_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.choice_groups g
    where g.id = p_group_id
      and (
        (app.is_parent() and g.family_id = app.current_family_id())
        or g.child_id = app.current_child_id()
      )
  );
$$;

comment on function app.can_access_choice_group(uuid) is
  'Politica de choice_group_options sem JOIN por linha: grupo da familia ou da crianca.';

revoke all on function app.can_access_choice_group(uuid) from public;
grant execute on function app.can_access_choice_group(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Trigger functions de integridade
-- ---------------------------------------------------------------------------

create function private.assert_template_scope()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (
    select 1
    from public.profiles p
    where p.id = new.responsible_id
      and p.family_id = new.family_id
      and p.role = 'parent'
  ) then
    raise exception 'responsavel da tarefa precisa ser pai da mesma familia';
  end if;

  if not exists (
    select 1
    from public.children c
    where c.id = new.child_id
      and c.family_id = new.family_id
  ) then
    raise exception 'crianca da tarefa precisa ser da mesma familia';
  end if;

  return new;
end;
$$;

create function private.assert_choice_group_scope()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    if exists (
      select 1 from public.occurrences o where o.choice_group_id = old.group_id
    ) then
      raise exception 'opcao de grupo com ocorrencia nao pode ser apagada';
    end if;
    return old;
  end if;

  if tg_table_name = 'choice_groups' then
    if not exists (
      select 1
      from public.profiles p
      where p.id = new.responsible_id
        and p.family_id = new.family_id
        and p.role = 'parent'
    ) then
      raise exception 'responsavel do grupo precisa ser pai da mesma familia';
    end if;

    if not exists (
      select 1
      from public.children c
      where c.id = new.child_id
        and c.family_id = new.family_id
    ) then
      raise exception 'crianca do grupo precisa ser da mesma familia';
    end if;

    return new;
  end if;

  if tg_op = 'UPDATE' then
    if exists (
      select 1 from public.occurrences o where o.choice_group_id = old.group_id
    ) or exists (
      select 1 from public.occurrences o where o.choice_group_id = new.group_id
    ) then
      raise exception 'opcao de grupo com ocorrencia nao pode ser alterada';
    end if;
  end if;

  if not exists (
    select 1
    from public.choice_groups g
    join public.task_templates t on t.id = new.template_id
    where g.id = new.group_id
      and t.family_id = g.family_id
      and t.child_id = g.child_id
      and t.responsible_id = g.responsible_id
  ) then
    raise exception 'opcao do grupo precisa ser tarefa da mesma familia, crianca e responsavel';
  end if;

  return new;
end;
$$;

create function private.assert_choice_group_options_count()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_count integer;
begin
  select count(*) into v_count
  from public.choice_group_options o
  where o.group_id = new.id;

  if v_count < 1 or v_count > 3 then
    raise exception 'grupo % precisa de 1 a 3 opcoes, tem %', new.id, v_count;
  end if;

  return new;
end;
$$;

create function private.assert_checklist_items()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.kind <> 'checklist' then
    return new;
  end if;

  if new.checklist_items is null
    or jsonb_typeof(new.checklist_items) <> 'array'
    or jsonb_array_length(new.checklist_items) = 0
  then
    raise exception 'checklist precisa de um array com pelo menos um item';
  end if;

  if exists (
    select 1
    from jsonb_array_elements(new.checklist_items) as e
    where jsonb_typeof(e) <> 'object'
      or not (e ? 'id')
      or not (e ? 'label')
      or e ->> 'id' is null
      or btrim(e ->> 'id') = ''
      or e ->> 'label' is null
      or btrim(e ->> 'label') = ''
  ) then
    raise exception 'item de checklist precisa de id e label nao vazios';
  end if;

  if (
    select count(distinct e ->> 'id')
    from jsonb_array_elements(new.checklist_items) as e
  ) <> jsonb_array_length(new.checklist_items) then
    raise exception 'itens de checklist precisam ter id unico';
  end if;

  return new;
end;
$$;

create function private.assert_answer_key_step()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (
    select 1
    from public.task_steps s
    where s.id = new.step_id
      and s.kind = 'quiz'
  ) then
    raise exception 'gabarito so existe para etapa quiz';
  end if;

  return new;
end;
$$;

create function private.assert_version_consistency()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_count integer;
  v_min integer;
  v_max integer;
begin
  select count(*), min(s.position), max(s.position)
  into v_count, v_min, v_max
  from public.task_steps s
  where s.version_id = new.id;

  if v_count = 0 then
    raise exception 'versao % precisa de pelo menos uma etapa', new.id;
  end if;

  if v_min <> 1 or v_max <> v_count then
    raise exception 'posicoes das etapas da versao % precisam ser 1..%', new.id, v_count;
  end if;

  if exists (
    select 1
    from public.task_steps s
    where s.version_id = new.id
      and s.kind = 'essay'
  ) and not new.requires_confirmation then
    raise exception 'versao com dissertativa exige confirmacao do responsavel';
  end if;

  if exists (
    select 1
    from public.task_steps s
    where s.version_id = new.id
      and s.shield_enabled
      and not exists (
        select 1 from private.step_answer_keys k where k.step_id = s.id
      )
  ) then
    raise exception 'escudo exige gabarito na etapa';
  end if;

  return new;
end;
$$;

create function private.assert_occurrence_coherence()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_template_id uuid;
  v_child_id uuid;
  v_family_id uuid;
  v_title text;
  v_scheduled_time time;
  v_points_base integer;
  v_requires_confirmation boolean;
  v_step_order_mode text;
begin
  if new.source_type = 'template' then
    select v.template_id, v.child_id, v.family_id, v.title, v.scheduled_time,
           v.points_base, v.requires_confirmation, v.step_order_mode
    into v_template_id, v_child_id, v_family_id, v_title, v_scheduled_time,
         v_points_base, v_requires_confirmation, v_step_order_mode
    from public.task_versions v
    where v.id = new.version_id;

    if not found then
      raise exception 'versao da ocorrencia nao existe';
    end if;

    if v_template_id <> new.template_id
      or v_child_id <> new.child_id
      or v_family_id <> new.family_id
    then
      raise exception 'versao nao pertence a tarefa, crianca e familia da ocorrencia';
    end if;

    if exists (
      select 1 from public.occurrence_options o where o.occurrence_id = new.id
    ) then
      raise exception 'ocorrencia de tarefa nao tem opcoes de grupo';
    end if;
  else
    if new.version_id is null then
      if new.points_base <> 0
        or new.requires_confirmation
        or new.step_order_mode <> 'fixed'
      then
        raise exception 'grupo sem escolha nasce zerado, fixo e sem confirmacao';
      end if;
      return new;
    end if;

    select v.template_id, v.child_id, v.family_id, v.title, v.scheduled_time,
           v.points_base, v.requires_confirmation, v.step_order_mode
    into v_template_id, v_child_id, v_family_id, v_title, v_scheduled_time,
         v_points_base, v_requires_confirmation, v_step_order_mode
    from public.task_versions v
    where v.id = new.version_id;

    if not found then
      raise exception 'versao escolhida nao existe';
    end if;

    if v_child_id <> new.child_id or v_family_id <> new.family_id then
      raise exception 'versao escolhida nao pertence a crianca e familia da ocorrencia';
    end if;

    if not exists (
      select 1
      from public.occurrence_options o
      where o.occurrence_id = new.id
        and o.template_id = v_template_id
    ) then
      raise exception 'versao escolhida nao e opcao do grupo';
    end if;
  end if;

  if new.title is distinct from v_title
    or new.scheduled_time is distinct from v_scheduled_time
    or new.points_base <> v_points_base
    or new.requires_confirmation <> v_requires_confirmation
    or new.step_order_mode <> v_step_order_mode
  then
    raise exception 'campos da ocorrencia precisam espelhar a versao fixada';
  end if;

  return new;
end;
$$;

create function private.assert_occurrence_steps_permutation()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_count integer;
  v_expected integer;
begin
  if new.source_type = 'template' or new.version_id is not null then
    select count(*) into v_expected
    from public.task_steps s
    where s.version_id = new.version_id;

    select count(*) into v_count
    from public.occurrence_steps s
    where s.occurrence_id = new.id;

    if v_count <> v_expected then
      raise exception 'ocorrencia % tem % etapas, esperado %', new.id, v_count, v_expected;
    end if;

    if (
      select count(*)
      from public.occurrence_steps s
      where s.occurrence_id = new.id
        and s.position between 1 and v_expected
    ) <> v_expected then
      raise exception 'posicoes das etapas da ocorrencia nao formam 1..%', v_expected;
    end if;

    if (
      select count(*)
      from public.occurrence_steps s
      where s.occurrence_id = new.id
        and s.original_position between 1 and v_expected
    ) <> v_expected then
      raise exception 'posicoes originais da ocorrencia nao formam 1..%', v_expected;
    end if;
  end if;

  if new.status = 'aguardandoResponsavel'
    and new.wait_reason = 'respostaIncorreta'
    and not exists (
      select 1
      from public.occurrence_steps s
      where s.occurrence_id = new.id
        and s.last_result = 'wrong'
        and not s.completed
    )
  then
    raise exception 'respostaIncorreta exige etapa errada e nao concluida';
  end if;

  return new;
end;
$$;

create function private.assert_occurrence_step_scope()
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

    if old.completed and not new.completed then
      raise exception 'etapa concluida nao volta a pendente';
    end if;
  end if;

  return new;
end;
$$;

create function private.assert_occurrence_event()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.step_id is not null then
    if not exists (
      select 1
      from public.task_steps s
      join public.occurrences o on o.id = new.occurrence_id
      where s.id = new.step_id
        and s.version_id = o.version_id
        and s.child_id = new.child_id
        and s.family_id = new.family_id
    ) then
      raise exception 'etapa do evento nao pertence a versao da ocorrencia';
    end if;
  end if;

  return new;
end;
$$;

create function private.guard_occurrence_event_mutation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    if current_setting('app.deleting_untouched', true) is distinct from 'on' then
      raise exception 'evento de ocorrencia nao pode ser apagado';
    end if;

    if current_user <> (
      select pg_catalog.pg_get_userbyid(c.relowner)
      from pg_catalog.pg_class c
      where c.oid = 'public.occurrence_events'::regclass
    ) then
      raise exception 'somente a funcao de exclusao pode apagar eventos';
    end if;

    return old;
  end if;

  if current_setting('app.anonymizing_child', true) is distinct from 'on' then
    raise exception 'evento de ocorrencia e imutavel';
  end if;

  if current_user <> (
    select pg_catalog.pg_get_userbyid(c.relowner)
    from pg_catalog.pg_class c
    where c.oid = 'public.occurrence_events'::regclass
  ) then
    raise exception 'somente a funcao dona da anonimizacao pode limpar feedback';
  end if;

  if (to_jsonb(new) - 'feedback') is distinct from (to_jsonb(old) - 'feedback') then
    raise exception 'somente feedback pode ser limpo na anonimizacao';
  end if;

  return new;
end;
$$;

create function private.reject_row_mutation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'tabela % e imutavel', tg_table_name;
  return null;
end;
$$;

create function private.reject_truncate()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'truncate recusado em %', tg_table_name;
  return null;
end;
$$;

create function private.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- Replica da regra isUntouched do dominio, sem olhar eventos: pendente, grupo
-- ainda sem escolha (version_id nulo) e ordem atual igual a original. Reordenar
-- e restaurar a ordem volta a ser intocada, mesmo com StepsReordered no log.
create function private.occurrence_is_untouched(p_occurrence_id uuid)
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(
    (
      select o.status = 'pendente'
        and not (o.source_type = 'choice_group' and o.version_id is not null)
        and not exists (
          select 1
          from public.occurrence_steps s
          where s.occurrence_id = o.id
            and s.position <> s.original_position
        )
      from public.occurrences o
      where o.id = p_occurrence_id
    ),
    false
  );
$$;

comment on function private.occurrence_is_untouched(uuid) is
  'Regra isUntouched do dominio no banco: pendente, grupo sem escolha e ordem original. Nao consulta eventos.';

-- Todas as FKs para occurrences continuam RESTRICT. O caminho autorizado e o
-- único que apaga: variavel de sessao ligada pela funcao e current_user igual
-- ao dono da tabela. Alem disso, a linha occurrences so sai se ainda estiver
-- intocada no momento da exclusao.
create function private.guard_occurrence_delete()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_setting('app.deleting_untouched', true) is distinct from 'on' then
    raise exception 'so a funcao autorizada pode apagar ocorrencia ou linha filha';
  end if;

  if current_user <> (
    select pg_catalog.pg_get_userbyid(c.relowner)
    from pg_catalog.pg_class c
    where c.oid = tg_relid
  ) then
    raise exception 'somente o dono da funcao de exclusao pode apagar';
  end if;

  if tg_relid = 'public.occurrences'::regclass then
    if not private.occurrence_is_untouched(old.id) then
      raise exception 'somente ocorrencia intocada pode ser apagada';
    end if;
  end if;

  return old;
end;
$$;

-- Etapa 3B chamara esta funcao (ou equivalente em app) depois de validar o
-- ator e selecionar as ocorrencias futuras intocadas. Ela devolve false para
-- tocada, em vez de abortar um lote inteiro, e apaga as filhas na ordem.
create function private.delete_untouched_occurrence(p_occurrence_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.occurrence_is_untouched(p_occurrence_id) then
    return false;
  end if;

  perform set_config('app.deleting_untouched', 'on', true);
  begin
    delete from public.occurrence_options where occurrence_id = p_occurrence_id;
    delete from public.occurrence_steps where occurrence_id = p_occurrence_id;
    delete from public.occurrence_events where occurrence_id = p_occurrence_id;
    delete from public.occurrences where id = p_occurrence_id;
  exception when others then
    perform set_config('app.deleting_untouched', 'off', true);
    raise;
  end;
  perform set_config('app.deleting_untouched', 'off', true);
  return true;
end;
$$;

comment on function private.delete_untouched_occurrence(uuid) is
  'Caminho controlado da 3A: revalida intocada, apaga filhas e a ocorrencia e desliga a variavel.';

revoke all on function private.assert_template_scope() from public;
revoke all on function private.assert_choice_group_scope() from public;
revoke all on function private.assert_choice_group_options_count() from public;
revoke all on function private.assert_checklist_items() from public;
revoke all on function private.assert_answer_key_step() from public;
revoke all on function private.assert_version_consistency() from public;
revoke all on function private.assert_occurrence_coherence() from public;
revoke all on function private.assert_occurrence_steps_permutation() from public;
revoke all on function private.assert_occurrence_step_scope() from public;
revoke all on function private.assert_occurrence_event() from public;
revoke all on function private.guard_occurrence_event_mutation() from public;
revoke all on function private.reject_row_mutation() from public;
revoke all on function private.reject_truncate() from public;
revoke all on function private.touch_updated_at() from public;
revoke all on function private.occurrence_is_untouched(uuid) from public;
revoke all on function private.guard_occurrence_delete() from public;
revoke all on function private.delete_untouched_occurrence(uuid) from public;

-- ---------------------------------------------------------------------------
-- Triggers
-- ---------------------------------------------------------------------------

create trigger task_templates_scope
  before insert or update on public.task_templates
  for each row execute function private.assert_template_scope();

create constraint trigger task_versions_consistency
  after insert or update on public.task_versions
  deferrable initially deferred
  for each row execute function private.assert_version_consistency();

create trigger task_versions_immutable_update
  before update on public.task_versions
  for each row execute function private.reject_row_mutation();

create trigger task_versions_immutable_delete
  before delete on public.task_versions
  for each row execute function private.reject_row_mutation();

create trigger task_versions_immutable_truncate
  before truncate on public.task_versions
  for each statement execute function private.reject_truncate();

create trigger task_steps_checklist
  before insert or update on public.task_steps
  for each row execute function private.assert_checklist_items();

create trigger task_steps_immutable_update
  before update on public.task_steps
  for each row execute function private.reject_row_mutation();

create trigger task_steps_immutable_delete
  before delete on public.task_steps
  for each row execute function private.reject_row_mutation();

create trigger task_steps_immutable_truncate
  before truncate on public.task_steps
  for each statement execute function private.reject_truncate();

create trigger step_answer_keys_quiz_only
  before insert on private.step_answer_keys
  for each row execute function private.assert_answer_key_step();

create trigger step_answer_keys_immutable_update
  before update on private.step_answer_keys
  for each row execute function private.reject_row_mutation();

create trigger step_answer_keys_immutable_delete
  before delete on private.step_answer_keys
  for each row execute function private.reject_row_mutation();

create trigger step_answer_keys_immutable_truncate
  before truncate on private.step_answer_keys
  for each statement execute function private.reject_truncate();

create trigger choice_groups_scope
  before insert or update on public.choice_groups
  for each row execute function private.assert_choice_group_scope();

create constraint trigger choice_groups_options_count
  after insert or update on public.choice_groups
  deferrable initially deferred
  for each row execute function private.assert_choice_group_options_count();

create trigger choice_group_options_scope
  before insert or update or delete on public.choice_group_options
  for each row execute function private.assert_choice_group_scope();

create trigger choice_group_options_immutable_truncate
  before truncate on public.choice_group_options
  for each statement execute function private.reject_truncate();

create trigger occurrences_coherence
  before insert or update on public.occurrences
  for each row execute function private.assert_occurrence_coherence();

create constraint trigger occurrences_steps_permutation
  after insert or update on public.occurrences
  deferrable initially deferred
  for each row execute function private.assert_occurrence_steps_permutation();

create trigger occurrences_touch_updated_at
  before update on public.occurrences
  for each row execute function private.touch_updated_at();

create trigger occurrences_immutable_delete
  before delete on public.occurrences
  for each row execute function private.guard_occurrence_delete();

create trigger occurrence_options_immutable_update
  before update on public.occurrence_options
  for each row execute function private.reject_row_mutation();

create trigger occurrence_options_immutable_delete
  before delete on public.occurrence_options
  for each row execute function private.guard_occurrence_delete();

create trigger occurrence_options_immutable_truncate
  before truncate on public.occurrence_options
  for each statement execute function private.reject_truncate();

create trigger occurrence_steps_scope
  before insert or update on public.occurrence_steps
  for each row execute function private.assert_occurrence_step_scope();

create trigger occurrence_steps_touch_updated_at
  before update on public.occurrence_steps
  for each row execute function private.touch_updated_at();

create trigger occurrence_steps_immutable_delete
  before delete on public.occurrence_steps
  for each row execute function private.guard_occurrence_delete();

create trigger occurrence_steps_immutable_truncate
  before truncate on public.occurrence_steps
  for each statement execute function private.reject_truncate();

create trigger occurrence_events_step_scope
  before insert on public.occurrence_events
  for each row execute function private.assert_occurrence_event();

create trigger occurrence_events_immutable_update
  before update on public.occurrence_events
  for each row execute function private.guard_occurrence_event_mutation();

create trigger occurrence_events_immutable_delete
  before delete on public.occurrence_events
  for each row execute function private.guard_occurrence_event_mutation();

create trigger occurrence_events_immutable_truncate
  before truncate on public.occurrence_events
  for each statement execute function private.reject_truncate();

create trigger point_ledger_immutable_update
  before update on public.point_ledger
  for each row execute function private.reject_row_mutation();

create trigger point_ledger_immutable_delete
  before delete on public.point_ledger
  for each row execute function private.reject_row_mutation();

create trigger point_ledger_immutable_truncate
  before truncate on public.point_ledger
  for each statement execute function private.reject_truncate();

-- ---------------------------------------------------------------------------
-- RLS: ativa em todas as tabelas; politicas so de SELECT. O gabarito fica sem
-- politica e sem GRANT (nega tudo).
-- ---------------------------------------------------------------------------

alter table public.task_templates enable row level security;
alter table public.task_versions enable row level security;
alter table public.task_steps enable row level security;
alter table private.step_answer_keys enable row level security;
alter table public.choice_groups enable row level security;
alter table public.choice_group_options enable row level security;
alter table public.occurrences enable row level security;
alter table public.occurrence_options enable row level security;
alter table public.occurrence_steps enable row level security;
alter table public.occurrence_events enable row level security;
alter table public.point_ledger enable row level security;

create policy task_templates_select on public.task_templates
  for select to authenticated
  using (
    (app.is_parent() and family_id = app.current_family_id())
    or child_id = app.current_child_id()
  );

create policy task_versions_select on public.task_versions
  for select to authenticated
  using (
    (app.is_parent() and family_id = app.current_family_id())
    or child_id = app.current_child_id()
  );

create policy task_steps_select on public.task_steps
  for select to authenticated
  using (
    (app.is_parent() and family_id = app.current_family_id())
    or child_id = app.current_child_id()
  );

create policy choice_groups_select on public.choice_groups
  for select to authenticated
  using (
    (app.is_parent() and family_id = app.current_family_id())
    or child_id = app.current_child_id()
  );

create policy choice_group_options_select on public.choice_group_options
  for select to authenticated
  using (app.can_access_choice_group(group_id));

create policy occurrences_select on public.occurrences
  for select to authenticated
  using (
    (app.is_parent() and family_id = app.current_family_id())
    or child_id = app.current_child_id()
  );

create policy occurrence_options_select on public.occurrence_options
  for select to authenticated
  using (
    (app.is_parent() and family_id = app.current_family_id())
    or child_id = app.current_child_id()
  );

create policy occurrence_steps_select on public.occurrence_steps
  for select to authenticated
  using (
    (app.is_parent() and family_id = app.current_family_id())
    or child_id = app.current_child_id()
  );

create policy occurrence_events_select on public.occurrence_events
  for select to authenticated
  using (
    (app.is_parent() and family_id = app.current_family_id())
    or child_id = app.current_child_id()
  );

create policy point_ledger_select on public.point_ledger
  for select to authenticated
  using (
    (app.is_parent() and family_id = app.current_family_id())
    or child_id = app.current_child_id()
  );

-- ---------------------------------------------------------------------------
-- GRANT: leitura so onde a matriz aprova; nenhuma escrita direta; `anon` nada;
-- `private` nada. A lista esperada de GRANT de `authenticated` e exatamente
-- SELECT nas dez tabelas publicas abaixo.
-- ---------------------------------------------------------------------------

revoke all on table public.task_templates from public, anon, authenticated;
revoke all on table public.task_versions from public, anon, authenticated;
revoke all on table public.task_steps from public, anon, authenticated;
revoke all on table private.step_answer_keys from public, anon, authenticated;
revoke all on table public.choice_groups from public, anon, authenticated;
revoke all on table public.choice_group_options from public, anon, authenticated;
revoke all on table public.occurrences from public, anon, authenticated;
revoke all on table public.occurrence_options from public, anon, authenticated;
revoke all on table public.occurrence_steps from public, anon, authenticated;
revoke all on table public.occurrence_events from public, anon, authenticated;
revoke all on table public.point_ledger from public, anon, authenticated;

grant select on table public.task_templates to authenticated;
grant select on table public.task_versions to authenticated;
grant select on table public.task_steps to authenticated;
grant select on table public.choice_groups to authenticated;
grant select on table public.choice_group_options to authenticated;
grant select on table public.occurrences to authenticated;
grant select on table public.occurrence_options to authenticated;
grant select on table public.occurrence_steps to authenticated;
grant select on table public.occurrence_events to authenticated;
grant select on table public.point_ledger to authenticated;

