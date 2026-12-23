-- Etapa 6 item 7: seed de exemplo (carregar/remover) para a familia do responsavel.
--
-- Decisoes:
-- - is_demo marca dados de exemplo (children/task_templates/choice_groups).
-- - Seed NUNCA toca dados reais; cria filhos demo proprios e tudo pertence a eles.
-- - Sem creditos de responsavel (parent_approve/parent_create) porque o livro-razao
--   e imutavel e a limpeza nao os removeria. So lancamentos das criancas de exemplo.
-- - Limpeza = ARQUIVAR (archive_child / archived_at em modelos e grupo), NUNCA DELETE.
-- - Duas funcoes: load_demo_seed / clear_demo_seed. SECURITY DEFINER, search_path='',
--   EXECUTE so authenticated, valida responsavel da propria familia, mesma resposta
--   generica para chamador invalido. Idempotente/no-op com mesma resposta.
-- - Um conjunto por familia, tamanho fixo.

-- ---------------------------------------------------------------------------
-- 1) Marcacao de exemplo (aditiva)
-- ---------------------------------------------------------------------------

alter table public.children
  add column if not exists is_demo boolean not null default false;

alter table public.task_templates
  add column if not exists is_demo boolean not null default false;

alter table public.choice_groups
  add column if not exists is_demo boolean not null default false;

comment on column public.children.is_demo is 'Dado de exemplo do seed; nunca tratado como dado real.';
comment on column public.task_templates.is_demo is 'Dado de exemplo do seed; nunca tratado como dado real.';
comment on column public.choice_groups.is_demo is 'Dado de exemplo do seed; nunca tratado como dado real.';

-- Auditoria: acao explicita para limpeza de exemplos (texto para historico).
alter table private.guardian_audit
  drop constraint guardian_audit_action_check;

alter table private.guardian_audit
  add constraint guardian_audit_action_check
  check (action in (
    'pin_reset',
    'invite_revoked',
    'child_archived',
    'child_restored',
    'exemplos_removidos'
  ));

-- ---------------------------------------------------------------------------
-- 2) create_child_invite: recusa crianca is_demo (mesma resposta generica)
-- ---------------------------------------------------------------------------

create or replace function public.create_child_invite(p_child_id uuid)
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

  select c.id, c.family_id, c.archived_at, c.anonymized_at, c.is_demo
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

  if v_child.archived_at is not null or v_child.anonymized_at is not null or v_child.is_demo then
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
  'Gera convite de crianca (token unico, so hash gravado) e revoga pendente anterior; recusa crianca demo/indisponivel.';

alter function public.create_child_invite(uuid) owner to postgres;
revoke all on function public.create_child_invite(uuid) from public, anon, authenticated, service_role;
grant execute on function public.create_child_invite(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 3) get_weekly_panel: recusa crianca arquivada/demo (mesma resposta generica)
-- ---------------------------------------------------------------------------

create or replace function public.get_weekly_panel(p_child_id uuid, p_week_start date)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_family_id uuid;
  v_tz text;
  v_week_start date;
  v_week_end date;
  v_counts jsonb;
  v_items jsonb;
begin
  if not app.is_parent() then
    perform private.raise_domain_error('ROLE_NOT_ALLOWED', 'apenas responsavel');
  end if;

  v_family_id := app.current_family_id();
  if v_family_id is null or p_child_id is null or p_week_start is null then
    perform private.raise_domain_error('NOT_ALLOWED', 'operacao nao permitida');
  end if;

  select f.time_zone into v_tz
  from public.families f
  where f.id = v_family_id;

  if v_tz is null then
    perform private.raise_domain_error('NOT_ALLOWED', 'operacao nao permitida');
  end if;

  -- normaliza para o inicio da semana (segunda-feira) no calendario local
  v_week_start := p_week_start - ((extract(isodow from p_week_start)::int) - 1);
  v_week_end := v_week_start + 6;

  perform 1
  from public.children c
  where c.id = p_child_id
    and c.family_id = v_family_id
    and c.archived_at is null
    and c.is_demo = false;

  if not found then
    perform private.raise_domain_error('NOT_ALLOWED', 'operacao nao permitida');
  end if;

  select jsonb_build_object(
    'done', coalesce(count(*) filter (where o.status = 'aprovada'), 0),
    'pending', coalesce(count(*) filter (where o.status in ('pendente', 'emAndamento')), 0),
    'awaiting', coalesce(count(*) filter (where o.status = 'aguardandoResponsavel'), 0)
  )
  into v_counts
  from public.occurrences o
  where o.family_id = v_family_id
    and o.child_id = p_child_id
    and o.local_date between v_week_start and v_week_end;

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', o.id,
      'localDate', o.local_date,
      'status', o.status,
      'waitReason', o.wait_reason,
      'title', o.title,
      'scheduledTime', o.scheduled_time,
      'pointsBase', o.points_base,
      'pointsGranted', o.points_granted,
      'sourceType', o.source_type,
      'requiresConfirmation', o.requires_confirmation
    ) order by o.local_date, o.scheduled_time nulls last, o.created_at, o.id
  ), '[]'::jsonb)
  into v_items
  from public.occurrences o
  where o.family_id = v_family_id
    and o.child_id = p_child_id
    and o.local_date between v_week_start and v_week_end;

  return jsonb_build_object(
    'childId', p_child_id,
    'timeZone', v_tz,
    'weekStart', v_week_start,
    'weekEnd', v_week_end,
    'counts', v_counts,
    'occurrences', v_items
  );
