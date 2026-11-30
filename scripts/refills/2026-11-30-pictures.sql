-- Пополнение картиночных заданий 30.11.2026: выкладка в банк ВЫКЛЮЧЕННЫМИ (enabled=false).
-- Включает Илья вручную на /admin/pictures.
-- Задания собраны вручную в scripts/refills/2026-11-30-manual-pictures.ts и прошли reviewDrafts
-- (30: ребусы 6, эмодзи 6, найди лишнее 4, фрагмент 4, размытое фото 4, логотипы 6;
--  отбракованы и заменены: «Попугай» — «Ara» в имени файла, затем сужение ответа факт-чекером → «Броненосец»;
--  Google — «утечка» по имени файла → eBay).
-- Применено эквивалентными запросами через PostgREST (service role): SUPABASE_ACCESS_TOKEN на боксе нет
-- (scripts/refills/2026-11-30-publish-pictures.ts).
begin;

insert into question_bank (category, prompt, answer, variants, kind, youtube_id, vk_url, image_url, start_seconds, end_seconds, curtain, audio_url, pack_id, value, picture, picture_spec, reveal_seconds, image_credit, image_license, image_page, enabled)
select category, prompt, answer, variants, kind, youtube_id, vk_url, image_url, start_seconds, end_seconds, coalesce(curtain,false), audio_url, pack_id, value, picture, picture_spec, reveal_seconds, image_credit, image_license, image_page, false
from pack_items where status='draft' and pack_id in (
  'c308ca40-94e0-4395-a731-3db87bd5efcd',
  '268ed4d1-6151-4260-933e-709ab4cdb037',
  'f46f9c9d-d1df-445e-9a9b-7157e658ae09',
  '94b2ee10-c523-453f-b8c6-1cc65c7b0c5c',
  '5a145ffd-9d24-4abe-8c2a-079d74a214ca',
  '6c5f941b-06a4-4e8f-a150-9f62a9b2f1c2',
  '3291a5fe-57c3-4f91-b93f-f8312cf70e00',
  '0bf6a663-a65f-40d6-b05b-55f5aa026c5a'
)
on conflict (category, prompt) do nothing;

update pack_items set status='approved' where status='draft' and pack_id in (
  'c308ca40-94e0-4395-a731-3db87bd5efcd',
  '268ed4d1-6151-4260-933e-709ab4cdb037',
  'f46f9c9d-d1df-445e-9a9b-7157e658ae09',
  '94b2ee10-c523-453f-b8c6-1cc65c7b0c5c',
  '5a145ffd-9d24-4abe-8c2a-079d74a214ca',
  '6c5f941b-06a4-4e8f-a150-9f62a9b2f1c2',
  '3291a5fe-57c3-4f91-b93f-f8312cf70e00',
  '0bf6a663-a65f-40d6-b05b-55f5aa026c5a'
);
update question_packs set status='approved' where id in (
  'c308ca40-94e0-4395-a731-3db87bd5efcd',
  '268ed4d1-6151-4260-933e-709ab4cdb037',
  'f46f9c9d-d1df-445e-9a9b-7157e658ae09',
  '94b2ee10-c523-453f-b8c6-1cc65c7b0c5c',
  '5a145ffd-9d24-4abe-8c2a-079d74a214ca',
  '6c5f941b-06a4-4e8f-a150-9f62a9b2f1c2',
  '3291a5fe-57c3-4f91-b93f-f8312cf70e00',
  '0bf6a663-a65f-40d6-b05b-55f5aa026c5a'
);
commit;
