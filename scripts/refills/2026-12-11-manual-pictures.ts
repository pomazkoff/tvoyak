/**
 * Пополнение 11.12.2026: картиночные задания, собранные вручную, как 13.11–07.12
 * (автогенерация GROW_PICTURES даёт повторы ответов и несуществующие файлы Commons).
 * Черновики проходят тот же reviewDrafts (безопасность, повторы, утечка, проход
 * picture: ребус читается в ответ, эмодзи есть в Twemoji, файл Commons существует,
 * лицензия свободная) и ложатся в пачки question_packs; выкладка в банк
 * ВЫКЛЮЧЕННЫМИ — scripts/refills/2026-12-11-publish-pictures.ts.
 *
 *   OPENROUTER_MODEL=google/gemini-3.6-flash \
 *     npx tsx --conditions=react-server scripts/refills/2026-12-11-manual-pictures.ts [--check]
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
    { answer: "Луноход", value: 300, prompt: "Ребус № 192. Слово из 7 букв.", spec: { parts: [pic("🌙", "луна", { cutEnd: 1 }), txt("ОХОД")] } },
    { answer: "Пчеловод", value: 300, prompt: "Ребус № 193. Слово из 8 букв.", spec: { parts: [pic("🐝", "пчела", { cutEnd: 1 }), txt("ОВОД")] } },
    { answer: "Волнорез", value: 400, prompt: "Ребус № 194. Слово из 8 букв.", spec: { parts: [pic("🌊", "волна", { cutEnd: 1 }), txt("ОРЕЗ")] } },
    { answer: "Котелок", value: 200, prompt: "Ребус № 195. Слово из 7 букв.", spec: { parts: [pic("🐱", "кот"), txt("ЕЛОК")] } },
    { answer: "Носитель", value: 300, prompt: "Ребус № 196. Слово из 8 букв.", spec: { parts: [pic("👃", "нос"), txt("ИТЕЛЬ")] } },
    { answer: "Хлебороб", value: 400, prompt: "Ребус № 197. Слово из 8 букв.", spec: { parts: [pic("🍞", "хлеб"), txt("ОРОБ")] } },
  ],
  emoji: [
    { answer: "Вверх", variants: ["Up"], value: 300, prompt: "Эмодзи-шифр № 120: мультфильм.", spec: { lines: [["👴", "🏠", "🎈", "🎈", "🎈"], ["👦", "🐕", "🏞️"]] } },
    { answer: "Джокер", variants: ["Joker"], value: 300, prompt: "Эмодзи-шифр № 121: фильм.", spec: { lines: [["🤡", "🃏"], ["🪜", "💃", "🌆"]] } },
    { answer: "Индиана Джонс", variants: ["Indiana Jones", "Индиана Джонс: В поисках утраченного ковчега"], value: 400, prompt: "Эмодзи-шифр № 122: фильм.", spec: { lines: [["🤠", "🐍", "🗿"], ["🏺", "🪢", "🏃‍♂️", "🪨"]] } },
    { answer: "Кот из дома — мыши в пляс", variants: ["Кот из дома, мыши в пляс", "Кот из дома мыши в пляс"], value: 300, prompt: "Эмодзи-шифр № 123: пословица.", spec: { lines: [["🐱", "🏠", "➡️"], ["🐭", "🐭", "💃"]] } },
    { answer: "Яблоко от яблони недалеко падает", variants: ["Яблочко от яблоньки недалеко падает", "Яблоко от яблони"], value: 400, prompt: "Эмодзи-шифр № 124: пословица.", spec: { lines: [["🍎", "⬇️", "🌳"], ["🤏", "📏"]] } },
    { answer: "Москва не сразу строилась", variants: ["Москва не сразу строится"], value: 500, prompt: "Эмодзи-шифр № 125: пословица.", spec: { lines: [["🏙️", "🚫", "⚡"], ["🏗️", "🧱", "⏳"]] } },
  ],
  hidden: [
    { answer: "Жук", variants: ["Жучок"], value: 300, prompt: "Найди лишнее № 145: что здесь лишнее?", spec: { base: "🐞", odd: "🪲", cols: 8, rows: 5, seed: 4301 } },
    { answer: "Самокат", variants: ["Кикборд"], value: 200, prompt: "Найди лишнее № 146: что здесь лишнее?", spec: { base: "🚲", odd: "🛴", cols: 8, rows: 5, seed: 4302 } },
    { answer: "Аккордеон", variants: ["Гармонь", "Гармошка", "Баян"], value: 400, prompt: "Найди лишнее № 147: что здесь лишнее?", spec: { base: "🎹", odd: "🪗", cols: 8, rows: 5, seed: 4303 } },
    { answer: "Носок", variants: ["Носки"], value: 300, prompt: "Найди лишнее № 148: что здесь лишнее?", spec: { base: "🧤", odd: "🧦", cols: 8, rows: 5, seed: 4304 } },
    { answer: "Тако", variants: ["Такос"], value: 300, prompt: "Найди лишнее № 149: что здесь лишнее?", spec: { base: "🍔", odd: "🌮", cols: 8, rows: 5, seed: 4305 } },
    { answer: "Снег", variants: ["Снегопад", "Туча со снегом"], value: 400, prompt: "Найди лишнее № 150: что здесь лишнее?", spec: { base: "🌧️", odd: "🌨️", cols: 8, rows: 5, seed: 4306 } },
  ],
  fragment: [
    { answer: "Си-Эн Тауэр", variants: ["CN Tower", "Си Эн Тауэр", "Телебашня Торонто", "Си-Эн-Тауэр"], value: 400, prompt: "По фрагменту № 62: достопримечательность.", spec: { mode: "tiles", cols: 4, rows: 3, seed: 4362 }, file: "CN Tower, Toronto, Canada (Unsplash DJ kOgH5u0o).jpg" },
    { answer: "Тайбэй 101", variants: ["Taipei 101", "Тайбей 101", "Небоскрёб Тайбэй 101"], value: 400, prompt: "По фрагменту № 63: достопримечательность.", spec: { mode: "tiles", cols: 4, rows: 3, seed: 4363 }, file: "Taipei 101 2009 amk.jpg" },
    { answer: "Лондонский глаз", variants: ["London Eye", "Колесо обозрения Лондонский глаз", "Око Лондона"], value: 300, prompt: "По фрагменту № 64: достопримечательность.", spec: { mode: "tiles", cols: 4, rows: 3, seed: 4364 }, file: "London Eye Twilight April 2006.jpg" },
    { answer: "Потала", variants: ["Дворец Потала", "Potala"], value: 500, prompt: "По фрагменту № 65: достопримечательность.", spec: { mode: "tiles", cols: 4, rows: 3, seed: 4365 }, file: "Potala Palace (23651397662).jpg" },
    { answer: "Пантеон", variants: ["Римский Пантеон", "Пантеон в Риме", "Pantheon"], value: 400, prompt: "По фрагменту № 66: достопримечательность.", spec: { mode: "tiles", cols: 4, rows: 3, seed: 4366 }, file: "Rome Pantheon facade and Piazza della Rotonda.jpg" },
  ],
  blur: [
    { answer: "Красная панда", variants: ["Малая панда", "Рыжая панда"], value: 300, prompt: "Размытое фото № 63: животное.", spec: { effect: "blur" }, file: "Red Panda (24986761703).jpg" },
    { answer: "Калан", variants: ["Морская выдра", "Выдра"], value: 400, prompt: "Размытое фото № 64: животное.", spec: { effect: "blur" }, file: "Sea-otter-morro-bay 13.jpg" },
    { answer: "Колибри", value: 300, prompt: "Размытое фото № 65: животное.", spec: { effect: "blur" }, file: "Anna's hummingbird (41124).jpg" },
    { answer: "Шиншилла", value: 400, prompt: "Размытое фото № 66: животное.", spec: { effect: "blur" }, file: "Chinchilla lanigera1.jpg" },
    { answer: "Божья коровка", variants: ["Семиточечная божья коровка"], value: 200, prompt: "Размытое фото № 67: животное.", spec: { effect: "blur" }, file: "Coccinella septempunctata qtl1.jpg" },
  ],
  logo: [
    // Только знаки без букв названия, файлы Commons в общественном достоянии (Pinterest, Gmail, Mastodon
    // отклонены ревью — на знаке буква названия; Nintendo Switch добавлен отдельным запуском --only=logo).
    { answer: "Pinterest", variants: ["Пинтерест"], value: 300, prompt: "Логотип № 97: соцсеть.", spec: { effect: "blur", background: "#ffffff" }, file: "Pinterest Shiny Icon.svg" },
    { answer: "Discord", variants: ["Дискорд"], value: 300, prompt: "Логотип № 98: мессенджер.", spec: { effect: "blur", background: "#ffffff" }, file: "Discord logo simplified.svg" },
    { answer: "Gmail", variants: ["Гмейл", "Джимейл", "Google Почта", "Gmail.com"], value: 200, prompt: "Логотип № 99: почтовый сервис.", spec: { effect: "blur", background: "#ffffff" }, file: "Gmail icon (2020).svg" },
    { answer: "Mastodon", variants: ["Мастодон"], value: 500, prompt: "Логотип № 100: соцсеть.", spec: { effect: "blur", background: "#ffffff" }, file: "Mastodon logotype (simple) new hue.svg" },
    { answer: "Nintendo Switch", variants: ["Нинтендо Свитч", "Switch", "Свитч"], value: 300, prompt: "Логотип № 101: игровая консоль.", spec: { effect: "blur", background: "#ffffff" }, file: "Nintendo Switch Logo (without text).svg" },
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
        source_notes: `Пополнение 11.12.2026 — картинки вручную (${format}): ${PICTURE_CATEGORY[format]}`,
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
