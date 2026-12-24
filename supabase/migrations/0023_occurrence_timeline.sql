-- Etapa 6 Decisao B: leitura do detalhe/timeline da ocorrencia pelo responsavel.
--
-- Decisoes:
-- - Nova migration aditiva; nenhuma migration anterior e editada.
-- - SECURITY DEFINER, search_path = '', EXECUTE so authenticated.
-- - Só responsavel da propria familia; outra familia, criança, anon, ocorrencia
--   inexistente, de crianca demo ou arquivada recebem resposta generica.
-- - Devolve eventos (occurrence_events) e ajustes de pontos (private.approval_audits:
--   original, concedido, quem, quando), com nome do ator de public.profiles.
-- - Nunca devolve resposta do aluno nem gabarito (private.step_answer_keys).

-- ---------------------------------------------------------------------------
-- public.get_occurrence_timeline
-- ---------------------------------------------------------------------------

create function public.get_occurrence_timeline(p_occurrence_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_family_id uuid := app.current_family_id();
  v_occurrence public.occurrences%rowtype;
  v_events jsonb;
  v_adjustments jsonb;
begin
  if not app.is_parent() or v_family_id is null then
    perform private.raise_domain_error('ROLE_NOT_ALLOWED', 'apenas responsavel');
  end if;

  if p_occurrence_id is null then
    perform private.raise_domain_error('NOT_ALLOWED', 'operacao nao permitida');
  end if;

  select o.* into v_occurrence
  from public.occurrences o
  where o.id = p_occurrence_id
    and o.family_id = v_family_id;

  if not found then
    perform private.raise_domain_error('NOT_ALLOWED', 'operacao nao permitida');
  end if;

  -- Mesma politica de get_weekly_panel e da fila: nenhum detalhe de exemplo ou arquivada.
  perform 1
  from public.children c
  where c.id = v_occurrence.child_id
    and c.family_id = v_family_id
    and c.archived_at is null
    and c.is_demo = false;

  if not found then
    perform private.raise_domain_error('NOT_ALLOWED', 'operacao nao permitida');
  end if;

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', e.id,
      'type', e.type,
      'actorId', e.actor_id,
      'actorName', p.display_name,
      'at', e.created_at,
      'feedback', e.feedback,
      'detail', e.detail
    ) order by e.created_at, e.id
  ), '[]'::jsonb)
  into v_events
  from public.occurrence_events e
  join public.profiles p on p.id = e.actor_id
  where e.occurrence_id = p_occurrence_id
    and e.family_id = v_family_id;

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', a.id,
      'actorId', a.actor_id,
      'actorName', p.display_name,
      'pointsBase', a.points_base,
      'pointsGranted', a.points_granted,
      'at', a.created_at
    ) order by a.created_at, a.id
  ), '[]'::jsonb)
  into v_adjustments
  from private.approval_audits a
  join public.profiles p on p.id = a.actor_id
  where a.occurrence_id = p_occurrence_id
    and p.family_id = v_family_id;

  return jsonb_build_object(
    'occurrenceId', p_occurrence_id,
    'events', v_events,
    'adjustments', v_adjustments
  );
end;
$$;

comment on function public.get_occurrence_timeline(uuid) is
  'Linha do tempo do detalhe da ocorrencia para o responsavel da familia: eventos e auditoria de ajuste de pontos (original/concedido/quem/quando), sem resposta nem gabarito.';

alter function public.get_occurrence_timeline(uuid) owner to postgres;
revoke all on function public.get_occurrence_timeline(uuid) from public, anon, authenticated, service_role;
grant execute on function public.get_occurrence_timeline(uuid) to authenticated;
