-- Пополнение картиночных заданий 14.12.2026: выкладка в банк ВЫКЛЮЧЕННЫМИ (enabled=false).
-- Включает Илья вручную на /admin/pictures.
-- Задания собраны вручную в scripts/refills/2026-12-14-manual-pictures.ts и прошли reviewDrafts
-- (30: ребусы 6, эмодзи 6, найди лишнее 6, фрагмент 4, размытое фото 5, логотипы 3;
--  отбракованы: логотипы Messenger и Threads — бренды Meta).
-- Применено эквивалентными запросами через PostgREST (service role): SUPABASE_ACCESS_TOKEN на боксе нет
-- (scripts/refills/2026-12-14-publish-pictures.ts).
begin;

insert into question_bank (category, prompt, answer, variants, kind, youtube_id, vk_url, image_url, start_seconds, end_seconds, curtain, audio_url, pack_id, value, picture, picture_spec, reveal_seconds, image_credit, image_license, image_page, enabled)
select category, prompt, answer, variants, kind, youtube_id, vk_url, image_url, start_seconds, end_seconds, coalesce(curtain,false), audio_url, pack_id, value, picture, picture_spec, reveal_seconds, image_credit, image_license, image_page, false
from pack_items where status='draft' and pack_id in (
  '014092a4-9fa9-4a5a-b697-2d213417bda0',
  '9c880147-6f4c-48bc-8d66-6723a47b152e',
  '482fa924-8813-426c-bbd7-9e54c7978311',
  '508d3695-17d6-4e80-b5ba-505c0e35c2e6',
  '2fc6a13b-4c87-4a00-9b59-09f3cad17f5b',
  'e8b0f4c3-d984-4765-a578-57aebbc6563f',
  '06fded61-fdbf-463d-a373-47dd37321d7b'
)
on conflict (category, prompt) do nothing;

update pack_items set status='approved' where status='draft' and pack_id in (
  '014092a4-9fa9-4a5a-b697-2d213417bda0',
  '9c880147-6f4c-48bc-8d66-6723a47b152e',
  '482fa924-8813-426c-bbd7-9e54c7978311',
  '508d3695-17d6-4e80-b5ba-505c0e35c2e6',
  '2fc6a13b-4c87-4a00-9b59-09f3cad17f5b',
  'e8b0f4c3-d984-4765-a578-57aebbc6563f',
  '06fded61-fdbf-463d-a373-47dd37321d7b'
);
update question_packs set status='approved' where id in (
  '014092a4-9fa9-4a5a-b697-2d213417bda0',
  '9c880147-6f4c-48bc-8d66-6723a47b152e',
  '482fa924-8813-426c-bbd7-9e54c7978311',
  '508d3695-17d6-4e80-b5ba-505c0e35c2e6',
  '2fc6a13b-4c87-4a00-9b59-09f3cad17f5b',
  'e8b0f4c3-d984-4765-a578-57aebbc6563f',
  '06fded61-fdbf-463d-a373-47dd37321d7b'
);
commit;
