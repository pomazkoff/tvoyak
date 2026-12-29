-- Приватный пак комнаты: вопросы одной вечеринки, без записи в question_bank,
-- pack_items и публичные витрины. Anon таблицы не читает. Эталон по-прежнему
-- только в question_secrets и открывается через question_board после ответа.
--
-- В supabase_realtime эти таблицы не добавляем: клиенты на них не подписаны,
-- а публикация строк с ответами как раз была бы утечкой. Инцидент с забытыми
-- таблицами касался cat_bag_runs / heist_public / room_villain — их клиент
-- уже слушает. Фазы игры не меняются, game_states_phase_check не трогаем.
-- Колонки rooms.host_label нет в проде — на неё не опираемся.
--
-- На прод эту миграцию накатывает человек отдельно, не этот коммит.

create table if not exists public.private_packs (
  id uuid primary key default gen_random_uuid(),
  slug text not null,
  title text not null,
  expires_at timestamptz,
  deleted_at timestamptz,
  created_at timestamptz not null default clock_timestamp(),
  constraint private_packs_slug_check check (slug ~ '^[a-z0-9][a-z0-9_-]{1,62}$'),
  constraint private_packs_title_check check (char_length(title) between 1 and 120)
);

create unique index if not exists private_packs_slug_alive_idx
  on public.private_packs (slug)
  where deleted_at is null;

comment on table public.private_packs is
  'Приватный набор вопросов одной комнаты. Не публичный каталог и не question_bank.';

create table if not exists public.private_pack_items (
  id uuid primary key default gen_random_uuid(),
  pack_id uuid not null references public.private_packs (id) on delete cascade,
  category text not null,
  prompt text not null,
  answer text not null,
  variants text[] not null default '{}',
  value integer,
  kind text not null default 'text',
  image_path text,
  sort_order integer not null default 0,
  constraint private_pack_items_text_check check (
    char_length(category) > 0
    and char_length(prompt) > 0
    and char_length(answer) > 0
  ),
  constraint private_pack_items_kind_check check (kind in ('text', 'image')),
  constraint private_pack_items_value_check check (
    value is null or value between 100 and 1000
  ),
  constraint private_pack_items_image_check check (
    (kind = 'text' and image_path is null)
    or (kind = 'image' and image_path is not null)
  ),
  constraint private_pack_items_prompt_unique unique (pack_id, category, prompt)
);

create index if not exists private_pack_items_pack_idx
  on public.private_pack_items (pack_id, category);

comment on table public.private_pack_items is
  'Вопросы приватного пака. Эталон лежит здесь и копируется в question_secrets при старте.';

alter table public.room_secrets
  add column if not exists private_pack_id uuid references public.private_packs (id) on delete set null;

comment on column public.room_secrets.private_pack_id is
  'Пак комнаты. null — обычная партия из question_bank. Anon колонку не видит.';

alter table public.private_packs enable row level security;
alter table public.private_pack_items enable row level security;

revoke all on table public.private_packs from anon, authenticated, public;
revoke all on table public.private_pack_items from anon, authenticated, public;
grant all on table public.private_packs to service_role;
grant all on table public.private_pack_items to service_role;

-- Приватный бакет: публичных URL нет. Картинку отдаёт /api/media/image/:id
-- после открытия клетки; сервер сам берёт файл service role или коротким signed URL.
do $$
begin
  if exists (select 1 from information_schema.tables where table_schema = 'storage' and table_name = 'buckets') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values (
      'private-packs',
      'private-packs',
      false,
      5242880,
      array['image/jpeg', 'image/png', 'image/webp', 'image/gif']
    )
    on conflict (id) do update
      set public = false,
          file_size_limit = excluded.file_size_limit,
          allowed_mime_types = excluded.allowed_mime_types;
  end if;
end;
$$;

create or replace function public.private_pack_is_live(p_pack_id uuid)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select exists (
    select 1
    from public.private_packs p
    where p.id = p_pack_id
      and p.deleted_at is null
      and (p.expires_at is null or p.expires_at > clock_timestamp())
  );
$$;

revoke all on function public.private_pack_is_live(uuid) from public, anon, authenticated;
grant execute on function public.private_pack_is_live(uuid) to service_role;

-- Медиа копируем из пака этой комнаты. Совпадение category+prompt с общим
-- банком не должно подтянуть чужую картинку или наоборот.
create or replace function public.copy_question_media()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'pg_catalog', 'public'
as $function$
declare
  v_pack uuid;
