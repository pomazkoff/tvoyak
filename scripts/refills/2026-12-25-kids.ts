/**
 * «Детский рисунок», 25.12.2026 (№ 169–175): наивные минималистичные рисунки
 * «как у ребёнка лет семи» по мотивам фильмов и мультфильмов — не дословные,
 * без текста, надписей, логотипов и копирования постеров. Рисуются встроенной
 * генерацией изображений бота (GenerateImage), не платными API.
 *
 * Порядок:
 *   1. Нарисовать каждый пункт KIDS по полю draw (горизонтально, 4:3, белая
 *      бумага, цветные карандаши/фломастеры) и положить JPEG ~1024×768 в
 *      public/pictures/k/<file>.jpg — имя случайное и ответ не выдаёт.
 *   2. npx tsx --conditions=react-server scripts/refills/2026-12-25-kids.ts [--dry]
 *      — добавит в банк ВЫКЛЮЧЕННЫМИ (enabled=false) только те, у которых
 *      файл уже есть, и запишет SQL в scripts/refills/2026-12-25-kids.sql.
 *   Включает Илья на /admin/pictures (после выкладки картинок на сайт).
 */
import { existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { getServiceSupabase } from "@/lib/supabase/admin";

type Kid = { file: string; answer: string; variants: string[]; hint: string; value: number; draw: string };

const KIDS: Kid[] = [
  { file: "3a7d91c4e2b05f86a1d9", answer: "Крепкий орешек", variants: ["Die Hard"], hint: "фильм", value: 300,
    draw: "a tired barefoot man in a dirty white sleeveless shirt crawling inside a square metal air vent holding a small lighter, outside a tall glass skyscraper at night with snow and a tiny decorated christmas tree" },
  { file: "c5e20b8f4a19d7360e2c", answer: "Кин-дза-дза!", variants: ["Кин дза дза", "Kin-dza-dza!"], hint: "фильм", value: 500,
    draw: "a huge empty yellow sand desert with a rusty round flying bell-shaped ship, two men in baggy brown rags crouching with arms spread and one tiny orange matchbox held very carefully by a man in a winter coat" },
  { file: "81f4a6d02c7be953b4a8", answer: "Мумия", variants: ["The Mummy"], hint: "фильм", value: 200,
    draw: "a giant face made of sand with an open mouth chasing a little old yellow airplane over pyramids, a few small black beetles on the ground and a golden book" },
  { file: "f09b3c7e15a8d24c6b71", answer: "Семейка Аддамс", variants: ["Семья Аддамс", "Addams Family", "The Addams Family"], hint: "фильм", value: 200,
    draw: "a spooky crooked purple house on a hill, a family in black clothes smiling happily under a rain cloud, a girl with two long black braids and a single cute hand walking by itself on its fingers" },
  { file: "2d6c8e4019fab5732c0e", answer: "Бетховен", variants: ["Beethoven"], hint: "фильм", value: 300,
    draw: "an enormous fluffy white and brown saint bernard dog shaking mud all over a living room while a father in a tie holds his head and three children laugh" },
  { file: "a4b7150e9d38c62f8e53", answer: "Амели", variants: ["Amélie", "Amelie"], hint: "фильм", value: 400,
    draw: "a girl with a short black bob haircut and a red dress cracking the crust of a small dessert with a spoon at a cafe table, a garden gnome next to her waving from in front of a postcard of an airplane" },
  { file: "6e19d0a3b8c4f27509bd", answer: "Горбун из Нотр-Дама", variants: ["Горбун из Нотр Дама", "The Hunchback of Notre Dame"], hint: "мультфильм", value: 300,
    draw: "a kind hunched boy with red hair ringing a huge golden bell at the top of a grey stone tower, three little grey stone gargoyles smiling beside him, tiny colorful festival tents far below" },
];

const FIRST_NUMBER = 169;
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
    `-- «Детский рисунок», 25.12.2026 (№ ${rows[0]!.prompt.match(/№ (\d+)/)![1]}–${FIRST_NUMBER + rows.length - 1}); ИИ-рисунки без текста и логотипов (встроенная генерация).`,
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
  writeFileSync(join(process.cwd(), "scripts/refills/2026-12-25-kids.sql"), sql);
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
