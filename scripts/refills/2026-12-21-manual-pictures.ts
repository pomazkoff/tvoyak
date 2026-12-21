/**
 * Пополнение 21.12.2026: картиночные задания, собранные вручную
 * (rebus, emoji, hidden, fragment, blur, logo).
 * Черновики проходят reviewDrafts (безопасность, повторы, утечка, проход picture:
 * ребус читается в ответ, эмодзи есть в Twemoji, файл Commons существует,
 * лицензия свободная, HTTP 200) и ложатся в пачки question_packs;
 * выкладка в банк ВЫКЛЮЧЕННЫМИ (enabled=false) — scripts/refills/2026-12-21-publish-pictures.ts.
 *
 *   OPENROUTER_MODEL=openai/gpt-4.1-mini \
 *     npx tsx --conditions=react-server scripts/refills/2026-12-21-manual-pictures.ts [--check]
 */
import { commonsImageUrl } from "@/lib/pictures/commons";
import {
  DEFAULT_REVEAL,
  PICTURE_CATEGORY,
  type PictureFormat,
} from "@/lib/pictures/types";
import { checkPictureDraft } from "@/lib/pictures/validate";
import { loadExisting, reviewDrafts } from "@/lib/packs/pipeline";
import type { DraftQuestion } from "@/lib/packs/review";
import { getServiceSupabase } from "@/lib/supabase/admin";

type Item = {
  answer: string;
  variants?: string[];
  value: number;
  prompt: string;
  spec: unknown;
  file?: string;
};

const pic = (emoji: string, word: string, extra: Record<string, unknown> = {}) => ({
  t: "pic",
  emoji,
  word,
  ...extra,
});
const txt = (text: string) => ({ t: "txt", text });

const ITEMS: Partial<Record<PictureFormat, Item[]>> = {
  rebus: [
    { answer: "Рыбак", value: 200, prompt: "Ребус № 210. Слово из 5 букв.", spec: { parts: [pic("🐟", "рыба", { cutEnd: 1 }), txt("АК")] } },
    { answer: "Слоник", value: 200, prompt: "Ребус № 211. Слово из 6 букв.", spec: { parts: [pic("🐘", "слон"), txt("ИК")] } },
    { answer: "Луковица", value: 300, prompt: "Ребус № 212. Слово из 8 букв.", spec: { parts: [pic("🧅", "лук"), txt("ОВИЦА")] } },
    { answer: "Пароход", value: 300, prompt: "Ребус № 213. Слово из 7 букв.", spec: { parts: [txt("ПА"), pic("🌹", "роза", { cutEnd: 2 }), txt("ХОД")] } },
    { answer: "Сырок", value: 200, prompt: "Ребус № 214. Слово из 5 букв.", spec: { parts: [pic("🧀", "сыр"), txt("ОК")] } },
  ],
  emoji: [
    { answer: "Пираты Карибского моря", variants: ["Пираты Карибского моря: Проклятие Черной жемчужины", "Pirates of the Caribbean"], value: 200, prompt: "Эмодзи-шифр № 138: фильм.", spec: { lines: [["🏴‍☠️", "🌊", "🚢"], ["🦜", "🧭", "💀"]] } },
    { answer: "Гравитация", variants: ["Gravity"], value: 400, prompt: "Эмодзи-шифр № 139: фильм.", spec: { lines: [["👩‍🚀", "🛰️", "💥"], ["🌍", "🌀", "😱"]] } },
    { answer: "Парк юрского периода", variants: ["Jurassic Park"], value: 200, prompt: "Эмодзи-шифр № 140: фильм.", spec: { lines: [["🦖", "🏝️", "🚙"], ["🧬", "🦟", "🔬"]] } },
    { answer: "Человек-паук", variants: ["Spider-Man", "Человек паук"], value: 200, prompt: "Эмодзи-шифр № 141: фильм.", spec: { lines: [["🕷️", "🧑", "🏙️"], ["🕸️", "🦸", "📸"]] } },
  ],
  hidden: [
    { answer: "Бублик", variants: ["Бейгл", "Баранка"], value: 300, prompt: "Найди лишнее № 163: что здесь лишнее?", spec: { base: "🍪", odd: "🥯", cols: 8, rows: 5, seed: 4601 } },
    { answer: "Такси", variants: ["Машина такси"], value: 300, prompt: "Найди лишнее № 164: что здесь лишнее?", spec: { base: "🚗", odd: "🚕", cols: 8, rows: 5, seed: 4602 } },
    { answer: "Муха", value: 300, prompt: "Найди лишнее № 165: что здесь лишнее?", spec: { base: "🐝", odd: "🪰", cols: 8, rows: 5, seed: 4603 } },
    { answer: "Баскетбольный мяч", variants: ["Баскетбол", "Мяч"], value: 200, prompt: "Найди лишнее № 166: что здесь лишнее?", spec: { base: "⚽", odd: "🏀", cols: 8, rows: 5, seed: 4604 } },
  ],
  fragment: [
    { answer: "Айя-София", variants: ["Собор Святой Софии", "Святая София", "Hagia Sophia", "Айя София"], value: 300, prompt: "По фрагменту № 75: достопримечательность.", spec: { mode: "tiles", cols: 4, rows: 3, seed: 4675 }, file: "Hagia Sophia Mars 2013.jpg" },
    { answer: "Парк Гуэль", variants: ["Park Güell", "Парк Гуэля"], value: 400, prompt: "По фрагменту № 76: достопримечательность.", spec: { mode: "tiles", cols: 4, rows: 3, seed: 4676 }, file: "Park Güell 02.jpg" },
    { answer: "Лондонский Тауэр", variants: ["Тауэр", "Tower of London"], value: 300, prompt: "По фрагменту № 77: достопримечательность.", spec: { mode: "tiles", cols: 4, rows: 3, seed: 4677 }, file: "Tower of London viewed from the River Thames.jpg" },
    { answer: "Дворец дожей", variants: ["Palazzo Ducale", "Дворец Дожей в Венеции"], value: 400, prompt: "По фрагменту № 78: достопримечательность.", spec: { mode: "tiles", cols: 4, rows: 3, seed: 4678 }, file: "(Venice) Doge's Palace facing the sea.jpg" },
  ],
  blur: [
    { answer: "Тюлень", variants: ["Обыкновенный тюлень", "Нерпа"], value: 200, prompt: "Размытое фото № 78: животное.", spec: { effect: "blur" }, file: "Common seal (Phoca vitulina).jpg" },
    { answer: "Аист", variants: ["Белый аист"], value: 200, prompt: "Размытое фото № 79: птица.", spec: { effect: "blur" }, file: "White Stork (Ciconia ciconia) (5).jpg" },
    { answer: "Улитка", variants: ["Виноградная улитка"], value: 200, prompt: "Размытое фото № 80: животное.", spec: { effect: "blur" }, file: "Helix pomatia 002.JPG" },
    { answer: "Хомяк", variants: ["Сирийский хомяк", "Золотистый хомяк", "Хомячок"], value: 200, prompt: "Размытое фото № 81: животное.", spec: { effect: "blur" }, file: "Mesocricetus auratus (golden).jpg" },
  ],
  logo: [
    { answer: "Netflix", variants: ["Нетфликс"], value: 200, prompt: "Логотип № 112: сервис.", spec: { effect: "blur", background: "#ffffff" }, file: "Netflix 2016 N logo.svg" },
    { answer: "PayPal", variants: ["Пэйпал", "ПейПал"], value: 300, prompt: "Логотип № 113: сервис.", spec: { effect: "blur", background: "#ffffff" }, file: "PayPal Logo2014.svg" },
    { answer: "Rust", variants: ["Раст"], value: 500, prompt: "Логотип № 114: язык программирования.", spec: { effect: "blur", background: "#ffffff" }, file: "Rust Programming Language Logo Gear only.svg" },
    { answer: "Pinterest", variants: ["Пинтерест"], value: 300, prompt: "Логотип № 115: соцсеть.", spec: { effect: "blur", background: "#ffffff" }, file: "Pinterest Logo.svg" },
  ],
};

