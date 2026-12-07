-- Etapa 3, A5 (bloco 1): pessoas, preferencias e o aviso minimo do sininho.
--
-- Cada tabela nasce com RLS ativa, REVOKE explicito para `anon` e
-- `authenticated` e so os GRANT de leitura aprovados. O Supabase local concede
-- privilegios padrao a esses papeis em tabelas de `public`; o REVOKE por
-- tabela e o que garante que local e remoto fiquem iguais.
--
-- Helpers de politica ficam em `app`, com SECURITY DEFINER, STABLE,
-- search_path vazio e nomes qualificados. O papel vem de `app_metadata`,
-- nunca de `user_metadata`; o perfil so vale se o papel do perfil coincidir
-- com a claim.

-- ---------------------------------------------------------------------------
-- Pessoas
-- ---------------------------------------------------------------------------

create table public.families (
  id uuid not null default gen_random_uuid(),
  name text not null,
  time_zone text not null default 'America/Sao_Paulo',
  created_at timestamptz not null default now(),
  constraint families_pkey primary key (id),
  constraint families_name_not_blank check (btrim(name) <> '')
);

comment on table public.families is
  'Raiz de isolamento e dona do fuso IANA; escrita so por funcao da Etapa 4.';

create table public.children (
  id uuid not null default gen_random_uuid(),
  family_id uuid not null,
  display_name text not null,
  avatar_key text,
  archived_at timestamptz,
  anonymized_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint children_pkey primary key (id),
  constraint children_family_fkey foreign key (family_id)
    references public.families (id) on delete restrict,
  constraint children_id_family_key unique (id, family_id),
  constraint children_display_name_not_blank check (btrim(display_name) <> '')
);

comment on table public.children is
  'Crianca com apelido, sem e-mail/sobrenome/foto real; arquiva e anonimiza, nunca apaga o historico.';

create table public.profiles (
  id uuid not null default gen_random_uuid(),
  user_id uuid,
  family_id uuid not null,
  role text not null,
  display_name text not null,
  child_id uuid,
  anonymized_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_pkey primary key (id),
  constraint profiles_user_id_key unique (user_id),
  constraint profiles_child_id_key unique (child_id),
  constraint profiles_id_family_key unique (id, family_id),
  constraint profiles_user_fkey foreign key (user_id)
    references auth.users (id) on delete set null,
  constraint profiles_family_fkey foreign key (family_id)
    references public.families (id) on delete restrict,
  constraint profiles_child_family_fkey foreign key (child_id, family_id)
    references public.children (id, family_id) on delete restrict,
  constraint profiles_role_check check (role in ('parent', 'child')),
  constraint profiles_display_name_not_blank check (btrim(display_name) <> ''),
  constraint profiles_child_role_check check (
    (role = 'child' and child_id is not null)
    or (role = 'parent' and child_id is null)
  )
);

comment on table public.profiles is
  'Liga o usuario do Auth ao papel e a familia; MemberId do dominio e profiles.id.';

create table private.child_invites (
  id uuid not null default gen_random_uuid(),
  family_id uuid not null,
  child_id uuid not null,
  token_hash text not null,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_by uuid,
  created_at timestamptz not null default now(),
  constraint child_invites_pkey primary key (id),
  constraint child_invites_token_hash_key unique (token_hash),
  constraint child_invites_family_fkey foreign key (family_id)
    references public.families (id) on delete cascade,
  constraint child_invites_child_family_fkey foreign key (child_id, family_id)
    references public.children (id, family_id) on delete cascade,
  constraint child_invites_created_by_fkey foreign key (created_by)
    references public.profiles (id) on delete set null,
  constraint child_invites_token_hash_not_blank check (btrim(token_hash) <> ''),
  constraint child_invites_expiry_check check (expires_at > created_at)
);

comment on table private.child_invites is
  'Convite da crianca; guarda so o hash. Fora da Data API e sem politica (nega tudo).';

-- ---------------------------------------------------------------------------
-- Preferencias (colunas tipadas, uma linha por dono e uma de padrao)
-- ---------------------------------------------------------------------------

create table public.preferences (
  id uuid not null default gen_random_uuid(),
  family_id uuid not null,
  profile_id uuid,
  font_size_level smallint not null default 1,
  contrast text not null default 'system',
  theme text not null default 'system',
  font_family text not null default 'facilitated',
  complexity text not null default 'standard',
  motion text not null default 'system',
  sounds_enabled boolean not null default false,
  calm_mode boolean not null default false,
  schema_version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid,
  constraint preferences_pkey primary key (id),
  constraint preferences_family_profile_key
    unique nulls not distinct (family_id, profile_id),
  constraint preferences_family_fkey foreign key (family_id)
    references public.families (id) on delete restrict,
  constraint preferences_profile_family_fkey foreign key (profile_id, family_id)
    references public.profiles (id, family_id) on delete cascade,
  constraint preferences_updated_by_fkey foreign key (updated_by)
    references public.profiles (id) on delete set null,
  constraint preferences_font_size_level_check check (font_size_level between 1 and 4),
  constraint preferences_contrast_check check (contrast in ('system', 'standard', 'high')),
  constraint preferences_theme_check check (theme in ('system', 'light', 'dark')),
  constraint preferences_font_family_check check (font_family in ('facilitated', 'dyslexia')),
  constraint preferences_complexity_check check (complexity in ('standard', 'simple')),
  constraint preferences_motion_check check (motion in ('system', 'reduce', 'allow')),
  constraint preferences_schema_version_check check (schema_version >= 1)
);

comment on table public.preferences is
  'Preferencias tipadas; profile_id nulo e o padrao da familia. Escrita so por update_preferences.';

