/**
 * Пополнение 11.12.2026 — ручная вычитка черновиков поверх LLM-ревью.
 *
 * 1) Новые категории «Игрушки» и «Путешествия» (темы добавлены в grow-bank.ts):
 *      GROW_ONLY="Игрушки,Путешествия" GROW_ADD=20 \
 *        npx tsx --conditions=react-server scripts/grow-bank.ts
 * 2) Тренды: GROW_ONLY="Кино,Сериалы,Игры,Чарты,YouTube,Мемы,Блогеры" GROW_ADD=5.
 * 3) Ручные тренд-вопросы scripts/refills/2026-12-11-trend-texts.ts.
 * 4) Картинки scripts/refills/2026-12-11-manual-pictures.ts (логотипы с буквой названия — отклоняем).
 *
 * Запуски шли с OPENROUTER_MODEL=google/gemini-3.6-flash. Факт-чекер не знает событий
 * 2026 года и отбраковал проверенные вручную свежие факты — такие вопросы возвращаем
 * в черновики (restore) с источником в pack_reviews. Дубли банка (тот же вопрос в другой
 * теме), 18+/скандальные персоны, сомнительные факты — отклоняем или правим формулировку.
 * В банк (и в выбор тем) текстовые вопросы попадут только после «Принять в пул» на /admin.
 *
 *   npx tsx --conditions=react-server scripts/refills/2026-12-11-review.ts
 */
import { getServiceSupabase } from "@/lib/supabase/admin";

const NEW_CATS = "fa1ae6c5-3b03-4715-988b-b50fd7d4a754";
const KINO = "2e50daa6-f55d-430a-add4-cd84ac175d53";
const GAMES = "d17b7687-35bb-4906-afb6-dc8fc793d0f6";
const CHARTS = "2c26955a-f041-4fda-9939-c4a79665c638";
const MANUAL = "1a042cd5-a1b9-4c59-9ab2-c5cfb97488cd";
const MANUAL_MEDIA = "268afa4d-b0ee-4a26-94d6-ccd589fd5545";
const LOGO = "6a211a22-a540-4c22-9406-2784df93aaa4";

const NOTES: Record<string, string> = {
  [NEW_CATS]: "Новые категории 11.12.2026 — «Игрушки» и «Путешествия» (черновики, ручная вычитка)",
};

type Fix = {
  pack: string;
  category: string;
  answer: string;
  reject?: string;
  /** Вернуть отклонённый LLM черновик: факт проверен вручную по источнику. */
  restore?: string;
  prompt?: string;
  value?: number;
  variants?: string[];
};

const TGA = "The Game Awards 10.12.2026 (polygon.com «all winners» / «biggest reveals», 10–11.12.2026)";
const BB = "Billboard, чарты от 12.12.2026 (billboard.com, Gary Trust, 08.12.2026)";
const SPOT = "Spotify Wrapped 2026 (newsroom.spotify.com, 02.12.2026)";

