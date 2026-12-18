/**
 * Пополнение 18.12.2026: картиночные задания, собранные вручную
 * (rebus, emoji, hidden, fragment, blur, logo).
 * Черновики проходят reviewDrafts (безопасность, повторы, утечка, проход picture:
 * ребус читается в ответ, эмодзи есть в Twemoji, файл Commons существует,
 * лицензия свободная, HTTP 200) и ложатся в пачки question_packs;
 * выкладка в банк ВЫКЛЮЧЕННЫМИ (enabled=false) — scripts/refills/2026-12-18-publish-pictures.ts.
 *
 *   OPENROUTER_MODEL=openai/gpt-4.1-mini \
 *     npx tsx --conditions=react-server scripts/refills/2026-12-18-manual-pictures.ts [--check]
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
    { answer: "Листопад", value: 300, prompt: "Ребус № 204. Слово из 8 букв.", spec: { parts: [pic("🦊", "лиса", { cutEnd: 1 }), txt("ТОПАД")] } },
    { answer: "Домовой", value: 200, prompt: "Ребус № 205. Слово из 7 букв.", spec: { parts: [pic("🏠", "дом"), txt("ОВОЙ")] } },
    { answer: "Китолов", value: 400, prompt: "Ребус № 206. Слово из 7 букв.", spec: { parts: [pic("🐋", "кит"), txt("ОЛОВ")] } },
    { answer: "Котлета", value: 200, prompt: "Ребус № 207. Слово из 7 букв.", spec: { parts: [pic("🐱", "кот"), txt("ЛЕТА")] } },
    { answer: "Сырник", value: 200, prompt: "Ребус № 208. Слово из 6 букв.", spec: { parts: [pic("🧀", "сыр"), txt("НИК")] } },
    { answer: "Борода", value: 300, prompt: "Ребус № 209. Слово из 6 букв.", spec: { parts: [txt("БО"), pic("🌹", "роза", { cutEnd: 2 }), txt("ДА")] } },
  ],
  emoji: [
    { answer: "Три богатыря", variants: ["Богатыри"], value: 200, prompt: "Эмодзи-шифр № 132: мультфильм.", spec: { lines: [["⚔️", "🛡️", "🐎"], ["3️⃣", "💪", "🏰"]] } },
    { answer: "Одиннадцать друзей Оушена", variants: ["11 друзей Оушена", "Ocean's Eleven"], value: 300, prompt: "Эмодзи-шифр № 133: фильм.", spec: { lines: [["1️⃣", "1️⃣", "🕶️", "🎰"], ["💎", "🏦", "🕵️"]] } },
    { answer: "Амели", variants: ["Amelie", "Amélie"], value: 300, prompt: "Эмодзи-шифр № 134: фильм.", spec: { lines: [["👩", "🥄", "🍮"], ["🗼", "💌", "📸"]] } },
    { answer: "Марсианин", variants: ["The Martian"], value: 300, prompt: "Эмодзи-шифр № 135: фильм.", spec: { lines: [["👨‍🚀", "🔴", "🪐"], ["🥔", "🌱", "🚀"]] } },
    { answer: "Кавказская пленница", variants: ["Кавказская пленница, или Новые приключения Шурика"], value: 200, prompt: "Эмодзи-шифр № 136: фильм.", spec: { lines: [["🏔️", "💃", "🚐"], ["🫏", "🎸", "👮"]] } },
    { answer: "В гостях хорошо, а дома лучше", variants: ["В гостях хорошо а дома лучше"], value: 200, prompt: "Эмодзи-шифр № 137: пословица.", spec: { lines: [["🧳", "🏨", "👍"], ["🏠", "❤️", "🏆"]] } },
  ],
  hidden: [
    { answer: "Клубника", variants: ["Земляника"], value: 200, prompt: "Найди лишнее № 157: что здесь лишнее?", spec: { base: "🍎", odd: "🍓", cols: 8, rows: 5, seed: 4501 } },
    { answer: "Вертолёт", variants: ["Вертолет"], value: 300, prompt: "Найди лишнее № 158: что здесь лишнее?", spec: { base: "✈️", odd: "🚁", cols: 8, rows: 5, seed: 4502 } },
    { answer: "Крокодил", variants: ["Аллигатор"], value: 300, prompt: "Найди лишнее № 159: что здесь лишнее?", spec: { base: "🐢", odd: "🐊", cols: 8, rows: 5, seed: 4503 } },
    { answer: "Барабан", variants: ["Барабаны"], value: 300, prompt: "Найди лишнее № 160: что здесь лишнее?", spec: { base: "🎸", odd: "🥁", cols: 8, rows: 5, seed: 4504 } },
    { answer: "Компас", value: 400, prompt: "Найди лишнее № 161: что здесь лишнее?", spec: { base: "⏱️", odd: "🧭", cols: 8, rows: 5, seed: 4505 } },
    { answer: "Кактус", value: 200, prompt: "Найди лишнее № 162: что здесь лишнее?", spec: { base: "🌲", odd: "🌵", cols: 8, rows: 5, seed: 4506 } },
  ],
  fragment: [
    { answer: "Бурдж-эль-Араб", variants: ["Burj Al Arab", "Отель Парус", "Бурдж аль-Араб"], value: 300, prompt: "По фрагменту № 71: достопримечательность.", spec: { mode: "tiles", cols: 4, rows: 3, seed: 4571 }, file: "Burj Al Arab Hotel, Dubai, UAE (Ank Kumar, Infosys) 07.jpg" },
    { answer: "Миланский собор", variants: ["Дуомо", "Миланский Дуомо", "Собор Рождества Девы Марии", "Duomo di Milano"], value: 300, prompt: "По фрагменту № 72: достопримечательность.", spec: { mode: "tiles", cols: 4, rows: 3, seed: 4572 }, file: "Milan Cathedral from Piazza del Duomo.jpg" },
    { answer: "Дворец Шёнбрунн", variants: ["Шёнбрунн", "Шенбрунн", "Schönbrunn"], value: 400, prompt: "По фрагменту № 73: достопримечательность.", spec: { mode: "tiles", cols: 4, rows: 3, seed: 4573 }, file: "Palacio de Schönbrunn, Viena, Austria, 2020-02-02, DD 10.jpg" },
    { answer: "Кинкаку-дзи", variants: ["Золотой павильон", "Золотой храм", "Kinkaku-ji"], value: 400, prompt: "По фрагменту № 74: достопримечательность.", spec: { mode: "tiles", cols: 4, rows: 3, seed: 4574 }, file: "Kinkaku3402CB.jpg" },
    { answer: "Ворота Индии", variants: ["Gateway of India"], value: 400, prompt: "По фрагменту № 75: достопримечательность.", spec: { mode: "tiles", cols: 4, rows: 3, seed: 4575 }, file: "Gateway of India, Mumbai.jpg" },
  ],
  blur: [
    { answer: "Крокодил", variants: ["Нильский крокодил", "Аллигатор"], value: 200, prompt: "Размытое фото № 73: животное.", spec: { effect: "blur" }, file: "Nile crocodile head.jpg" },
    { answer: "Косатка", variants: ["Кит-убийца", "Орка"], value: 300, prompt: "Размытое фото № 74: животное.", spec: { effect: "blur" }, file: "Orcinus orca - Loro Parque 01.jpg" },
    { answer: "Бабочка", variants: ["Бабочка монарх", "Монарх", "Данаида монарх"], value: 200, prompt: "Размытое фото № 75: насекомое.", spec: { effect: "blur" }, file: "Monarch Butterfly August 2025.jpg" },
    { answer: "Волк", variants: ["Серый волк"], value: 200, prompt: "Размытое фото № 76: животное.", spec: { effect: "blur" }, file: "Grey Wolf Portrait.jpg" },
    { answer: "Олень", variants: ["Благородный олень"], value: 200, prompt: "Размытое фото № 77: животное.", spec: { effect: "blur" }, file: "Red deer stag 2009 denmark.jpg" },
  ],
  logo: [
    { answer: "Kubernetes", variants: ["Кубернетес", "K8s"], value: 400, prompt: "Логотип № 107: технология.", spec: { effect: "blur", background: "#ffffff" }, file: "Kubernetes logo without workmark.svg" },
    { answer: "Obsidian", variants: ["Обсидиан"], value: 400, prompt: "Логотип № 108: приложение.", spec: { effect: "blur", background: "#ffffff" }, file: "2023 Obsidian logo.svg" },
    { answer: "Target", variants: ["Таргет"], value: 300, prompt: "Логотип № 109: бренд.", spec: { effect: "blur", background: "#ffffff" }, file: "Target Logo (2).svg" },
    { answer: "RSS", variants: ["РСС"], value: 300, prompt: "Логотип № 110: технология.", spec: { effect: "blur", background: "#ffffff" }, file: "Rss icon.svg" },
    { answer: "Subaru", variants: ["Субару"], value: 300, prompt: "Логотип № 111: автомобиль.", spec: { effect: "blur", background: "#ffffff" }, file: "Subaru logo.svg" },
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
        source_notes: `Пополнение 18.12.2026 — картинки вручную (${format}): ${PICTURE_CATEGORY[format]}`,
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
