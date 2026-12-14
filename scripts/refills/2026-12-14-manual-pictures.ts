/**
 * Пополнение 14.12.2026: картиночные задания, собранные вручную, как 13.11–11.12
 * (автогенерация GROW_PICTURES даёт повторы ответов и несуществующие файлы Commons).
 * Черновики проходят тот же reviewDrafts (безопасность, повторы, утечка, проход
 * picture: ребус читается в ответ, эмодзи есть в Twemoji, файл Commons существует,
 * лицензия свободная) и ложатся в пачки question_packs; выкладка в банк
 * ВЫКЛЮЧЕННЫМИ — scripts/refills/2026-12-14-publish-pictures.ts.
 *
 *   OPENROUTER_MODEL=google/gemini-3.6-flash \
 *     npx tsx --conditions=react-server scripts/refills/2026-12-14-manual-pictures.ts [--check]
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
    { answer: "Сыщик", variants: ["Сыщик-детектив"], value: 300, prompt: "Ребус № 198. Слово из 5 букв.", spec: { parts: [pic("🧀", "сыр", { cutEnd: 1 }), txt("ЩИК")] } },
    { answer: "Змейка", value: 200, prompt: "Ребус № 199. Слово из 6 букв.", spec: { parts: [pic("🐍", "змея", { cutEnd: 1 }), txt("ЙКА")] } },
    { answer: "Деревня", value: 300, prompt: "Ребус № 200. Слово из 7 букв.", spec: { parts: [pic("🌳", "дерево", { cutEnd: 1 }), txt("НЯ")] } },
    { answer: "Оленина", value: 300, prompt: "Ребус № 201. Слово из 7 букв.", spec: { parts: [pic("🦌", "олень", { cutEnd: 1 }), txt("ИНА")] } },
    { answer: "Грибок", value: 200, prompt: "Ребус № 202. Слово из 6 букв.", spec: { parts: [pic("🍄", "гриб"), txt("ОК")] } },
    { answer: "Шарада", value: 400, prompt: "Ребус № 203. Слово из 6 букв.", spec: { parts: [pic("🎈", "шар"), txt("АДА")] } },
  ],
  emoji: [
    { answer: "Бэтмен", variants: ["Batman", "Бэтмeн", "Бетмен"], value: 200, prompt: "Эмодзи-шифр № 126: фильм.", spec: { lines: [["🦇", "🧔‍♂️", "🌃"], ["🃏", "🚨", "🏙️"]] } },
    { answer: "Хатико", variants: ["Хатико: Самый верный друг", "Hachi", "Hachiko"], value: 300, prompt: "Эмодзи-шифр № 127: фильм.", spec: { lines: [["🐕", "🚉", "⏳"], ["👨‍🏫", "❤️", "🌸"]] } },
    { answer: "Годзилла", variants: ["Godzilla"], value: 300, prompt: "Эмодзи-шифр № 128: фильм.", spec: { lines: [["🦖", "🌊", "🏙️"], ["💥", "🗾"]] } },
    { answer: "Мулан", variants: ["Mulan"], value: 400, prompt: "Эмодзи-шифр № 129: мультфильм.", spec: { lines: [["👧", "✂️", "➡️", "💂"], ["🐉", "⚔️", "🏯"]] } },
    { answer: "Ум хорошо, а два лучше", variants: ["Ум хорошо а два лучше", "Одна голова хорошо, а две лучше"], value: 300, prompt: "Эмодзи-шифр № 130: пословица.", spec: { lines: [["🧠", "👍"], ["🧠", "🧠", "😃"]] } },
    { answer: "Не всё коту масленица", variants: ["Не все коту масленица", "Не всё коту масленица, будет и Великий пост"], value: 500, prompt: "Эмодзи-шифр № 131: пословица.", spec: { lines: [["🚫", "💯", "🐱"], ["🥞", "🧈", "🎉"]] } },
  ],
  hidden: [
    { answer: "Бык", variants: ["Бычок", "Вол"], value: 300, prompt: "Найди лишнее № 151: что здесь лишнее?", spec: { base: "🐄", odd: "🐂", cols: 8, rows: 5, seed: 4401 } },
    { answer: "Торт", variants: ["Праздничный торт", "Торт на день рождения"], value: 300, prompt: "Найди лишнее № 152: что здесь лишнее?", spec: { base: "🍰", odd: "🎂", cols: 8, rows: 5, seed: 4402 } },
    { answer: "Рыба-фугу", variants: ["Фугу", "Иглобрюх", "Рыба-ёж", "Рыба фугу"], value: 400, prompt: "Найди лишнее № 153: что здесь лишнее?", spec: { base: "🐟", odd: "🐡", cols: 8, rows: 5, seed: 4403 } },
    { answer: "Ручка", variants: ["Шариковая ручка", "Авторучка"], value: 300, prompt: "Найди лишнее № 154: что здесь лишнее?", spec: { base: "✏️", odd: "🖊️", cols: 8, rows: 5, seed: 4404 } },
    { answer: "Шляпа", variants: ["Соломенная шляпа", "Панама"], value: 200, prompt: "Найди лишнее № 155: что здесь лишнее?", spec: { base: "🧢", odd: "👒", cols: 8, rows: 5, seed: 4405 } },
    { answer: "Бутерброд", variants: ["Сэндвич"], value: 200, prompt: "Найди лишнее № 156: что здесь лишнее?", spec: { base: "🍕", odd: "🥪", cols: 8, rows: 5, seed: 4406 } },
  ],
  fragment: [
    { answer: "Главное здание МГУ", variants: ["МГУ", "Московский университет", "Здание МГУ", "МГУ на Воробьёвых горах"], value: 300, prompt: "По фрагменту № 67: достопримечательность.", spec: { mode: "tiles", cols: 4, rows: 3, seed: 4467 }, file: "Moscow State University.jpg" },
    { answer: "Фонтан Треви", variants: ["Треви", "Fontana di Trevi"], value: 300, prompt: "По фрагменту № 68: достопримечательность.", spec: { mode: "tiles", cols: 4, rows: 3, seed: 4468 }, file: "Fontaine Trevi - Rome.jpg" },
    { answer: "Ростральные колонны", variants: ["Ростральная колонна", "Ростральные колонны на Стрелке"], value: 400, prompt: "По фрагменту № 69: достопримечательность.", spec: { mode: "tiles", cols: 4, rows: 3, seed: 4469 }, file: "Rostral column Saint Petersburg.jpg" },
    { answer: "Бруклинский мост", variants: ["Brooklyn Bridge", "Бруклинский"], value: 300, prompt: "По фрагменту № 70: достопримечательность.", spec: { mode: "tiles", cols: 4, rows: 3, seed: 4470 }, file: "Brooklyn Bridge Manhattan.jpg" },
  ],
  blur: [
    { answer: "Снежный барс", variants: ["Ирбис", "Барс"], value: 400, prompt: "Размытое фото № 68: животное.", spec: { effect: "blur" }, file: "Snow leopard portrait.jpg" },
    { answer: "Морская звезда", variants: ["Звезда"], value: 200, prompt: "Размытое фото № 69: животное.", spec: { effect: "blur" }, file: "Common starfish - torbay.jpg" },
    { answer: "Тапир", variants: ["Чепрачный тапир", "Малайский тапир"], value: 500, prompt: "Размытое фото № 70: животное.", spec: { effect: "blur" }, file: "Malayan Tapir.JPG" },
    { answer: "Хорёк", variants: ["Хорек", "Фретка", "Домашний хорёк"], value: 300, prompt: "Размытое фото № 71: животное.", spec: { effect: "blur" }, file: "Mustela putorius furo 0zz.jpg" },
    { answer: "Медуза", variants: ["Медузы", "Аурелия", "Ушастая медуза"], value: 200, prompt: "Размытое фото № 72: животное.", spec: { effect: "blur" }, file: "Aurelia aurita (Cnidaria) Luc Viatour.jpg" },
  ],
  logo: [
    // Только знаки без букв названия, файлы Commons со свободной лицензией (проверено вручную по превью).
    // Messenger и Threads отклонены ревью — бренды Meta (правило проекта); Brave добавлен отдельным
    // запуском --only=logo --skip=Messenger|Threads|Google Play|Красный Крест.
    { answer: "Messenger", variants: ["Facebook Messenger", "Мессенджер", "Фейсбук Мессенджер"], value: 300, prompt: "Логотип № 102: приложение.", spec: { effect: "blur", background: "#ffffff" }, file: "Facebook Messenger logo 2020.svg" },
    { answer: "Threads", variants: ["Тредс", "Threads от Instagram"], value: 400, prompt: "Логотип № 103: соцсеть.", spec: { effect: "blur", background: "#ffffff" }, file: "Threads (app) logo.svg" },
    { answer: "Google Play", variants: ["Гугл Плей", "Play Маркет", "Google Play Маркет", "Плей Маркет"], value: 200, prompt: "Логотип № 104: магазин приложений.", spec: { effect: "blur", background: "#ffffff" }, file: "Google Play 2022 icon.svg" },
    { answer: "Красный Крест", variants: ["Международный Красный Крест", "Red Cross", "МККК"], value: 200, prompt: "Логотип № 105: организация.", spec: { effect: "blur", background: "#ffffff" }, file: "Flag of the Red Cross.svg" },
    { answer: "Brave", variants: ["Брейв", "Брэйв"], value: 500, prompt: "Логотип № 106: браузер.", spec: { effect: "blur", background: "#ffffff" }, file: "Brave lion icon.svg" },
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
        source_notes: `Пополнение 14.12.2026 — картинки вручную (${format}): ${PICTURE_CATEGORY[format]}`,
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
