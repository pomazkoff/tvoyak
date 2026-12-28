-- «Ведущий-злодей»: необязательная надстройка. rooms.villain = false по
-- умолчанию — старые комнаты и выключенный тумблер играют как раньше.
-- Состояние (реплика, условие, смена правил) лежит в room_villain и
-- читается всеми экранами. Миграция аддитивная: прод сам не трогаем.

alter table public.rooms
  add column if not exists villain boolean not null default false;

comment on column public.rooms.villain is
  'Ведущий-злодей: подколки, условия и редкая смена правил. false — как раньше.';

grant select (villain) on table public.rooms to anon, authenticated;

-- Полный список фаз: злодей своих фаз не добавляет, но сохраняем cat_bag и heist*.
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

create table if not exists public.room_villain (
  room_id uuid primary key references public.rooms(id) on delete cascade,
  line text,
  line_seq integer not null default 0,
  event text,
  curse jsonb,
  pending_curse jsonb,
  rule jsonb,
  llm_calls integer not null default 0,
  questions_played integer not null default 0,
  last_curse_at integer not null default 0,
  rule_events integer not null default 0,
  miss_streak jsonb not null default '{}'::jsonb,
  last_phase text,
  last_question_id uuid,
  last_leader_id uuid,
  updated_at timestamptz not null default clock_timestamp()
);

comment on table public.room_villain is
  'Публичное состояние злодея: реплика, текущее условие, смена правил.';

alter table public.room_villain enable row level security;
drop policy if exists room_villain_select on public.room_villain;
create policy room_villain_select on public.room_villain for select using (true);
revoke all on table public.room_villain from anon, authenticated;
grant select on table public.room_villain to anon, authenticated;
grant all on table public.room_villain to service_role;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'room_villain'
  ) then
    alter publication supabase_realtime add table public.room_villain;
  end if;
end;
$$;

create or replace function public.villain_fold_letter(p_text text)
returns text
language sql
immutable
set search_path = pg_catalog, public
as $$
  select replace(upper(coalesce(p_text, '')), 'Ё', 'Е');
$$;

create or replace function public.villain_first_letter(p_raw text)
returns text
language plpgsql
immutable
set search_path = pg_catalog, public
as $$
declare
  v_ch text;
begin
  foreach v_ch in array regexp_split_to_array(btrim(coalesce(p_raw, '')), '')
  loop
    if v_ch ~ '[[:alpha:]]' then
      return public.villain_fold_letter(v_ch);
    end if;
  end loop;
  return null;
end;
$$;

create or replace function public.villain_reverse(p_raw text)
returns text
language sql
immutable
set search_path = pg_catalog, public
as $$
  select coalesce(string_agg(ch, '' order by n desc), '')
  from unnest(regexp_split_to_array(btrim(coalesce(p_raw, '')), ''))
    with ordinality as t(ch, n);
$$;

create or replace function public.villain_curse_ok(p_kind text, p_letter text, p_raw text)
returns boolean
language sql
immutable
set search_path = pg_catalog, public
as $$
  select case p_kind
    when 'letter' then public.villain_first_letter(p_raw)
      is not distinct from public.villain_fold_letter(p_letter)
      and public.villain_first_letter(p_raw) is not null
    when 'one_word' then btrim(coalesce(p_raw, '')) <> ''
      and btrim(coalesce(p_raw, '')) !~ '\s'
    when 'caps' then btrim(coalesce(p_raw, '')) <> ''
      and btrim(coalesce(p_raw, '')) = upper(btrim(coalesce(p_raw, '')))
    when 'reverse' then btrim(coalesce(p_raw, '')) <> ''
    else true
  end;
$$;

create or replace function public.villain_applies(p_curse jsonb, p_player_id uuid)
returns boolean
language sql
immutable
set search_path = pg_catalog, public
as $$
  select p_curse is not null
    and (
      coalesce(p_curse->>'target', 'all') = 'all'
      or (p_curse->>'player_id')::uuid is not distinct from p_player_id
    );
$$;

create or replace function public.villain_score_delta(
  p_value integer,
  p_correct boolean,
  p_curse jsonb,
  p_player_id uuid,
  p_rule jsonb
) returns integer
language plpgsql
immutable
set search_path = pg_catalog, public
as $$
declare
  v_delta integer;
  v_kind text;
begin
  v_delta := case when p_correct then p_value else -p_value end;
  if public.villain_applies(p_curse, p_player_id) then
    v_kind := p_curse->>'kind';
    if v_kind = 'half_points' then
      v_delta := trunc(v_delta / 2.0);
    elsif v_kind = 'double_points' then
      v_delta := v_delta * 2;
    end if;
  end if;
  if p_rule is not null and p_rule->>'kind' = 'double_next'
     and coalesce((p_rule->>'pending')::boolean, false) is not true then
    v_delta := v_delta * 2;
  end if;
  return v_delta;
end;
$$;

create or replace function public.villain_label(p_curse jsonb)
returns text
language plpgsql
immutable
set search_path = pg_catalog, public
as $$
declare
  v_who text;
  v_kind text := p_curse->>'kind';
