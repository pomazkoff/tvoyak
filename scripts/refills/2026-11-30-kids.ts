/**
 * «Детский рисунок», 30.11.2026 (№ 120–126): наивные минималистичные рисунки
 * «как у ребёнка лет семи» по мотивам фильмов и мультфильмов — не дословные,
 * без текста, надписей, логотипов и копирования постеров. Рисуются встроенной
 * генерацией изображений бота (generateImage из bot/media), не платными API.
 *
 * Порядок:
 *   1. Нарисовать каждый пункт KIDS по полю draw (горизонтально, 4:3, белая
 *      бумага, цветные карандаши/фломастеры) и положить JPEG ~1024×768 в
 *      public/pictures/k/<file>.jpg — имя случайное и ответ не выдаёт.
 *   2. npx tsx --conditions=react-server scripts/refills/2026-11-30-kids.ts [--dry]
 *      — добавит в банк ВЫКЛЮЧЕННЫМИ (enabled=false) только те, у которых
 *      файл уже есть, и запишет SQL в scripts/refills/2026-11-30-kids.sql.
 *   Включает Илья на /admin/pictures (после выкладки картинок на сайт).
 */
import { existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { getServiceSupabase } from "@/lib/supabase/admin";

type Kid = { file: string; answer: string; variants: string[]; hint: string; value: number; draw: string };

const KIDS: Kid[] = [
  { file: "16225b2eb47595038737", answer: "Интерстеллар", variants: ["Interstellar"], hint: "фильм", value: 400,
    draw: "an astronaut in a white spacesuit floating in space next to a huge black hole with a glowing orange ring, a tiny farmhouse and a cornfield far below" },
  { file: "e411d30dc976c03539e5", answer: "Ходячий замок", variants: ["Ходячий замок Хаула", "Howl's Moving Castle"], hint: "мультфильм", value: 400,
    draw: "a funny messy castle made of chimneys and towers walking on four chicken legs across a green hill, a small grey-haired old lady and a little fire spirit watching" },
  { file: "bf0187dd3509f44a0534", answer: "Вольт", variants: ["Bolt"], hint: "мультфильм", value: 300,
    draw: "a small white dog with a black lightning bolt drawn on its side running fast, a little hamster in a plastic ball rolling next to it on a road" },
  { file: "a24e016505c868533d8f", answer: "Рио", variants: ["Rio"], hint: "мультфильм", value: 300,
    draw: "two blue parrots flying over a sunny city with a big mountain and colourful carnival dancers below, a toucan nearby" },
  { file: "1c80b555d2b637ad3bd8", answer: "Ральф", variants: ["Ральф, ломающий интернет", "Wreck-It Ralph", "Ральф против интернета"], hint: "мультфильм", value: 300,
    draw: "a big clumsy man with huge fists standing on top of a broken brick building, a little girl with candy in her hair racing in a car made of cookies" },
  { file: "67d38150e070c6054938", answer: "Иван Царевич и Серый Волк", variants: ["Иван Царевич и Серый волк"], hint: "мультфильм", value: 300,
    draw: "a young prince in a red caftan riding on the back of a big grey wolf through a dark fairy-tale forest, a golden bird in a cage" },
  { file: "4bc232b218fd4b2d9625", answer: "Мегамозг", variants: ["Megamind"], hint: "мультфильм", value: 300,
    draw: "a blue alien with an enormous bald head and a black cape laughing, a little fish in a robot body standing next to him" },
];

const FIRST_NUMBER = 120;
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
    `-- «Детский рисунок», 30.11.2026 (№ ${rows[0]!.prompt.match(/№ (\d+)/)![1]}–…); ИИ-рисунки без текста и логотипов (встроенная генерация).`,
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
  writeFileSync(join(process.cwd(), "scripts/refills/2026-11-30-kids.sql"), sql);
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
