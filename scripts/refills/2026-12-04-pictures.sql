-- Пополнение картиночных заданий 04.12.2026: выкладка в банк ВЫКЛЮЧЕННЫМИ (enabled=false).
-- Включает Илья вручную на /admin/pictures.
-- Задания собраны вручную в scripts/refills/2026-12-04-manual-pictures.ts и прошли reviewDrafts
-- (35: ребусы 9, эмодзи 6, найди лишнее 5, фрагмент 5, размытое фото 5, логотипы 5;
--  отбракованы: все 7 логотипов-вордмарков первого захода (буквы названия) → заменены знаками без букв;
--  «Дюна» и «Кунг-фу Панда» — сиквел в variants → повтор с исправленными variants).
-- Применено эквивалентными запросами через PostgREST (service role): SUPABASE_ACCESS_TOKEN на боксе нет
-- (scripts/refills/2026-12-04-publish-pictures.ts).
begin;

insert into question_bank (category, prompt, answer, variants, kind, youtube_id, vk_url, image_url, start_seconds, end_seconds, curtain, audio_url, pack_id, value, picture, picture_spec, reveal_seconds, image_credit, image_license, image_page, enabled)
select category, prompt, answer, variants, kind, youtube_id, vk_url, image_url, start_seconds, end_seconds, coalesce(curtain,false), audio_url, pack_id, value, picture, picture_spec, reveal_seconds, image_credit, image_license, image_page, false
from pack_items where status='draft' and pack_id in (
  'db0ae0d9-6c69-4935-9c5e-f05e561d1dae',
  '6205d0fa-90f0-4dc0-a07d-c53a36737315',
  'c0b818a8-4972-4e26-a14f-331e66ea9179',
  '5ec60dbd-8e79-40ff-8b25-ca4e0a58e5b4',
  'f77eb7e0-7f11-4300-a5cb-63be6ea9df83',
  'b16e34cf-faeb-4800-93fa-0c4f1e3f879c',
  'e83f3111-392b-4250-b93e-d59c011aca20'
)
on conflict (category, prompt) do nothing;

update pack_items set status='approved' where status='draft' and pack_id in (
  'db0ae0d9-6c69-4935-9c5e-f05e561d1dae',
  '6205d0fa-90f0-4dc0-a07d-c53a36737315',
  'c0b818a8-4972-4e26-a14f-331e66ea9179',
  '5ec60dbd-8e79-40ff-8b25-ca4e0a58e5b4',
  'f77eb7e0-7f11-4300-a5cb-63be6ea9df83',
  'b16e34cf-faeb-4800-93fa-0c4f1e3f879c',
  'e83f3111-392b-4250-b93e-d59c011aca20'
);
update question_packs set status='approved' where id in (
  'db0ae0d9-6c69-4935-9c5e-f05e561d1dae',
  '6205d0fa-90f0-4dc0-a07d-c53a36737315',
  'c0b818a8-4972-4e26-a14f-331e66ea9179',
  '5ec60dbd-8e79-40ff-8b25-ca4e0a58e5b4',
  'f77eb7e0-7f11-4300-a5cb-63be6ea9df83',
  'b16e34cf-faeb-4800-93fa-0c4f1e3f879c',
  'e83f3111-392b-4250-b93e-d59c011aca20'
);
commit;
