-- Снимок партии одним RPC, атомарный bump версии и захват клетки для
-- «кота в мешке». Только добавления. Колонку rooms.host_label не читаем:
-- в проде её нет и не будет. На прод накатывает человек после ревью.

-- Фильтры realtime вида room_id=eq.… на UPDATE требуют полный old row.
alter table public.rooms replica identity full;
alter table public.buzzes replica identity full;

do $$
begin
  if to_regclass('public.room_surprises') is not null then
    alter table public.room_surprises replica identity full;
  end if;
  if to_regclass('public.room_effects') is not null then
    alter table public.room_effects replica identity full;
  end if;
  if to_regclass('public.heist_public') is not null then
    alter table public.heist_public replica identity full;
  end if;
  if to_regclass('public.room_villain') is not null then
    alter table public.room_villain replica identity full;
  end if;
end;
$$;

do $$
declare
  v_table text;
begin
  foreach v_table in array array[
    'players',
    'game_states',
    'buzzes',
    'rooms',
    'room_surprises',
    'room_effects',
    'cat_bag_runs',
    'cat_bag_strokes',
    'heist_public',
    'room_villain'
  ]
  loop
    if to_regclass('public.' || v_table) is null then
      continue;
    end if;
    if not exists (
      select 1
      from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = v_table
    ) then
      execute format(
        'alter publication supabase_realtime add table public.%I',
        v_table
      );
    end if;
  end loop;
end;
$$;

create or replace function public._tvoyak_col(p_table text, p_column text)
returns boolean
language sql
stable
set search_path = pg_catalog, public
as $$
  select exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = p_table
      and column_name = p_column
  );
$$;

revoke all on function public._tvoyak_col(text, text) from public, anon, authenticated;

-- Публичный снимок комнаты: доска, ход и версия читаются в одной транзакции.
create or replace function public.match_snapshot(p_code text)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
declare
  v_code text := upper(trim(coalesce(p_code, '')));
  v_room public.rooms%rowtype;
  v_game public.game_states%rowtype;
  v_room_json jsonb;
  v_players jsonb;
  v_board jsonb;
  v_buzzes jsonb;
  v_surprises jsonb := '[]'::jsonb;
  v_effects jsonb := '[]'::jsonb;
  v_cat jsonb := null;
  v_strokes jsonb := '[]'::jsonb;
  v_heist jsonb := null;
  v_villain jsonb := null;
  v_game_json jsonb;
