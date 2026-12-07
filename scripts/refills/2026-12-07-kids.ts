/**
 * «Детский рисунок», 07.12.2026 (№ 134–140): наивные минималистичные рисунки
 * «как у ребёнка лет семи» по мотивам фильмов и мультфильмов — не дословные,
 * без текста, надписей, логотипов и копирования постеров. Рисуются встроенной
 * генерацией изображений бота (generateImage из bot/media), не платными API.
 *
 * Порядок:
 *   1. Нарисовать каждый пункт KIDS по полю draw (горизонтально, 4:3, белая
 *      бумага, цветные карандаши/фломастеры) и положить JPEG ~1024×768 в
 *      public/pictures/k/<file>.jpg — имя случайное и ответ не выдаёт.
 *   2. npx tsx --conditions=react-server scripts/refills/2026-12-07-kids.ts [--dry]
 *      — добавит в банк ВЫКЛЮЧЕННЫМИ (enabled=false) только те, у которых
 *      файл уже есть, и запишет SQL в scripts/refills/2026-12-07-kids.sql.
 *   Включает Илья на /admin/pictures (после выкладки картинок на сайт).
 */
import { existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { getServiceSupabase } from "@/lib/supabase/admin";

type Kid = { file: string; answer: string; variants: string[]; hint: string; value: number; draw: string };

const KIDS: Kid[] = [
  { file: "bec654da6867a6f6420d", answer: "Ёлки", variants: ["Елки", "Ёлки 1914"], hint: "фильм", value: 300,
    draw: "a big decorated New Year tree in a snowy city square at night, a little girl in a red coat holding a phone and looking at it, colourful garland lights, small houses with lit windows around, fireworks in the sky" },
  { file: "aac4b2e0a9043b955acf", answer: "Вонка", variants: ["Wonka"], hint: "фильм", value: 300,
    draw: "a young man in a long purple coat and a tall brown top hat holding a walking cane, standing in front of a little shop with chocolate bars and sweets in the window, a tiny orange man with green hair peeking from behind" },
  { file: "1c0cc06b2a4e011932fc", answer: "Лука", variants: ["Luca"], hint: "мультфильм", value: 300,
    draw: "two smiling boys with blue fish-scale skin and fins coming out of the sea next to a small colourful seaside Italian town, a red scooter Vespa on the pier, big sun" },
  { file: "f43b8013d394326f1ce3", answer: "Душа", variants: ["Soul"], hint: "мультфильм", value: 400,
    draw: "a thin man with glasses and a black hat playing a grand piano, above him floating a small round blue ghostly soul with a little green-blue cloud body among stars" },
  { file: "66e247e9d19a216c43ea", answer: "Элементарно", variants: ["Elemental"], hint: "мультфильм", value: 400,
    draw: "a girl made of bright orange fire and a tall boy made of clear blue water holding hands carefully in a big city with tall buildings, the fire girl's flame is gently glowing" },
  { file: "9c15b29ff0fe790e094a", answer: "Снежная королева", variants: ["Снежная королева 2012"], hint: "мультфильм", value: 200,
    draw: "a tall queen in a white and icy-blue dress with a sparkling crown standing in a palace made of ice crystals, a little girl and a boy in winter clothes looking at her, snowflakes everywhere" },
  { file: "751dfc9b87b52a65a734", answer: "Майор Гром: Чумной Доктор", variants: ["Майор Гром", "Чумной Доктор"], hint: "фильм", value: 400,
    draw: "a strong policeman in a brown flat cap and a leather jacket standing on a St Petersburg bridge at night, a mysterious figure in a long black coat and a bird-beak plague mask on the roof behind him, fire in the distance" },
];

const FIRST_NUMBER = 134;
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
    `-- «Детский рисунок», 07.12.2026 (№ ${rows[0]!.prompt.match(/№ (\d+)/)![1]}–…); ИИ-рисунки без текста и логотипов (встроенная генерация).`,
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
  writeFileSync(join(process.cwd(), "scripts/refills/2026-12-07-kids.sql"), sql);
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