end;
$$;

comment on function public.get_weekly_panel(uuid, date) is
  'Painel semanal do responsavel por crianca ativa (nao exemplo) da familia: contagens e ocorrencias (sem gabarito), semana normalizada para segunda-feira.';

alter function public.get_weekly_panel(uuid, date) owner to postgres;
revoke all on function public.get_weekly_panel(uuid, date) from public, anon, authenticated, service_role;
grant execute on function public.get_weekly_panel(uuid, date) to authenticated;

-- ---------------------------------------------------------------------------
-- 4) child_balances: exclui criancas arquivadas (ranking/painel agregado)
-- ---------------------------------------------------------------------------

create or replace view public.child_balances
with (security_invoker = true)
as
select
  c.family_id,
  c.id as child_id,
  coalesce(sum(l.amount), 0)::bigint as balance
from public.children c
left join public.point_ledger l on l.child_id = c.id
where c.archived_at is null
group by c.family_id, c.id;

comment on view public.child_balances is
  'Saldo por crianca ativa = soma do point_ledger, sob a RLS do chamador (security_invoker); crianca sem lancamento aparece com zero.';

revoke all on table public.child_balances from public, anon, authenticated;
grant select on table public.child_balances to authenticated;
-- ---------------------------------------------------------------------------
-- 5) load_demo_seed
-- ---------------------------------------------------------------------------

