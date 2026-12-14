-- Etapa 4, passo 5: papel padrao no primeiro login.
--
-- O GoTrue cria o usuario em auth.users. Este trigger BEFORE INSERT grava
-- `app_metadata.role = 'parent'` somente quando o papel nao veio do servidor.
-- O cliente nao escolhe papel: `user_metadata` e ignorado e a crianca
-- sintetica chega com `role='child'` via admin.createUser e permanece child.
--
-- BEFORE INSERT (e nao AFTER) porque o trigger ajusta NEW antes da gravacao,
-- sem um segundo UPDATE na transacao do Auth.
--
-- SECURITY INVOKER e suficiente e de menor privilegio: a funcao so altera NEW
-- e nao le nem escreve tabela. A prova local mostra que o disparo funciona
-- para `supabase_auth_admin` mesmo sem USAGE em `private`: a permissao da
-- funcao de trigger e checada na criacao, nao no disparo.

create function private.set_default_role()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if coalesce(new.raw_app_meta_data ->> 'role', '') = '' then
    new.raw_app_meta_data := jsonb_set(
      coalesce(new.raw_app_meta_data, '{}'::jsonb),
      '{role}',
      '"parent"'::jsonb,
      true
    );
  end if;

  return new;
end;
$$;

comment on function private.set_default_role() is
  'Grava app_metadata.role=parent no insert de auth.users, sem sobrescrever papel existente.';

revoke all on function private.set_default_role() from public, anon, authenticated, service_role;

create trigger set_default_role
  before insert on auth.users
  for each row
  execute function private.set_default_role();
