-- Пополнение картиночных заданий 07.12.2026: выкладка в банк ВЫКЛЮЧЕННЫМИ (enabled=false).
-- Включает Илья вручную на /admin/pictures.
-- Задания собраны вручную в scripts/refills/2026-12-07-manual-pictures.ts и прошли reviewDrafts
-- (30: ребусы 6, эмодзи 6, найди лишнее 6, фрагмент 5, размытое фото 5, логотипы 2;
--  отбракованы: логотипы Threads и Messenger — бренды Meta; вордмарки Subaru/Opel/Huawei — ещё на контактном листе).
-- Применено эквивалентными запросами через PostgREST (service role): SUPABASE_ACCESS_TOKEN на боксе нет
-- (scripts/refills/2026-12-07-publish-pictures.ts).
begin;

insert into question_bank (category, prompt, answer, variants, kind, youtube_id, vk_url, image_url, start_seconds, end_seconds, curtain, audio_url, pack_id, value, picture, picture_spec, reveal_seconds, image_credit, image_license, image_page, enabled)
select category, prompt, answer, variants, kind, youtube_id, vk_url, image_url, start_seconds, end_seconds, coalesce(curtain,false), audio_url, pack_id, value, picture, picture_spec, reveal_seconds, image_credit, image_license, image_page, false
from pack_items where status='draft' and pack_id in (
  'ee15c587-2149-411f-a2dd-59f38f054377',
  '79830c25-7a6b-48d3-9748-f958e0606662',
  'ec5c20a1-13dd-47c3-bb97-59f518b04c4e',
  '193f06d2-8668-4907-a8a7-1a0d7aba8a77',
  'b2b32536-7a57-4b70-be4c-2d3acc80cff0',
  '9d3f2eb2-276d-460f-9154-b9c831ac68d7'
)
on conflict (category, prompt) do nothing;

update pack_items set status='approved' where status='draft' and pack_id in (
  'ee15c587-2149-411f-a2dd-59f38f054377',
  '79830c25-7a6b-48d3-9748-f958e0606662',
  'ec5c20a1-13dd-47c3-bb97-59f518b04c4e',
  '193f06d2-8668-4907-a8a7-1a0d7aba8a77',
  'b2b32536-7a57-4b70-be4c-2d3acc80cff0',
  '9d3f2eb2-276d-460f-9154-b9c831ac68d7'
);
update question_packs set status='approved' where id in (
  'ee15c587-2149-411f-a2dd-59f38f054377',
  '79830c25-7a6b-48d3-9748-f958e0606662',
  'ec5c20a1-13dd-47c3-bb97-59f518b04c4e',
  '193f06d2-8668-4907-a8a7-1a0d7aba8a77',
  'b2b32536-7a57-4b70-be4c-2d3acc80cff0',
  '9d3f2eb2-276d-460f-9154-b9c831ac68d7'
);
commit;