create or replace function public.load_demo_seed(p_family_id uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor_profile_id uuid;
  v_family_id uuid;
  v_tz text;
  v_today date;
  v_child_a uuid;
  v_child_b uuid;
  v_tpl_pendente uuid;
  v_tpl_andamento uuid;
  v_tpl_aprovada uuid;
  v_tpl_cancelada uuid;
  v_tpl_exigida uuid;
  v_tpl_dissertativa uuid;
  v_tpl_quiz uuid;
  v_tpl_ajuda uuid;
  v_tpl_tempo uuid;
  v_ver_pendente uuid;
  v_ver_andamento uuid;
  v_ver_aprovada uuid;
  v_ver_cancelada uuid;
  v_ver_exigida uuid;
  v_ver_dissertativa uuid;
  v_ver_quiz uuid;
  v_ver_ajuda uuid;
  v_ver_tempo uuid;
  v_step_pendente uuid;
  v_step_andamento uuid;
  v_step_aprovada uuid;
  v_step_cancelada uuid;
  v_step_exigida uuid;
  v_step_dissertativa uuid;
  v_step_quiz uuid;
  v_step_ajuda uuid;
  v_step_tempo uuid;
  v_group_id uuid;
  v_now timestamptz := now();

  -- ocorrencias (9): 5 estados + 5 wait reasons (aguardandoResponsavel cobre os 5)
  v_occ_pendente uuid;
  v_occ_andamento uuid;
  v_occ_aprovada uuid;
  v_occ_cancelada uuid;
  v_occ_exigida uuid;
  v_occ_dissertativa uuid;
  v_occ_resposta_incorreta uuid;
  v_occ_pedido_ajuda uuid;
  v_occ_pedido_tempo uuid;
begin
  if not app.is_parent() then
    perform private.raise_domain_error('ROLE_NOT_ALLOWED', 'apenas responsavel');
  end if;

  v_actor_profile_id := app.current_profile_id();
  v_family_id := coalesce(p_family_id, app.current_family_id());

  if v_family_id is null or v_actor_profile_id is null or v_family_id is distinct from app.current_family_id() then
    perform private.raise_domain_error('NOT_ALLOWED', 'operacao nao permitida');
  end if;

  select f.time_zone into v_tz
  from public.families f
  where f.id = v_family_id;
  if v_tz is null then
    perform private.raise_domain_error('NOT_ALLOWED', 'operacao nao permitida');
  end if;

  -- Idempotente: se ja existe conjunto de exemplo (arquivado ou nao), no-op.
  if exists (select 1 from public.children c where c.family_id = v_family_id and c.is_demo) then
    return jsonb_build_object('ok', true, 'seeded', false);
  end if;

  v_today := (v_now at time zone v_tz)::date;

  v_child_a := gen_random_uuid();
  v_child_b := gen_random_uuid();
  v_tpl_pendente := gen_random_uuid();
  v_tpl_andamento := gen_random_uuid();
  v_tpl_aprovada := gen_random_uuid();
  v_tpl_cancelada := gen_random_uuid();
  v_tpl_exigida := gen_random_uuid();
  v_tpl_dissertativa := gen_random_uuid();
  v_tpl_quiz := gen_random_uuid();
  v_tpl_ajuda := gen_random_uuid();
  v_tpl_tempo := gen_random_uuid();
  v_ver_pendente := gen_random_uuid();
  v_ver_andamento := gen_random_uuid();
  v_ver_aprovada := gen_random_uuid();
  v_ver_cancelada := gen_random_uuid();
  v_ver_exigida := gen_random_uuid();
  v_ver_dissertativa := gen_random_uuid();
  v_ver_quiz := gen_random_uuid();
  v_ver_ajuda := gen_random_uuid();
  v_ver_tempo := gen_random_uuid();
  v_step_pendente := gen_random_uuid();
  v_step_andamento := gen_random_uuid();
  v_step_aprovada := gen_random_uuid();
  v_step_cancelada := gen_random_uuid();
  v_step_exigida := gen_random_uuid();
  v_step_dissertativa := gen_random_uuid();
  v_step_quiz := gen_random_uuid();
  v_step_ajuda := gen_random_uuid();
  v_step_tempo := gen_random_uuid();
  v_group_id := gen_random_uuid();

  v_occ_pendente := gen_random_uuid();
  v_occ_andamento := gen_random_uuid();
  v_occ_aprovada := gen_random_uuid();
  v_occ_cancelada := gen_random_uuid();
  v_occ_exigida := gen_random_uuid();
  v_occ_dissertativa := gen_random_uuid();
  v_occ_resposta_incorreta := gen_random_uuid();
  v_occ_pedido_ajuda := gen_random_uuid();
  v_occ_pedido_tempo := gen_random_uuid();

  -- Criancas de exemplo (nunca dados reais)
  insert into public.children (id, family_id, display_name, avatar_key, is_demo)
  values
    (v_child_a, v_family_id, 'Luna (exemplo)', null, true),
    (v_child_b, v_family_id, 'Theo (exemplo)', null, true);

  -- Templates + versoes + passos (um template/versao por ocorrencia para respeitar idempotency key)
  insert into public.task_templates (id, family_id, child_id, responsible_id, archived_at, is_demo)
  values
    (v_tpl_pendente, v_family_id, v_child_a, v_actor_profile_id, null, true),
    (v_tpl_andamento, v_family_id, v_child_a, v_actor_profile_id, null, true),
    (v_tpl_aprovada, v_family_id, v_child_b, v_actor_profile_id, null, true),
    (v_tpl_cancelada, v_family_id, v_child_b, v_actor_profile_id, null, true),
    (v_tpl_exigida, v_family_id, v_child_a, v_actor_profile_id, null, true),
    (v_tpl_dissertativa, v_family_id, v_child_b, v_actor_profile_id, null, true),
    (v_tpl_quiz, v_family_id, v_child_a, v_actor_profile_id, null, true),
    (v_tpl_ajuda, v_family_id, v_child_a, v_actor_profile_id, null, true),
    (v_tpl_tempo, v_family_id, v_child_a, v_actor_profile_id, null, true);

  insert into public.task_versions (
    id, family_id, template_id, child_id, version_number, title, icon, category,
    step_order_mode, recurrence_kind, recurrence_due_date, recurrence_weekdays, recurrence_interval_days,
    starts_on, scheduled_time, requires_confirmation, points_base, timer_limit_ms, modified_by
  ) values
    (v_ver_pendente, v_family_id, v_tpl_pendente, v_child_a, 1, 'Arrumar o quarto (exemplo)', 'broom', 'casa', 'fixed', 'single', v_today, null, null, v_today, null, false, 10, null, v_actor_profile_id),
    (v_ver_andamento, v_family_id, v_tpl_andamento, v_child_a, 1, 'Arrumar o quarto (exemplo)', 'broom', 'casa', 'fixed', 'single', v_today, null, null, v_today, null, false, 10, null, v_actor_profile_id),
    (v_ver_aprovada, v_family_id, v_tpl_aprovada, v_child_b, 1, 'Ler um livro (exemplo)', 'book', 'estudo', 'fixed', 'single', v_today, null, null, v_today, null, true, 20, null, v_actor_profile_id),
    (v_ver_cancelada, v_family_id, v_tpl_cancelada, v_child_b, 1, 'Ler um livro (exemplo)', 'book', 'estudo', 'fixed', 'single', v_today, null, null, v_today, null, true, 20, null, v_actor_profile_id),
    (v_ver_exigida, v_family_id, v_tpl_exigida, v_child_a, 1, 'Arrumar o quarto (exemplo)', 'broom', 'casa', 'fixed', 'single', v_today, null, null, v_today, null, true, 10, null, v_actor_profile_id),
    (v_ver_dissertativa, v_family_id, v_tpl_dissertativa, v_child_b, 1, 'Ler um livro (exemplo)', 'book', 'estudo', 'fixed', 'single', v_today, null, null, v_today, null, true, 20, null, v_actor_profile_id),
    (v_ver_quiz, v_family_id, v_tpl_quiz, v_child_a, 1, 'Quiz de exemplo', 'star', 'estudo', 'fixed', 'single', v_today, null, null, v_today, null, false, 15, null, v_actor_profile_id),
    (v_ver_ajuda, v_family_id, v_tpl_ajuda, v_child_a, 1, 'Arrumar o quarto (exemplo)', 'broom', 'casa', 'fixed', 'single', v_today, null, null, v_today, null, false, 10, null, v_actor_profile_id),
    (v_ver_tempo, v_family_id, v_tpl_tempo, v_child_a, 1, 'Arrumar o quarto (exemplo)', 'broom', 'casa', 'fixed', 'single', v_today, null, null, v_today, null, false, 10, null, v_actor_profile_id);

  insert into public.task_steps (id, family_id, child_id, version_id, position, kind, title, question, prompt, checklist_items, shield_enabled)
  values
    (v_step_pendente, v_family_id, v_child_a, v_ver_pendente, 1, 'checklist', 'Guardar os brinquedos', null, null, '[{"id":"i1","label":"Guardar os brinquedos"}]'::jsonb, false),
    (v_step_andamento, v_family_id, v_child_a, v_ver_andamento, 1, 'checklist', 'Guardar os brinquedos', null, null, '[{"id":"i1","label":"Guardar os brinquedos"}]'::jsonb, false),
    (v_step_aprovada, v_family_id, v_child_b, v_ver_aprovada, 1, 'essay', null, null, 'Conte o que leu', null, false),
    (v_step_cancelada, v_family_id, v_child_b, v_ver_cancelada, 1, 'essay', null, null, 'Conte o que leu', null, false),
    (v_step_exigida, v_family_id, v_child_a, v_ver_exigida, 1, 'checklist', 'Guardar os brinquedos', null, null, '[{"id":"i1","label":"Guardar os brinquedos"}]'::jsonb, false),
    (v_step_dissertativa, v_family_id, v_child_b, v_ver_dissertativa, 1, 'essay', null, null, 'Conte o que leu', null, false),
    (v_step_quiz, v_family_id, v_child_a, v_ver_quiz, 1, 'quiz', null, 'Quanto e 2 + 2?', null, null, false),
    (v_step_ajuda, v_family_id, v_child_a, v_ver_ajuda, 1, 'checklist', 'Guardar os brinquedos', null, null, '[{"id":"i1","label":"Guardar os brinquedos"}]'::jsonb, false),
    (v_step_tempo, v_family_id, v_child_a, v_ver_tempo, 1, 'checklist', 'Guardar os brinquedos', null, null, '[{"id":"i1","label":"Guardar os brinquedos"}]'::jsonb, false);

  -- Gabarito APENAS em private (nunca exposto)
  insert into private.step_answer_keys (step_id, correct_answer)
  values (v_step_quiz, '4');

  -- Grupo de escolha (exemplo)
  insert into public.choice_groups (
    id, family_id, child_id, responsible_id,
    recurrence_kind, recurrence_due_date, recurrence_weekdays, recurrence_interval_days,
    starts_on, scheduled_time, archived_at, is_demo
  ) values (
    v_group_id, v_family_id, v_child_a, v_actor_profile_id,
    'single', v_today, null, null,
    v_today, null, null, true
  );
  insert into public.choice_group_options (group_id, template_id, position)
  values
    (v_group_id, v_tpl_pendente, 1),
    (v_group_id, v_tpl_quiz, 2);

  -- -----------------------------------------------------------------------
  -- Ocorrencias (todas alcancaveis pelo fluxo real; sem pontos do responsavel)
  -- -----------------------------------------------------------------------

  -- 1) PENDENTE (atrasada = pendente com data local passada)
  insert into public.occurrences (
    id, family_id, child_id, source_type, template_id, version_id, choice_group_id,
    local_date, round, title, scheduled_time, points_base, points_granted,
    status, wait_reason, started_at, submitted_at, finished_at,
    timer_limit_ms, timer_state, timer_accumulated_ms, timer_started_at,
    step_order_mode, requires_confirmation
  ) values (
    v_occ_pendente, v_family_id, v_child_a, 'template', v_tpl_pendente, v_ver_pendente, null,
    (v_today - 1), 1, 'Arrumar o quarto (exemplo)', null, 10, 0,
    'pendente', null, null, null, null,
    null, null, null, null,
    'fixed', false
  );
  insert into public.occurrence_steps (
    family_id, child_id, occurrence_id, step_id, version_id, position, original_position,
    kind, auto_corrected, attempts, shield_uses_remaining, completed, last_answer, last_result
  ) values (
    v_family_id, v_child_a, v_occ_pendente, v_step_pendente, v_ver_pendente, 1, 1,
    'checklist', false, 0, 0, false, null, null
  );

  -- 2) EM ANDAMENTO
  insert into public.occurrences (
    id, family_id, child_id, source_type, template_id, version_id, choice_group_id,
    local_date, round, title, scheduled_time, points_base, points_granted,
    status, wait_reason, started_at, submitted_at, finished_at,
    timer_limit_ms, timer_state, timer_accumulated_ms, timer_started_at,
    step_order_mode, requires_confirmation
  ) values (
    v_occ_andamento, v_family_id, v_child_a, 'template', v_tpl_andamento, v_ver_andamento, null,
    v_today, 1, 'Arrumar o quarto (exemplo)', null, 10, 0,
    'emAndamento', null, v_now - interval '10 minutes', null, null,
    null, null, null, null,
    'fixed', false
  );
  insert into public.occurrence_steps (
    family_id, child_id, occurrence_id, step_id, version_id, position, original_position,
    kind, auto_corrected, attempts, shield_uses_remaining, completed, last_answer, last_result
  ) values (
    v_family_id, v_child_a, v_occ_andamento, v_step_andamento, v_ver_andamento, 1, 1,
    'checklist', false, 0, 0, false, null, null
  );
  insert into public.occurrence_events (family_id, child_id, occurrence_id, type, actor_id, step_id, detail, created_at)
  values (v_family_id, v_child_a, v_occ_andamento, 'OccurrenceStarted', v_actor_profile_id, null, null, v_now - interval '10 minutes');

  -- 3) APROVADA (so ledger da crianca; SEM parent_approve/parent_create)
  insert into public.occurrences (
    id, family_id, child_id, source_type, template_id, version_id, choice_group_id,
    local_date, round, title, scheduled_time, points_base, points_granted,
    status, wait_reason, started_at, submitted_at, finished_at,
    timer_limit_ms, timer_state, timer_accumulated_ms, timer_started_at,
    step_order_mode, requires_confirmation
  ) values (
    v_occ_aprovada, v_family_id, v_child_b, 'template', v_tpl_aprovada, v_ver_aprovada, null,
    v_today, 1, 'Ler um livro (exemplo)', null, 20, 20,
    'aprovada', null, v_now - interval '30 minutes', v_now - interval '20 minutes', v_now - interval '5 minutes',
    null, null, null, null,
    'fixed', true
  );
  insert into public.occurrence_steps (
    family_id, child_id, occurrence_id, step_id, version_id, position, original_position,
    kind, auto_corrected, attempts, shield_uses_remaining, completed, last_answer, last_result
  ) values (
    v_family_id, v_child_b, v_occ_aprovada, v_step_aprovada, v_ver_aprovada, 1, 1,
    'essay', false, 0, 0, true, 'Li sobre dinossauros.', null
  );
  insert into public.occurrence_events (family_id, child_id, occurrence_id, type, actor_id, step_id, detail, created_at)
  values
    (v_family_id, v_child_b, v_occ_aprovada, 'OccurrenceStarted', v_actor_profile_id, null, null, v_now - interval '30 minutes'),
    (v_family_id, v_child_b, v_occ_aprovada, 'OccurrenceSubmitted', v_actor_profile_id, null, null, v_now - interval '20 minutes'),
    (v_family_id, v_child_b, v_occ_aprovada, 'OccurrenceApproved', v_actor_profile_id, null, null, v_now - interval '5 minutes');
  insert into public.point_ledger (family_id, child_id, occurrence_id, kind, amount, entry_key, created_by)
  values (v_family_id, v_child_b, v_occ_aprovada, 'child_base', 20, 'demo:child_base:' || v_occ_aprovada::text, v_actor_profile_id);

  -- 4) CANCELADA
  insert into public.occurrences (
    id, family_id, child_id, source_type, template_id, version_id, choice_group_id,
    local_date, round, title, scheduled_time, points_base, points_granted,
    status, wait_reason, started_at, submitted_at, finished_at,
    timer_limit_ms, timer_state, timer_accumulated_ms, timer_started_at,
    step_order_mode, requires_confirmation
  ) values (
    v_occ_cancelada, v_family_id, v_child_b, 'template', v_tpl_cancelada, v_ver_cancelada, null,
    v_today, 1, 'Ler um livro (exemplo)', null, 20, 0,
    'cancelada', null, v_now - interval '40 minutes', v_now - interval '35 minutes', v_now - interval '25 minutes',
    null, null, null, null,
    'fixed', true
  );
  insert into public.occurrence_steps (
    family_id, child_id, occurrence_id, step_id, version_id, position, original_position,
    kind, auto_corrected, attempts, shield_uses_remaining, completed, last_answer, last_result
  ) values (
    v_family_id, v_child_b, v_occ_cancelada, v_step_cancelada, v_ver_cancelada, 1, 1,
    'essay', false, 0, 0, true, 'Texto de exemplo.', null
  );
  insert into public.occurrence_events (family_id, child_id, occurrence_id, type, actor_id, step_id, detail, created_at)
  values
    (v_family_id, v_child_b, v_occ_cancelada, 'OccurrenceStarted', v_actor_profile_id, null, null, v_now - interval '40 minutes'),
    (v_family_id, v_child_b, v_occ_cancelada, 'OccurrenceSubmitted', v_actor_profile_id, null, null, v_now - interval '35 minutes'),
    (v_family_id, v_child_b, v_occ_cancelada, 'OccurrenceCancelled', v_actor_profile_id, null, null, v_now - interval '25 minutes');

  -- 5) AGUARDANDO (exigida)
  insert into public.occurrences (
    id, family_id, child_id, source_type, template_id, version_id, choice_group_id,
    local_date, round, title, scheduled_time, points_base, points_granted,
    status, wait_reason, started_at, submitted_at, finished_at,
    timer_limit_ms, timer_state, timer_accumulated_ms, timer_started_at,
    step_order_mode, requires_confirmation
  ) values (
    v_occ_exigida, v_family_id, v_child_a, 'template', v_tpl_exigida, v_ver_exigida, null,
    v_today, 2, 'Arrumar o quarto (exemplo)', null, 10, 0,
    'aguardandoResponsavel', 'exigida', v_now - interval '15 minutes', v_now - interval '10 minutes', null,
    null, null, null, null,
    'fixed', true
  );
  insert into public.occurrence_steps (
    family_id, child_id, occurrence_id, step_id, version_id, position, original_position,
    kind, auto_corrected, attempts, shield_uses_remaining, completed, last_answer, last_result
  ) values (
    v_family_id, v_child_a, v_occ_exigida, v_step_exigida, v_ver_exigida, 1, 1,
    'checklist', false, 0, 0, true, 'feito', null
  );
  insert into public.occurrence_events (family_id, child_id, occurrence_id, type, actor_id, step_id, detail, created_at)
  values
    (v_family_id, v_child_a, v_occ_exigida, 'OccurrenceStarted', v_actor_profile_id, null, null, v_now - interval '15 minutes'),
    (v_family_id, v_child_a, v_occ_exigida, 'OccurrenceSubmitted', v_actor_profile_id, null, null, v_now - interval '10 minutes');

  -- 6) AGUARDANDO (dissertativa)
  insert into public.occurrences (
    id, family_id, child_id, source_type, template_id, version_id, choice_group_id,
    local_date, round, title, scheduled_time, points_base, points_granted,
    status, wait_reason, started_at, submitted_at, finished_at,
    timer_limit_ms, timer_state, timer_accumulated_ms, timer_started_at,
    step_order_mode, requires_confirmation
  ) values (
    v_occ_dissertativa, v_family_id, v_child_b, 'template', v_tpl_dissertativa, v_ver_dissertativa, null,
    v_today, 2, 'Ler um livro (exemplo)', null, 20, 0,
    'aguardandoResponsavel', 'dissertativa', v_now - interval '14 minutes', v_now - interval '9 minutes', null,
    null, null, null, null,
    'fixed', true
  );
  insert into public.occurrence_steps (
    family_id, child_id, occurrence_id, step_id, version_id, position, original_position,
    kind, auto_corrected, attempts, shield_uses_remaining, completed, last_answer, last_result
  ) values (
    v_family_id, v_child_b, v_occ_dissertativa, v_step_dissertativa, v_ver_dissertativa, 1, 1,
    'essay', false, 0, 0, true, 'Li uma historia sobre espaco.', null
  );
  insert into public.occurrence_events (family_id, child_id, occurrence_id, type, actor_id, step_id, detail, created_at)
  values
    (v_family_id, v_child_b, v_occ_dissertativa, 'OccurrenceStarted', v_actor_profile_id, null, null, v_now - interval '14 minutes'),
    (v_family_id, v_child_b, v_occ_dissertativa, 'OccurrenceSubmitted', v_actor_profile_id, null, null, v_now - interval '9 minutes');

  -- 7) AGUARDANDO (respostaIncorreta) - quiz
  insert into public.occurrences (
    id, family_id, child_id, source_type, template_id, version_id, choice_group_id,
    local_date, round, title, scheduled_time, points_base, points_granted,
    status, wait_reason, started_at, submitted_at, finished_at,
    timer_limit_ms, timer_state, timer_accumulated_ms, timer_started_at,
    step_order_mode, requires_confirmation
  ) values (
    v_occ_resposta_incorreta, v_family_id, v_child_a, 'template', v_tpl_quiz, v_ver_quiz, null,
    v_today, 1, 'Quiz de exemplo', null, 15, 0,
    'aguardandoResponsavel', 'respostaIncorreta', v_now - interval '13 minutes', null, null,
    null, null, null, null,
    'fixed', false
  );
  insert into public.occurrence_steps (
    family_id, child_id, occurrence_id, step_id, version_id, position, original_position,
    kind, auto_corrected, attempts, shield_uses_remaining, completed, last_answer, last_result
  ) values (
    v_family_id, v_child_a, v_occ_resposta_incorreta, v_step_quiz, v_ver_quiz, 1, 1,
    'quiz', true, 1, 0, false, '5', 'wrong'
  );
  insert into public.occurrence_events (family_id, child_id, occurrence_id, type, actor_id, step_id, detail, created_at)
  values
    (v_family_id, v_child_a, v_occ_resposta_incorreta, 'OccurrenceStarted', v_actor_profile_id, null, null, v_now - interval '13 minutes'),
    (v_family_id, v_child_a, v_occ_resposta_incorreta, 'StepAnswered', v_actor_profile_id, v_step_quiz, 'wrong', v_now - interval '12 minutes');

  -- 8) AGUARDANDO (pedidoDeAjuda)
  insert into public.occurrences (
    id, family_id, child_id, source_type, template_id, version_id, choice_group_id,
    local_date, round, title, scheduled_time, points_base, points_granted,
    status, wait_reason, started_at, submitted_at, finished_at,
    timer_limit_ms, timer_state, timer_accumulated_ms, timer_started_at,
    step_order_mode, requires_confirmation
  ) values (
    v_occ_pedido_ajuda, v_family_id, v_child_a, 'template', v_tpl_ajuda, v_ver_ajuda, null,
    v_today, 3, 'Arrumar o quarto (exemplo)', null, 10, 0,
    'aguardandoResponsavel', 'pedidoDeAjuda', v_now - interval '8 minutes', null, null,
    null, null, null, null,
    'fixed', false
  );
  insert into public.occurrence_steps (
    family_id, child_id, occurrence_id, step_id, version_id, position, original_position,
    kind, auto_corrected, attempts, shield_uses_remaining, completed, last_answer, last_result
  ) values (
    v_family_id, v_child_a, v_occ_pedido_ajuda, v_step_ajuda, v_ver_ajuda, 1, 1,
    'checklist', false, 0, 0, false, null, null
  );
  insert into public.occurrence_events (family_id, child_id, occurrence_id, type, actor_id, step_id, detail, created_at)
  values
    (v_family_id, v_child_a, v_occ_pedido_ajuda, 'OccurrenceStarted', v_actor_profile_id, null, null, v_now - interval '8 minutes'),
    (v_family_id, v_child_a, v_occ_pedido_ajuda, 'HelpRequested', v_actor_profile_id, null, 'help', v_now - interval '7 minutes');

  -- 9) AGUARDANDO (pedidoDeTempo)
  insert into public.occurrences (
    id, family_id, child_id, source_type, template_id, version_id, choice_group_id,
    local_date, round, title, scheduled_time, points_base, points_granted,
    status, wait_reason, started_at, submitted_at, finished_at,
    timer_limit_ms, timer_state, timer_accumulated_ms, timer_started_at,
    step_order_mode, requires_confirmation
  ) values (
    v_occ_pedido_tempo, v_family_id, v_child_a, 'template', v_tpl_tempo, v_ver_tempo, null,
    v_today, 4, 'Arrumar o quarto (exemplo)', null, 10, 0,
    'aguardandoResponsavel', 'pedidoDeTempo', v_now - interval '6 minutes', null, null,
    60000, 'paused', 30000, null,
    'fixed', false
  );
  insert into public.occurrence_steps (
    family_id, child_id, occurrence_id, step_id, version_id, position, original_position,
    kind, auto_corrected, attempts, shield_uses_remaining, completed, last_answer, last_result
  ) values (
    v_family_id, v_child_a, v_occ_pedido_tempo, v_step_tempo, v_ver_tempo, 1, 1,
    'checklist', false, 0, 0, false, null, null
  );
  insert into public.occurrence_events (family_id, child_id, occurrence_id, type, actor_id, step_id, detail, created_at)
  values
    (v_family_id, v_child_a, v_occ_pedido_tempo, 'OccurrenceStarted', v_actor_profile_id, null, null, v_now - interval '6 minutes'),
    (v_family_id, v_child_a, v_occ_pedido_tempo, 'MoreTimeRequested', v_actor_profile_id, null, 'timeRequest', v_now - interval '5 minutes');
  return jsonb_build_object('ok', true, 'seeded', true);
