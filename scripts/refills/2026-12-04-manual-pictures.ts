/**
 * Пополнение 04.12.2026: картиночные задания, собранные вручную, как 13.11–30.11
 * (автогенерация GROW_PICTURES даёт повторы ответов и несуществующие файлы Commons).
 * Черновики проходят тот же reviewDrafts (безопасность, повторы, утечка, проход
 * picture: ребус читается в ответ, эмодзи есть в Twemoji, файл Commons существует,
 * лицензия свободная) и ложатся в пачки question_packs; выкладка в банк
 * ВЫКЛЮЧЕННЫМИ — scripts/refills/2026-12-04-publish-pictures.ts.
 *
 *   OPENROUTER_MODEL=google/gemini-3.6-flash \
 *     npx tsx --conditions=react-server scripts/refills/2026-12-04-manual-pictures.ts [--check]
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
    { answer: "Шаровары", value: 400, prompt: "Ребус № 177. Слово из 8 букв.", spec: { parts: [pic("🎈", "шар"), txt("ОВАРЫ")] } },
    { answer: "Рыбалка", value: 200, prompt: "Ребус № 178. Слово из 7 букв.", spec: { parts: [pic("🐟", "рыба"), txt("ЛКА")] } },
    { answer: "Заслонка", value: 400, prompt: "Ребус № 179. Слово из 8 букв.", spec: { parts: [txt("ЗА"), pic("🐘", "слон"), txt("КА")] } },
    { answer: "Приключение", value: 500, prompt: "Ребус № 180. Слово из 11 букв.", spec: { parts: [txt("ПРИ"), pic("🔑", "ключ"), txt("ЕНИЕ")] } },
    { answer: "Волкодав", value: 300, prompt: "Ребус № 181. Слово из 8 букв.", spec: { parts: [pic("🐺", "волк"), txt("ОДАВ")] } },
    { answer: "Китобой", value: 300, prompt: "Ребус № 182. Слово из 7 букв.", spec: { parts: [pic("🐋", "кит"), txt("ОБОЙ")] } },
    { answer: "Домофон", value: 200, prompt: "Ребус № 183. Слово из 7 букв.", spec: { parts: [pic("🏠", "дом"), txt("ОФОН")] } },
    { answer: "Поднос", value: 300, prompt: "Ребус № 184. Слово из 6 букв.", spec: { parts: [txt("ПОД"), pic("👃", "нос")] } },
    { answer: "Скотч", value: 300, prompt: "Ребус № 185. Слово из 5 букв.", spec: { parts: [txt("С"), pic("🐱", "кот"), txt("Ч")] } },
  ],
  emoji: [
    { answer: "Дюна", variants: ["Dune"], value: 300, prompt: "Эмодзи-шифр № 108: фильм.", spec: { lines: [["🏜️", "🪱", "👦"], ["🌶️", "✨", "🪐"]] } },
    { answer: "Кунг-фу Панда", variants: ["Kung Fu Panda", "Кунфу Панда"], value: 200, prompt: "Эмодзи-шифр № 109: мультфильм.", spec: { lines: [["🐼", "🥋"], ["🥟", "🐯", "🐢"]] } },
    { answer: "Уэнсдэй", variants: ["Wednesday", "Уэнздей", "Уэнсдей"], value: 300, prompt: "Эмодзи-шифр № 110: сериал.", spec: { lines: [["🖤", "👧", "🎻"], ["✋", "🏫", "🐺"]] } },
    { answer: "Очень странные дела", variants: ["Stranger Things"], value: 300, prompt: "Эмодзи-шифр № 111: сериал.", spec: { lines: [["🚲", "👦", "👦", "🔦"], ["🧇", "👧", "🙃", "🌀"]] } },
    { answer: "Аладдин", variants: ["Aladdin"], value: 200, prompt: "Эмодзи-шифр № 112: мультфильм.", spec: { lines: [["🪔", "🧞"], ["🐒", "🧶", "🕌"]] } },
    { answer: "Слово — серебро, молчание — золото", variants: ["Слово серебро, молчание золото", "Молчание — золото"], value: 400, prompt: "Эмодзи-шифр № 113: пословица.", spec: { lines: [["💬", "🥈"], ["🤐", "🥇"]] } },
  ],
  hidden: [
    { answer: "Лев", value: 200, prompt: "Найди лишнее № 134: что здесь лишнее?", spec: { base: "🐱", odd: "🦁", cols: 8, rows: 5, seed: 4121 } },
    { answer: "Лебедь", value: 300, prompt: "Найди лишнее № 135: что здесь лишнее?", spec: { base: "🦆", odd: "🦢", cols: 8, rows: 5, seed: 4122 } },
    { answer: "Саксофон", value: 300, prompt: "Найди лишнее № 136: что здесь лишнее?", spec: { base: "🎺", odd: "🎷", cols: 8, rows: 5, seed: 4123 } },
    { answer: "Пончик", variants: ["Донат", "Пышка"], value: 200, prompt: "Найди лишнее № 137: что здесь лишнее?", spec: { base: "🍪", odd: "🍩", cols: 8, rows: 5, seed: 4124 } },
    { answer: "Лиса", value: 300, prompt: "Найди лишнее № 138: что здесь лишнее?", spec: { base: "🐶", odd: "🦊", cols: 8, rows: 5, seed: 4125 } },
  ],
  fragment: [
    { answer: "Собор Парижской Богоматери", variants: ["Нотр-Дам", "Нотр-Дам-де-Пари", "Нотр-Дам де Пари"], value: 300, prompt: "По фрагменту № 52: достопримечательность.", spec: { mode: "tiles", cols: 4, rows: 3, seed: 4152 }, file: "Notre-Dame de Paris, 4 October 2017.jpg" },
    { answer: "Карлов мост", variants: ["Карлов мост в Праге"], value: 400, prompt: "По фрагменту № 53: достопримечательность.", spec: { mode: "tiles", cols: 4, rows: 3, seed: 4153 }, file: "Prague 07-2016 view from Lesser Town Tower of Charles Bridge img3.jpg" },
    { answer: "Флорентийский собор", variants: ["Санта-Мария-дель-Фьоре", "Собор Санта-Мария-дель-Фьоре", "Дуомо"], value: 500, prompt: "По фрагменту № 54: достопримечательность.", spec: { mode: "tiles", cols: 4, rows: 3, seed: 4154 }, file: "Cattedrale di Santa Maria del Fiore – Il Duomo di Firenze.jpg" },
    { answer: "Запретный город", variants: ["Гугун"], value: 400, prompt: "По фрагменту № 55: достопримечательность.", spec: { mode: "tiles", cols: 4, rows: 3, seed: 4155 }, file: "The Forbidden City - View from Coal Hill.jpg" },
    { answer: "Сакре-Кёр", variants: ["Сакре-Кер", "Базилика Сакре-Кёр"], value: 400, prompt: "По фрагменту № 56: достопримечательность.", spec: { mode: "tiles", cols: 4, rows: 3, seed: 4156 }, file: "Le sacre coeur.jpg" },
  ],
  blur: [
    { answer: "Слон", variants: ["Африканский слон"], value: 200, prompt: "Размытое фото № 53: животное.", spec: { effect: "blur" }, file: "African Bush Elephant.jpg" },
    { answer: "Тигр", variants: ["Бенгальский тигр"], value: 200, prompt: "Размытое фото № 54: животное.", spec: { effect: "blur" }, file: "Bengal tiger (Panthera tigris tigris) female 3 crop.jpg" },
    { answer: "Горилла", variants: ["Западная горилла"], value: 300, prompt: "Размытое фото № 55: животное.", spec: { effect: "blur" }, file: "Gorille des plaines de l'ouest à l'Espace Zoologique.jpg" },
    { answer: "Белка", variants: ["Белочка"], value: 200, prompt: "Размытое фото № 56: животное.", spec: { effect: "blur" }, file: "Squirrel posing.jpg" },
    { answer: "Лемур", variants: ["Кошачий лемур", "Лемур катта", "Катта"], value: 400, prompt: "Размытое фото № 57: животное.", spec: { effect: "blur" }, file: "Ring-tailed lemur (Lemur catta).jpg" },
  ],
  logo: [
    // 1-й заход отбракован целиком: вордмарки (Netflix, Amazon, Microsoft, Intel, Lenovo,
    // Xiaomi, Pinterest) — на логотипе буквы названия. Ниже — только знаки без букв.
    { answer: "Apple Music", variants: ["Эппл Мьюзик", "Эпл Мьюзик"], value: 300, prompt: "Логотип № 88: музыкальный сервис.", spec: { effect: "blur", background: "#ffffff" }, file: "Apple Music icon.svg" },
    { answer: "Slack", variants: ["Слак", "Слэк"], value: 400, prompt: "Логотип № 89: рабочий мессенджер.", spec: { effect: "blur", background: "#ffffff" }, file: "Slack icon 2019.svg" },
    { answer: "Viber", variants: ["Вайбер"], value: 200, prompt: "Логотип № 90: мессенджер.", spec: { effect: "blur", background: "#ffffff" }, file: "Viber logo 2018 (without text).svg" },
    { answer: "Signal", variants: ["Сигнал"], value: 400, prompt: "Логотип № 91: мессенджер.", spec: { effect: "blur", background: "#ffffff" }, file: "Signal-Logo.svg" },
    { answer: "Microsoft Edge", variants: ["Edge", "Майкрософт Эдж", "Эдж"], value: 300, prompt: "Логотип № 92: браузер.", spec: { effect: "blur", background: "#ffffff" }, file: "Microsoft Edge logo (2019).svg" },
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
        source_notes: `Пополнение 04.12.2026 — картинки вручную (${format}): ${PICTURE_CATEGORY[format]}`,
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
