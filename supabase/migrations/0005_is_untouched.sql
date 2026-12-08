-- Etapa 3, A6: expoe a regra "intocada" para a aplicacao sem duplicar a
-- regra do dominio. A implementacao fica em `private.occurrence_is_untouched`
-- (0004); aqui so existe a fronteira de acesso, com escopo de familia/crianca.
--
-- SECURITY DEFINER e o padrao dos helpers de `app` (0002/0003) e evita
-- depender de RLS nas tabelas de ocorrencia. O escopo e validado antes de
-- revelar o boolean, para uma crianca nao sondar a ocorrencia do irmao nem
-- outra familia.

create function app.is_untouched(p_occurrence_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when exists (
      select 1
      from public.occurrences o
      where o.id = p_occurrence_id
        and (
          (app.is_parent() and o.family_id = app.current_family_id())
          or o.child_id = app.current_child_id()
        )
    )
    then private.occurrence_is_untouched(p_occurrence_id)
    else false
  end;
$$;

comment on function app.is_untouched(uuid) is
  'Regra isUntouched do dominio com escopo de familia/crianca; nao vaza ocorrencia de outra familia.';

revoke all on function app.is_untouched(uuid) from public;
grant execute on function app.is_untouched(uuid) to authenticated;
