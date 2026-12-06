-- Etapa 3, A4: schemas `app` e `private` e suas fronteiras de acesso.
--
-- `app` guarda helpers de politica (RLS) e `private` guarda gabarito e
-- convites. Nenhum dos dois entra na Data API: a lista exposta em
-- `supabase/config.jsonc` continua sendo so `public` e `graphql_public`.
-- Os helpers que leem tabelas de negocio nascem junto das tabelas (A5),
-- porque dependem delas; aqui ficam os schemas e a negacao padrao de acesso.

create schema if not exists app;
create schema if not exists private;

comment on schema app is 'Helpers de RLS e dominio; nao exposto pela Data API.';
comment on schema private is 'Gabarito e convites; nao exposto pela Data API.';

revoke all on schema app from public;
revoke all on schema private from public;

-- Os papeis do Supabase existem no remoto e no stack local. Em um Postgres
-- puro (sem Supabase) o bloco vira no-op, para a migration nao depender deles.
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all on schema app, private from anon';
  end if;

  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    execute 'grant usage on schema app to authenticated';
    execute 'revoke all on schema private from authenticated';
  end if;
end
$$;

-- Objetos futuros: nada para PUBLIC. `authenticated` so recebe EXECUTE
-- explicitamente nas funcoes de politica; `private` nao recebe nada.
alter default privileges in schema app revoke all on tables from public;
alter default privileges in schema app revoke all on sequences from public;
alter default privileges in schema app revoke all on functions from public;

alter default privileges in schema private revoke all on tables from public;
alter default privileges in schema private revoke all on sequences from public;
alter default privileges in schema private revoke all on functions from public;