-- ---------------------------------------------------------------------------
-- Sininho minimo: aviso de PIN bloqueado para os responsaveis (Etapa 4).
-- A tabela completa e o Realtime ficam na Etapa 8, que amplia `kind`.
-- ---------------------------------------------------------------------------

create table public.notifications (
  id uuid not null default gen_random_uuid(),
  family_id uuid not null,
  recipient_id uuid not null,
  child_id uuid,
  kind text not null,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  constraint notifications_pkey primary key (id),
  constraint notifications_family_fkey foreign key (family_id)
    references public.families (id) on delete cascade,
  constraint notifications_recipient_family_fkey foreign key (recipient_id, family_id)
    references public.profiles (id, family_id) on delete cascade,
  constraint notifications_child_family_fkey foreign key (child_id, family_id)
    references public.children (id, family_id) on delete cascade,
  constraint notifications_kind_check check (kind in ('pin_blocked'))
);

comment on table public.notifications is
  'Versao minima do sininho: aviso de PIN bloqueado por destinatario. Etapa 8 amplia tipos e Realtime.';

-- ---------------------------------------------------------------------------
-- Indices de leitura e de FK
-- ---------------------------------------------------------------------------

create index children_family_id_idx on public.children (family_id);
create index profiles_family_id_idx on public.profiles (family_id);
create index child_invites_family_id_idx on private.child_invites (family_id);
create index child_invites_child_id_idx on private.child_invites (child_id);
create index preferences_profile_id_idx on public.preferences (profile_id);
create index notifications_recipient_created_idx
  on public.notifications (recipient_id, created_at desc);
create index notifications_family_id_idx on public.notifications (family_id);
create index notifications_child_id_idx on public.notifications (child_id);

-- ---------------------------------------------------------------------------
-- Helpers de RLS
--
-- SECURITY DEFINER roda como o dono (postgres), que ignora RLS; por isso cada
-- helper valida a claim e o perfil. O papel lido e `app_metadata.role`, que o
-- cliente nao altera. `user_metadata` nunca e consultado.
-- ---------------------------------------------------------------------------

create function app.current_role()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select nullif((select auth.jwt()) -> 'app_metadata' ->> 'role', '');
$$;

comment on function app.current_role() is
  'Papel do usuario autenticado lido de app_metadata.role; nunca de user_metadata.';

create function app.current_profile_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select p.id
  from public.profiles p
  where p.user_id = (select auth.uid())
    and p.role = app.current_role()
    and p.anonymized_at is null;
$$;

create function app.current_family_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select p.family_id
  from public.profiles p
  where p.user_id = (select auth.uid())
    and p.role = app.current_role()
    and p.anonymized_at is null;
$$;

create function app.current_child_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select p.child_id
  from public.profiles p
  where p.user_id = (select auth.uid())
    and p.role = 'child'
    and p.role = app.current_role()
    and p.anonymized_at is null;
$$;

create function app.is_parent()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select app.current_role() = 'parent'
    and exists (
      select 1
      from public.profiles p
      where p.user_id = (select auth.uid())
        and p.role = 'parent'
        and p.anonymized_at is null
    );
$$;

create function app.can_access_child(p_child_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.children c
    where c.id = p_child_id
      and c.family_id = app.current_family_id()
  );
$$;

revoke all on function app.current_role() from public;
revoke all on function app.current_profile_id() from public;
revoke all on function app.current_family_id() from public;
revoke all on function app.current_child_id() from public;
revoke all on function app.is_parent() from public;
revoke all on function app.can_access_child(uuid) from public;

grant execute on function app.current_role() to authenticated;
grant execute on function app.current_profile_id() to authenticated;
grant execute on function app.current_family_id() to authenticated;
grant execute on function app.current_child_id() to authenticated;
grant execute on function app.is_parent() to authenticated;
grant execute on function app.can_access_child(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- RLS: ativa em todas as tabelas; politicas so de SELECT.
-- ---------------------------------------------------------------------------

alter table public.families enable row level security;
alter table public.children enable row level security;
alter table public.profiles enable row level security;
alter table public.preferences enable row level security;
alter table public.notifications enable row level security;
alter table private.child_invites enable row level security;

create policy families_select on public.families
  for select to authenticated
  using (id = app.current_family_id());

create policy profiles_select on public.profiles
  for select to authenticated
  using (
    (app.is_parent() and family_id = app.current_family_id())
    or id = app.current_profile_id()
  );

create policy children_select on public.children
  for select to authenticated
  using (
    (app.is_parent() and family_id = app.current_family_id())
    or id = app.current_child_id()
  );

create policy preferences_select on public.preferences
  for select to authenticated
  using (
    (app.is_parent() and family_id = app.current_family_id())
    or profile_id = app.current_profile_id()
  );

create policy notifications_select on public.notifications
  for select to authenticated
  using (
    family_id = app.current_family_id()
    and recipient_id = app.current_profile_id()
  );

-- ---------------------------------------------------------------------------
-- GRANT: leitura so onde a matriz aprova; nenhuma escrita direta; `anon` nada;
-- `private` nada.
-- ---------------------------------------------------------------------------

revoke all on table public.families from public, anon, authenticated;
revoke all on table public.children from public, anon, authenticated;
revoke all on table public.profiles from public, anon, authenticated;
revoke all on table public.preferences from public, anon, authenticated;
revoke all on table public.notifications from public, anon, authenticated;
revoke all on table private.child_invites from public, anon, authenticated;

grant select on table public.families to authenticated;
grant select on table public.children to authenticated;
grant select on table public.profiles to authenticated;
grant select on table public.preferences to authenticated;
grant select on table public.notifications to authenticated;
