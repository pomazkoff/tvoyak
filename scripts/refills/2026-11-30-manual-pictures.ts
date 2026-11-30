/**
 * Пополнение 30.11.2026: картиночные задания, собранные вручную, как 13.11–27.11
 * (автогенерация GROW_PICTURES тогда почти всё отбраковала: повторы ответов и
 * несуществующие файлы Commons). Черновики проходят тот же reviewDrafts
 * (безопасность, повторы, утечка, проход picture: ребус читается в ответ,
 * эмодзи есть в Twemoji, файл Commons существует, лицензия свободная) и
 * ложатся в пачки question_packs; выкладка — scripts/refills/2026-11-30-pictures.sql.
 *
 *   npx tsx --conditions=react-server scripts/refills/2026-11-30-manual-pictures.ts [--check]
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
const num = (text: string, word: string) => ({ t: "num", text, word });

const ITEMS: Partial<Record<PictureFormat, Item[]>> = {
  rebus: [
    { answer: "Китель", value: 300, prompt: "Ребус № 171. Слово из 6 букв.", spec: { parts: [pic("🐋", "кит"), txt("ЕЛЬ")] } },
    { answer: "Зубило", value: 200, prompt: "Ребус № 172. Слово из 6 букв.", spec: { parts: [pic("🦷", "зуб"), txt("ИЛО")] } },
    { answer: "Котлован", value: 300, prompt: "Ребус № 173. Слово из 8 букв.", spec: { parts: [pic("🐱", "кот"), txt("ЛОВАН")] } },
    { answer: "Сторож", value: 300, prompt: "Ребус № 174. Слово из 6 букв.", spec: { parts: [num("100", "сто"), txt("РОЖ")] } },
    { answer: "Сыроежка", value: 400, prompt: "Ребус № 175. Слово из 8 букв.", spec: { parts: [pic("🧀", "сыр"), txt("ОЕЖКА")] } },
    { answer: "Лукоморье", value: 400, prompt: "Ребус № 176. Слово из 9 букв.", spec: { parts: [pic("🧅", "лук"), txt("ОМОРЬЕ")] } },
  ],
  emoji: [
    { answer: "Буратино", variants: ["Приключения Буратино", "Золотой ключик", "Золотой ключик, или Приключения Буратино"], value: 300, prompt: "Эмодзи-шифр № 102: сказка и фильм.", spec: { lines: [["🪵", "👦", "👃"], ["🐢", "🔑", "✨"]] } },
    { answer: "Аватар", variants: ["Avatar"], value: 300, prompt: "Эмодзи-шифр № 103: фильм.", spec: { lines: [["🔵", "👽", "🏹"], ["🌳", "🐉", "🪐"]] } },
    { answer: "Снежная королева", value: 300, prompt: "Эмодзи-шифр № 104: сказка.", spec: { lines: [["❄️", "👑", "👸"], ["👦", "🧊", "👧", "🌹"]] } },
    { answer: "Корпорация монстров", variants: ["Monsters, Inc.", "Корпорация монстров (мультфильм)"], value: 300, prompt: "Эмодзи-шифр № 105: мультфильм.", spec: { lines: [["👹", "🏢"], ["🚪", "👧", "😱"]] } },
    { answer: "Человек-муравей", variants: ["Человек-муравей и Оса", "Ant-Man"], value: 300, prompt: "Эмодзи-шифр № 106: фильм.", spec: { lines: [["🐜", "👨"], ["🦸", "🔬"]] } },
    { answer: "Утро вечера мудренее", variants: ["Утро вечера мудреней"], value: 400, prompt: "Эмодзи-шифр № 107: пословица.", spec: { lines: [["🌅", "➡️", "🧠", "➕"], ["🌆", "➡️", "🧠", "➖"]] } },
  ],
  hidden: [
    { answer: "Волк", value: 300, prompt: "Найди лишнее № 130: что здесь лишнее?", spec: { base: "🐶", odd: "🐺", cols: 8, rows: 5, seed: 3011 } },
    { answer: "Панда", value: 200, prompt: "Найди лишнее № 131: что здесь лишнее?", spec: { base: "🐻", odd: "🐼", cols: 8, rows: 5, seed: 3012 } },
    { answer: "Скрипка", value: 300, prompt: "Найди лишнее № 132: что здесь лишнее?", spec: { base: "🎸", odd: "🎻", cols: 8, rows: 5, seed: 3013 } },
    { answer: "Земля", variants: ["Глобус", "Планета Земля", "Планета"], value: 300, prompt: "Найди лишнее № 133: что здесь лишнее?", spec: { base: "🪐", odd: "🌍", cols: 8, rows: 5, seed: 3014 } },
  ],
  fragment: [
    { answer: "Храм Христа Спасителя", variants: ["ХХС", "Храм Христа"], value: 300, prompt: "По фрагменту № 48: достопримечательность.", spec: { mode: "tiles", cols: 4, rows: 3, seed: 3048 }, file: "Cathedral of Christ the Saviour 2024.jpg" },
    { answer: "Мон-Сен-Мишель", variants: ["Мон Сен Мишель", "Сен-Мишель"], value: 400, prompt: "По фрагменту № 49: достопримечательность.", spec: { mode: "tiles", cols: 4, rows: 3, seed: 3049 }, file: "Mont-Saint-Michel vu du ciel.jpg" },
    { answer: "Кёльнский собор", variants: ["Кельнский собор"], value: 400, prompt: "По фрагменту № 50: достопримечательность.", spec: { mode: "tiles", cols: 4, rows: 3, seed: 3050 }, file: "Kölner Dom nachts 2013.jpg" },
    { answer: "Альгамбра", variants: ["Альхамбра"], value: 500, prompt: "По фрагменту № 51: достопримечательность.", spec: { mode: "tiles", cols: 4, rows: 3, seed: 3051 }, file: "Alhambra in the evening.jpg" },
  ],
  blur: [
    { answer: "Носорог", value: 200, prompt: "Размытое фото № 49: животное.", spec: { effect: "blur" }, file: "Indian rhinoceros (Rhinoceros unicornis) 1.jpg" },
    // Попугай отбракован дважды: «Ara» в имени файла, затем факт-чекер сузил ответ до «Гиацинтовый ара».
    { answer: "Броненосец", value: 300, prompt: "Размытое фото № 50: животное.", spec: { effect: "blur" }, file: "Nine-banded armadillo (13594).jpg" },
    { answer: "Верблюд", variants: ["Дромедар", "Одногорбый верблюд"], value: 200, prompt: "Размытое фото № 51: животное.", spec: { effect: "blur" }, file: "Dromedary in Thar desert.jpg" },
    { answer: "Черепаха", variants: ["Гигантская черепаха", "Слоновая черепаха"], value: 300, prompt: "Размытое фото № 52: животное.", spec: { effect: "blur" }, file: "Aldabra giant tortoise (Aldabrachelys gigantea) - Alibel Tortoise Park - Mahe - Seychelles - 01.jpg" },
  ],
  logo: [
    // Google (Google 2015 logo.svg) отбракован LLM-ревью: «утечка» в имени файла; вместо него eBay.
    { answer: "eBay", variants: ["Ибэй", "Ибей", "Ebay"], value: 300, prompt: "Логотип № 82: интернет-магазин.", spec: { effect: "blur", background: "#ffffff" }, file: "EBay logo.svg" },
    { answer: "IKEA", variants: ["Икеа", "Икея"], value: 200, prompt: "Логотип № 83: бренд.", spec: { effect: "blur", background: "#ffffff" }, file: "Ikea logo.svg" },
    { answer: "Nintendo", variants: ["Нинтендо"], value: 300, prompt: "Логотип № 84: компания.", spec: { effect: "blur", background: "#ffffff" }, file: "Nintendo.svg" },
    { answer: "Visa", variants: ["Виза"], value: 200, prompt: "Логотип № 85: бренд.", spec: { effect: "blur", background: "#ffffff" }, file: "Visa Inc. logo.svg" },
    { answer: "Sony", variants: ["Сони"], value: 200, prompt: "Логотип № 86: компания.", spec: { effect: "blur", background: "#ffffff" }, file: "Sony logo.svg" },
    { answer: "Airbnb", variants: ["Эйрбиэнби", "Эйрбнб"], value: 400, prompt: "Логотип № 87: сервис.", spec: { effect: "blur", background: "#ffffff" }, file: "Airbnb Logo Bélo.svg" },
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
  // --only=blur — повторить один формат; --skip=Бегемот — пропустить уже принятые ответы.
  const only = process.argv.find((arg) => arg.startsWith("--only="))?.slice(7);
  const skip = new Set(
    (process.argv.find((arg) => arg.startsWith("--skip="))?.slice(7) ?? "").split(",").filter(Boolean),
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
    const { data, error } = await supabase
      .from("question_packs")
      .insert({
        status: "reviewing",
        source_notes: `Пополнение 30.11.2026 — картинки вручную (${format}): ${PICTURE_CATEGORY[format]}`,
      })
      .select("id")
      .single();
    if (error || !data) throw new Error(error?.message ?? "pack_insert");
    const ok = await reviewDrafts(data.id as string, drafts(format), {
      concurrency: 3,
      existing,
    });
    await supabase
      .from("question_packs")
      .update({ status: ok ? "ready" : "failed", error: ok ? null : "empty_after_review" })
      .eq("id", data.id);
    console.log(`${format}: pack ${data.id} +${ok}/${drafts(format).length}`);
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