begin
  select rs.private_pack_id into v_pack
  from public.room_secrets rs
  where rs.room_id = new.room_id;

  if v_pack is not null then
    update public.questions q
    set kind = i.kind,
        image_url = case
          when i.image_path is null then null
          else 'private-pack://' || i.image_path
        end,
        picture = null,
        picture_spec = null
    from public.private_pack_items i
    where q.id = new.id
      and i.pack_id = v_pack
      and i.category = new.category
      and i.prompt = new.prompt;
    if found then
      return new;
    end if;
  end if;

  update public.questions q
  set kind = b.kind,
      youtube_id = b.youtube_id,
      vk_url = b.vk_url,
      vk_start_seconds = b.vk_start_seconds,
      vk_end_seconds = b.vk_end_seconds,
      rutube_url = b.rutube_url,
      image_url = b.image_url,
      audio_url = b.audio_url,
      audio_fx = b.audio_fx,
      start_seconds = b.start_seconds,
      end_seconds = b.end_seconds,
      curtain = b.curtain,
      picture = b.picture,
      picture_spec = b.picture_spec,
      reveal_seconds = b.reveal_seconds,
      image_credit = b.image_credit,
      image_license = b.image_license,
      image_page = b.image_page
  from public.question_bank b
  where q.id = new.id
    and b.category = new.category
    and b.prompt = new.prompt;
  return new;
end;
$function$;

revoke all on function public.copy_question_media() from public, anon, authenticated;

-- Приватный вопрос не должен помечать общий банк как увиденный компанией,
-- даже если формулировка случайно совпала.
create or replace function public.mark_company_seen()
returns trigger
language plpgsql
security definer
set search_path to 'pg_catalog', 'public'
as $function$
declare
  v_company uuid;
  v_pack uuid;
begin
  if old.status <> 'hidden' or new.status = 'hidden' then
    return new;
  end if;
  select company_id, private_pack_id into v_company, v_pack
  from public.room_secrets
  where room_id = new.room_id;
  if v_pack is not null then
    return new;
  end if;
  if v_company is null then
    return new;
  end if;
  insert into public.company_seen (company_id, bank_id, seen_at)
  select v_company, b.id, now()
  from public.question_bank b
  where b.category = new.category and b.prompt = new.prompt
  on conflict (company_id, bank_id)
  do update set seen_at = excluded.seen_at, times = public.company_seen.times + 1;
  return new;
end;
$function$;

create or replace function public.private_pack_board_categories(p_pack_id uuid)
returns text[]
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
declare
  v_cats text[];
  v_counts integer[];
  v_n integer;
  v_slots text[] := '{}'::text[];
  v_i integer;
  v_need integer;
begin
  select coalesce(array_agg(s.category order by s.first_ord, s.category), '{}'::text[]),
         coalesce(array_agg(s.cnt order by s.first_ord, s.category), '{}'::integer[])
    into v_cats, v_counts
  from (
    select i.category, count(*)::integer as cnt, min(i.sort_order) as first_ord
    from public.private_pack_items i
    where i.pack_id = p_pack_id
    group by i.category
    having count(*) >= 5
  ) s;

  v_n := coalesce(array_length(v_cats, 1), 0);
  if v_n < 6 then
    return null;
  end if;

  if v_n >= 12 then
    for v_i in 1..12 loop
      if v_counts[v_i] < 5 then
        return null;
      end if;
    end loop;
    return v_cats[1:12];
  end if;

  -- 6–11 тем: колонки крутим по кругу. Тема, которая встанет дважды,
  -- должна дать 10 разных вопросов — иначе поле повторит клетку.
  for v_i in 0..11 loop
    v_slots := v_slots || v_cats[(v_i % v_n) + 1];
  end loop;

  for v_i in 1..v_n loop
    select count(*) * 5 into v_need
    from unnest(v_slots) as c
    where c = v_cats[v_i];
    if v_counts[v_i] < v_need then
      return null;
    end if;
  end loop;

  return v_slots;
end;
$$;

revoke all on function public.private_pack_board_categories(uuid) from public, anon, authenticated;
grant execute on function public.private_pack_board_categories(uuid) to service_role;