begin
  if v_code !~ '^[A-Z]{4}$' then
    return jsonb_build_object('ok', false, 'error', 'missing');
  end if;

  select * into v_room from public.rooms where code = v_code;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'missing');
  end if;

  select * into v_game from public.game_states where room_id = v_room.id;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'missing');
  end if;

  -- Вся строка комнаты минус поля, которых нет в клиентском контракте.
  -- host_label не читаем отдельным select: колонки может не быть.
  select to_jsonb(r) - 'host_label' - 'utm'
    into v_room_json
  from public.rooms r
  where r.id = v_room.id;

  if not (v_room_json ? 'host_starts_media') then
    v_room_json := v_room_json || jsonb_build_object('host_starts_media', false);
  end if;

  if public._tvoyak_col('players', 'remote') then
    select coalesce(jsonb_agg(to_jsonb(p) order by p.joined_at), '[]'::jsonb)
      into v_players
    from (
      select id, nickname, role, score, joined_at, remote
      from public.players
      where room_id = v_room.id
    ) p;
  else
    select coalesce(jsonb_agg(to_jsonb(p) order by p.joined_at), '[]'::jsonb)
      into v_players
    from (
      select id, nickname, role, score, joined_at
      from public.players
      where room_id = v_room.id
    ) p;
  end if;

  select coalesce(
    jsonb_agg(to_jsonb(b) order by b.row_index, b.col_index),
    '[]'::jsonb
  )
    into v_board
  from public.question_board b
  where b.room_id = v_room.id;

  select coalesce(
    jsonb_agg(
      jsonb_build_object('question_id', z.question_id, 'player_id', z.player_id)
    ),
    '[]'::jsonb
  )
    into v_buzzes
  from public.buzzes z
  where z.room_id = v_room.id;

  if to_regclass('public.room_surprises') is not null then
    select coalesce(jsonb_agg(to_jsonb(s) order by s.created_at), '[]'::jsonb)
      into v_surprises
    from (
      select id, question_id, round, opener_player_id, effect, status, outcome, created_at
      from public.room_surprises
      where room_id = v_room.id
    ) s;
  end if;

  if to_regclass('public.room_effects') is not null then
    select coalesce(jsonb_agg(to_jsonb(e)), '[]'::jsonb)
      into v_effects
    from (
      select id, player_id, effect, question_id, status
      from public.room_effects
      where room_id = v_room.id
        and status = 'active'
      order by created_at
    ) e;
  end if;

  -- Выключенные режимы не читаем.
  if to_regclass('public.cat_bag_runs') is not null
     and coalesce((v_room_json->>'cat_bag')::boolean, false) then
    select r.public_state into v_cat
    from public.cat_bag_runs r
    where r.room_id = v_room.id;
    if to_regclass('public.cat_bag_strokes') is not null then
      select coalesce(
        jsonb_agg(
          jsonb_build_object('seq', s.seq, 'points', s.points)
          order by s.seq
        ),
        '[]'::jsonb
      )
        into v_strokes
      from public.cat_bag_strokes s
      where s.room_id = v_room.id;
    end if;
  end if;

  if to_regclass('public.heist_public') is not null
     and coalesce(v_room_json->>'heist_mode', 'off') <> 'off' then
    select h.payload into v_heist
    from public.heist_public h
    where h.room_id = v_room.id;
  end if;

  if to_regclass('public.room_villain') is not null
     and coalesce((v_room_json->>'villain')::boolean, false) then
    select jsonb_build_object(
      'line', v.line,
      'line_seq', v.line_seq,
      'event', v.event,
      'curse', v.curse,
      'rule', v.rule,
      'llm_calls', v.llm_calls,
      'questions_played', v.questions_played
    )
      into v_villain
    from public.room_villain v
    where v.room_id = v_room.id;
  end if;

  v_game_json := to_jsonb(v_game);
  -- Клиенту не нужны внутренние поля сверх контракта GameRow.
  v_game_json := jsonb_build_object(
    'room_id', v_game_json->'room_id',
    'version', v_game_json->'version',
    'phase', v_game_json->'phase',
    'round', v_game_json->'round',
    'current_question_id', v_game_json->'current_question_id',
    'buzz_winner_player_id', v_game_json->'buzz_winner_player_id',
    'chooser_player_id', v_game_json->'chooser_player_id',
    'deadline', v_game_json->'deadline',
    'revealed_answer', v_game_json->'revealed_answer',
    'updated_at', v_game_json->'updated_at'
  );

  return jsonb_build_object(
    'ok', true,
    'version', v_game.version,
    'room', v_room_json,
    'players', v_players,
    'game', v_game_json,
    'board', v_board,
    'buzzes', v_buzzes,
    'surprises', v_surprises,
    'effects', v_effects,
    'cat_bag', v_cat,
    'cat_bag_strokes', v_strokes,
    'heist', v_heist,
    'villain', v_villain
  );
end;
$$;

revoke all on function public.match_snapshot(text) from public;
grant execute on function public.match_snapshot(text) to anon, authenticated, service_role;

comment on function public.match_snapshot(text) is
  'Публичный снимок партии для экранов. Без эталонов скрытых клеток и без host_label.';

create or replace function public.bump_game_state(p_room_id uuid, p_patch jsonb)
returns integer
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_state public.game_states%rowtype;
  v_version integer;
  v_patch jsonb := coalesce(p_patch, '{}'::jsonb);
