-- Trava global de catalogo: as funcoes de `public`, o alcance de `anon` e
-- `authenticated`, e a regra de que gatilho adiado que le `private` e
-- SECURITY DEFINER. Roda sem fixtures e termina em rollback.
--
-- Esta lista e a fonte da verdade: cada funcao nova em `public` entra aqui no
-- mesmo commit da migration. Funcoes de extensao (pgTAP) ficam de fora.
--
-- Excecao documentada: `health_db` e SECURITY DEFINER, dona postgres,
-- search_path vazio e EXECUTE para `anon` (com `authenticated`), para fazer a
-- leitura leve do keepalive via `private.health_probe()` sem GRANT de tabela.
-- Devolve somente {"status":"ok"}; nenhuma outra funcao definer e executavel
-- por `anon`.

begin;
select plan(17);

-- Funcoes de `public` que nao pertencem a extensao. A view temporaria evita
-- repetir o filtro em cada asserção.
create temporary view test_public_functions as
select
  p.oid,
  p.proname,
  p.prosecdef,
  p.provolatile,
  p.proconfig,
  p.proacl,
  p.proowner
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.prokind = 'f'
  and p.proname <> 'rls_auto_enable'
  and not exists (
    select 1
    from pg_depend d
    where d.classid = 'pg_proc'::regclass
      and d.objid = p.oid
      and d.deptype = 'e'
  );

-- Gatilhos adiados de `public` e `private`.
create temporary view test_deferred_triggers as
select
  c.relname as table_name,
  t.tgname,
  p.proname as function_name,
  p.prosecdef,
  p.prosrc
from pg_trigger t
join pg_proc p on p.oid = t.tgfoid
join pg_class c on c.oid = t.tgrelid
join pg_namespace n on n.oid = c.relnamespace
where not t.tgisinternal
  and t.tgdeferrable
  and n.nspname in ('public', 'private');

-- ---------------------------------------------------------------------------
-- Funcoes de public: lista exata, sem overload
-- ---------------------------------------------------------------------------

select is_empty(
  $$
    select proname
    from test_public_functions
    where proname not in (
      'health', 'health_db', 'apply_generation_plan', 'delete_untouched',
      'create_task', 'apply_task_edit', 'archive_task',
      'create_choice_group', 'get_task_edit', 'start_occurrence', 'answer_step', 'use_shield', 'choose_option', 'get_choice_group_options', 'reorder_steps', 'pause_timer', 'resume_timer', 'submit_occurrence', 'request_help', 'request_more_time', 'respond_to_help', 'relaunch', 'approve', 'cancel', 'grant_more_time', 'deny_more_time',
      'begin_child_login', 'finish_child_login', 'revoke_child_sessions',
      'create_family', 'create_child', 'create_child_invite', 'create_guardian_invite', 'accept_guardian_invite',
      'complete_child_invite',
      'reset_child_pin', 'revoke_child_pending_invite',
      'get_weekly_panel', 'archive_child', 'restore_child',
      'load_demo_seed', 'clear_demo_seed',
      'get_occurrence_timeline',
      'update_preferences', 'copy_preferences', 'set_family_default'
    )
  $$,
  'public nao tem funcao fora das quarenta e seis conhecidas'
);

select is_empty(
  $$
    select t
    from unnest(array[
      'health', 'health_db', 'apply_generation_plan', 'delete_untouched',
      'create_task', 'apply_task_edit', 'archive_task',
      'create_choice_group', 'get_task_edit', 'start_occurrence', 'answer_step', 'use_shield', 'choose_option', 'get_choice_group_options', 'reorder_steps', 'pause_timer', 'resume_timer', 'submit_occurrence', 'request_help', 'request_more_time', 'respond_to_help', 'relaunch', 'approve', 'cancel', 'grant_more_time', 'deny_more_time',
      'begin_child_login', 'finish_child_login', 'revoke_child_sessions',
      'create_family', 'create_child', 'create_child_invite', 'create_guardian_invite', 'accept_guardian_invite',
      'complete_child_invite',
      'reset_child_pin', 'revoke_child_pending_invite',
      'get_weekly_panel', 'archive_child', 'restore_child',
      'load_demo_seed', 'clear_demo_seed',
      'get_occurrence_timeline',
      'update_preferences', 'copy_preferences', 'set_family_default'
    ]) as t
    where not exists (
      select 1 from test_public_functions f where f.proname = t
    )
  $$,
  'as quarenta e seis funcoes conhecidas existem em public'
);