begin
  v_who := case
    when coalesce(p_curse->>'target', 'all') = 'all' then 'всем'
    else coalesce(p_curse->>'player_name', 'игроку')
  end;
  return case v_kind
    when 'letter' then 'Ответ только на букву «' || coalesce(p_curse->>'letter', '?') || '» — ' || v_who || '.'
    when 'one_word' then 'Ответ строго из одного слова — ' || v_who || '.'
    when 'reverse' then 'Ответ задом наперёд — ' || v_who || '.'
    when 'caps' then 'Ответ только ЗАГЛАВНЫМИ — ' || v_who || '.'
    when 'half_timer' then 'Урезанный таймер — ' || v_who || '.'
    when 'half_points' then 'Очки за этот вопрос пополам — ' || v_who || '.'
    else 'Этот вопрос стоит вдвое — ' || v_who || '.'
  end;
end;
$$;

create or replace function public.villain_rule_label(p_kind text)
returns text
language sql
immutable
set search_path = pg_catalog, public
as $$
  select case p_kind
    when 'double_next' then 'Следующий вопрос стоит вдвое.'
    else 'Очки за этот вопрос получает только последний правильный ответ.'
  end;
$$;

create or replace function public.villain_fallback(
  p_event text,
  p_name text,
  p_rule text,
  p_salt integer
) returns text
language plpgsql
immutable
set search_path = pg_catalog, public
as $$
declare
  v_name text := coalesce(nullif(btrim(p_name), ''), 'друзья');
  v_rule text := coalesce(p_rule, '');
  v_slot integer := abs(coalesce(p_salt, 0)) % 3;
begin
  if p_event = 'round_start' then
    return (array[
      'Ну что, ' || v_name || ', сегодня без поблажек. Посмотрим, кто тут самый смелый.',
      'Раунд открыт. Я уже приготовил пару неудобных вопросов.',
      'Садитесь ближе. Сейчас выясним, кто читал хоть что-нибудь кроме ленты.'
    ])[v_slot + 1];
  elsif p_event = 'wrong' then
    return (array[
      v_name || ', это было смело. Неправильно, но смело.',
      'Мимо, ' || v_name || '. Зато уверенно.',
      v_name || ', я почти поверил. Почти.'
    ])[v_slot + 1];
  elsif p_event = 'streak' then
    return (array[
      v_name || ', серия промахов уже похожа на стиль.',
      'Три мимо подряд, ' || v_name || '. Может, моргнём и начнём сначала?',
      v_name || ' сегодня проверяет не знания, а моё терпение.'
    ])[v_slot + 1];
  elsif p_event = 'lead' then
    return (array[
      v_name || ' убежал вперёд. Остальные, вы ещё здесь?',
      'Отрыв у ' || v_name || '. Не расслабляйтесь, я умею портить праздник.',
      v_name || ' лидирует. Пока что это выглядит слишком спокойно.'
    ])[v_slot + 1];
  elsif p_event = 'comeback' then
    return (array[
      v_name || ' подобрался ближе. Вот это уже интересно.',
      'Камбэк от ' || v_name || '. Рано хоронить эту партию.',
      v_name || ' вернулся в игру. Кто-то сейчас занервничал.'
    ])[v_slot + 1];
  elsif p_event = 'curse' then
    return (array[
      'Новое условие: ' || v_rule,
      'Стоп. Дальше играем так: ' || v_rule,
      'Маленькая пакость от меня: ' || v_rule
    ])[v_slot + 1];
  elsif p_event = 'curse_break' then
    return (array[
      v_name || ', условие было простое. Ответ не засчитан.',
      'Нет, ' || v_name || '. Сначала правило, потом героизм.',
      v_name || ' условие проигнорировал — очки тоже проходят мимо.'
    ])[v_slot + 1];
  elsif p_event = 'rule' then
    return (array[
      'Правила чуть поменялись: ' || v_rule,
      'Сюрприз посреди раунда: ' || v_rule,
      'Я тут подумал и решил иначе. ' || v_rule
    ])[v_slot + 1];
  end if;
  return (array[
    'Финал. ' || v_name || ', не делайте вид, что вам всё равно.',
    'Последний вопрос. Кто ошибётся — я запомню.',
    'Финиш близко. ' || v_name || ', соберитесь, это уже не разминка.'
  ])[v_slot + 1];
end;
$$;

create or replace function public.villain_say(
  p_room_id uuid,
  p_event text,
  p_name text,
  p_rule text
) returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  update public.room_villain
  set line = public.villain_fallback(p_event, p_name, p_rule, line_seq),
      line_seq = line_seq + 1,
      event = p_event,
      updated_at = clock_timestamp()
  where room_id = p_room_id;
end;
$$;

create or replace function public.villain_pick_player(p_room_id uuid, p_target text)
returns public.players
language plpgsql
stable
set search_path = pg_catalog, public
as $$
declare
  v_player public.players%rowtype;
begin
  if p_target = 'leader' then
    select * into v_player from public.players
    where room_id = p_room_id and role = 'player'
    order by score desc, joined_at, id limit 1;
  elsif p_target = 'outsider' then
    select * into v_player from public.players
    where room_id = p_room_id and role = 'player'
    order by score asc, joined_at, id limit 1;
  else
    select * into v_player from public.players
    where room_id = p_room_id and role = 'player'
    order by random() limit 1;
  end if;
  return v_player;
end;
$$;

create or replace function public.villain_make_curse(p_room_id uuid)
returns jsonb
language plpgsql
stable
set search_path = pg_catalog, public
as $$
declare
  v_kinds text[] := array['letter','one_word','reverse','caps','half_timer','half_points','double_points'];
  v_letters text[] := array['А','К','М','П','С','Т','Б'];
  v_targets text[] := array['all','leader','outsider','player'];
  v_kind text;
  v_target text;
  v_player public.players%rowtype;
  v_count integer;
  v_curse jsonb;