const FIXES: Fix[] = [
  // «Игрушки»: дубли банка и не по теме
  { pack: NEW_CATS, category: "Игрушки", answer: "LEGO", reject: "дубль банка (Бренды: датский конструктор из пластиковых кирпичиков)" },
  { pack: NEW_CATS, category: "Игрушки", answer: "Тамагочи", reject: "дубль банка (Хиты 2000-х: электронный питомец в яйце; Бренды: Bandai 1996)" },
  { pack: NEW_CATS, category: "Игрушки", answer: "Чебурашка", reject: "не про игрушки, ответ многократно в банке (Мультфильмы, Кино)" },
  { pack: NEW_CATS, category: "Игрушки", answer: "Furby", prompt: "Эта электронная плюшевая игрушка 1998 года от Tiger Electronics сначала «говорила» на вымышленном языке, а со временем будто бы выучивала слова языка владельца." },
  { pack: NEW_CATS, category: "Игрушки", answer: "Матрёшка", prompt: "Этот русский деревянный сувенир из нескольких вкладывающихся друг в друга фигур впервые сделали в 1890-х годах в мастерской «Детское воспитание» семьи Мамонтовых." },
  // «Путешествия»: дубли, география (тема «Места»), повтор внутри пачки
  { pack: NEW_CATS, category: "Путешествия", answer: "Орёл и решка", reject: "дубль банка (ТВ-шоу: программа о путешествиях с «золотой картой»)" },
  { pack: NEW_CATS, category: "Путешествия", answer: "Сочи", reject: "география города — пересечение с темой «Места»" },
  { pack: NEW_CATS, category: "Путешествия", answer: "Пулково", reject: "повтор внутри пачки (вопрос про код LED)" },
  { pack: NEW_CATS, category: "Путешествия", answer: "Сингапур", prompt: "В каком островном городе-государстве Юго-Восточной Азии находится аэропорт Чанги, откуда выполняется один из самых длинных в мире беспосадочных рейсов — в Нью-Йорк?" },
  { pack: NEW_CATS, category: "Путешествия", answer: "Airbus A380", restore: "утечка снята правкой формулировки", prompt: "Назовите самый большой в мире серийный двухпалубный пассажирский самолёт — европейский лайнер, который выпускали с 2005 по 2021 год.", variants: ["A380", "Аэробус А380", "Эйрбас А380", "Airbus 380", "А380"] },
  // Тренды grow-bank: дубли банка, 18+/скандальные персоны, сомнительное
  { pack: KINO, category: "Кино", answer: "Мстители", reject: "дубль банка (Супергерои: команда Капитана Америки, Железного человека и Халка)" },
  { pack: KINO, category: "Кино", answer: "Хаяо Миядзаки", reject: "дубль банка (Аниме: режиссёр «Унесённых призраками»)" },
  { pack: GAMES, category: "Игры", answer: "Xbox", reject: "дубль банка (Технологии: консоль Microsoft 2001 года)" },
  { pack: GAMES, category: "Блогеры", answer: "Dr Disrespect", reject: "скандальная персона — не для семейного квиза" },
  { pack: GAMES, category: "Блогеры", answer: "Amouranth", reject: "18+ контекст (hot tub-стримы)" },
  { pack: GAMES, category: "Блогеры", answer: "Хазяева", reject: "скандальное объединение стримеров — не для семейного квиза" },
  { pack: GAMES, category: "Блогеры", answer: "Мармок", reject: "дубль банка (YouTube: комедийные монтажи игровых моментов)" },
  { pack: CHARTS, category: "YouTube", answer: "Despacito", reject: "дубль банка (Чарты: первое видео с 10 млрд просмотров)" },
  { pack: CHARTS, category: "YouTube", answer: "BadComedian", reject: "дубль банка (Блогеры: три вопроса про обзоры Евгения Баженова)" },
  { pack: CHARTS, category: "YouTube", answer: "АСМР", reject: "дубль банка (YouTube: жанр видео с шёпотом и постукиваниями)" },
  { pack: CHARTS, category: "YouTube", answer: "Wylsacom", reject: "дубль банка (Блогеры: обзоры техники Валентина Петухова)" },
  { pack: CHARTS, category: "Чарты", answer: "Tomorrowland", reject: "дубль банка (Электроника: бельгийский фестиваль в Boom)" },
  { pack: CHARTS, category: "Чарты", answer: "The Beatles", prompt: "Какая ливерпульская группа держит рекорд среди групп по числу альбомов, возглавивших официальный британский чарт альбомов?" },
  { pack: CHARTS, category: "Мемы", answer: "Гачимучи", reject: "18+ происхождение мема" },
  { pack: CHARTS, category: "Мемы", answer: "Чиназес", reject: "сомнительный факт (автор выражения не подтверждается)" },
  { pack: CHARTS, category: "Мемы", answer: "Шрек", reject: "дубль банка (Мультфильмы: зелёный огр из болота)" },
  { pack: CHARTS, category: "Мемы", answer: "Гигачад", reject: "дубль банка (Угадай мем: гипермужественный человек с резкой челюстью)" },
  { pack: CHARTS, category: "Мемы", answer: "Шайлушай", prompt: "Как зовут вымышленное синее грибоподобное существо с палкой и узелком, ставшее вирусным абсурдным мемом в TikTok осенью 2023 года?" },
  // Картинки: на знаке буква названия (то же правило, по которому ревью отклонило Pinterest)
  { pack: LOGO, category: "Логотипы", answer: "Gmail", reject: "на логотипе буква названия (M)" },
  { pack: LOGO, category: "Логотипы", answer: "Mastodon", reject: "на логотипе буква названия (m)" },
  // Ручные тренды: LLM не знает событий 2026 года — факты сверены по источникам
  { pack: MANUAL, category: "Игры", answer: "IShowSpeed", restore: TGA },
  { pack: MANUAL, category: "Игры", answer: "Yatoro", restore: TGA },
  { pack: MANUAL, category: "Игры", answer: "Леди Гага", restore: TGA },
  { pack: MANUAL, category: "Игры", answer: "Mina the Hollower", restore: TGA },
  { pack: MANUAL, category: "Игры", answer: "Зверополис", restore: TGA, variants: ["Zootopia", "Зутопия"] },
  { pack: MANUAL, category: "Сериалы", answer: "Fallout", restore: TGA },
  { pack: MANUAL, category: "Чарты", answer: "GTA VI", restore: BB },
  { pack: MANUAL, category: "Чарты", answer: "23", restore: BB },
  { pack: MANUAL, category: "Кино", answer: "Ёлки", restore: "film.ru «Ёлки 13» (2026), sobaka.ru 09.12.2026 — премьера 10.12.2026" },
  { pack: MANUAL_MEDIA, category: "Чарты", answer: "Dominic Fike", restore: SPOT },
  { pack: MANUAL_MEDIA, category: "Чарты", answer: "Olivia Dean", restore: SPOT },
  { pack: MANUAL_MEDIA, category: "Чарты", answer: "Ariana Grande", restore: BB },
  { pack: MANUAL_MEDIA, category: "Чарты", answer: "Fall Out Boy", restore: BB },
];