select is_empty(
  $$
    select proname
    from test_public_functions
    group by proname
    having count(*) > 1
  $$,
  'nenhuma funcao de public tem overload'
);

-- ---------------------------------------------------------------------------
-- authenticated: executa exatamente as quarenta (as seis de Edge nao)
-- ---------------------------------------------------------------------------

select is_empty(
  $$
    select f.proname
    from test_public_functions f
    where has_function_privilege('authenticated', f.oid, 'EXECUTE')
      and f.proname not in (
        'health', 'health_db', 'apply_generation_plan', 'delete_untouched',
        'create_task', 'apply_task_edit', 'archive_task',
        'create_choice_group', 'get_task_edit', 'start_occurrence', 'answer_step', 'use_shield', 'choose_option', 'get_choice_group_options', 'reorder_steps', 'pause_timer', 'resume_timer', 'submit_occurrence', 'request_help', 'request_more_time', 'respond_to_help', 'relaunch', 'approve', 'cancel', 'grant_more_time', 'deny_more_time',
        'create_family', 'create_child', 'create_child_invite', 'create_guardian_invite', 'accept_guardian_invite',
        'get_weekly_panel', 'archive_child', 'restore_child',
        'load_demo_seed', 'clear_demo_seed',
        'get_occurrence_timeline',
        'update_preferences', 'copy_preferences', 'set_family_default'
      )
  $$,
  'authenticated nao executa funcao de public fora da lista'
);

select is_empty(
  $$
    select t
    from unnest(array[
      'health', 'health_db', 'apply_generation_plan', 'delete_untouched',
      'create_task', 'apply_task_edit', 'archive_task',
      'create_choice_group', 'get_task_edit', 'start_occurrence', 'answer_step', 'use_shield', 'choose_option', 'get_choice_group_options', 'reorder_steps', 'pause_timer', 'resume_timer', 'submit_occurrence', 'request_help', 'request_more_time', 'respond_to_help', 'relaunch', 'approve', 'cancel', 'grant_more_time', 'deny_more_time',
      'create_family', 'create_child', 'create_child_invite', 'create_guardian_invite', 'accept_guardian_invite',
      'get_weekly_panel', 'archive_child', 'restore_child',
      'load_demo_seed', 'clear_demo_seed',
      'get_occurrence_timeline',
      'update_preferences', 'copy_preferences', 'set_family_default'
    ]) as t
    where not exists (
      select 1
      from test_public_functions f
      where f.proname = t
        and has_function_privilege('authenticated', f.oid, 'EXECUTE')
    )
  $$,
  'authenticated executa as quarenta funcoes de public'
);

-- ---------------------------------------------------------------------------
-- anon: somente {health, health_db}
-- ---------------------------------------------------------------------------

select is_empty(
  $$
    select f.proname
    from test_public_functions f
    where has_function_privilege('anon', f.oid, 'EXECUTE')
      and f.proname not in ('health', 'health_db')
  $$,
  'anon nao executa funcao de public alem de health e health_db'
);

select is_empty(
  $$
    select 1
    from test_public_functions f
    where f.proname in ('health', 'health_db')
      and not has_function_privilege('anon', f.oid, 'EXECUTE')
  $$,
  'anon executa health e health_db'
);

-- ---------------------------------------------------------------------------
-- PUBLIC: nenhum EXECUTE
-- ---------------------------------------------------------------------------

select is_empty(
  $$
    select f.proname
    from test_public_functions f
    cross join lateral aclexplode(
      coalesce(f.proacl, acldefault('f', f.proowner))
    ) a
    where a.grantee = 0
      and a.privilege_type = 'EXECUTE'
  $$,
  'PUBLIC nao executa funcao de public'
);

-- ---------------------------------------------------------------------------
-- Forma das funcoes
-- ---------------------------------------------------------------------------

