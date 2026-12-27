-- Etapa 9 (enxuta): escrita de preferencias no banco com regra de quem edita o que.
-- Fonte da verdade: public.preferences. Nenhuma escrita direta e permitida ao cliente;
-- toda mutacao passa por RPC SECURITY DEFINER com search_path vazio.
--
-- Regra de autoria:
--   * responsavel edita a si, os filhos da propria familia e o padrao da familia;
--   * crianca edita somente tema, sons (se o responsavel permitiu) e modo calmo;
--   * ninguem edita schema_version nem altera registros de outra familia.

create or replace function private.preferences_json(p_row public.preferences)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'familyId', p_row.family_id,
    'profileId', p_row.profile_id,
    'fontSizeLevel', p_row.font_size_level,
    'contrast', p_row.contrast,
    'theme', p_row.theme,
    'fontFamily', p_row.font_family,
    'complexity', p_row.complexity,
    'motion', p_row.motion,
    'soundsEnabled', p_row.sounds_enabled,
    'calmMode', p_row.calm_mode,
    'schemaVersion', p_row.schema_version,
    'updatedAt', p_row.updated_at
  );
$$;

comment on function private.preferences_json(public.preferences) is
  'Projecao allowlisted das preferencias; nunca inclui updated_by nem dados de perfil.';

revoke all on function private.preferences_json(public.preferences) from public;

-- ---------------------------------------------------------------------------
-- public.update_preferences
-- ---------------------------------------------------------------------------

