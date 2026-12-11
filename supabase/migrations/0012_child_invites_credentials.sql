-- Etapa 4, passo 4: convites da crianca e credencial do PIN.
--
-- As tres tabelas vivem em `private`: sem USAGE no schema para os papeis da
-- Data API, sem policy e sem GRANT de tabela. O acesso e so por RPC
-- SECURITY DEFINER (passo 6) chamada por Edge Function.
--
-- O convite guarda apenas o hash do token; a credencial guarda salt,
-- iteracoes e hash do PIN. Nenhum token nem PIN em texto.
--
-- O bloco final normaliza a ACL de `public` ao estado do projeto remoto:
-- `authenticated` so le, `anon` nada e `service_role` sem CRUD direto. O
-- projeto remoto ja esta assim; no local, o bootstrap concede CRUD por padrao
-- e este REVOKE e o que mantem os dois lados iguais.

-- ---------------------------------------------------------------------------
-- Convite da crianca: no maximo um pendente por crianca
-- ---------------------------------------------------------------------------

alter table private.child_invites
  add column revoked_at timestamptz,
  add constraint child_invites_use_or_revoke_check
    check (used_at is null or revoked_at is null);

comment on column private.child_invites.revoked_at is
  'Quando o convite foi invalidado por reconvite; nulo enquanto pendente.';

-- Historico permitido: usados e revogados se acumulam; so os pendentes
-- (used_at e revoked_at nulos) disputam o indice unico.
create unique index child_invites_one_pending_idx
  on private.child_invites (child_id)
  where used_at is null and revoked_at is null;

-- ---------------------------------------------------------------------------
-- Credencial do PIN (uma por crianca)
-- ---------------------------------------------------------------------------

create table private.child_credentials (
  child_id uuid not null,
  pin_salt bytea not null,
  pin_hash bytea not null,
  pin_iterations integer not null default 600000,
  failed_attempts integer not null default 0,
  blocked_until timestamptz,
  last_success_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint child_credentials_pkey primary key (child_id),
  constraint child_credentials_child_fkey foreign key (child_id)
    references public.children (id) on delete cascade,
  constraint child_credentials_salt_min_check check (octet_length(pin_salt) >= 16),
  constraint child_credentials_hash_min_check check (octet_length(pin_hash) >= 32),
  constraint child_credentials_iterations_check
    check (pin_iterations between 100000 and 1000000),
  constraint child_credentials_attempts_check check (failed_attempts >= 0)
);

comment on table private.child_credentials is
  'Salt, iteracoes e hash do PIN por crianca; tentativas e bloqueio do login. Server-only.';

-- ---------------------------------------------------------------------------
-- Convite de outro responsavel (hash do token, varios pendentes por familia)
-- ---------------------------------------------------------------------------

create table private.guardian_invites (
  id uuid not null default gen_random_uuid(),
  family_id uuid not null,
  created_by uuid,
  token_hash text not null,
  expires_at timestamptz not null,
  used_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  constraint guardian_invites_pkey primary key (id),
  constraint guardian_invites_token_hash_key unique (token_hash),
  constraint guardian_invites_family_fkey foreign key (family_id)
    references public.families (id) on delete cascade,
  constraint guardian_invites_created_by_fkey foreign key (created_by)
    references public.profiles (id) on delete set null,
  constraint guardian_invites_token_hash_not_blank check (btrim(token_hash) <> ''),
  constraint guardian_invites_expiry_check check (expires_at > created_at),
  constraint guardian_invites_use_or_revoke_check
    check (used_at is null or revoked_at is null)
);

comment on table private.guardian_invites is
  'Convite de outro responsavel; guarda so o hash. Varios pendentes por familia. Server-only.';

create index guardian_invites_family_id_idx on private.guardian_invites (family_id);

-- ---------------------------------------------------------------------------
-- private: RLS ligada (defesa em profundidade) e nenhum privilegio de tabela
-- ---------------------------------------------------------------------------

alter table private.child_credentials enable row level security;
alter table private.guardian_invites enable row level security;

revoke all on table private.child_credentials from public, anon, authenticated, service_role;
revoke all on table private.guardian_invites from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Normalizacao da ACL de `public`: local = remoto
--
-- Remoto: `authenticated` so SELECT; `anon` nada; `service_role` so Dxtm
-- (TRUNCATE, REFERENCES, TRIGGER, MAINTAIN), sem CRUD. O bootstrap local
-- concede arwdDxtm por padrao, entao revogamos o que sobra. Este bloco e
-- no-op no remoto e idempotente.
-- ---------------------------------------------------------------------------

revoke all on all tables in schema public from anon;
revoke insert, update, delete, truncate, references, trigger
  on all tables in schema public from authenticated;
revoke select, insert, update, delete
  on all tables in schema public from service_role;