begin
  select count(*) into v_count from public.players
  where room_id = p_room_id and role = 'player';
  v_kind := v_kinds[1 + floor(random() * array_length(v_kinds, 1))::int];
  v_target := case
    when v_count < 2 then 'all'
    else v_targets[1 + floor(random() * 4)::int]
  end;
  if v_target <> 'all' then
    v_player := public.villain_pick_player(p_room_id, v_target);
  end if;
  v_curse := jsonb_build_object(
    'kind', v_kind,
    'letter', case when v_kind = 'letter'
      then v_letters[1 + floor(random() * array_length(v_letters, 1))::int]
      else null end,
    'target', v_target,
    'player_id', v_player.id,
    'player_name', v_player.nickname,
    'question_id', null
  );
  return v_curse || jsonb_build_object('label', public.villain_label(v_curse));
end;
$$;

create or replace function public.villain_ensure(p_room_id uuid)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  insert into public.room_villain (room_id)
  values (p_room_id)
  on conflict (room_id) do nothing;
end;
$$;

create or replace function public.villain_sync(p_room_id uuid)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_on boolean;
  v_state public.game_states%rowtype;
  v_row public.room_villain%rowtype;
  v_leader public.players%rowtype;
  v_second integer;
  v_answer record;
  v_name text;
  v_streak integer;
  v_curse jsonb;
  v_rule_kind text;
  v_gap integer;
begin
  select villain into v_on from public.rooms where id = p_room_id;
  if v_on is not true then
    return;
  end if;

  perform public.villain_ensure(p_room_id);
  select * into v_state from public.game_states where room_id = p_room_id;
  select * into v_row from public.room_villain where room_id = p_room_id for update;
  if not found or v_state.room_id is null then
    return;
  end if;

  -- Старт раунда / финала.
  if v_state.phase in ('board', 'wager')
     and (v_row.last_phase is distinct from v_state.phase
          or v_row.last_phase is null) then
    v_leader := public.villain_pick_player(p_room_id, 'leader');
    perform public.villain_say(
      p_room_id,
      case when v_state.phase = 'wager' then 'finale' else 'round_start' end,
      v_leader.nickname,
      null
    );
  end if;

  -- Открыли вопрос: вешаем отложенное условие или правило.
  if v_state.current_question_id is not null
     and v_state.phase in ('question', 'cat_pick', 'surprise', 'buzzing', 'answering')
     and v_row.last_question_id is distinct from v_state.current_question_id then
    if v_row.pending_curse is not null and v_state.round < 3 then
      v_curse := v_row.pending_curse || jsonb_build_object(
        'question_id', v_state.current_question_id
      );
      update public.room_villain
      set curse = v_curse,
          pending_curse = null,
          last_curse_at = questions_played,
          updated_at = clock_timestamp()
      where room_id = p_room_id;
      perform public.villain_say(p_room_id, 'curse', v_curse->>'player_name', v_curse->>'label');
    end if;
    if v_row.rule is not null
       and coalesce((v_row.rule->>'pending')::boolean, false)
       and v_state.round < 3 then
      update public.room_villain
      set rule = (rule - 'pending') || jsonb_build_object(
            'pending', false,
            'question_id', v_state.current_question_id
          ),
          updated_at = clock_timestamp()
      where room_id = p_room_id;
    end if;
  end if;

  -- Вскрытие: считаем вопросы, серии, отрыв, камбэк, готовим следующее условие.
  if v_state.phase = 'reveal'
     and v_row.last_phase is distinct from 'reveal'
     and v_state.current_question_id is not null
     and v_state.round < 3 then
    update public.room_villain
    set questions_played = questions_played + 1,
        curse = null,
        updated_at = clock_timestamp()
    where room_id = p_room_id
    returning * into v_row;

    for v_answer in
      select a.player_id, a.verdict, a.method, p.nickname
      from public.answers a
      join public.players p on p.id = a.player_id
      where a.question_id = v_state.current_question_id
        and a.verdict in ('correct', 'incorrect')
    loop
      if v_answer.verdict = 'incorrect' then
        v_streak := coalesce((v_row.miss_streak->>v_answer.player_id::text)::int, 0) + 1;
        update public.room_villain
        set miss_streak = miss_streak || jsonb_build_object(v_answer.player_id::text, v_streak)
        where room_id = p_room_id;
        v_name := v_answer.nickname;
        if v_answer.method = 'format' then
          perform public.villain_say(p_room_id, 'curse_break', v_name, null);
        elsif v_streak >= 3 then
          perform public.villain_say(p_room_id, 'streak', v_name, null);
        else
          perform public.villain_say(p_room_id, 'wrong', v_name, null);
        end if;
      else
        update public.room_villain
        set miss_streak = miss_streak || jsonb_build_object(v_answer.player_id::text, 0)
        where room_id = p_room_id;
      end if;
    end loop;

    v_leader := public.villain_pick_player(p_room_id, 'leader');
    select score into v_second
    from public.players
    where room_id = p_room_id and role = 'player' and id is distinct from v_leader.id
    order by score desc
    limit 1;
    if v_leader.id is not null and v_second is not null
       and v_leader.score - v_second >= 800
       and v_row.last_leader_id is distinct from v_leader.id then
      perform public.villain_say(p_room_id, 'lead', v_leader.nickname, null);
    elsif v_row.last_leader_id is not null
          and v_leader.id is distinct from v_row.last_leader_id then
      perform public.villain_say(p_room_id, 'comeback', v_leader.nickname, null);
    end if;
    update public.room_villain
    set last_leader_id = v_leader.id
    where room_id = p_room_id;

    select * into v_row from public.room_villain where room_id = p_room_id;
    v_gap := v_row.questions_played - v_row.last_curse_at;
    if v_row.pending_curse is null and v_gap >= 3 and random() < 0.7 then
      update public.room_villain
      set pending_curse = public.villain_make_curse(p_room_id)
      where room_id = p_room_id;
    end if;

    if v_row.rule_events < 2
       and (
         (v_row.rule_events = 0 and v_row.questions_played >= 8)
         or (v_row.rule_events = 1 and v_row.questions_played >= 18)
       )
       and random() < 0.55 then
      v_rule_kind := case when random() < 0.5 then 'double_next' else 'last_correct' end;
      -- «Вместе» закрывает вопрос первым верным — правило последнего верного там не ставим.
      if v_rule_kind = 'last_correct'
         and (select play_mode from public.rooms where id = p_room_id) = 'together' then
        v_rule_kind := 'double_next';
      end if;
      update public.room_villain
      set rule = jsonb_build_object(
            'kind', v_rule_kind,
            'pending', true,
            'question_id', null,
            'label', public.villain_rule_label(v_rule_kind),
            'last_correct_id', null
          ),
          rule_events = rule_events + 1
      where room_id = p_room_id;
      perform public.villain_say(
        p_room_id, 'rule', null, public.villain_rule_label(v_rule_kind)
      );
    elsif v_row.rule is not null
          and coalesce((v_row.rule->>'pending')::boolean, false) is not true then
      update public.room_villain
      set rule = null
      where room_id = p_room_id;
    end if;
  end if;

  update public.room_villain
  set last_phase = v_state.phase,
      last_question_id = v_state.current_question_id,
      updated_at = clock_timestamp()
  where room_id = p_room_id;
