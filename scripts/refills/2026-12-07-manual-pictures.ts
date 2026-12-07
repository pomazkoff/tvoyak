/**
 * Пополнение 07.12.2026: картиночные задания, собранные вручную, как 13.11–04.12
 * (автогенерация GROW_PICTURES даёт повторы ответов и несуществующие файлы Commons).
 * Черновики проходят тот же reviewDrafts (безопасность, повторы, утечка, проход
 * picture: ребус читается в ответ, эмодзи есть в Twemoji, файл Commons существует,
 * лицензия свободная) и ложатся в пачки question_packs; выкладка в банк
 * ВЫКЛЮЧЕННЫМИ — scripts/refills/2026-12-07-publish-pictures.ts.
 *
 *   OPENROUTER_MODEL=google/gemini-3.6-flash \
 *     npx tsx --conditions=react-server scripts/refills/2026-12-07-manual-pictures.ts [--check]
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
    { answer: "Котёнок", variants: ["Котенок"], value: 200, prompt: "Ребус № 186. Слово из 7 букв.", spec: { parts: [pic("🐱", "кот"), txt("ЁНОК")] } },
    { answer: "Зубочистка", value: 400, prompt: "Ребус № 187. Слово из 10 букв.", spec: { parts: [pic("🦷", "зуб"), txt("ОЧИСТКА")] } },
    { answer: "Домосед", value: 300, prompt: "Ребус № 188. Слово из 7 букв.", spec: { parts: [pic("🏠", "дом"), txt("ОСЕД")] } },
    { answer: "Сыроварня", value: 400, prompt: "Ребус № 189. Слово из 9 букв.", spec: { parts: [pic("🧀", "сыр"), txt("ОВАРНЯ")] } },
    { answer: "Грибник", value: 300, prompt: "Ребус № 190. Слово из 7 букв.", spec: { parts: [pic("🍄", "гриб"), txt("НИК")] } },
    { answer: "Звездопад", value: 400, prompt: "Ребус № 191. Слово из 9 букв.", spec: { parts: [pic("⭐", "звезда", { cutEnd: 1 }), txt("ОПАД")] } },
  ],
  emoji: [
    { answer: "Барби", variants: ["Barbie"], value: 200, prompt: "Эмодзи-шифр № 114: фильм.", spec: { lines: [["👱‍♀️", "💗", "🏖️"], ["🚗", "👠", "🪞"]] } },
    { answer: "Оппенгеймер", variants: ["Oppenheimer"], value: 300, prompt: "Эмодзи-шифр № 115: фильм.", spec: { lines: [["👨‍🔬", "🎩", "💣"], ["🏜️", "💥", "☢️"]] } },
    { answer: "Интерстеллар", variants: ["Interstellar"], value: 400, prompt: "Эмодзи-шифр № 116: фильм.", spec: { lines: [["🚀", "🕳️", "🪐"], ["👨", "👧", "📚", "⏳"]] } },
    { answer: "Король и Шут", variants: ["Король и шут", "КиШ"], value: 300, prompt: "Эмодзи-шифр № 117: сериал.", spec: { lines: [["👑", "🃏"], ["🎸", "🤘", "🎤"]] } },
    { answer: "Делу время — потехе час", variants: ["Делу время, потехе час", "Делу время потехе час"], value: 400, prompt: "Эмодзи-шифр № 118: пословица.", spec: { lines: [["💼", "⏳"], ["🎉", "1️⃣", "🕐"]] } },
    { answer: "Не имей сто рублей, а имей сто друзей", variants: ["Не имей сто рублей а имей сто друзей", "Не имей сто рублей"], value: 500, prompt: "Эмодзи-шифр № 119: пословица.", spec: { lines: [["🚫", "💯", "💵"], ["✅", "💯", "🧑‍🤝‍🧑"]] } },
  ],
  hidden: [
    { answer: "Единорог", value: 200, prompt: "Найди лишнее № 139: что здесь лишнее?", spec: { base: "🐴", odd: "🦄", cols: 8, rows: 5, seed: 4201 } },
    { answer: "Полицейская машина", variants: ["Полиция", "Машина полиции"], value: 300, prompt: "Найди лишнее № 140: что здесь лишнее?", spec: { base: "🚗", odd: "🚓", cols: 8, rows: 5, seed: 4202 } },
    { answer: "Банджо", value: 400, prompt: "Найди лишнее № 141: что здесь лишнее?", spec: { base: "🎸", odd: "🪕", cols: 8, rows: 5, seed: 4203 } },
    { answer: "Акула", value: 200, prompt: "Найди лишнее № 142: что здесь лишнее?", spec: { base: "🐬", odd: "🦈", cols: 8, rows: 5, seed: 4204 } },
    { answer: "Будильник", value: 300, prompt: "Найди лишнее № 143: что здесь лишнее?", spec: { base: "⌚", odd: "⏰", cols: 8, rows: 5, seed: 4205 } },
    { answer: "Кофе", variants: ["Чашка кофе"], value: 200, prompt: "Найди лишнее № 144: что здесь лишнее?", spec: { base: "🍵", odd: "☕", cols: 8, rows: 5, seed: 4206 } },
  ],
  fragment: [
    { answer: "Башни Петронас", variants: ["Петронас", "Петронас-Тауэрс", "Petronas Towers"], value: 400, prompt: "По фрагменту № 57: достопримечательность.", spec: { mode: "tiles", cols: 4, rows: 3, seed: 4257 }, file: "2016 Kuala Lumpur, Petronas Towers (21).jpg" },
    { answer: "Собор Святого Петра", variants: ["Собор Святого Петра в Ватикане", "Базилика Святого Петра"], value: 400, prompt: "По фрагменту № 58: достопримечательность.", spec: { mode: "tiles", cols: 4, rows: 3, seed: 4258 }, file: "01 St Peter's Basilica Facade.jpg" },
    { answer: "Марина Бэй Сэндс", variants: ["Marina Bay Sands", "Марина-Бэй-Сэндс"], value: 400, prompt: "По фрагменту № 59: достопримечательность.", spec: { mode: "tiles", cols: 4, rows: 3, seed: 4259 }, file: "Cricket match and Marina Bay Sands Hotel in Singapore.jpg" },
    { answer: "Спейс-Нидл", variants: ["Спейс Нидл", "Space Needle", "Космическая игла"], value: 500, prompt: "По фрагменту № 60: достопримечательность.", spec: { mode: "tiles", cols: 4, rows: 3, seed: 4260 }, file: "Seattle (WA, USA), Space Needle -- 2022 -- 1541.jpg" },
    { answer: "Харбор-Бридж", variants: ["Харбор Бридж", "Сиднейский мост", "Sydney Harbour Bridge", "Мост Харбор-Бридж"], value: 400, prompt: "По фрагменту № 61: достопримечательность.", spec: { mode: "tiles", cols: 4, rows: 3, seed: 4261 }, file: "Sydney Harbour Bridge from Circular Quay.jpg" },
  ],
  blur: [
    { answer: "Павлин", value: 200, prompt: "Размытое фото № 58: животное.", spec: { effect: "blur" }, file: "Paonroue.JPG" },
    { answer: "Дельфин", variants: ["Афалина"], value: 200, prompt: "Размытое фото № 59: животное.", spec: { effect: "blur" }, file: "Tursiops truncatus 01.jpg" },
    { answer: "Рысь", variants: ["Обыкновенная рысь"], value: 300, prompt: "Размытое фото № 60: животное.", spec: { effect: "blur" }, file: "Lynx lynx-4.JPG" },
    { answer: "Попугай ара", variants: ["Ара", "Попугай", "Красный ара"], value: 300, prompt: "Размытое фото № 61: животное.", spec: { effect: "blur" }, file: "Scarlet macaw (Ara macao cyanopterus) Copan.jpg" },
    { answer: "Бурый медведь", variants: ["Медведь"], value: 200, prompt: "Размытое фото № 62: животное.", spec: { effect: "blur" }, file: "Eurasian brown bear (Ursus arctos arctos) female 1.jpg" },
  ],
  logo: [
    // Только знаки без букв названия (вордмарки Subaru/Opel/Huawei отбракованы по контактному листу).
    { answer: "Threads", variants: ["Тредс", "Трэдс"], value: 400, prompt: "Логотип № 93: соцсеть.", spec: { effect: "blur", background: "#ffffff" }, file: "Threads (app) logo.svg" },
    { answer: "Bluesky", variants: ["Блюскай", "Блускай"], value: 500, prompt: "Логотип № 94: соцсеть.", spec: { effect: "blur", background: "#ffffff" }, file: "Bluesky butterfly-logo.svg" },
    { answer: "Messenger", variants: ["Facebook Messenger", "Мессенджер", "Фейсбук Мессенджер"], value: 400, prompt: "Логотип № 95: приложение для переписки.", spec: { effect: "blur", background: "#ffffff" }, file: "Facebook Messenger logo 2020.svg" },
    { answer: "Apple Podcasts", variants: ["Подкасты", "Podcasts", "Эппл Подкастс"], value: 300, prompt: "Логотип № 96: приложение.", spec: { effect: "blur", background: "#ffffff" }, file: "Podcasts (iOS).svg" },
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
  // --only=blur — повторить один формат; --skip=Бегемот|Носорог — пропустить уже принятые ответы.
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
    const { data, error } = await supabase
      .from("question_packs")
      .insert({
        status: "reviewing",
        source_notes: `Пополнение 07.12.2026 — картинки вручную (${format}): ${PICTURE_CATEGORY[format]}`,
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
