/**
 * «Детский рисунок», 21.12.2026 (№ 162–168): наивные минималистичные рисунки
 * «как у ребёнка лет семи» по мотивам фильмов и мультфильмов — не дословные,
 * без текста, надписей, логотипов и копирования постеров. Рисуются встроенной
 * генерацией изображений бота (GenerateImage), не платными API.
 *
 * Порядок:
 *   1. Нарисовать каждый пункт KIDS по полю draw (горизонтально, 4:3, белая
 *      бумага, цветные карандаши/фломастеры) и положить JPEG ~1024×768 в
 *      public/pictures/k/<file>.jpg — имя случайное и ответ не выдаёт.
 *   2. npx tsx --conditions=react-server scripts/refills/2026-12-21-kids.ts [--dry]
 *      — добавит в банк ВЫКЛЮЧЕННЫМИ (enabled=false) только те, у которых
 *      файл уже есть, и запишет SQL в scripts/refills/2026-12-21-kids.sql.
 *   Включает Илья на /admin/pictures (после выкладки картинок на сайт).
 */
import { existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { getServiceSupabase } from "@/lib/supabase/admin";

type Kid = { file: string; answer: string; variants: string[]; hint: string; value: number; draw: string };

const KIDS: Kid[] = [
  { file: "e7a1c4b8d2f903e56a12", answer: "Изгой", variants: ["Cast Away"], hint: "фильм", value: 300,
    draw: "a tiny sandy tropical island with one crooked green palm tree and a small raft made of wooden logs, a bearded man sitting by a little campfire next to a round white volleyball with a smiling red handprint face on it, simple blue ocean waves all around" },
  { file: "b3f8d20a9e41c7568f04", answer: "Эдвард Руки-ножницы", variants: ["Эдвард руки ножницы", "Edward Scissorhands"], hint: "фильм", value: 300,
    draw: "a shy pale boy with wild messy black hair and big silver scissors instead of hands trimming a tall green garden hedge into the shape of a friendly dinosaur, cute pastel-colored suburban houses in the background" },
  { file: "4c9e71b3a50d82f61e39", answer: "Индиана Джонс", variants: ["Indiana Jones", "Индиана Джонс: В поисках утраченного ковчега"], hint: "фильм", value: 200,
    draw: "an adventurer wearing a brown fedora hat and holding a coiled brown whip running fast through a grey stone cave away from a giant round rolling rock boulder, a tiny shiny golden idol on a stone pedestal behind" },
  { file: "8a2f60d4c91e37b508a1", answer: "Люди в чёрном", variants: ["Люди в черном", "Men in Black", "MIB"], hint: "фильм", value: 300,
    draw: "two tall figures in black suits and dark sunglasses holding up a tiny silver pen shining a bright red flash of light, while a cute little green alien with antennae peeks out from behind a yellow taxi cab" },
  { file: "1f5b83e9c04a72d63b78", answer: "Коралина в Стране Кошмаров", variants: ["Коралина", "Coraline"], hint: "мультфильм", value: 400,
    draw: "a little girl with short blue hair in a bright yellow raincoat and yellow rain boots holding a small black key in front of a tiny secret arched door on a patterned wall, a sleek black cat sitting beside her and two round black sewing buttons floating nearby" },
  { file: "6d0a49f2e81c53b729c5", answer: "Служебный роман", variants: ["Office Romance"], hint: "фильм", value: 300,
    draw: "a shy man in glasses carefully carrying a huge heavy white stone winged horse statue down a staircase while a strict woman in big round glasses watches with a surprised smile, two big green potted office plants nearby" },
  { file: "9b7e25a1d40f86c314e7", answer: "Черепашки-ниндзя", variants: ["Черепашки ниндзя", "Teenage Mutant Ninja Turtles", "TMNT"], hint: "мультфильм", value: 200,
    draw: "four happy green turtles wearing colorful eye masks in blue, red, orange, and purple sitting happily around an open square pizza box sharing cheesy pepperoni pizza slices next to a round grey street manhole cover" },
];

const FIRST_NUMBER = 162;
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
    `-- «Детский рисунок», 21.12.2026 (№ ${rows[0]!.prompt.match(/№ (\d+)/)![1]}–${FIRST_NUMBER + rows.length - 1}); ИИ-рисунки без текста и логотипов (встроенная генерация).`,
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
  writeFileSync(join(process.cwd(), "scripts/refills/2026-12-21-kids.sql"), sql);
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
