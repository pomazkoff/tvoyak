-- «Детский рисунок», 07.12.2026 (№ 134–…); ИИ-рисунки без текста и логотипов (встроенная генерация).
-- Аддитивно: задания ВЫКЛЮЧЕННЫМИ (enabled = false) — включает Илья на /admin/pictures.

insert into public.question_bank (category, prompt, answer, variants, kind, image_url, curtain, value, picture, picture_spec, reveal_seconds, image_credit, image_license, image_page, enabled) values
  ('Детский рисунок', 'Детский рисунок № 134: фильм.', 'Ёлки', array['Елки', 'Ёлки 1914']::text[], 'image', '/pictures/k/bec654da6867a6f6420d.jpg', false, 300, 'kids', '{"effect":"blur"}'::jsonb, 10, 'Рисунок нарисован ИИ для «Твояка»', 'ИИ-рисунок (фан-арт)', null, false),
  ('Детский рисунок', 'Детский рисунок № 135: фильм.', 'Вонка', array['Wonka']::text[], 'image', '/pictures/k/aac4b2e0a9043b955acf.jpg', false, 300, 'kids', '{"effect":"blur"}'::jsonb, 10, 'Рисунок нарисован ИИ для «Твояка»', 'ИИ-рисунок (фан-арт)', null, false),
  ('Детский рисунок', 'Детский рисунок № 136: мультфильм.', 'Лука', array['Luca']::text[], 'image', '/pictures/k/1c0cc06b2a4e011932fc.jpg', false, 300, 'kids', '{"effect":"blur"}'::jsonb, 10, 'Рисунок нарисован ИИ для «Твояка»', 'ИИ-рисунок (фан-арт)', null, false),
  ('Детский рисунок', 'Детский рисунок № 137: мультфильм.', 'Душа', array['Soul']::text[], 'image', '/pictures/k/f43b8013d394326f1ce3.jpg', false, 400, 'kids', '{"effect":"blur"}'::jsonb, 10, 'Рисунок нарисован ИИ для «Твояка»', 'ИИ-рисунок (фан-арт)', null, false),
  ('Детский рисунок', 'Детский рисунок № 138: мультфильм.', 'Элементарно', array['Elemental']::text[], 'image', '/pictures/k/66e247e9d19a216c43ea.jpg', false, 400, 'kids', '{"effect":"blur"}'::jsonb, 10, 'Рисунок нарисован ИИ для «Твояка»', 'ИИ-рисунок (фан-арт)', null, false),
  ('Детский рисунок', 'Детский рисунок № 139: мультфильм.', 'Снежная королева', array['Снежная королева 2012']::text[], 'image', '/pictures/k/9c15b29ff0fe790e094a.jpg', false, 200, 'kids', '{"effect":"blur"}'::jsonb, 10, 'Рисунок нарисован ИИ для «Твояка»', 'ИИ-рисунок (фан-арт)', null, false),
  ('Детский рисунок', 'Детский рисунок № 140: фильм.', 'Майор Гром: Чумной Доктор', array['Майор Гром', 'Чумной Доктор']::text[], 'image', '/pictures/k/751dfc9b87b52a65a734.jpg', false, 400, 'kids', '{"effect":"blur"}'::jsonb, 10, 'Рисунок нарисован ИИ для «Твояка»', 'ИИ-рисунок (фан-арт)', null, false)
on conflict (category, prompt) do nothing;