end;
$$;

create or replace function public.villain_on_state()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  if pg_trigger_depth() > 1 then
    return new;
  end if;
  perform public.villain_sync(new.room_id);
  return new;
end;
$$;

drop trigger if exists villain_on_state on public.game_states;
create trigger villain_on_state
after insert or update of phase, current_question_id, round, version
on public.game_states
for each row
execute function public.villain_on_state();

-- Таймер: условие half_timer режет окно отвечающему, если оно на нём или на всех.
create or replace function public.answer_window(p_question_id uuid, p_seconds integer)
returns interval
language plpgsql
stable
set search_path = pg_catalog, public
as $$
declare
  v_secs numeric := p_seconds;
  v_room uuid;
  v_curse jsonb;
  v_player uuid;
begin
  if exists (
    select 1 from public.room_effects e
    where e.question_id = p_question_id
      and e.effect = 'half_timer'
      and e.status = 'active'
  ) then
    v_secs := ceil(p_seconds / 2.0);
  end if;

  select room_id into v_room from public.questions where id = p_question_id;
  select curse into v_curse from public.room_villain where room_id = v_room;
  if v_curse is not null
     and v_curse->>'kind' = 'half_timer'
     and (v_curse->>'question_id')::uuid is not distinct from p_question_id then
    select coalesce(buzz_winner_player_id, (
      select assigned_player_id from public.questions where id = p_question_id
    )) into v_player
    from public.game_states where room_id = v_room;
    if public.villain_applies(v_curse, v_player) then
      v_secs := ceil(v_secs / 2.0);
    end if;
  end if;
  return make_interval(secs => v_secs);
end;
$$;

