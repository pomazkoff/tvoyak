/**
 * «Детский рисунок», 01.01.2027 (№ 182–188): наивные минималистичные рисунки
 * «как у ребёнка лет семи» по мотивам фильмов, мультфильмов и сказок — без
 * текста, надписей и логотипов. Нарисованы встроенной генерацией изображений
 * бота (GenerateImage), лежат в public/pictures/k/<file>.jpg (имя случайное,
 * ответ не выдаёт).
 *
 *   npx tsx --conditions=react-server --env-file=.env scripts/refills/2027-01-01-kids.ts [--dry]
 *   — добавляет в банк ВЫКЛЮЧЕННЫМИ (enabled=false) только те, у которых файл
 *   уже есть, и записывает SQL в scripts/refills/2027-01-01-kids.sql.
 *   Включает Илья на /admin/pictures (после выкладки картинок на сайт).
 */
import { existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { getServiceSupabase } from "@/lib/supabase/admin";

type Kid = {
  file: string;
  answer: string;
  variants: string[];
  hint: string;
  value: number;
};

const KIDS: Kid[] = [
  {
    file: "6fe0e19124ed776b4938",
    answer: "Смурфики",
    variants: ["The Smurfs", "Smurfs", "Смурфик", "Папа Смурф"],
    hint: "мультфильм / фильм",
    value: 200,
  },
  {
    file: "043c83dd95a410470cb6",
    answer: "Гравитация",
    variants: ["Gravity"],
    hint: "фильм",
    value: 300,
  },
  {
    file: "402191e8d7cc6cabb287",
    answer: "Человек-муравей",
    variants: ["Человек муравей", "Ant-Man", "Ant Man", "Antman"],
    hint: "фильм",
    value: 200,
  },
  {
    file: "02ca9241c52aab7f6b85",
    answer: "Робин Гуд",
    variants: ["Робин-Гуд", "Robin Hood", "Приключения Робин Гуда"],
    hint: "фильм / мультфильм",
    value: 200,
  },
  {
    file: "2c20511800a0f6159d0d",
    answer: "Шерлок Холмс",
    variants: [
      "Sherlock Holmes",
      "Шерлок",
      "Приключения Шерлока Холмса",
      "Sherlock",
      "Приключения Шерлока Холмса и доктора Ватсона",
    ],
    hint: "фильм",
    value: 200,
  },
  {
    file: "c44547c5c0408aa74eff",
    answer: "Губка Боб в кино",
    variants: [
      "Губка Боб",
      "SpongeBob",
      "Sponge Bob",
      "Губка Боб Квадратные Штаны",
      "SpongeBob SquarePants",
      "The SpongeBob Movie",
      "The SpongeBob SquarePants Movie",
      "Фильм про Губку Боба",
    ],
    hint: "мультфильм",
    value: 200,
  },
  {
    file: "163c16ac3d0a521c8f15",
    answer: "Приключения кота Леопольда",
    variants: [
      "Кот Леопольд",
      "Леопольд",
      "Cat Leopold",
      "Leopold the Cat",
      "The Adventures of Leopold the Cat",
      "Кот Леопольд и мыши",
    ],
    hint: "советский мультфильм",
    value: 200,
  },
];

const FIRST_NUMBER = 182;
const CREDIT = "Рисунок нарисован ИИ для «Твояка»";
const LICENSE = "ИИ-рисунок (фан-арт)";

async function main() {
  const dry = process.argv.includes("--dry");
  const dir = join(process.cwd(), "public/pictures/k");
  const rows = KIDS.map((kid, index) => ({ kid, number: FIRST_NUMBER + index }))
    .filter(({ kid }) => {
      const ok = existsSync(join(dir, `${kid.file}.jpg`));
      if (!ok)
        console.log(`нет файла ${kid.file}.jpg — пропуск: ${kid.answer}`);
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
    `-- «Детский рисунок», 01.01.2027 (№ ${FIRST_NUMBER}–${FIRST_NUMBER + rows.length - 1}); ИИ-рисунки без текста и логотипов (встроенная генерация).`,
    "-- Аддитивно: задания ВЫКЛЮЧЕННЫМИ (enabled = false) — включает Илья на /admin/pictures.",
    "",
    "insert into public.question_bank (category, prompt, answer, variants, kind, image_url, curtain, value, picture, picture_spec, reveal_seconds, image_credit, image_license, image_page, enabled) values",
    rows
      .map((row) => {
        const esc = (value: string) => `'${value.replaceAll("'", "''")}'`;
        const variants = row.variants.length
          ? `array[${row.variants.map(esc).join(", ")}]::text[]`
          : "'{}'::text[]";
        return `  (${esc(row.category)}, ${esc(row.prompt)}, ${esc(row.answer)}, ${variants}, 'image', ${esc(row.image_url)}, false, ${row.value}, 'kids', '{"effect":"blur"}'::jsonb, 10, ${esc(CREDIT)}, ${esc(LICENSE)}, null, false)`;
      })
      .join(",\n"),
    "on conflict (category, prompt) do nothing;",
    "",
  ].join("\n");
  writeFileSync(
    join(process.cwd(), "scripts/refills/2027-01-01-kids.sql"),
    sql,
  );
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
