/**
 * «Детский рисунок», 11.12.2026 (№ 141–147): наивные минималистичные рисунки
 * «как у ребёнка лет семи» по мотивам фильмов и мультфильмов — не дословные,
 * без текста, надписей, логотипов и копирования постеров. Рисуются встроенной
 * генерацией изображений бота (generateImage из bot/media), не платными API.
 *
 * Порядок:
 *   1. Нарисовать каждый пункт KIDS по полю draw (горизонтально, 4:3, белая
 *      бумага, цветные карандаши/фломастеры) и положить JPEG ~1024×768 в
 *      public/pictures/k/<file>.jpg — имя случайное и ответ не выдаёт.
 *   2. npx tsx --conditions=react-server scripts/refills/2026-12-11-kids.ts [--dry]
 *      — добавит в банк ВЫКЛЮЧЕННЫМИ (enabled=false) только те, у которых
 *      файл уже есть, и запишет SQL в scripts/refills/2026-12-11-kids.sql.
 *   Включает Илья на /admin/pictures (после выкладки картинок на сайт).
 */
import { existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { getServiceSupabase } from "@/lib/supabase/admin";

type Kid = { file: string; answer: string; variants: string[]; hint: string; value: number; draw: string };

const KIDS: Kid[] = [
  { file: "540a386466feb2d28cc7", answer: "Голодные игры", variants: ["Голодные игры: Рассвет жатвы", "The Hunger Games"], hint: "фильм", value: 300,
    draw: "a brave girl with a long side braid holding a wooden bow and arrow in a forest, a small golden bird pin on her jacket, a big crowd and tall screens far away behind the trees" },
  { file: "5a29dc91f3ed39abee7b", answer: "Маленький принц", variants: ["Le Petit Prince", "The Little Prince"], hint: "мультфильм", value: 300,
    draw: "a small boy with yellow hair and a long scarf standing on a tiny round planet with one red rose under a glass dome, a fox sitting next to him, little volcanoes and stars around" },
  { file: "12471091d0a23ec69c37", answer: "Миньоны", variants: ["Minions"], hint: "мультфильм", value: 200,
    draw: "three small round yellow creatures with big goggles and blue overalls, one with one eye and two with two eyes, holding a banana and laughing, a big city in the background" },
  { file: "240902b60434b7ef48c8", answer: "Охотники за привидениями", variants: ["Ghostbusters"], hint: "фильм", value: 400,
    draw: "four people in beige jumpsuits with big backpacks and long beams catching a green slimy floating ghost in a city street, an old white car with a red light on the roof parked nearby, a giant white marshmallow man far behind the buildings" },
  { file: "a049bff06bb117455c55", answer: "Мстители", variants: ["The Avengers", "Мстители: Финал", "Avengers"], hint: "фильм", value: 300,
    draw: "a group of heroes standing together on a city street: a man in red and gold iron armour, a man with a round shield with a star, a big green strong man, a man with a hammer and red cape, a woman in black, a man with a bow" },
  { file: "8aa0c23624c568bd5cdf", answer: "Пингвины Мадагаскара", variants: ["Penguins of Madagascar", "Пингвины из Мадагаскара"], hint: "мультфильм", value: 400,
    draw: "four penguins standing in a row like secret agents, one flat-headed leader saluting, one tall with a clipboard, one small and chubby smiling, one with a scar, a small airplane and a map behind them" },
  { file: "736be19e6ac27a5182de", answer: "Лунтик", variants: ["Лунтик и его друзья"], hint: "мультфильм", value: 200,
    draw: "a small purple round creature with big ears and antennae sitting on the grass in a meadow with flowers, a big round moon in the sky, a little caterpillar and a bee next to him" },
];

const FIRST_NUMBER = 141;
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
    `-- «Детский рисунок», 11.12.2026 (№ ${rows[0]!.prompt.match(/№ (\d+)/)![1]}–…); ИИ-рисунки без текста и логотипов (встроенная генерация).`,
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
  writeFileSync(join(process.cwd(), "scripts/refills/2026-12-11-kids.sql"), sql);
  if (dry) return console.log(sql);
  const { error } = await getServiceSupabase()
    .from("question_bank")
    .upsert(rows, { onConflict: "category,prompt", ignoreDuplicates: true });
  if (error) throw new Error(error.message);
  console.log(`добавлено выключенными: ${rows.length}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
