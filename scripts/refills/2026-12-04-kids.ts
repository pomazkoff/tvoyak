/**
 * «Детский рисунок», 04.12.2026 (№ 127–133): наивные минималистичные рисунки
 * «как у ребёнка лет семи» по мотивам фильмов и мультфильмов — не дословные,
 * без текста, надписей, логотипов и копирования постеров. Рисуются встроенной
 * генерацией изображений бота (generateImage из bot/media), не платными API.
 *
 * Порядок:
 *   1. Нарисовать каждый пункт KIDS по полю draw (горизонтально, 4:3, белая
 *      бумага, цветные карандаши/фломастеры) и положить JPEG ~1024×768 в
 *      public/pictures/k/<file>.jpg — имя случайное и ответ не выдаёт.
 *   2. npx tsx --conditions=react-server scripts/refills/2026-12-04-kids.ts [--dry]
 *      — добавит в банк ВЫКЛЮЧЕННЫМИ (enabled=false) только те, у которых
 *      файл уже есть, и запишет SQL в scripts/refills/2026-12-04-kids.sql.
 *   Включает Илья на /admin/pictures (после выкладки картинок на сайт).
 */
import { existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { getServiceSupabase } from "@/lib/supabase/admin";

type Kid = { file: string; answer: string; variants: string[]; hint: string; value: number; draw: string };

const KIDS: Kid[] = [
  { file: "640be42a589e99d58018", answer: "Полярный экспресс", variants: ["The Polar Express"], hint: "мультфильм", value: 300,
    draw: "a big old black steam train with glowing yellow windows standing in deep snow at night, a boy in pajamas and a dressing gown looking up at it, a tiny silver bell in his hand" },
  { file: "9eafa063718db5e4cd9e", answer: "Щелкунчик", variants: ["Щелкунчик и Мышиный король", "The Nutcracker"], hint: "сказка", value: 300,
    draw: "a wooden toy soldier with a big square jaw and a red uniform fighting a grey mouse wearing a little crown under a decorated Christmas tree, a girl in a nightgown watching" },
  { file: "060bc7bfb789c8a50bbb", answer: "Тролли", variants: ["Trolls"], hint: "мультфильм", value: 200,
    draw: "tiny happy colourful creatures with huge bright pink and blue upright hair singing and dancing among giant flowers, rainbow and glitter everywhere" },
  { file: "7893cd146c069befd34b", answer: "Монстры на каникулах", variants: ["Hotel Transylvania", "Монстры на каникулах 2"], hint: "мультфильм", value: 300,
    draw: "a tall pale vampire in a black cape waving from the door of a spooky but friendly castle hotel, a mummy, a werewolf and an invisible man with only glasses visible as guests" },
  { file: "fdaa424dce9c558104f0", answer: "Унесённые призраками", variants: ["Унесенные призраками", "Spirited Away"], hint: "мультфильм", value: 400,
    draw: "a little girl in a pink shirt and a tall black faceless spirit with a white mask standing on a red bridge over water, a big old bathhouse with glowing lanterns behind them" },
  { file: "a3424aa6ebc3939d4711", answer: "Пятый элемент", variants: ["The Fifth Element"], hint: "фильм", value: 400,
    draw: "a woman with bright orange hair in a white outfit jumping from a flying yellow taxi car among tall skyscrapers and flying cars in the sky" },
  { file: "3b30b3598f574cdb72db", answer: "Джуманджи", variants: ["Jumanji", "Джуманджи: Зов джунглей"], hint: "фильм", value: 300,
    draw: "a wooden board game box on the floor of a living room with jungle vines, monkeys and a rhino bursting out of it, two kids jumping back in surprise" },
];

const FIRST_NUMBER = 127;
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
    `-- «Детский рисунок», 04.12.2026 (№ ${rows[0]!.prompt.match(/№ (\d+)/)![1]}–…); ИИ-рисунки без текста и логотипов (встроенная генерация).`,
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
  writeFileSync(join(process.cwd(), "scripts/refills/2026-12-04-kids.sql"), sql);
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
