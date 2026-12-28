-- «Кот в мешке»: случайные интерактивы вместо обычного вопроса.
-- Только добавления. Старые комнаты без колонки cat_bag живут как раньше.
-- На прод эту миграцию накатывает человек отдельно, не этот коммит.

alter table public.rooms add column if not exists cat_bag boolean;
grant select (cat_bag) on table public.rooms to anon, authenticated;

alter table public.questions
  add column if not exists cat_bag_skip boolean not null default false;

alter table public.game_states drop constraint if exists game_states_phase_check;
alter table public.game_states add constraint game_states_phase_check check (
  phase = any (array[
    'lobby', 'board', 'cat_pick', 'surprise', 'surprise_pick', 'question',
    'buzzing', 'answering', 'judging', 'reveal', 'wager', 'final_answer',
    'finished', 'cat_bag'
  ]::text[])
);

create table if not exists public.cat_bag_progress (
  room_id uuid primary key references public.rooms (id) on delete cascade,
  questions_since integer not null default 0,
  gap integer not null default 6,
  last_kind text,
  updated_at timestamptz not null default clock_timestamp()
);

create table if not exists public.cat_bag_runs (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null unique references public.rooms (id) on delete cascade,
  question_id uuid references public.questions (id) on delete set null,
  kind text not null,
  step text not null,
  public_state jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp()
);

create table if not exists public.cat_bag_secrets (
  run_id uuid primary key references public.cat_bag_runs (id) on delete cascade,
  payload jsonb not null default '{}'::jsonb
);

create table if not exists public.cat_bag_moves (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references public.cat_bag_runs (id) on delete cascade,
  room_id uuid not null references public.rooms (id) on delete cascade,
  player_id uuid not null references public.players (id) on delete cascade,
  kind text not null,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default clock_timestamp(),
  unique (run_id, player_id, kind)
);

create table if not exists public.cat_bag_strokes (
  run_id uuid not null references public.cat_bag_runs (id) on delete cascade,
  room_id uuid not null references public.rooms (id) on delete cascade,
  seq integer not null,
  points jsonb not null,
  primary key (run_id, seq)
);

alter table public.cat_bag_progress enable row level security;
alter table public.cat_bag_runs enable row level security;
alter table public.cat_bag_secrets enable row level security;
alter table public.cat_bag_moves enable row level security;
alter table public.cat_bag_strokes enable row level security;

drop policy if exists cat_bag_runs_select on public.cat_bag_runs;
create policy cat_bag_runs_select on public.cat_bag_runs for select using (true);

drop policy if exists cat_bag_strokes_select on public.cat_bag_strokes;
create policy cat_bag_strokes_select on public.cat_bag_strokes for select using (true);

revoke all on table public.cat_bag_progress from anon, authenticated;
revoke all on table public.cat_bag_secrets from anon, authenticated;
revoke all on table public.cat_bag_moves from anon, authenticated;
grant select on table public.cat_bag_runs, public.cat_bag_strokes
  to anon, authenticated, service_role;
grant all on table public.cat_bag_progress, public.cat_bag_runs,
  public.cat_bag_secrets, public.cat_bag_moves, public.cat_bag_strokes
  to service_role;

alter table public.cat_bag_runs replica identity full;
alter table public.cat_bag_strokes replica identity full;

-- Поле не показывает эталон клетки, которую съел сюрприз.
create or replace view public.question_board
with (security_barrier = true, security_invoker = false) as
 SELECT q.id,
    q.room_id,
    q.round,
    q.category,
    q.value,
    q.row_index,
    q.col_index,
    q.status,
        CASE
            WHEN q.status = 'hidden'::text THEN NULL::text
            ELSE q.prompt
        END AS prompt,
        CASE
            WHEN q.status = 'hidden'::text THEN NULL::text
            ELSE q.special
        END AS special,
        CASE
            WHEN q.status = 'hidden'::text THEN NULL::uuid
            ELSE q.assigned_player_id
        END AS assigned_player_id,
        CASE
            WHEN q.status = 'answered'::text AND coalesce(q.cat_bag_skip, false) THEN NULL::text
            WHEN q.status = 'answered'::text THEN s.answer
            ELSE NULL::text
        END AS revealed_answer,
        CASE
            WHEN q.status = 'hidden'::text THEN 'text'::text
            ELSE q.kind
        END AS kind,
        CASE
            WHEN q.status = 'hidden'::text THEN NULL::text
            ELSE q.youtube_id
        END AS youtube_id,
        CASE
            WHEN q.status = 'hidden'::text THEN NULL::text
            ELSE q.vk_url
        END AS vk_url,
        CASE
            WHEN q.status = 'hidden'::text THEN NULL::text
            ELSE q.rutube_url
        END AS rutube_url,
        CASE
            WHEN q.status = 'hidden'::text OR q.image_url IS NULL AND q.picture_spec IS NULL THEN NULL::text
            ELSE '/api/media/image/'::text || q.id::text
        END AS image_url,
        CASE
            WHEN q.status = 'hidden'::text THEN NULL::integer
            ELSE q.start_seconds
        END AS start_seconds,
        CASE
            WHEN q.status = 'hidden'::text THEN NULL::integer
            ELSE q.end_seconds
        END AS end_seconds,
        CASE
            WHEN q.status = 'hidden'::text THEN false
            ELSE q.curtain
        END AS curtain,
        CASE
            WHEN q.status = 'hidden'::text THEN NULL::text
            ELSE q.audio_url
        END AS audio_url,
        CASE
            WHEN q.status = 'hidden'::text THEN NULL::text
            ELSE q.picture
        END AS picture,
        CASE
            WHEN q.status = 'hidden'::text THEN NULL::jsonb
            ELSE q.picture_spec - 'parts'::text - 'lines'::text - 'base'::text - 'odd'::text
        END AS picture_fx,
        CASE
            WHEN q.status = 'hidden'::text THEN NULL::integer
            ELSE q.reveal_seconds
        END AS reveal_seconds,
        CASE
            WHEN q.status = 'hidden'::text THEN NULL::timestamp with time zone
            ELSE q.opened_at
        END AS opened_at,
        CASE
            WHEN q.status = 'hidden'::text THEN NULL::text
            ELSE q.image_license
        END AS image_license,
        CASE
            WHEN q.status = 'answered'::text THEN q.image_credit
            ELSE NULL::text
        END AS image_credit,
        CASE
            WHEN q.status = 'answered'::text THEN q.image_page
            ELSE NULL::text
        END AS image_page,
        CASE
            WHEN q.status = 'hidden'::text THEN NULL::integer
            ELSE q.vk_start_seconds
        END AS vk_start_seconds,
        CASE
            WHEN q.status = 'hidden'::text THEN NULL::integer
            ELSE q.vk_end_seconds
        END AS vk_end_seconds,
        CASE
            WHEN q.status = 'hidden'::text THEN NULL::text
            ELSE q.audio_fx
        END AS audio_fx,
        CASE
            WHEN q.status = 'hidden'::text THEN NULL::timestamp with time zone
            ELSE q.media_started_at
        END AS media_started_at
   FROM questions q
     LEFT JOIN question_secrets s ON s.question_id = q.id;

grant select on public.question_board to anon, authenticated, service_role;

notify pgrst, 'reload schema';
