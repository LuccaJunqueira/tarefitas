-- Etapa 6 (painel dos pais): painel semanal.
--
-- Decisoes (aprovadas):
-- - list_children NAO vira RPC (select sob RLS).
-- - get_weekly_panel: leitura agregada por familia/crianca, semana no fuso da
--   familia (local_date), sem gabarito e sem campo de resposta da crianca.
--   SECURITY DEFINER + search_path vazio com escopo explicito por
--   app.current_family_id() / papel de responsavel; mesma resposta generica
--   quando fora do escopo.
-- - Sem GRANT para anon; apenas authenticated.

-- ---------------------------------------------------------------------------
-- get_weekly_panel(p_child_id uuid, p_week_start date)
-- ---------------------------------------------------------------------------

create function public.get_weekly_panel(p_child_id uuid, p_week_start date)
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
    and c.family_id = v_family_id;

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
  'Painel semanal do responsavel por crianca da familia: contagens e ocorrencias (sem gabarito), semana normalizada para segunda-feira.';

alter function public.get_weekly_panel(uuid, date) owner to postgres;
revoke all on function public.get_weekly_panel(uuid, date) from public, anon, authenticated, service_role;
grant execute on function public.get_weekly_panel(uuid, date) to authenticated;
