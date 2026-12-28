-- Раунд «Ограбление»: аддитивно. Старые комнаты без колонки живут как раньше
-- (heist_mode = off). Секреты сейфа anon не читает. Публичный снимок — без кодов
-- и без чужих кусочков. К прод-базе эту миграцию накатывает человек, не агент.

alter table public.rooms
  add column if not exists heist_mode text not null default 'off';

alter table public.rooms drop constraint if exists rooms_heist_mode_check;
alter table public.rooms
  add constraint rooms_heist_mode_check
  check (heist_mode in ('off', 'final', 'extra', 'only'));

comment on column public.rooms.heist_mode is
  'off — без ограбления. final — вместо финала. extra — после финала. only — только этот раунд.';

grant select (heist_mode) on table public.rooms to anon, authenticated;

alter table public.game_states drop constraint if exists game_states_phase_check;
alter table public.game_states add constraint game_states_phase_check check (
  phase = any (array[
    'lobby', 'board', 'cat_pick', 'surprise', 'surprise_pick', 'question',
    'buzzing', 'answering', 'judging', 'reveal', 'wager', 'final_answer',
    'cat_bag',
    'heist', 'heist_vote', 'heist_choice',
    'finished'
  ]::text[])
);

alter table public.game_states drop constraint if exists game_states_round_check;
alter table public.game_states
  add constraint game_states_round_check check (round in (0, 1, 2, 3, 4));

create table if not exists public.heist_public (
  room_id uuid primary key references public.rooms (id) on delete cascade,
  payload jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default clock_timestamp()
);

comment on table public.heist_public is
  'Публичный снимок раунда «Ограбление»: замки, таймер, добыча. Без кодов и чужих подсказок.';

create table if not exists public.heist_secrets (
  room_id uuid primary key references public.rooms (id) on delete cascade,
  payload jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default clock_timestamp()
);

comment on table public.heist_secrets is
  'Полное состояние сейфа: коды, раздача, ложь. Только service_role.';

alter table public.heist_public enable row level security;
alter table public.heist_secrets enable row level security;

drop policy if exists heist_public_select on public.heist_public;
create policy heist_public_select on public.heist_public for select using (true);

revoke all on table public.heist_public from public, anon, authenticated;
grant select on table public.heist_public to anon, authenticated;
grant all on table public.heist_public to service_role;

revoke all on table public.heist_secrets from public, anon, authenticated;
grant all on table public.heist_secrets to service_role;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'heist_public'
  ) then
    alter publication supabase_realtime add table public.heist_public;
  end if;
end;
$$;

-- Если после второго раунда включено «вместо финала», не открываем ставки.
do $$
begin
  if exists (
    select 1 from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'continue_game_pre_heist'
  ) then
    null;
  else
    alter function public.continue_game(text) rename to continue_game_pre_heist;
  end if;
end;
$$;

create or replace function public.heist_placeholder(p_room_id uuid, p_mode text)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, extensions
as $$
begin
  insert into public.heist_public (room_id, payload)
  values (
    p_room_id,
    jsonb_build_object(
      'stage', 'setup',
      'mode', p_mode,
      'lockIndex', 0,
      'lastEvent', 'Собираем сейф…'
    )
  )
  on conflict (room_id) do update
    set payload = excluded.payload,
        updated_at = clock_timestamp();

  update public.rooms set status = 'final' where id = p_room_id;
  update public.game_states
  set phase = 'heist',
      round = 4,
      current_question_id = null,
      revealed_answer = null,
      buzz_winner_player_id = null,
      deadline = null,
      version = version + 1,
      updated_at = clock_timestamp()
  where room_id = p_room_id;
end;
$$;

create or replace function public.continue_game(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, extensions
as $$
declare
  v_result jsonb;
  v_room public.rooms%rowtype;
  v_state public.game_states%rowtype;
begin
  v_result := public.continue_game_pre_heist(p_code);
  if coalesce((v_result->>'ok')::boolean, false) is not true then
    return v_result;
  end if;

  select * into v_room from public.rooms where code = upper(p_code);
  if not found or v_room.heist_mode is distinct from 'final' then
    return v_result;
  end if;

  select * into v_state from public.game_states where room_id = v_room.id;
  if v_state.phase in ('wager', 'finished') and v_state.round >= 2 then
    perform public.heist_placeholder(v_room.id, 'final');
    return v_result || jsonb_build_object('phase', 'heist', 'heist', true);
  end if;
  return v_result;
end;
$$;

do $$
begin
  if exists (
    select 1 from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'apply_final_pre_heist'
  ) then
    null;
  else
    alter function public.apply_final(text, jsonb) rename to apply_final_pre_heist;
  end if;
end;
$$;

create or replace function public.apply_final(p_code text, p_rows jsonb)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, extensions
as $$
declare
  v_result jsonb;
  v_room public.rooms%rowtype;
begin
  v_result := public.apply_final_pre_heist(p_code, p_rows);
  if coalesce((v_result->>'ok')::boolean, false) is not true then
    return v_result;
  end if;
  select * into v_room from public.rooms where code = upper(p_code);
  if found and v_room.heist_mode = 'extra' then
    perform public.heist_placeholder(v_room.id, 'extra');
    return v_result || jsonb_build_object('phase', 'heist', 'heist', true);
  end if;
  return v_result;
end;
$$;

do $$
begin
  if exists (
    select 1 from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'start_game_pre_heist'
  ) then
    null;
  else
    alter function public.start_game(text) rename to start_game_pre_heist;
  end if;
end;
$$;

create or replace function public.start_game(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, extensions
as $$
declare
  v_result jsonb;
  v_room public.rooms%rowtype;
  v_players integer;
begin
  select * into v_room from public.rooms where code = upper(p_code);
  if found and v_room.heist_mode = 'only' then
    select count(*) into v_players
    from public.players
    where room_id = v_room.id and role = 'player';
    if v_players < 3 then
      return jsonb_build_object('ok', false, 'error', 'need_players_heist');
    end if;
  end if;

  v_result := public.start_game_pre_heist(p_code);
  if coalesce((v_result->>'ok')::boolean, false) is not true then
    return v_result;
  end if;

  select * into v_room from public.rooms where code = upper(p_code);
  if found and v_room.heist_mode = 'only' then
    perform public.heist_placeholder(v_room.id, 'only');
    return v_result || jsonb_build_object('phase', 'heist', 'heist', true);
  end if;
  return v_result;
end;
$$;

revoke all on function public.continue_game(text) from public, anon, authenticated;
revoke all on function public.apply_final(text, jsonb) from public, anon, authenticated;
revoke all on function public.start_game(text) from public, anon, authenticated;
revoke all on function public.continue_game_pre_heist(text) from public, anon, authenticated;
revoke all on function public.apply_final_pre_heist(text, jsonb) from public, anon, authenticated;
revoke all on function public.start_game_pre_heist(text) from public, anon, authenticated;
revoke all on function public.heist_placeholder(uuid, text) from public, anon, authenticated;

grant execute on function public.continue_game(text) to service_role;
grant execute on function public.apply_final(text, jsonb) to service_role;
grant execute on function public.start_game(text) to service_role;
grant execute on function public.continue_game_pre_heist(text) to service_role;
grant execute on function public.apply_final_pre_heist(text, jsonb) to service_role;
grant execute on function public.start_game_pre_heist(text) to service_role;
grant execute on function public.heist_placeholder(uuid, text) to service_role;

notify pgrst, 'reload schema';