-- Ниже — apply_outcome из миграции сюрпризов плюс проверки злодея.
CREATE OR REPLACE FUNCTION public.apply_outcome(p_room_id uuid, p_player_id uuid, p_correct boolean, p_method text, p_raw text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'extensions'
AS $function$
declare
  v_state public.game_states%rowtype;
  v_question public.questions%rowtype;
  v_answer text;
  v_delta integer;
  v_left integer;
  v_reveal boolean := false;
  v_version integer;
  v_answer_id uuid;
  v_next uuid;
  v_next_buzz uuid;
  v_mult integer := 1;
  v_notes text[] := '{}'::text[];
  v_fx uuid;
  v_fx_kind text;
  v_curse jsonb;
  v_rule jsonb;
  v_last boolean := false;
  v_winner uuid;
  v_award integer;
begin
  select * into v_state
  from public.game_states
  where room_id = p_room_id
  for update;

  if not found or v_state.phase not in ('answering', 'judging') or v_state.current_question_id is null then
    return jsonb_build_object('ok', false, 'error', 'bad_phase');
  end if;

  select * into v_question
  from public.questions
  where id = v_state.current_question_id
  for update;

  if v_question.special = 'cat' then
    if v_question.assigned_player_id is distinct from p_player_id then
      return jsonb_build_object('ok', false, 'error', 'not_your_turn');
    end if;
  elsif v_state.buzz_winner_player_id is distinct from p_player_id then
    return jsonb_build_object('ok', false, 'error', 'not_your_turn');
  end if;

  select s.answer into v_answer
  from public.question_secrets s
  where s.question_id = v_question.id;

  select e.id, e.effect into v_fx, v_fx_kind
  from public.room_effects e
  where e.room_id = p_room_id and e.player_id = p_player_id
    and e.status = 'active' and e.effect in ('caps', 'one_word')
  order by e.created_at
  limit 1;
  if v_fx is not null then
    update public.room_effects
    set status = 'used', ended_at = clock_timestamp(), question_id = coalesce(question_id, v_question.id)
    where id = v_fx;
    if not public.answer_format_ok(v_fx_kind, p_raw) then
      p_correct := false;
      p_method := 'format';
      v_notes := v_notes || v_fx_kind;
    end if;
  end if;

  select curse, rule into v_curse, v_rule
  from public.room_villain
  where room_id = p_room_id;
  if v_curse is not null
     and (v_curse->>'question_id')::uuid is not distinct from v_question.id
     and public.villain_applies(v_curse, p_player_id)
     and not public.villain_curse_ok(v_curse->>'kind', v_curse->>'letter', p_raw) then
    p_correct := false;
    p_method := 'format';
    v_notes := v_notes || 'villain'::text;
  end if;

  if exists (
    select 1 from public.room_effects e
    where e.question_id = v_question.id and e.effect = 'triple' and e.status = 'active'
  ) then
    v_mult := 3;
    v_notes := v_notes || 'triple'::text;
  end if;

  v_delta := (case when p_correct then v_question.value else -v_question.value end) * v_mult;

  v_fx := null;
  if p_correct then
    update public.room_effects
    set status = 'used', ended_at = clock_timestamp(), question_id = coalesce(question_id, v_question.id)
    where id = (
      select e.id from public.room_effects e
      where e.room_id = p_room_id and e.player_id = p_player_id
        and e.effect = 'double' and e.status = 'active'
      order by e.created_at
      limit 1
    )
    returning id into v_fx;
    if v_fx is not null then
      v_delta := v_delta * 2;
      v_notes := v_notes || 'double'::text;
    end if;
  elsif v_delta < 0 then
    update public.room_effects
    set status = 'used', ended_at = clock_timestamp(), question_id = coalesce(question_id, v_question.id)
    where id = (
      select e.id from public.room_effects e
      where e.room_id = p_room_id and e.player_id = p_player_id
        and e.effect = 'shield' and e.status = 'active'
      order by e.created_at
      limit 1
    )
    returning id into v_fx;
    if v_fx is not null then
      v_delta := 0;
      v_notes := v_notes || 'shield'::text;
    end if;
  end if;

  if v_curse is not null or v_rule is not null then
    v_delta := public.villain_score_delta(
      v_question.value * v_mult, p_correct, v_curse, p_player_id, v_rule
    );
    -- double/shield сюрпризов уже учтены выше в v_delta базовом пути;
    -- если сюрприз сработал, оставляем его множитель поверх злодея.
    if v_notes && array['double'] then
      v_delta := v_delta * 2;
    elsif v_notes && array['shield'] then
      v_delta := 0;
    end if;
  end if;

  v_last := v_rule is not null
    and v_rule->>'kind' = 'last_correct'
    and coalesce((v_rule->>'pending')::boolean, false) is not true
    and (v_rule->>'question_id')::uuid is not distinct from v_question.id
    and v_question.special is distinct from 'cat';

  if v_last and p_correct then
    v_delta := 0;
    update public.room_villain
    set rule = rule || jsonb_build_object('last_correct_id', p_player_id)
    where room_id = p_room_id;
  end if;

  update public.players
  set score = score + v_delta
  where id = p_player_id;

  perform public.log_score(
    p_room_id, p_player_id, v_delta, 'answer',
    nullif(array_to_string(v_notes, ','), ''), null, v_question.id,
    case when p_correct then 'correct' else 'incorrect' end
  );

  select id into v_answer_id
  from public.answers
  where question_id = v_question.id and player_id = p_player_id;

  if v_answer_id is null then
    insert into public.answers (
      room_id, question_id, player_id, raw_text, normalized_text,
      verdict, points_delta, method, suggestion_correct
    ) values (
      p_room_id, v_question.id, p_player_id, coalesce(p_raw, ''), coalesce(p_raw, ''),
      case when p_correct then 'correct' else 'incorrect' end,
      v_delta, p_method, p_correct
    );
  else
    update public.answers
    set verdict = case when p_correct then 'correct' else 'incorrect' end,
        points_delta = v_delta,
        method = p_method,
        suggestion_correct = p_correct,
        raw_text = case when coalesce(p_raw, '') = '' then raw_text else p_raw end
    where id = v_answer_id;
  end if;

  if (p_correct and not v_last) or v_question.special = 'cat' then
    v_reveal := true;
  else
    select b.player_id, b.id
      into v_next, v_next_buzz
    from public.buzzes b
    join public.players np on np.id = b.player_id and np.role = 'player'
    where b.question_id = v_question.id
      and b.player_id is distinct from p_player_id
      and not exists (
        select 1
        from public.answers a
        where a.question_id = v_question.id
          and a.player_id = b.player_id
          and a.verdict is distinct from 'pending'
      )
    order by b.server_time asc, b.id asc
    limit 1;

    if v_next is null then
      select count(*) into v_left
      from public.players p
      where p.room_id = p_room_id
        and p.role = 'player'
        and not exists (
          select 1 from public.buzzes b
          where b.question_id = v_question.id and b.player_id = p.id
        )
        and not exists (
          select 1 from public.room_effects e
          where e.question_id = v_question.id and e.player_id = p.id
            and e.effect = 'freeze' and e.status = 'active'
        );
      v_reveal := v_left = 0;
    end if;
  end if;

  if v_reveal then
    if v_last then
      select (rule->>'last_correct_id')::uuid into v_winner
      from public.room_villain where room_id = p_room_id;
      if v_winner is not null then
        v_award := public.villain_score_delta(
          v_question.value * v_mult, true, v_curse, v_winner, v_rule
        );
        update public.players set score = score + v_award where id = v_winner;
        update public.answers
        set points_delta = v_award
        where question_id = v_question.id and player_id = v_winner;
        perform public.log_score(
          p_room_id, v_winner, v_award, 'answer',
          'last_correct', null, v_question.id, 'correct'
        );
      end if;
    end if;
    update public.questions set status = 'answered' where id = v_question.id;
    update public.buzzes
    set is_first = false
    where question_id = v_question.id;
    update public.game_states
    set phase = 'reveal',
        revealed_answer = v_answer,
        chooser_player_id = case
          when v_last and v_winner is not null then v_winner
          when p_correct then p_player_id
          else chooser_player_id
        end,
        buzz_winner_player_id = null,
        deadline = clock_timestamp() + interval '4 seconds',
        version = version + 1,
        updated_at = clock_timestamp()
    where room_id = p_room_id
    returning version into v_version;
  elsif v_next is not null then
    update public.buzzes
    set is_first = (id = v_next_buzz)
    where question_id = v_question.id;

    update public.game_states
    set phase = 'answering',
        buzz_winner_player_id = v_next,
        revealed_answer = null,
        deadline = clock_timestamp() + public.answer_window(v_question.id, 20),
        version = version + 1,
        updated_at = clock_timestamp()
    where room_id = p_room_id
    returning version into v_version;
  else
    update public.buzzes
    set is_first = false
    where question_id = v_question.id;

    update public.game_states
    set phase = 'buzzing',
        buzz_winner_player_id = null,
        revealed_answer = null,
        deadline = clock_timestamp() + interval '15 seconds',
        version = version + 1,
        updated_at = clock_timestamp()
    where room_id = p_room_id
    returning version into v_version;
  end if;

  return jsonb_build_object(
    'ok', true,
    'correct', p_correct,
    'revealed', v_reveal,
    'promoted', v_next is not null,
    'delta', v_delta,
    'effects', to_jsonb(v_notes),
    'version', v_version
  );
end;
$function$;

-- begin_answer отдаёт условие злодея клиенту проверки, как format у сюрпризов.
CREATE OR REPLACE FUNCTION public.begin_answer(p_code text, p_player_token text, p_text text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'extensions'
AS $function$
declare
  v_room_id uuid;
  v_player public.players%rowtype;
  v_state public.game_states%rowtype;
  v_question public.questions%rowtype;
  v_secret public.question_secrets%rowtype;
  v_mode text;
  v_answer_id uuid;
  v_text text := left(coalesce(p_text, ''), 300);
  v_answerer uuid;
  v_new_version integer;
  v_curse jsonb;
begin
  v_room_id := public.room_id_by_code(p_code);
  if v_room_id is null then
    return jsonb_build_object('ok', false, 'error', 'room_not_found');
  end if;

  v_player := public.lookup_player(v_room_id, p_player_token);
  if v_player.id is null then
    return jsonb_build_object('ok', false, 'error', 'player_not_found');
  end if;

  select * into v_state from public.game_states where room_id = v_room_id for update;

  if v_state.phase = 'answering' and v_state.current_question_id is not null
     and v_state.deadline is not null and clock_timestamp() > v_state.deadline then
    select * into v_question from public.questions where id = v_state.current_question_id;
    v_answerer := case when v_question.special = 'cat' then v_question.assigned_player_id
                       else v_state.buzz_winner_player_id end;
    perform public.tick_room(v_room_id);
    if v_answerer = v_player.id then
      return jsonb_build_object('ok', false, 'error', 'answer_late', 'delta', -v_question.value);
    end if;
    return jsonb_build_object('ok', false, 'error', 'not_your_turn');
  end if;

  if v_state.phase = 'judging' and v_state.round < 3 then
    return jsonb_build_object('ok', false, 'error', 'already_answered');
  end if;
  if v_state.phase <> 'answering' or v_state.current_question_id is null then
    return jsonb_build_object('ok', false, 'error', 'bad_phase');
  end if;

  select * into v_question from public.questions where id = v_state.current_question_id;
  if v_question.special = 'cat' then
    if v_question.assigned_player_id is distinct from v_player.id then
      return jsonb_build_object('ok', false, 'error', 'not_your_turn');
    end if;
  elsif v_state.buzz_winner_player_id is distinct from v_player.id then
    return jsonb_build_object('ok', false, 'error', 'not_your_turn');
  end if;

  select * into v_secret from public.question_secrets where question_id = v_question.id;
  select host_mode into v_mode from public.rooms where id = v_room_id;
  select curse into v_curse from public.room_villain where room_id = v_room_id;

  select id into v_answer_id
  from public.answers
  where question_id = v_question.id and player_id = v_player.id;

  if v_answer_id is null then
    insert into public.answers (
      room_id, question_id, player_id, buzz_id, raw_text, normalized_text, verdict
    ) values (
      v_room_id,
      v_question.id,
      v_player.id,
      (
        select id from public.buzzes
        where question_id = v_question.id and player_id = v_player.id
        limit 1
      ),
      v_text,
      v_text,
      'pending'
    )
    returning id into v_answer_id;
  end if;

  update public.game_states
  set phase = 'judging',
      deadline = case when v_mode = 'bot' then clock_timestamp() + interval '30 seconds' else null end,
      version = version + 1,
      updated_at = clock_timestamp()
  where room_id = v_room_id and phase = 'answering'
  returning version into v_new_version;

  return jsonb_build_object(
    'ok', true,
    'kind', 'normal',
    'answer_id', v_answer_id,
    'player_id', v_player.id,
    'question_id', v_question.id,
    'raw_text', v_text,
    'expected', v_secret.answer,
    'variants', to_jsonb(v_secret.variants),
    'host_mode', v_mode,
    'value', v_question.value,
    'format', (
      select e.effect from public.room_effects e
      where e.room_id = v_room_id and e.player_id = v_player.id
        and e.status = 'active' and e.effect in ('caps', 'one_word')
      order by e.created_at
      limit 1
    ),
    'villain_curse', case
      when v_curse is not null
       and (v_curse->>'question_id')::uuid is not distinct from v_question.id
       and public.villain_applies(v_curse, v_player.id)
      then v_curse
      else null
    end,
    'version', v_new_version
  );
end;
$function$;

-- «Вместе»: условие проверяем по тексту ответа, очки крутим теми же множителями.
create or replace function public.together_begin(
  p_code text,
  p_player_token text,
  p_text text
) returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, extensions
as $$
declare
  v_room_id uuid;
  v_player public.players%rowtype;
  v_state public.game_states%rowtype;
  v_secret public.question_secrets%rowtype;
  v_mode text;
  v_answer_id uuid;
  v_verdict text;
  v_phase text;
  v_text text := left(btrim(coalesce(p_text, '')), 300);
  v_opened jsonb;
  v_curse jsonb;
begin
  if v_text = '' then
    return jsonb_build_object('ok', false, 'error', 'empty_answer');
  end if;

  v_room_id := public.room_id_by_code(p_code);
  if v_room_id is null then
    return jsonb_build_object('ok', false, 'error', 'room_not_found');
  end if;

  if (select play_mode from public.rooms where id = v_room_id) is distinct from 'together' then
    return jsonb_build_object('ok', false, 'error', 'bad_phase');
  end if;

  v_player := public.lookup_player(v_room_id, p_player_token);
  if v_player.id is null then
    return jsonb_build_object('ok', false, 'error', 'player_not_found');
  end if;
  if v_player.role <> 'player' then
    return jsonb_build_object('ok', false, 'error', 'spectators_cannot_buzz');
  end if;

  select phase into v_phase
  from public.game_states
  where room_id = v_room_id;

  if v_phase in ('buzzing', 'cat_pick') then
    v_opened := public.together_open(p_code, p_player_token);
    if coalesce((v_opened->>'ok')::boolean, false) is not true then
      return v_opened;
    end if;
  end if;

  select * into v_state
  from public.game_states
  where room_id = v_room_id
  for update;

  if v_state.phase <> 'answering' or v_state.current_question_id is null then
    return jsonb_build_object('ok', false, 'error', 'bad_phase');
  end if;

  if v_state.deadline is not null and clock_timestamp() > v_state.deadline then
    return jsonb_build_object('ok', false, 'error', 'too_late');
  end if;

  select verdict into v_verdict
  from public.answers
  where question_id = v_state.current_question_id
    and player_id = v_player.id;

  if v_verdict is not null and v_verdict <> 'pending' then
    return jsonb_build_object('ok', false, 'error', 'team_tried');
  end if;

  select * into v_secret
  from public.question_secrets
  where question_id = v_state.current_question_id;

  select host_mode into v_mode from public.rooms where id = v_room_id;
  select curse into v_curse from public.room_villain where room_id = v_room_id;

  if v_verdict is null then
    insert into public.answers (
      room_id, question_id, player_id, raw_text, normalized_text, verdict
    ) values (
      v_room_id, v_state.current_question_id, v_player.id, v_text, v_text, 'pending'
    )
    returning id into v_answer_id;
  else
    update public.answers
    set raw_text = v_text,
        normalized_text = v_text
    where question_id = v_state.current_question_id
      and player_id = v_player.id
    returning id into v_answer_id;
  end if;

  return jsonb_build_object(
    'ok', true,
    'kind', 'together',
    'answer_id', v_answer_id,
    'player_id', v_player.id,
    'question_id', v_state.current_question_id,
    'raw_text', v_text,
    'expected', v_secret.answer,
    'variants', to_jsonb(v_secret.variants),
    'host_mode', v_mode,
    'villain_curse', case
      when v_curse is not null
       and (v_curse->>'question_id')::uuid is not distinct from v_state.current_question_id
       and public.villain_applies(v_curse, v_player.id)
      then v_curse
      else null
    end
  );
end;
$$;

create or replace function public.together_resolve(
  p_code text,
  p_player_id uuid,
  p_correct boolean,
  p_method text
) returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, extensions
as $$
declare
  v_room public.rooms%rowtype;
  v_state public.game_states%rowtype;
  v_question public.questions%rowtype;
  v_answer text;
  v_method text;
  v_streak integer;
  v_mult integer;
  v_points integer;
  v_left integer;
  v_version integer;
  v_answer_id uuid;
  v_raw text;
  v_curse jsonb;
  v_rule jsonb;
begin
  v_method := case
    when p_method in ('exact', 'fuzzy', 'llm', 'host', 'format') then p_method
    else 'fuzzy'
  end;

  select * into v_room
  from public.rooms
  where code = upper(trim(coalesce(p_code, '')));

  if not found then
    return jsonb_build_object('ok', false, 'error', 'room_not_found');
  end if;
  if v_room.play_mode is distinct from 'together' then
    return jsonb_build_object('ok', false, 'error', 'bad_phase');
  end if;

  select * into v_state
  from public.game_states
  where room_id = v_room.id
  for update;

  select * into v_room from public.rooms where id = v_room.id;

  if v_state.current_question_id is null then
    return jsonb_build_object('ok', false, 'error', 'no_active_question');
  end if;

  select id, raw_text into v_answer_id, v_raw
  from public.answers
  where question_id = v_state.current_question_id
    and player_id = p_player_id;

  if v_state.phase not in ('answering', 'judging')
     or exists (
       select 1
       from public.questions q
       where q.id = v_state.current_question_id
         and q.status = 'answered'
     )
  then
    if v_answer_id is not null then
      update public.answers
      set verdict = case when p_correct then 'correct' else 'incorrect' end,
          points_delta = 0,
          method = v_method,
          suggestion_correct = p_correct
      where id = v_answer_id
        and verdict = 'pending';
    end if;
    return jsonb_build_object('ok', false, 'error', 'already_scored', 'revealed', true);
  end if;

  select * into v_question
  from public.questions
  where id = v_state.current_question_id
  for update;

  select s.answer into v_answer
  from public.question_secrets s
  where s.question_id = v_question.id;

  select curse, rule into v_curse, v_rule
  from public.room_villain
  where room_id = v_room.id;
  if v_curse is not null
     and (v_curse->>'question_id')::uuid is not distinct from v_question.id
     and public.villain_applies(v_curse, p_player_id)
     and not public.villain_curse_ok(v_curse->>'kind', v_curse->>'letter', v_raw) then
    p_correct := false;
    v_method := 'format';
  end if;

  if v_answer_id is null then
    insert into public.answers (
      room_id, question_id, player_id, raw_text, normalized_text,
      verdict, points_delta, method, suggestion_correct
    ) values (
      v_room.id, v_question.id, p_player_id, '', '',
      'pending', 0, v_method, p_correct
    )
    returning id into v_answer_id;
  end if;

  if p_correct then
    v_streak := v_room.team_streak + 1;
    v_mult := least(greatest(v_streak, 1), 3);
    v_points := v_question.value * v_mult;
    if public.villain_applies(v_curse, p_player_id) then
      if v_curse->>'kind' = 'half_points' then
        v_points := trunc(v_points / 2.0);
      elsif v_curse->>'kind' = 'double_points' then
        v_points := v_points * 2;
      end if;
    end if;
    if v_rule is not null and v_rule->>'kind' = 'double_next'
       and coalesce((v_rule->>'pending')::boolean, false) is not true then
      v_points := v_points * 2;
    end if;

    update public.players
    set score = score + v_points
    where id = p_player_id;

    update public.answers
    set verdict = 'correct',
        points_delta = v_points,
        method = v_method,
        suggestion_correct = true
    where id = v_answer_id;

    update public.rooms
    set team_score = team_score + v_points,
        team_streak = v_streak,
        team_best_streak = greatest(team_best_streak, v_streak),
        team_correct = team_correct + 1,
        team_played = team_played + 1
    where id = v_room.id;

    update public.questions set status = 'answered' where id = v_question.id;
    update public.game_states
    set phase = 'reveal',
        revealed_answer = v_answer,
        chooser_player_id = p_player_id,
        buzz_winner_player_id = null,
        deadline = clock_timestamp() + interval '4 seconds',
        version = version + 1,
        updated_at = clock_timestamp()
    where room_id = v_room.id
    returning version into v_version;

    return jsonb_build_object(
      'ok', true,
      'correct', true,
      'revealed', true,
      'points', v_points,
      'multiplier', v_mult,
      'streak', v_streak,
      'version', v_version
    );
  end if;

  update public.answers
  set verdict = 'incorrect',
      points_delta = 0,
      method = v_method,
      suggestion_correct = false
  where id = v_answer_id;

  select count(*) into v_left
  from public.players p
  where p.room_id = v_room.id
    and p.role = 'player'
    and not exists (
      select 1
      from public.answers a
      where a.question_id = v_question.id
        and a.player_id = p.id
        and a.verdict <> 'pending'
    );

  if v_left > 0 then
    update public.game_states
    set version = version + 1,
        updated_at = clock_timestamp()
    where room_id = v_room.id
    returning version into v_version;

    return jsonb_build_object(
      'ok', true,
      'correct', false,
      'revealed', false,
      'points', 0,
      'multiplier', 1,
      'version', v_version
    );
  end if;

  perform public.together_note_miss(v_room.id);

  update public.questions set status = 'answered' where id = v_question.id;
  update public.game_states
  set phase = 'reveal',
      revealed_answer = v_answer,
      buzz_winner_player_id = null,
      deadline = clock_timestamp() + interval '4 seconds',
      version = version + 1,
      updated_at = clock_timestamp()
  where room_id = v_room.id
  returning version into v_version;

  return jsonb_build_object(
    'ok', true,
    'correct', false,
    'revealed', true,
    'points', 0,
    'multiplier', 1,
    'streak', 0,
    'version', v_version
  );
end;
$$;

revoke all on function public.villain_sync(uuid) from public, anon, authenticated;
grant execute on function public.villain_sync(uuid) to service_role;
revoke all on function public.villain_curse_ok(text, text, text) from public, anon, authenticated;
grant execute on function public.villain_curse_ok(text, text, text) to service_role;

-- Внутренние security definer помощники злодея не должны быть доступны клиенту.
revoke all on function public.villain_say(uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.villain_say(uuid, text, text, text) to service_role;
revoke all on function public.villain_ensure(uuid) from public, anon, authenticated;
grant execute on function public.villain_ensure(uuid) to service_role;
revoke all on function public.villain_on_state() from public, anon, authenticated;

notify pgrst, 'reload schema';
