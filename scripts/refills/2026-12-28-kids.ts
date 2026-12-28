/**
 * «Детский рисунок», 28.12.2026 (№ 176–181): наивные минималистичные рисунки
 * «как у ребёнка лет семи» по мотивам фильмов, мультфильмов и сказок — без
 * текста, надписей и логотипов. Нарисованы встроенной генерацией изображений
 * бота (GenerateImage), лежат в public/pictures/k/<file>.jpg (имя случайное,
 * ответ не выдаёт).
 *
 *   npx tsx --conditions=react-server --env-file=.env scripts/refills/2026-12-28-kids.ts [--dry]
 *   — добавляет в банк ВЫКЛЮЧЕННЫМИ (enabled=false) только те, у которых файл
 *   уже есть, и записывает SQL в scripts/refills/2026-12-28-kids.sql.
 *   Включает Илья на /admin/pictures (после выкладки картинок на сайт).
 */
import { existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { getServiceSupabase } from "@/lib/supabase/admin";

type Kid = { file: string; answer: string; variants: string[]; hint: string; value: number };

const KIDS: Kid[] = [
  { file: "701e5f554019562151c8", answer: "Кошмар перед Рождеством", variants: ["The Nightmare Before Christmas", "Кошмар перед рождеством"], hint: "мультфильм", value: 300 },
  { file: "843bd945f6df3c60ee79", answer: "Стюарт Литтл", variants: ["Stuart Little", "Стюарт Литл"], hint: "фильм", value: 200 },
  { file: "1d1671e662f9a2605945", answer: "Дюймовочка", variants: ["Thumbelina"], hint: "сказка", value: 200 },
  { file: "05c818637d6966daa1aa", answer: "Каспер", variants: ["Каспер — дружелюбное привидение", "Casper", "Дружелюбное привидение"], hint: "фильм", value: 300 },
  { file: "c6921b95b9cfd511e721", answer: "Карлик Нос", variants: ["Карлик-Нос"], hint: "сказка", value: 400 },
  { file: "b80108193112a497fe6d", answer: "Ледокол", variants: [], hint: "фильм", value: 500 },
];

const FIRST_NUMBER = 176;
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
    `-- «Детский рисунок», 28.12.2026 (№ ${FIRST_NUMBER}–${FIRST_NUMBER + rows.length - 1}); ИИ-рисунки без текста и логотипов (встроенная генерация).`,
    "-- Аддитивно: задания ВЫКЛЮЧЕННЫМИ (enabled = false) — включает Илья на /admin/pictures.",
    "",
    "insert into public.question_bank (category, prompt, answer, variants, kind, image_url, curtain, value, picture, picture_spec, reveal_seconds, image_credit, image_license, image_page, enabled) values",
    rows
      .map((row) => {
        const esc = (value: string) => `'${value.replaceAll("'", "''")}'`;
        const variants = row.variants.length ? `array[${row.variants.map(esc).join(", ")}]::text[]` : "'{}'::text[]";
        return `  (${esc(row.category)}, ${esc(row.prompt)}, ${esc(row.answer)}, ${variants}, 'image', ${esc(row.image_url)}, false, ${row.value}, 'kids', '{"effect":"blur"}'::jsonb, 10, ${esc(CREDIT)}, ${esc(LICENSE)}, null, false)`;
      })
      .join(",\n"),
    "on conflict (category, prompt) do nothing;",
    "",
  ].join("\n");
  writeFileSync(join(process.cwd(), "scripts/refills/2026-12-28-kids.sql"), sql);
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