end;
$$;

comment on function public.load_demo_seed(uuid) is
  'Carrega conjunto fixo de dados de exemplo para a familia do responsavel. Idempotente; nao toca dados reais; sem pontos de responsavel.';

alter function public.load_demo_seed(uuid) owner to postgres;
revoke all on function public.load_demo_seed(uuid) from public, anon, authenticated, service_role;
grant execute on function public.load_demo_seed(uuid) to authenticated;
-- ---------------------------------------------------------------------------
-- 6) clear_demo_seed
-- ---------------------------------------------------------------------------

create or replace function public.clear_demo_seed(p_family_id uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor_profile_id uuid;
  v_family_id uuid;
  v_child record;
begin
  if not app.is_parent() then
    perform private.raise_domain_error('ROLE_NOT_ALLOWED', 'apenas responsavel');
  end if;

  v_actor_profile_id := app.current_profile_id();
  v_family_id := coalesce(p_family_id, app.current_family_id());

  if v_family_id is null or v_actor_profile_id is null or v_family_id is distinct from app.current_family_id() then
    perform private.raise_domain_error('NOT_ALLOWED', 'operacao nao permitida');
  end if;

  -- Idempotente: sem conjunto demo => no-op. Conjunto demo ja arquivado => no-op.
  if not exists (select 1 from public.children c where c.family_id = v_family_id and c.is_demo) then
    return jsonb_build_object('ok', true, 'cleared', false);
  end if;
  if not exists (
    select 1 from public.children c
    where c.family_id = v_family_id and c.is_demo = true and c.archived_at is null
  ) then
    return jsonb_build_object('ok', true, 'cleared', false);
  end if;

  -- Arquiva modelos e grupo de exemplo (nunca DELETE).
  update public.task_templates
     set archived_at = coalesce(archived_at, now())
   where family_id = v_family_id
     and is_demo = true
     and archived_at is null;

  update public.choice_groups
     set archived_at = coalesce(archived_at, now())
   where family_id = v_family_id
     and is_demo = true
     and archived_at is null;

  -- Arquiva cada crianca de exemplo ativa e registra auditoria explicita por filho.
  for v_child in
    select c.id
    from public.children c
    where c.family_id = v_family_id
      and c.is_demo = true
      and c.anonymized_at is null
      and c.archived_at is null
    for update
  loop
    update public.children
       set archived_at = now(),
           updated_at = now()
     where id = v_child.id
       and family_id = v_family_id
       and archived_at is null;

    update private.child_invites
       set revoked_at = now()
     where child_id = v_child.id
       and family_id = v_family_id
       and used_at is null
       and revoked_at is null;

    insert into private.guardian_audit (family_id, actor_profile_id, child_id, action)
    values (v_family_id, v_actor_profile_id, v_child.id, 'exemplos_removidos');
  end loop;

  return jsonb_build_object('ok', true, 'cleared', true);
end;
$$;

comment on function public.clear_demo_seed(uuid) is
  'Remove exemplos arquivando criancas/modelos/grupo demo. Nunca DELETE; nao toca dados reais; idempotente.';

alter function public.clear_demo_seed(uuid) owner to postgres;
revoke all on function public.clear_demo_seed(uuid) from public, anon, authenticated, service_role;
grant execute on function public.clear_demo_seed(uuid) to authenticated;































