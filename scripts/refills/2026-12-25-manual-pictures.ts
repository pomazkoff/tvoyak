/**
 * Пополнение 25.12.2026: картиночные задания, собранные вручную
 * (rebus, emoji, hidden, fragment, blur, logo).
 * Черновики проходят reviewDrafts (безопасность, повторы, утечка, проход picture:
 * ребус читается в ответ, эмодзи есть в Twemoji, файл Commons существует,
 * лицензия свободная, HTTP 200) и ложатся в пачки question_packs;
 * выкладка в банк ВЫКЛЮЧЕННЫМИ (enabled=false) — scripts/refills/2026-12-25-publish-pictures.ts.
 *
 *   OPENROUTER_MODEL=openai/gpt-4.1-mini \
 *     npx tsx --conditions=react-server scripts/refills/2026-12-25-manual-pictures.ts [--check]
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
    { answer: "Котомка", value: 300, prompt: "Ребус № 215. Слово из 7 букв.", spec: { parts: [pic("🐱", "кот"), txt("ОМКА")] } },
    { answer: "Носок", value: 100, prompt: "Ребус № 216. Слово из 5 букв.", spec: { parts: [pic("👃", "нос"), txt("ОК")] } },
    { answer: "Ежевика", value: 300, prompt: "Ребус № 217. Слово из 7 букв.", spec: { parts: [pic("🦔", "ёж"), txt("ЕВИКА")] } },
    { answer: "Домра", value: 300, prompt: "Ребус № 218. Слово из 5 букв.", spec: { parts: [pic("🏠", "дом"), txt("РА")] } },
    { answer: "Зубрила", value: 300, prompt: "Ребус № 219. Слово из 7 букв.", spec: { parts: [pic("🦷", "зуб"), txt("РИЛА")] } },
    { answer: "Лукавство", value: 400, prompt: "Ребус № 220. Слово из 9 букв.", spec: { parts: [pic("🧅", "лук"), txt("АВСТВО")] } },
  ],
  emoji: [
    { answer: "Мумия", variants: ["The Mummy"], value: 200, prompt: "Эмодзи-шифр № 142: фильм.", spec: { lines: [["🏜️", "⚱️", "📜"], ["🧟", "🪲", "🏺"]] } },
    { answer: "Крепкий орешек", variants: ["Die Hard"], value: 300, prompt: "Эмодзи-шифр № 143: фильм.", spec: { lines: [["🏢", "🎄", "💥"], ["👮", "🦶", "🪟"]] } },
    { answer: "Бетховен", variants: ["Beethoven"], value: 300, prompt: "Эмодзи-шифр № 144: фильм.", spec: { lines: [["🐶", "👨‍👩‍👧‍👦", "🏠"], ["🎼", "🦴", "🛁"]] } },
    { answer: "Великий Гэтсби", variants: ["The Great Gatsby", "Гэтсби"], value: 400, prompt: "Эмодзи-шифр № 145: фильм.", spec: { lines: [["🥂", "🎆", "🎷"], ["💚", "💡", "🏰"]] } },
    { answer: "Форсаж", variants: ["Fast and Furious", "The Fast and the Furious"], value: 200, prompt: "Эмодзи-шифр № 146: фильм.", spec: { lines: [["🚗", "💨", "🏁"], ["👨‍👨‍👦", "🔧", "🚓"]] } },
  ],
  hidden: [
    { answer: "Мандарин", variants: ["Апельсин"], value: 300, prompt: "Найди лишнее № 167: что здесь лишнее?", spec: { base: "🍋", odd: "🍊", cols: 8, rows: 5, seed: 4701 } },
    { answer: "Снеговик", value: 200, prompt: "Найди лишнее № 168: что здесь лишнее?", spec: { base: "❄️", odd: "⛄", cols: 8, rows: 5, seed: 4702 } },
    { answer: "Подарок", variants: ["Коробка с подарком"], value: 200, prompt: "Найди лишнее № 169: что здесь лишнее?", spec: { base: "🎄", odd: "🎁", cols: 8, rows: 5, seed: 4703 } },
    { answer: "Колокольчик", variants: ["Колокол"], value: 200, prompt: "Найди лишнее № 170: что здесь лишнее?", spec: { base: "⭐", odd: "🔔", cols: 8, rows: 5, seed: 4704 } },
    { answer: "Свеча", variants: ["Свечка"], value: 300, prompt: "Найди лишнее № 171: что здесь лишнее?", spec: { base: "🖍️", odd: "🕯️", cols: 8, rows: 5, seed: 4705 } },
  ],
  fragment: [
    { answer: "Нойшванштайн", variants: ["Замок Нойшванштайн", "Neuschwanstein"], value: 400, prompt: "По фрагменту № 79: достопримечательность.", spec: { mode: "tiles", cols: 4, rows: 3, seed: 4779 }, file: "Neuschwanstein Castle 2024.jpg" },
    { answer: "Сиднейская опера", variants: ["Сиднейский оперный театр", "Sydney Opera House"], value: 200, prompt: "По фрагменту № 80: достопримечательность.", spec: { mode: "tiles", cols: 4, rows: 3, seed: 4780 }, file: "Sydney Opera House - Dec 2008.jpg" },
    { answer: "Мост Риальто", variants: ["Риальто", "Rialto Bridge"], value: 400, prompt: "По фрагменту № 81: достопримечательность.", spec: { mode: "tiles", cols: 4, rows: 3, seed: 4781 }, file: "Ponte di Rialto Venice 1.jpg" },
    { answer: "Храм Василия Блаженного", variants: ["Собор Василия Блаженного", "Покровский собор"], value: 200, prompt: "По фрагменту № 82: достопримечательность.", spec: { mode: "tiles", cols: 4, rows: 3, seed: 4782 }, file: "St Basils Cathedral-500px.jpg" },
  ],
  blur: [
    { answer: "Ламантин", variants: ["Морская корова"], value: 300, prompt: "Размытое фото № 82: животное.", spec: { effect: "blur" }, file: "Manatee with calf.PD - colour corrected.jpg" },
    { answer: "Манул", variants: ["Палласов кот"], value: 300, prompt: "Размытое фото № 83: животное.", spec: { effect: "blur" }, file: "Otocolobus manul Lincoln Park Zoo.jpg" },
    { answer: "Фенек", variants: ["Лисица фенек"], value: 300, prompt: "Размытое фото № 84: животное.", spec: { effect: "blur" }, file: "Fennec Fox Peek.jpg" },
    { answer: "Вомбат", value: 300, prompt: "Размытое фото № 85: животное.", spec: { effect: "blur" }, file: "Vombatus ursinus -Maria Island National Park.jpg" },
    { answer: "Лебедь", variants: ["Лебедь-шипун"], value: 200, prompt: "Размытое фото № 86: птица.", spec: { effect: "blur" }, file: "Höckerschwan Cygnus olor 7b Richard Bartz.jpg" },
  ],
  logo: [
    { answer: "Figma", variants: ["Фигма"], value: 400, prompt: "Логотип № 116: программа.", spec: { effect: "blur", background: "#ffffff" }, file: "Figma-logo.svg" },
    { answer: "Vivaldi", variants: ["Вивальди"], value: 500, prompt: "Логотип № 117: браузер.", spec: { effect: "blur", background: "#ffffff" }, file: "Vivaldi web browser logo.svg" },
    { answer: "Vimeo", variants: ["Вимео"], value: 400, prompt: "Логотип № 118: видеосервис.", spec: { effect: "blur", background: "#ffffff" }, file: "Vimeo icon block.svg" },
    { answer: "Git", variants: ["Гит"], value: 500, prompt: "Логотип № 119: инструмент программистов.", spec: { effect: "blur", background: "#ffffff" }, file: "Git icon.svg" },
    { answer: "Trello", variants: ["Трелло"], value: 500, prompt: "Логотип № 120: сервис для задач.", spec: { effect: "blur", background: "#ffffff" }, file: "Antu trello.svg" },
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
        source_notes: `Пополнение 25.12.2026 — картинки вручную (${format}): ${PICTURE_CATEGORY[format]}`,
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
