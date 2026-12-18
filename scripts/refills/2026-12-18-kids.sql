-- «Детский рисунок», 18.12.2026 (№ 155–…); ИИ-рисунки без текста и логотипов (встроенная генерация).
-- Аддитивно: задания ВЫКЛЮЧЕННЫМИ (enabled = false) — включает Илья на /admin/pictures.

insert into public.question_bank (category, prompt, answer, variants, kind, image_url, curtain, value, picture, picture_spec, reveal_seconds, image_credit, image_license, image_page, enabled) values
  ('Детский рисунок', 'Детский рисунок № 155: фильм.', 'День сурка', array['Groundhog Day']::text[], 'image', '/pictures/k/a4f91c28e7b30d5192a6.jpg', false, 300, 'kids', '{"effect":"blur"}'::jsonb, 10, 'Рисунок нарисован ИИ для «Твояка»', 'ИИ-рисунок (фан-арт)', null, false),
  ('Детский рисунок', 'Детский рисунок № 156: фильм.', 'Шоу Трумана', array['The Truman Show']::text[], 'image', '/pictures/k/c83d71a50b9e42f168e3.jpg', false, 400, 'kids', '{"effect":"blur"}'::jsonb, 10, 'Рисунок нарисован ИИ для «Твояка»', 'ИИ-рисунок (фан-арт)', null, false),
  ('Детский рисунок', 'Детский рисунок № 157: фильм.', 'Маска', array['The Mask']::text[], 'image', '/pictures/k/f19e4b62d80c37a541b9.jpg', false, 200, 'kids', '{"effect":"blur"}'::jsonb, 10, 'Рисунок нарисован ИИ для «Твояка»', 'ИИ-рисунок (фан-арт)', null, false),
  ('Детский рисунок', 'Детский рисунок № 158: фильм.', 'Жизнь Пи', array['Life of Pi']::text[], 'image', '/pictures/k/5b28a9d4e1f60c7384d2.jpg', false, 300, 'kids', '{"effect":"blur"}'::jsonb, 10, 'Рисунок нарисован ИИ для «Твояка»', 'ИИ-рисунок (фан-арт)', null, false),
  ('Детский рисунок', 'Детский рисунок № 159: фильм.', 'Начало', array['Inception']::text[], 'image', '/pictures/k/9e70c3f21a4b85d603f8.jpg', false, 400, 'kids', '{"effect":"blur"}'::jsonb, 10, 'Рисунок нарисован ИИ для «Твояка»', 'ИИ-рисунок (фан-арт)', null, false),
  ('Детский рисунок', 'Детский рисунок № 160: мультфильм.', 'Город героев', array['Big Hero 6']::text[], 'image', '/pictures/k/3d64b8e9c20f51a796c1.jpg', false, 300, 'kids', '{"effect":"blur"}'::jsonb, 10, 'Рисунок нарисован ИИ для «Твояка»', 'ИИ-рисунок (фан-арт)', null, false),
  ('Детский рисунок', 'Детский рисунок № 161: мультфильм.', 'Жил-был пёс', array['Жил был пес', 'Жил-был пес']::text[], 'image', '/pictures/k/7c15e8a34f9b20d685e4.jpg', false, 200, 'kids', '{"effect":"blur"}'::jsonb, 10, 'Рисунок нарисован ИИ для «Твояка»', 'ИИ-рисунок (фан-арт)', null, false)
on conflict (category, prompt) do nothing;