async function main() {
  const supabase = getServiceSupabase();
  const packs = [...new Set(FIXES.map((fix) => fix.pack))];
  const { data: items, error } = await supabase
    .from("pack_items")
    .select("id, pack_id, category, answer, status")
    .in("pack_id", packs);
  if (error || !items) throw new Error(error?.message ?? "items");
  for (const fix of FIXES) {
    const want = fix.restore ? "rejected" : "draft";
    const item = items.find(
      (row) => row.pack_id === fix.pack && row.category === fix.category && row.answer === fix.answer && row.status === want,
    );
    if (!item) {
      console.log(`skip (нет ${want}):`, fix.category, fix.answer);
      continue;
    }
    if (fix.reject) {
      await supabase.from("pack_items").update({ status: "rejected" }).eq("id", item.id);
      await supabase.from("pack_reviews").insert({
        pack_id: fix.pack, item_id: item.id, pass: "fact", status: "failed",
        notes: `ручная вычитка 11.12: ${fix.reject}`,
      });
      console.log("rejected:", fix.answer, "—", fix.reject);
      continue;
    }
    const patch: Record<string, unknown> = {};
    if (fix.restore) patch.status = "draft";
    if (fix.prompt) patch.prompt = fix.prompt;
    if (fix.value) patch.value = fix.value;
    if (fix.variants) patch.variants = fix.variants;
    await supabase.from("pack_items").update(patch).eq("id", item.id);
    if (fix.restore)
      await supabase.from("pack_reviews").insert({
        pack_id: fix.pack, item_id: item.id, pass: "fact", status: "passed",
        notes: `ручная вычитка 11.12: LLM-факт-чекер не знает событий 2026 года; факт сверен по источнику — ${fix.restore}`,
      });
    console.log(fix.restore ? "restored:" : "edited:", fix.answer, Object.keys(patch).join(","));
  }
  for (const [pack, notes] of Object.entries(NOTES))
    await supabase.from("question_packs").update({ source_notes: notes }).eq("id", pack);
  // Пачки, где после вычитки есть черновики, — «ready» (видны в /admin для «Принять в пул»).
  for (const pack of packs) {
    const { count } = await supabase.from("pack_items").select("id", { count: "exact", head: true }).eq("pack_id", pack).eq("status", "draft");
    if (count) await supabase.from("question_packs").update({ status: "ready", error: null }).eq("id", pack).in("status", ["failed", "ready"]);
  }
  const { data: left } = await supabase.from("pack_items").select("category").in("pack_id", packs).eq("status", "draft");
  const count: Record<string, number> = {};
  for (const row of left ?? []) count[row.category] = (count[row.category] ?? 0) + 1;
  console.log("черновиков осталось:", count);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