create or replace function public.start_private_game(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, extensions
as $$
declare
  v_room public.rooms%rowtype;
  v_count integer;
  v_pack uuid;
  v_board text[];
  v_categories text[];
  v_round integer;
  v_col integer;
  v_row integer;
  v_category text;
  v_faces integer[];
  v_pick record;
  v_question_id uuid;
  v_cats integer;
  v_chooser uuid;
  v_version integer;
  v_used_ids uuid[] := '{}'::uuid[];
  v_play_mode text;
begin
  select * into v_room
  from public.rooms
  where code = upper(trim(coalesce(p_code, '')))
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'error', 'room_not_found');
  end if;
  if v_room.status <> 'lobby' then
    return jsonb_build_object('ok', false, 'error', 'already_started');
  end if;

  v_play_mode := coalesce(v_room.play_mode, 'versus');

  select count(*) into v_count
  from public.players
  where room_id = v_room.id and role = 'player';

  if v_count < (case when v_play_mode = 'together' then 1 else 2 end) then
    return jsonb_build_object(
      'ok', false,
      'error', case when v_play_mode = 'together' then 'need_player' else 'need_players' end
    );
  end if;
  if v_count > 10 then
    return jsonb_build_object('ok', false, 'error', 'too_many_players');
  end if;

  select private_pack_id into v_pack
  from public.room_secrets
  where room_id = v_room.id;

  if v_pack is null or not public.private_pack_is_live(v_pack) then
    return jsonb_build_object('ok', false, 'error', 'private_pack_unavailable');
  end if;

  v_board := public.private_pack_board_categories(v_pack);
  if v_board is null or coalesce(array_length(v_board, 1), 0) <> 12 then
    return jsonb_build_object('ok', false, 'error', 'private_pack_short');
  end if;

  v_categories :=
    array(select x from unnest(v_board[1:6]) as x order by random())
    || array(select x from unnest(v_board[7:12]) as x order by random());

  for v_round in 1..2 loop
    v_faces := case
      when v_round = 1 then array[100, 200, 300, 400, 500]
      else array[200, 400, 600, 800, 1000]
    end;
    for v_col in 0..5 loop
      v_category := v_categories[(v_round - 1) * 6 + v_col + 1];
      v_row := 0;
      for v_pick in
        select picked.id, picked.prompt, picked.answer, picked.variants
        from (
          select i.id, i.prompt, i.answer, i.variants, i.value
          from public.private_pack_items i
          where i.pack_id = v_pack
            and i.category = v_category
            and not (i.id = any(v_used_ids))
          order by coalesce(i.value, 400), random()
          limit 5
        ) picked
        order by coalesce(picked.value, 400), random()
      loop
        insert into public.questions (
          room_id, round, category, value, prompt, row_index, col_index, status
        ) values (
          v_room.id, v_round, v_category, v_faces[v_row + 1], v_pick.prompt, v_row, v_col, 'hidden'
        )
        returning id into v_question_id;

        insert into public.question_secrets (question_id, answer, variants)
        values (v_question_id, v_pick.answer, coalesce(v_pick.variants, '{}'));

        v_used_ids := v_used_ids || v_pick.id;
        v_row := v_row + 1;
      end loop;

      if v_row < 5 then
        delete from public.questions where room_id = v_room.id;
        return jsonb_build_object('ok', false, 'error', 'private_pack_short');
      end if;
    end loop;

    v_cats := 1 + floor(random() * 2)::integer;
    update public.questions
    set special = 'cat'
    where id in (
      select id
      from public.questions
      where room_id = v_room.id and round = v_round
      order by random()
      limit v_cats
    );
  end loop;

  if v_room.surprises is true then
    perform public.mark_surprises(v_room.id);
  end if;

  select id into v_chooser
  from public.players
  where room_id = v_room.id and role = 'player'
  order by random()
  limit 1;

  update public.rooms set status = 'round1' where id = v_room.id;
  update public.game_states
  set phase = 'board',
      round = 1,
      chooser_player_id = v_chooser,
      current_question_id = null,
      buzz_winner_player_id = null,
      deadline = null,
      revealed_answer = null,
      version = version + 1,
      updated_at = clock_timestamp()
  where room_id = v_room.id
  returning version into v_version;

  return jsonb_build_object('ok', true, 'version', v_version, 'chooser_player_id', v_chooser);
end;
$$;

revoke all on function public.start_private_game(text) from public, anon, authenticated;
grant execute on function public.start_private_game(text) to service_role;

-- Диспетчер: пак комнаты собирает поле сам, иначе прежний start_game.
do $$
begin
  if exists (
    select 1 from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'start_game_from_bank'
  ) then
    null;
  elsif exists (
    select 1 from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'start_game_pre_heist'
  ) then
    alter function public.start_game_pre_heist(text) rename to start_game_from_bank;
  elsif exists (
    select 1 from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'start_game'
  ) then
    alter function public.start_game(text) rename to start_game_from_bank;
  end if;
end;
$$;

