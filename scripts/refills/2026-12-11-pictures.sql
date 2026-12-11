-- Пополнение картиночных заданий 11.12.2026: выкладка в банк ВЫКЛЮЧЕННЫМИ (enabled=false).
-- Включает Илья вручную на /admin/pictures.
-- Задания собраны вручную в scripts/refills/2026-12-11-manual-pictures.ts и прошли reviewDrafts
-- (30: ребусы 6, эмодзи 6, найди лишнее 6, фрагмент 5, размытое фото 5, логотипы 2;
--  отбракованы: логотипы Pinterest, Gmail, Mastodon — на знаке буква названия).
-- Применено эквивалентными запросами через PostgREST (service role): SUPABASE_ACCESS_TOKEN на боксе нет
-- (scripts/refills/2026-12-11-publish-pictures.ts).
begin;

insert into question_bank (category, prompt, answer, variants, kind, youtube_id, vk_url, image_url, start_seconds, end_seconds, curtain, audio_url, pack_id, value, picture, picture_spec, reveal_seconds, image_credit, image_license, image_page, enabled)
select category, prompt, answer, variants, kind, youtube_id, vk_url, image_url, start_seconds, end_seconds, coalesce(curtain,false), audio_url, pack_id, value, picture, picture_spec, reveal_seconds, image_credit, image_license, image_page, false
from pack_items where status='draft' and pack_id in (
  '17435a74-53b1-4979-ad72-18c7017c2542',
  '95fa99f3-7de2-4a17-8e90-0bda1bb4bbb4',
  'fdcdc126-d59f-4002-b91c-2dfb4f77e75d',
  '1993749c-c299-485f-b3ee-5748ccea591b',
  '7d4fb745-8d91-4dba-8f8a-efe9ec3b9797',
  '6a211a22-a540-4c22-9406-2784df93aaa4',
  'c9507fcd-da8b-46c1-b2db-b84ba0d0af83'
)
on conflict (category, prompt) do nothing;

update pack_items set status='approved' where status='draft' and pack_id in (
  '17435a74-53b1-4979-ad72-18c7017c2542',
  '95fa99f3-7de2-4a17-8e90-0bda1bb4bbb4',
  'fdcdc126-d59f-4002-b91c-2dfb4f77e75d',
  '1993749c-c299-485f-b3ee-5748ccea591b',
  '7d4fb745-8d91-4dba-8f8a-efe9ec3b9797',
  '6a211a22-a540-4c22-9406-2784df93aaa4',
  'c9507fcd-da8b-46c1-b2db-b84ba0d0af83'
);
update question_packs set status='approved' where id in (
  '17435a74-53b1-4979-ad72-18c7017c2542',
  '95fa99f3-7de2-4a17-8e90-0bda1bb4bbb4',
  'fdcdc126-d59f-4002-b91c-2dfb4f77e75d',
  '1993749c-c299-485f-b3ee-5748ccea591b',
  '7d4fb745-8d91-4dba-8f8a-efe9ec3b9797',
  '6a211a22-a540-4c22-9406-2784df93aaa4',
  'c9507fcd-da8b-46c1-b2db-b84ba0d0af83'
);
commit;