create function public.update_preferences(
  p_target_profile_id uuid,
  p_patch jsonb
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_actor_id uuid := app.current_profile_id();
  v_family_id uuid := app.current_family_id();
  v_role text := app.current_role();
  v_target_role text;
  v_row public.preferences%rowtype;
  v_result public.preferences%rowtype;
  v_key text;
  v_allowed text[];
  v_parent_allows_sound boolean;
begin
  if v_actor_id is null or v_family_id is null or v_role not in ('parent', 'child') then
    perform private.raise_domain_error('ROLE_NOT_ALLOWED', 'perfil ativo obrigatorio');
  end if;

  if p_patch is null or jsonb_typeof(p_patch) <> 'object' then
    perform private.raise_domain_error('INVALID_PREFERENCE', 'patch de preferencias invalido');
  end if;

  if p_target_profile_id is null then
    if not app.is_parent() then
      perform private.raise_domain_error('ROLE_NOT_ALLOWED', 'so responsavel edita o padrao da familia');
    end if;
    v_target_role := 'family';
  else
    if v_role = 'child' and p_target_profile_id <> v_actor_id then
      perform private.raise_domain_error('ROLE_NOT_ALLOWED', 'crianca edita somente as proprias preferencias');
    end if;
    select p.role into v_target_role
    from public.profiles p
    where p.id = p_target_profile_id
      and p.family_id = v_family_id;
    if not found then
      perform private.raise_domain_error('ROLE_NOT_ALLOWED', 'perfil fora da familia');
    end if;
    -- Cada responsavel edita as proprias e as dos filhos, nunca as de outro responsavel.
    if v_role = 'parent' and v_target_role = 'parent' and p_target_profile_id <> v_actor_id then
      perform private.raise_domain_error('ROLE_NOT_ALLOWED', 'responsavel nao edita outro responsavel');
    end if;
  end if;

  if v_role = 'parent' then
    v_allowed := array[
      'fontSizeLevel', 'contrast', 'theme', 'fontFamily',
      'complexity', 'motion', 'soundsEnabled', 'calmMode'
    ];
  else
    v_allowed := array['theme', 'soundsEnabled', 'calmMode'];
  end if;

  for v_key in select jsonb_object_keys(p_patch) loop
    if not (v_key = any(v_allowed)) then
      perform private.raise_domain_error('INVALID_PREFERENCE', 'ajuste nao permitido');
    end if;
  end loop;

  -- Validacao explicita por tipo e dominio antes de qualquer escrita.
  if p_patch ? 'fontSizeLevel' then
    if jsonb_typeof(p_patch -> 'fontSizeLevel') <> 'number'
       or (p_patch ->> 'fontSizeLevel') !~ '^[1-4]$' then
      perform private.raise_domain_error('INVALID_PREFERENCE', 'nivel de fonte invalido');
    end if;
  end if;
  if p_patch ? 'contrast' and (p_patch ->> 'contrast') not in ('system', 'standard', 'high') then
    perform private.raise_domain_error('INVALID_PREFERENCE', 'contraste invalido');
  end if;
  if p_patch ? 'theme' and (p_patch ->> 'theme') not in ('system', 'light', 'dark') then
    perform private.raise_domain_error('INVALID_PREFERENCE', 'tema invalido');
  end if;
  if p_patch ? 'fontFamily' and (p_patch ->> 'fontFamily') not in ('facilitated', 'dyslexia') then
    perform private.raise_domain_error('INVALID_PREFERENCE', 'fonte invalida');
  end if;
  if p_patch ? 'complexity' and (p_patch ->> 'complexity') not in ('standard', 'simple') then
    perform private.raise_domain_error('INVALID_PREFERENCE', 'complexidade invalida');
  end if;
  if p_patch ? 'motion' and (p_patch ->> 'motion') not in ('system', 'reduce', 'allow') then
    perform private.raise_domain_error('INVALID_PREFERENCE', 'movimento invalido');
  end if;
  if p_patch ? 'soundsEnabled' and jsonb_typeof(p_patch -> 'soundsEnabled') <> 'boolean' then
    perform private.raise_domain_error('INVALID_PREFERENCE', 'som invalido');
  end if;
  if p_patch ? 'calmMode' and jsonb_typeof(p_patch -> 'calmMode') <> 'boolean' then
    perform private.raise_domain_error('INVALID_PREFERENCE', 'modo calmo invalido');
  end if;

  if v_role = 'child' and p_patch ->> 'soundsEnabled' = 'true' then
    select coalesce(
      (select d.sounds_enabled from public.preferences d
       where d.family_id = v_family_id and d.profile_id is null),
      false
    ) into v_parent_allows_sound;
    if not v_parent_allows_sound then
      perform private.raise_domain_error('ROLE_NOT_ALLOWED', 'sons desligados pelo responsavel');
    end if;
  end if;

  select * into v_row
  from public.preferences
  where family_id = v_family_id
    and profile_id is not distinct from p_target_profile_id
  for update;

  if not found then
    -- Inicializa a partir do padrao da familia quando existir.
    select * into v_row
    from public.preferences
    where family_id = v_family_id
      and profile_id is null;
    if found then
      v_row.id := gen_random_uuid();
      v_row.profile_id := p_target_profile_id;
      v_row.created_at := now();
    else
      v_row.family_id := v_family_id;
      v_row.profile_id := p_target_profile_id;
      v_row.font_size_level := 1;
      v_row.contrast := 'system';
      v_row.theme := 'system';
      v_row.font_family := 'facilitated';
      v_row.complexity := 'standard';
      v_row.motion := 'system';
      v_row.sounds_enabled := false;
      v_row.calm_mode := false;
      v_row.schema_version := 1;
      v_row.created_at := now();
    end if;
  end if;

  v_row.font_size_level := coalesce((p_patch ->> 'fontSizeLevel')::smallint, v_row.font_size_level);
  v_row.contrast := coalesce(p_patch ->> 'contrast', v_row.contrast);
  v_row.theme := coalesce(p_patch ->> 'theme', v_row.theme);
  v_row.font_family := coalesce(p_patch ->> 'fontFamily', v_row.font_family);
  v_row.complexity := coalesce(p_patch ->> 'complexity', v_row.complexity);
  v_row.motion := coalesce(p_patch ->> 'motion', v_row.motion);
  v_row.sounds_enabled := coalesce((p_patch ->> 'soundsEnabled')::boolean, v_row.sounds_enabled);
  v_row.calm_mode := coalesce((p_patch ->> 'calmMode')::boolean, v_row.calm_mode);
  v_row.updated_at := now();
  v_row.updated_by := v_actor_id;

  insert into public.preferences (
    family_id, profile_id, font_size_level, contrast, theme, font_family,
    complexity, motion, sounds_enabled, calm_mode, schema_version, updated_by
  ) values (
    v_row.family_id, v_row.profile_id, v_row.font_size_level, v_row.contrast, v_row.theme,
    v_row.font_family, v_row.complexity, v_row.motion, v_row.sounds_enabled,
    v_row.calm_mode, 1, v_row.updated_by
  )
  on conflict (family_id, profile_id) do update
    set font_size_level = excluded.font_size_level,
        contrast = excluded.contrast,
        theme = excluded.theme,
        font_family = excluded.font_family,
        complexity = excluded.complexity,
        motion = excluded.motion,
        sounds_enabled = excluded.sounds_enabled,
        calm_mode = excluded.calm_mode,
        schema_version = excluded.schema_version,
        updated_at = now(),
        updated_by = excluded.updated_by
  returning * into v_result;

  return private.preferences_json(v_result);
end;
$$;

comment on function public.update_preferences(uuid, jsonb) is
  'Atualiza preferencias permitidas ao ator (responsavel ou propia crianca) com validacao tipada.';

alter function public.update_preferences(uuid, jsonb) owner to postgres;
revoke all on function public.update_preferences(uuid, jsonb)
  from public, anon, authenticated, service_role;
grant execute on function public.update_preferences(uuid, jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- public.copy_preferences e public.set_family_default
-- ---------------------------------------------------------------------------

create function public.copy_preferences(
  p_from_profile_id uuid,
  p_to_profile_id uuid
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_family_id uuid := app.current_family_id();
  v_source public.preferences%rowtype;
  v_target public.preferences%rowtype;
begin
  if not app.is_parent() or v_family_id is null then
    perform private.raise_domain_error('ROLE_NOT_ALLOWED', 'so responsavel copia preferencias');
  end if;

  if p_from_profile_id is not distinct from p_to_profile_id then
    perform private.raise_domain_error('INVALID_PREFERENCE', 'origem e destino iguais');
  end if;

  if p_from_profile_id is not null then
    perform 1 from public.profiles p
     where p.id = p_from_profile_id and p.family_id = v_family_id
       and (p.role = 'child' or p.id = app.current_profile_id());
    if not found then
      perform private.raise_domain_error('ROLE_NOT_ALLOWED', 'origem fora do alcance do responsavel');
    end if;
  end if;

  if p_to_profile_id is not null then
    perform 1 from public.profiles p
     where p.id = p_to_profile_id and p.family_id = v_family_id
       and (p.role = 'child' or p.id = app.current_profile_id());
    if not found then
      perform private.raise_domain_error('ROLE_NOT_ALLOWED', 'destino fora do alcance do responsavel');
    end if;
  end if;

  select * into v_source
  from public.preferences
  where family_id = v_family_id
    and profile_id is not distinct from p_from_profile_id;
  if not found then
    perform private.raise_domain_error('INVALID_PREFERENCE', 'preferencias de origem ausentes');
  end if;

  insert into public.preferences (
    family_id, profile_id, font_size_level, contrast, theme, font_family,
    complexity, motion, sounds_enabled, calm_mode, schema_version, updated_by
  ) values (
    v_family_id, p_to_profile_id, v_source.font_size_level, v_source.contrast,
    v_source.theme, v_source.font_family, v_source.complexity, v_source.motion,
    v_source.sounds_enabled, v_source.calm_mode, v_source.schema_version,
    app.current_profile_id()
  )
  on conflict (family_id, profile_id) do update
    set font_size_level = excluded.font_size_level,
        contrast = excluded.contrast,
        theme = excluded.theme,
        font_family = excluded.font_family,
        complexity = excluded.complexity,
        motion = excluded.motion,
        sounds_enabled = excluded.sounds_enabled,
        calm_mode = excluded.calm_mode,
        schema_version = excluded.schema_version,
        updated_at = now(),
        updated_by = excluded.updated_by
  returning * into v_target;

  return private.preferences_json(v_target);
end;
$$;

comment on function public.copy_preferences(uuid, uuid) is
  'Copia preferencias entre perfis da mesma familia ou do padrao da familia; so responsavel.';

alter function public.copy_preferences(uuid, uuid) owner to postgres;
revoke all on function public.copy_preferences(uuid, uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.copy_preferences(uuid, uuid) to authenticated;

create function public.set_family_default(p_profile_id uuid)
returns jsonb
language sql
volatile
security definer
set search_path = ''
as $$
  select public.copy_preferences(p_profile_id, null);
$$;

comment on function public.set_family_default(uuid) is
  'Promove as preferencias de um perfil da familia a padrao da familia; so responsavel.';

alter function public.set_family_default(uuid) owner to postgres;
revoke all on function public.set_family_default(uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.set_family_default(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Crianca nova herda o padrao da familia (0015 criava sempre com valores fixos)
-- ---------------------------------------------------------------------------

create or replace function public.create_child(
  p_display_name text,
  p_avatar_key text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_family_id uuid;
  v_actor_profile_id uuid;
  v_child_id uuid;
  v_child_profile_id uuid;
begin
  if not app.is_parent() then
    perform private.raise_domain_error('ROLE_NOT_ALLOWED', 'apenas responsavel');
  end if;

  v_family_id := app.current_family_id();
  v_actor_profile_id := app.current_profile_id();
  if v_family_id is null or v_actor_profile_id is null then
    perform private.raise_domain_error('ROLE_NOT_ALLOWED', 'responsavel sem familia');
  end if;

  if p_display_name is null or btrim(p_display_name) = '' then
    perform private.raise_domain_error('INVALID_NAME', 'nome invalido');
  end if;

  insert into public.children (family_id, display_name, avatar_key)
  values (v_family_id, btrim(p_display_name), nullif(btrim(coalesce(p_avatar_key, '')), ''))
  returning id into v_child_id;

  insert into public.profiles (user_id, family_id, role, display_name, child_id)
  values (null, v_family_id, 'child', btrim(p_display_name), v_child_id)
  returning id into v_child_profile_id;

  insert into public.preferences (
    family_id, profile_id, font_size_level, contrast, theme, font_family,
    complexity, motion, sounds_enabled, calm_mode, schema_version, updated_by
  )
  select
    v_family_id, v_child_profile_id, d.font_size_level, d.contrast, d.theme,
    d.font_family, d.complexity, d.motion, d.sounds_enabled, d.calm_mode,
    d.schema_version, v_actor_profile_id
  from public.preferences d
  where d.family_id = v_family_id and d.profile_id is null;

  if not found then
    insert into public.preferences (family_id, profile_id, updated_by)
    values (v_family_id, v_child_profile_id, v_actor_profile_id);
  end if;

  return v_child_id;
end;
$$;

comment on function public.create_child(text, text) is
  'Cria crianca, perfil child e preferencias copiadas do padrao da familia.';
