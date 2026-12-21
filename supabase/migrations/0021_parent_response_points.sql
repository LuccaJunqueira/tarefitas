-- Etapa 6 (item 4): ajuste opcional de pontos ao aprovar.
--
-- Contrato:
--   - points_base continua imutavel; points_granted pode ficar entre 0 e 10000
--     (pode ficar acima do base: bonus futuro) apenas na aprovacao.
--   - approve(p_occurrence_id uuid, p_points_granted integer default null): só no
--     ato de aprovar; respostaIncorreta continua sem aprovacao; lote usa o padrao.
--   - o ledger da crianca recebe child_base = points_base e, quando houver ajuste,
--     child_adjustment = points_granted - points_base (pode ser negativo ou positivo).
--     O saldo soma tudo (fica = concedido); ranking continua baseado no points_base.
--   - pontos dos pais nao mudam (50% do base).
--   - auditoria do ajuste (quem/quando/original/novo) fica em private.approval_audits
--     (fora da Data API, sem grant). Nao vai para occurrences.feedback nem para
--     occurrence_events.feedback (campos legiveis pela crianca).

alter table public.occurrences
  drop constraint if exists occurrences_points_check;

alter table public.occurrences
  add constraint occurrences_points_check check (
    points_base >= 0
    and points_base <= 10000
    and points_granted >= 0
    and points_granted <= 10000
    and (status = 'aprovada' or points_granted = 0)
    and (status <> 'cancelada' or points_granted = 0)
  );

-- Ledger: novo tipo child_adjustment (por ocorrencia, delta pode ser +/-).
alter table public.point_ledger
  drop constraint if exists point_ledger_kind_check;
alter table public.point_ledger
  drop constraint if exists point_ledger_amount_check;
alter table public.point_ledger
  drop constraint if exists point_ledger_occurrence_check;

alter table public.point_ledger
  add constraint point_ledger_kind_check check (
    kind in (
      'child_base',
      'parent_approve',
      'parent_create',
      'store_spend',
      'adjustment',
      'child_adjustment'
    )
  );

alter table public.point_ledger
  add constraint point_ledger_amount_check check (
    amount <> 0
    and (kind <> 'store_spend' or amount < 0)
    and (kind not in ('child_base', 'parent_approve', 'parent_create') or amount > 0)
  );

alter table public.point_ledger
  add constraint point_ledger_occurrence_check check (
    (kind in ('child_base', 'parent_approve', 'child_adjustment') and occurrence_id is not null)
    or (kind in ('parent_create', 'store_spend', 'adjustment') and occurrence_id is null)
  );

create table if not exists private.approval_audits (
  id uuid primary key default gen_random_uuid(),
  occurrence_id uuid not null references public.occurrences (id) on delete restrict,
  actor_id uuid not null references public.profiles (id) on delete restrict,
  points_base integer not null,
  points_granted integer not null,
  created_at timestamptz not null default now()
);

alter table private.approval_audits enable row level security;
alter table private.approval_audits force row level security;

revoke all on table private.approval_audits from public, anon, authenticated, service_role;

-- Auditoria insert-only: UPDATE e DELETE bloqueados tambem para postgres.
create or replace function private.approval_audits_block_mutation()
returns trigger
language plpgsql
as $$
begin
  raise exception using
    errcode = 'P0001',
    message = 'AUDIT_IMMUTABLE',
    detail = 'auditoria nao permite alteracao ou remocao';
end;
$$
;

revoke all on function private.approval_audits_block_mutation()
  from public, anon, authenticated, service_role;

create trigger approval_audits_immutable
before update or delete on private.approval_audits
for each row execute function private.approval_audits_block_mutation();

-- ---------------------------------------------------------------------------
-- private.award_child_adjustment
-- ---------------------------------------------------------------------------

create or replace function private.award_child_adjustment(p_occurrence_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_occurrence public.occurrences%rowtype;
  v_delta integer;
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

  v_delta := coalesce(v_occurrence.points_granted, 0) - coalesce(v_occurrence.points_base, 0);

  if v_delta = 0 then
    return;
  end if;

  insert into public.point_ledger (
    family_id, child_id, occurrence_id, kind, amount, entry_key, created_by
  )
  values (
    v_occurrence.family_id,
    v_occurrence.child_id,
    v_occurrence.id,
    'child_adjustment',
    v_delta,
    'child_adjustment:' || v_occurrence.id::text,
    v_actor_id
  )
  on conflict on constraint point_ledger_entry_key_key do nothing;
end;
$$;

comment on function private.award_child_adjustment(uuid) is
  'Registra o ajuste (concedido - base, pode ser +/-) da crianca; nao altera pontos dos pais.';

revoke all on function private.award_child_adjustment(uuid) from public;

-- ---------------------------------------------------------------------------
-- public.approve (substitui assinatura antiga)
-- ---------------------------------------------------------------------------

drop function if exists public.approve(uuid);

create function public.approve(
  p_occurrence_id uuid,
  p_points_granted integer default null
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
  v_points integer;
  v_actor_id uuid := app.current_profile_id();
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

  v_points := coalesce(p_points_granted, v_occurrence.points_base);

  if v_points < 0 or v_points > 10000 then
    perform private.raise_domain_error(
      'INVALID_POINTS', 'pontos concedidos invalidos'
    );
  end if;

  perform private.pause_timer_if_running(p_occurrence_id);

  update public.occurrences
  set status = 'aprovada',
      wait_reason = null,
      finished_at = v_now,
      points_granted = v_points
  where id = p_occurrence_id;

  insert into public.occurrence_events (
    family_id, child_id, occurrence_id, type, actor_id
  )
  values (
    v_occurrence.family_id, v_occurrence.child_id, p_occurrence_id,
    'OccurrenceApproved', v_actor_id
  );

  if v_points <> v_occurrence.points_base then
    insert into private.approval_audits (
      occurrence_id, actor_id, points_base, points_granted
    )
    values (
      p_occurrence_id, v_actor_id, v_occurrence.points_base, v_points
    );
  end if;

  perform private.award_child_base(p_occurrence_id);
  perform private.award_child_adjustment(p_occurrence_id);
  perform private.award_parent_approve(p_occurrence_id);

  return private.occurrence_payload(p_occurrence_id);
end;
$$;

comment on function public.approve(uuid, integer) is
  'Aprova espera exigida/dissertativa. Pontos concedidos opcionais (0..10000, pode passar do base); auditoria em private.approval_audits; respostaIncorreta nao aprova; pais ficam com 50% do base.';

revoke all on function public.approve(uuid, integer)
  from public, anon, authenticated;
grant execute on function public.approve(uuid, integer)
  to authenticated;