begin
  if p_room_id is null then
    return null;
  end if;

  select * into v_state
  from public.game_states
  where room_id = p_room_id
  for update;
  if not found then
    return null;
  end if;

  update public.game_states
  set
    phase = coalesce(v_patch->>'phase', phase),
    round = coalesce((v_patch->>'round')::smallint, round),
    current_question_id = case
      when v_patch ? 'current_question_id' then (v_patch->>'current_question_id')::uuid
      else current_question_id
    end,
    buzz_winner_player_id = case
      when v_patch ? 'buzz_winner_player_id' then (v_patch->>'buzz_winner_player_id')::uuid
      else buzz_winner_player_id
    end,
    chooser_player_id = case
      when v_patch ? 'chooser_player_id' then (v_patch->>'chooser_player_id')::uuid
      else chooser_player_id
    end,
    deadline = case
      when v_patch ? 'deadline' then (v_patch->>'deadline')::timestamptz
      else deadline
    end,
    revealed_answer = case
      when v_patch ? 'revealed_answer' then v_patch->>'revealed_answer'
      else revealed_answer
    end,
    version = version + 1,
    updated_at = clock_timestamp()
  where room_id = p_room_id
  returning version into v_version;

  return v_version;
end;
$$;

revoke all on function public.bump_game_state(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.bump_game_state(uuid, jsonb) to service_role;

create or replace function public.claim_hidden_cell(
  p_code text,
  p_question_id uuid,
  p_player_token text default null,
  p_host boolean default false,
  p_mark_answered boolean default false
) returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, extensions
as $$
declare
  v_room_id uuid;
  v_player public.players%rowtype;
  v_state public.game_states%rowtype;
  v_question public.questions%rowtype;
  v_updated integer;
begin
  v_room_id := public.room_id_by_code(p_code);
  if v_room_id is null then
    return jsonb_build_object('ok', false, 'error', 'room_not_found');
  end if;

  select * into v_state
  from public.game_states
  where room_id = v_room_id
  for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'room_not_found');
  end if;
  if v_state.phase <> 'board' then
    return jsonb_build_object('ok', false, 'error', 'bad_phase');
  end if;

  if not p_host then
    if p_player_token is null then
      return jsonb_build_object('ok', false, 'error', 'player_not_found');
    end if;
    v_player := public.lookup_player(v_room_id, p_player_token);
    if v_player.id is null then
      return jsonb_build_object('ok', false, 'error', 'player_not_found');
    end if;
    if v_state.chooser_player_id is distinct from v_player.id then
      return jsonb_build_object('ok', false, 'error', 'not_chooser');
    end if;
  elsif v_state.chooser_player_id is null then
    return jsonb_build_object('ok', false, 'error', 'bad_phase');
  end if;

  select * into v_question
  from public.questions
  where id = p_question_id and room_id = v_room_id
  for update;
  if not found or v_question.round <> v_state.round or v_question.status <> 'hidden' then
    return jsonb_build_object('ok', false, 'error', 'bad_cell');
  end if;

  if p_mark_answered then
    if public._tvoyak_col('questions', 'cat_bag_skip') then
      update public.questions
      set status = 'answered', cat_bag_skip = true
      where id = v_question.id and status = 'hidden';
    else
      update public.questions
      set status = 'answered'
      where id = v_question.id and status = 'hidden';
    end if;
    get diagnostics v_updated = row_count;
    if v_updated = 0 then
      return jsonb_build_object('ok', false, 'error', 'bad_cell');
    end if;
  end if;

  return jsonb_build_object(
    'ok', true,
    'room_id', v_room_id,
    'version', v_state.version,
    'round', v_state.round,
    'chooser_player_id', v_state.chooser_player_id
  );
end;
$$;

revoke all on function public.claim_hidden_cell(text, uuid, text, boolean, boolean)
  from public, anon, authenticated;
grant execute on function public.claim_hidden_cell(text, uuid, text, boolean, boolean)
  to service_role;

notify pgrst, 'reload schema';
