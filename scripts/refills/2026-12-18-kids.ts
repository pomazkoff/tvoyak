/**
 * «Детский рисунок», 18.12.2026 (№ 155–161): наивные минималистичные рисунки
 * «как у ребёнка лет семи» по мотивам фильмов и мультфильмов — не дословные,
 * без текста, надписей, логотипов и копирования постеров. Рисуются встроенной
 * генерацией изображений бота (GenerateImage), не платными API.
 *
 * Порядок:
 *   1. Нарисовать каждый пункт KIDS по полю draw (горизонтально, 4:3, белая
 *      бумага, цветные карандаши/фломастеры) и положить JPEG ~1024×768 в
 *      public/pictures/k/<file>.jpg — имя случайное и ответ не выдаёт.
 *   2. npx tsx --conditions=react-server scripts/refills/2026-12-18-kids.ts [--dry]
 *      — добавит в банк ВЫКЛЮЧЕННЫМИ (enabled=false) только те, у которых
 *      файл уже есть, и запишет SQL в scripts/refills/2026-12-18-kids.sql.
 *   Включает Илья на /admin/pictures (после выкладки картинок на сайт).
 */
import { existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { getServiceSupabase } from "@/lib/supabase/admin";

type Kid = { file: string; answer: string; variants: string[]; hint: string; value: number; draw: string };

const KIDS: Kid[] = [
  { file: "a4f91c28e7b30d5192a6", answer: "День сурка", variants: ["Groundhog Day"], hint: "фильм", value: 300,
    draw: "a cute brown groundhog popping out of a snowy burrow looking at its own shadow, a big round alarm clock next to it, snowflakes falling over a small cozy town square" },
  { file: "c83d71a50b9e42f168e3", answer: "Шоу Трумана", variants: ["The Truman Show"], hint: "фильм", value: 400,
    draw: "a small white sailboat gently bumping into a flat painted blue sky wall with fluffy white clouds, a narrow staircase climbing up to a small open door in the sky" },
  { file: "f19e4b62d80c37a541b9", answer: "Маска", variants: ["The Mask"], hint: "фильм", value: 200,
    draw: "a cheerful man in a bright yellow suit and yellow hat with a bright green smiling face dancing happily next to a small white and brown terrier dog, colorful musical notes floating in the air" },
  { file: "5b28a9d4e1f60c7384d2", answer: "Жизнь Пи", variants: ["Life of Pi"], hint: "фильм", value: 300,
    draw: "a small white lifeboat floating on a calm dark blue ocean under a starry sky, a boy sitting at one end of the boat and a big orange striped tiger sitting quietly at the other end" },
  { file: "9e70c3f21a4b85d603f8", answer: "Начало", variants: ["Inception"], hint: "фильм", value: 400,
    draw: "a tiny silver metal spinning top spinning on a wooden table while a whole city street with colorful houses and tiny cars bends upward into the sky like a folded sheet of paper" },
  { file: "3d64b8e9c20f51a796c1", answer: "Город героев", variants: ["Big Hero 6"], hint: "мультфильм", value: 300,
    draw: "a huge round white puffy inflatable robot with two tiny black eyes connected by a line giving a warm hug to a small boy in a red hoodie, a big red bridge and pink cherry blossom trees behind them" },
  { file: "7c15e8a34f9b20d685e4", answer: "Жил-был пёс", variants: ["Жил был пес", "Жил-был пес"], hint: "мультфильм", value: 200,
    draw: "an old shaggy brown village dog sitting under a wooden fence talking to a skinny grey wolf in deep winter snow, a small white hut with warm yellow windows and a bright moon in the dark blue sky" },
];

const FIRST_NUMBER = 155;
const CREDIT = "Рисунок нарисован ИИ для «Твояка»";
const LICENSE = "ИИ-рисунок (фан-арт)";

async function main() {
  const dry = process.argv.includes("--dry");
  const dir = join(process.cwd(), "public/pictures/k");
  const rows = KIDS.map((kid, index) => ({ kid, number: FIRST_NUMBER + index }))
    .filter(({ kid }) => {
      const ok = existsSync(join(dir, `${kid.file}.jpg`));
      if (!ok) console.log(`нет файла ${kid.file}.jpg — пропуск: ${kid.answer}`);
      return ok;
    })
    .map(({ kid, number }) => ({
      category: "Детский рисунок",
      prompt: `Детский рисунок № ${number}: ${kid.hint}.`,
      answer: kid.answer,
      variants: kid.variants,
      kind: "image",
      image_url: `/pictures/k/${kid.file}.jpg`,
      curtain: false,
      value: kid.value,
      picture: "kids",
      picture_spec: { effect: "blur" },
      reveal_seconds: 10,
      image_credit: CREDIT,
      image_license: LICENSE,
      image_page: null,
      enabled: false,
    }));
  if (!rows.length) return;
  const sql = [
    `-- «Детский рисунок», 18.12.2026 (№ ${rows[0]!.prompt.match(/№ (\d+)/)![1]}–…); ИИ-рисунки без текста и логотипов (встроенная генерация).`,
    "-- Аддитивно: задания ВЫКЛЮЧЕННЫМИ (enabled = false) — включает Илья на /admin/pictures.",
    "",
    "insert into public.question_bank (category, prompt, answer, variants, kind, image_url, curtain, value, picture, picture_spec, reveal_seconds, image_credit, image_license, image_page, enabled) values",
    rows
      .map((row) => {
        const esc = (value: string) => `'${value.replaceAll("'", "''")}'`;
        const variants = `array[${row.variants.map(esc).join(", ")}]::text[]`;
        return `  (${esc(row.category)}, ${esc(row.prompt)}, ${esc(row.answer)}, ${variants}, 'image', ${esc(row.image_url)}, false, ${row.value}, 'kids', '{"effect":"blur"}'::jsonb, 10, ${esc(CREDIT)}, ${esc(LICENSE)}, null, false)`;
      })
      .join(",\n"),
    "on conflict (category, prompt) do nothing;",
    "",
  ].join("\n");
  writeFileSync(join(process.cwd(), "scripts/refills/2026-12-18-kids.sql"), sql);
  if (dry) return console.log(sql);
  const { error } = await getServiceSupabase()
    .from("question_bank")
    .upsert(rows, { onConflict: "category,prompt", ignoreDuplicates: true });
  if (error) throw new Error(error.message);
  console.log(`в банк выключенными: +${rows.length}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
