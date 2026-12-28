-- Ajuste da Etapa 9: a crianca precisa ler o padrao da familia para saber se
-- o responsavel permitiu sons (sem expor preferencias de irmaos).
drop policy if exists preferences_select on public.preferences;
create policy preferences_select on public.preferences
  for select to authenticated
  using (
    (app.is_parent() and family_id = app.current_family_id())
    or profile_id = app.current_profile_id()
    or (app.current_role() = 'child' and family_id = app.current_family_id() and profile_id is null)
  );