function drafts(format: PictureFormat): DraftQuestion[] {
  return (ITEMS[format] ?? []).map((item) => ({
    category: PICTURE_CATEGORY[format],
    prompt: item.prompt,
    answer: item.answer,
    variants: item.variants ?? [],
    value: item.value,
    kind: "image" as const,
    curtain: false,
    picture: format,
    picture_spec: item.spec,
    image_url: item.file ? commonsImageUrl(item.file) : null,
    reveal_seconds: DEFAULT_REVEAL[format],
  })) as DraftQuestion[];
}

async function main() {
  const only = process.argv.find((arg) => arg.startsWith("--only="))?.slice(7);
  const skip = new Set(
    (process.argv.find((arg) => arg.startsWith("--skip="))?.slice(7) ?? "").split("|").filter(Boolean),
  );
  for (const list of Object.values(ITEMS))
    list?.splice(0, list.length, ...list.filter((item) => !skip.has(item.answer)));
  const formats = (Object.keys(ITEMS) as PictureFormat[]).filter((format) => !only || format === only);
  if (process.argv.includes("--check")) {
    for (const format of formats)
      for (const draft of drafts(format)) {
        const { problems } = await checkPictureDraft(draft as never);
        console.log(format, draft.answer, problems.length ? problems : "ok");
      }
    return;
  }
  const supabase = getServiceSupabase();
  const existing = await loadExisting();
  for (const format of formats) {
    const list = drafts(format);
    if (!list.length) continue;
    const { data, error } = await supabase
      .from("question_packs")
      .insert({
        status: "reviewing",
        source_notes: `Пополнение 21.12.2026 — картинки вручную (${format}): ${PICTURE_CATEGORY[format]}`,
      })
      .select("id")
      .single();
    if (error || !data) throw new Error(error?.message ?? "pack_insert");
    const ok = await reviewDrafts(data.id as string, list, {
      concurrency: 3,
      existing,
    });
    await supabase
      .from("question_packs")
      .update({ status: ok ? "ready" : "failed", error: ok ? null : "empty_after_review" })
      .eq("id", data.id);
    console.log(`${format}: pack ${data.id} +${ok}/${list.length}`);
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
