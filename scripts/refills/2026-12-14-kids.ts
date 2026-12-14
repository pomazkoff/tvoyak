/**
 * «Детский рисунок», 14.12.2026 (№ 148–154): наивные минималистичные рисунки
 * «как у ребёнка лет семи» по мотивам фильмов и мультфильмов — не дословные,
 * без текста, надписей, логотипов и копирования постеров. Рисуются встроенной
 * генерацией изображений бота (generateImage из bot/media), не платными API.
 *
 * Порядок:
 *   1. Нарисовать каждый пункт KIDS по полю draw (горизонтально, 4:3, белая
 *      бумага, цветные карандаши/фломастеры) и положить JPEG ~1024×768 в
 *      public/pictures/k/<file>.jpg — имя случайное и ответ не выдаёт.
 *   2. npx tsx --conditions=react-server scripts/refills/2026-12-14-kids.ts [--dry]
 *      — добавит в банк ВЫКЛЮЧЕННЫМИ (enabled=false) только те, у которых
 *      файл уже есть, и запишет SQL в scripts/refills/2026-12-14-kids.sql.
 *   Включает Илья на /admin/pictures (после выкладки картинок на сайт).
 */
import { existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { getServiceSupabase } from "@/lib/supabase/admin";

type Kid = { file: string; answer: string; variants: string[]; hint: string; value: number; draw: string };

const KIDS: Kid[] = [
  { file: "08956ebe636d438f9a78", answer: "Хороший динозавр", variants: ["The Good Dinosaur"], hint: "мультфильм", value: 300,
    draw: "a big friendly green long-necked dinosaur walking next to a tiny wild boy on all fours, a river, tall rocks and a field of corn behind them" },
  { file: "ec304cdc7fbbd666931f", answer: "Тайная жизнь домашних животных", variants: ["Тайная жизнь домашних питомцев", "The Secret Life of Pets"], hint: "мультфильм", value: 300,
    draw: "a small brown and white terrier dog and a big shaggy brown dog sitting by an apartment window, a white fluffy bunny and a grey cat nearby, tall city buildings outside" },
  { file: "76c97ad7d5dd51d5cf23", answer: "Angry Birds в кино", variants: ["Angry Birds", "Злые птички", "Энгри Бёрдс"], hint: "мультфильм", value: 200,
    draw: "a round red bird with thick black eyebrows looking angry, a small yellow triangle bird and a big black round bird next to him, round green pigs laughing on a wooden tower" },
  { file: "6478edc55f84511a76f5", answer: "Марсианин", variants: ["The Martian"], hint: "фильм", value: 400,
    draw: "a man in a white space suit kneeling and planting potatoes in red sand, a small round tent with a dome, red rocky hills and a pale orange sky" },
  { file: "61765232ef43f6c129b9", answer: "Каникулы Бонифация", variants: ["Каникулы Бонифация (мультфильм)"], hint: "мультфильм", value: 400,
    draw: "a big friendly circus lion in a straw hat sitting on a sunny beach and juggling for a group of small happy children, palm trees and the sea behind" },
  { file: "d13614d01b3400b3e09a", answer: "Котёнок по имени Гав", variants: ["Котенок по имени Гав"], hint: "мультфильм", value: 200,
    draw: "a small orange kitten and a little black and white puppy sitting together on a roof under a grey cloud with rain drops, a small attic window behind them" },
  { file: "7881ef7fa36f14b5b0d5", answer: "Рыбка Поньо на утёсе", variants: ["Поньо", "Рыбка Поньо", "Ponyo"], hint: "мультфильм", value: 400,
    draw: "a little red fish with a girl's round face swimming in a small green bucket held by a small boy, big blue waves full of fish behind them and a little house on a cliff" },
];

const FIRST_NUMBER = 148;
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
    `-- «Детский рисунок», 14.12.2026 (№ ${rows[0]!.prompt.match(/№ (\d+)/)![1]}–…); ИИ-рисунки без текста и логотипов (встроенная генерация).`,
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
  writeFileSync(join(process.cwd(), "scripts/refills/2026-12-14-kids.sql"), sql);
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