select is_empty(
  $$
    select f.proname
    from test_public_functions f
    where f.proname in (
      'health_db',
      'apply_generation_plan', 'delete_untouched',
      'create_task', 'apply_task_edit', 'archive_task',
      'create_choice_group', 'get_task_edit', 'start_occurrence', 'answer_step', 'use_shield', 'choose_option', 'get_choice_group_options', 'reorder_steps', 'pause_timer', 'resume_timer', 'submit_occurrence', 'request_help', 'request_more_time', 'respond_to_help', 'relaunch', 'approve', 'cancel', 'grant_more_time', 'deny_more_time',
      'begin_child_login', 'finish_child_login', 'revoke_child_sessions',
      'create_family', 'create_child', 'create_child_invite', 'create_guardian_invite', 'accept_guardian_invite',
      'complete_child_invite',
      'reset_child_pin', 'revoke_child_pending_invite',
      'get_weekly_panel', 'archive_child', 'restore_child',
      'update_preferences', 'copy_preferences', 'set_family_default'
    )
      and (
        not f.prosecdef
        or not (coalesce(f.proconfig, '{}') @> array['search_path=""']::text[])
      )
  $$,
  'as quarenta e duas funcoes de escrita, leitura e sonda sao SECURITY DEFINER com search_path vazio'
);

select ok(
  (
    select not f.prosecdef
      and f.provolatile = 's'
      and coalesce(f.proconfig, '{}') @> array['search_path=""']::text[]
    from test_public_functions f
    where f.proname = 'health'
  ),
  'health e SECURITY INVOKER, STABLE e search_path vazio'
);

-- Unica excecao documentada de SECURITY DEFINER executavel por anon.
select ok(
  (
    select f.prosecdef
      and f.proowner = 'postgres'::regrole
      and f.provolatile = 's'
      and coalesce(f.proconfig, '{}') @> array['search_path=""']::text[]
      and pg_get_function_result(f.oid) = 'jsonb'
      and pg_get_function_identity_arguments(f.oid) = ''
    from test_public_functions f
    where f.proname = 'health_db'
  ),
  'health_db e a excecao documentada: SECURITY DEFINER, dona postgres, STABLE, search_path vazio e sem argumentos'
);

-- ---------------------------------------------------------------------------
-- Assinatura da nova approve (sem overload, segundo argumento opcional)
-- ---------------------------------------------------------------------------

select is(
  (
    select pg_get_function_identity_arguments(f.oid)
    from test_public_functions f
    where f.proname = 'approve'
  ),
  'p_occurrence_id uuid, p_points_granted integer',
  'approve tem a assinatura (uuid, integer) sem overload'
);

-- ---------------------------------------------------------------------------
-- Funcao da plataforma
-- ---------------------------------------------------------------------------

-- O Supabase cria o event trigger `ensure_rls` com esta funcao. Ela nao e
-- exigida no local e nao entra na lista do app; quando existir, precisa manter
-- a forma de plataforma e continuar presa ao event trigger conhecido.
select is_empty(
  $$
    select p.proname
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname = 'rls_auto_enable'
      and (
        p.prokind <> 'f'
        or pg_get_function_identity_arguments(p.oid) <> ''
        or pg_get_function_result(p.oid) <> 'event_trigger'
        or not p.prosecdef
        or not (coalesce(p.proconfig, '{}') @> array['search_path=pg_catalog']::text[])
        or not exists (
          select 1
          from pg_event_trigger e
          where e.evtfoid = p.oid
            and e.evtname = 'ensure_rls'
        )
      )
  $$,
  'rls_auto_enable, quando existe, e a funcao do event trigger ensure_rls'
);

-- ---------------------------------------------------------------------------
-- Gatilhos adiados
-- ---------------------------------------------------------------------------

select is_empty(
  $$
    (select table_name || ':' || tgname from test_deferred_triggers)
    except
    select unnest(array[
      'task_versions:task_versions_consistency',
      'choice_groups:choice_groups_options_count',
      'occurrences:occurrences_steps_permutation'
    ])
  $$,
  'nao existe gatilho adiado fora dos tres conhecidos'
);

select is_empty(
  $$
    select unnest(array[
      'task_versions:task_versions_consistency',
      'choice_groups:choice_groups_options_count',
      'occurrences:occurrences_steps_permutation'
    ])
    except
    (select table_name || ':' || tgname from test_deferred_triggers)
  $$,
  'os tres gatilhos adiados conhecidos existem'
);

-- O regex em prosrc e uma guarda para gatilho novo; a prova do caso real e a
-- asserção explícita de task_versions_consistency abaixo.
select is_empty(
  $$
    select table_name || ':' || tgname
    from test_deferred_triggers
    where prosrc ~ 'private\.'
      and not prosecdef
  $$,
  'todo gatilho adiado que le private e SECURITY DEFINER'
);

select ok(
  (
    select prosecdef
    from test_deferred_triggers
    where table_name = 'task_versions'
      and tgname = 'task_versions_consistency'
  ),
  'a trava adiada de versao e SECURITY DEFINER'
);

select * from finish();
rollback;