create or replace function public.start_game_pre_heist(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, extensions
as $$
declare
  v_pack uuid;
begin
  select rs.private_pack_id into v_pack
  from public.rooms r
  join public.room_secrets rs on rs.room_id = r.id
  where r.code = upper(trim(coalesce(p_code, '')));

  if v_pack is not null then
    return public.start_private_game(p_code);
  end if;
  return public.start_game_from_bank(p_code);
end;
$$;

revoke all on function public.start_game_from_bank(text) from public, anon, authenticated;
revoke all on function public.start_game_pre_heist(text) from public, anon, authenticated;
grant execute on function public.start_game_from_bank(text) to service_role;
grant execute on function public.start_game_pre_heist(text) to service_role;

-- Если обёртки «Ограбления» ещё нет, start_game сам должен звать диспетчер.
do $$
begin
  if not exists (
    select 1 from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'start_game'
  ) then
    create function public.start_game(p_code text)
    returns jsonb
    language sql
    security definer
    set search_path = pg_catalog, public, extensions
    as $fn$ select public.start_game_pre_heist(p_code); $fn$;
    revoke all on function public.start_game(text) from public, anon, authenticated;
    grant execute on function public.start_game(text) to service_role;
  end if;
end;
$$;

create or replace function public.replace_private_final(p_room_id uuid)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, extensions
as $$
declare
  v_pack uuid;
  v_question_id uuid;
  v_pick record;
begin
  select private_pack_id into v_pack
  from public.room_secrets
  where room_id = p_room_id;
  if v_pack is null or not public.private_pack_is_live(v_pack) then
    return;
  end if;

  select current_question_id into v_question_id
  from public.game_states
  where room_id = p_room_id;
  if v_question_id is null then
    return;
  end if;

  select i.prompt, i.answer, i.variants, i.category, i.kind, i.image_path
    into v_pick
  from public.private_pack_items i
  where i.pack_id = v_pack
    and i.kind = 'text'
    and not exists (
      select 1
      from public.questions q
      join public.question_secrets s on s.question_id = q.id
      where q.room_id = p_room_id
        and q.prompt = i.prompt
        and s.answer = i.answer
    )
  order by random()
  limit 1;

  -- Нет свободного текстового вопроса в паке — оставляем нейтральный
  -- финал из общего банка, который уже выбрал continue_game.
  if not found then
    return;
  end if;

  update public.questions
  set category = case
        when exists (
          select 1
          from public.questions q
          where q.room_id = p_room_id
            and q.round in (1, 2)
            and q.category = v_pick.category
        ) then v_pick.category
        else 'Финал'
      end,
      prompt = v_pick.prompt,
      kind = 'text',
      image_url = null,
      youtube_id = null,
      vk_url = null,
      rutube_url = null,
      audio_url = null,
      picture = null,
      picture_spec = null
  where id = v_question_id;

  update public.question_secrets
  set answer = v_pick.answer,
      variants = coalesce(v_pick.variants, '{}')
  where question_id = v_question_id;
end;
$$;

revoke all on function public.replace_private_final(uuid) from public, anon, authenticated;
grant execute on function public.replace_private_final(uuid) to service_role;

do $$
begin
  if exists (
    select 1 from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'continue_game_from_bank'
  ) then
    null;
  elsif exists (
    select 1 from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'continue_game_pre_heist'
  ) then
    alter function public.continue_game_pre_heist(text) rename to continue_game_from_bank;
  elsif exists (
    select 1 from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'continue_game'
  ) then
    alter function public.continue_game(text) rename to continue_game_from_bank;
  end if;
end;
$$;

create or replace function public.continue_game_pre_heist(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, extensions
as $$
declare
  v_result jsonb;
  v_room_id uuid;
  v_phase text;
begin
  v_result := public.continue_game_from_bank(p_code);
  if coalesce((v_result->>'ok')::boolean, false) is not true then
    return v_result;
  end if;

  v_room_id := public.room_id_by_code(p_code);
  if v_room_id is null then
    return v_result;
  end if;

  select phase into v_phase
  from public.game_states
  where room_id = v_room_id;

  if v_phase = 'wager' then
    perform public.replace_private_final(v_room_id);
  end if;
  return v_result;
end;
$$;

revoke all on function public.continue_game_from_bank(text) from public, anon, authenticated;
revoke all on function public.continue_game_pre_heist(text) from public, anon, authenticated;
grant execute on function public.continue_game_from_bank(text) to service_role;
grant execute on function public.continue_game_pre_heist(text) to service_role;

do $$
begin
  if not exists (
    select 1 from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'continue_game'
  ) then
    create function public.continue_game(p_code text)
    returns jsonb
    language sql
    security definer
    set search_path = pg_catalog, public, extensions
    as $fn$ select public.continue_game_pre_heist(p_code); $fn$;
    revoke all on function public.continue_game(text) from public, anon, authenticated;
    grant execute on function public.continue_game(text) to service_role;
  end if;
end;
$$;

notify pgrst, 'reload schema';
