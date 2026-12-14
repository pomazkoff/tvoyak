/**
 * Пополнение 14.12.2026 — ручная вычитка черновиков поверх LLM-ревью.
 *
 * 1) Новые категории «Шахматы» и «Динозавры» (темы добавлены в grow-bank.ts):
 *      GROW_ONLY="Шахматы,Динозавры" GROW_ADD=20 \
 *        npx tsx --conditions=react-server scripts/grow-bank.ts
 * 2) Тренды: GROW_ONLY="Кино,Сериалы,Игры,Чарты,YouTube,Мемы,Блогеры" GROW_ADD=5.
 * 3) Ручные тренд-вопросы scripts/refills/2026-12-14-trend-texts.ts (текст, музыка, видео).
 * 4) Картинки scripts/refills/2026-12-14-manual-pictures.ts (бренды Meta отклоняет ревью).
 *
 * Запуски шли с OPENROUTER_MODEL=google/gemini-3.6-flash. Факт-чекер не знает событий
 * 2026 года и отбраковал проверенные вручную свежие факты — такие вопросы возвращаем
 * в черновики (restore) с источником в pack_reviews. Дубли банка (тот же факт/ответ в другой
 * теме), иноагенты и скандальные персоны, сомнительные факты — отклоняем или правим.
 * В банк (и в выбор тем) текстовые вопросы попадут только после «Принять в пул» на /admin.
 *
 *   npx tsx --conditions=react-server scripts/refills/2026-12-14-review.ts
 */
import { getServiceSupabase } from "@/lib/supabase/admin";

const NEW_CATS = "6e5903dc-cc4a-4627-b841-2ed8ae2c8472";
const KINO = "fb58b575-e30c-4850-badb-33a57954691b";
const GAMES = "98cb68cc-2088-4368-840a-04811abdfbae";
const CHARTS = "1e98e2c1-ee14-49aa-a2fa-77655a8f611e";
const MANUAL = "f34e1cf5-339e-478a-8f99-1e097db5e0a0";
const MANUAL_MEDIA = "8ec778f4-0ea5-49a0-b247-b99b07924f72";
const MANUAL_VIDEO = "e8e6afc0-9f59-4032-91f3-07f5c58edb91";

const NOTES: Record<string, string> = {
  [NEW_CATS]: "Новые категории 14.12.2026 — «Шахматы» и «Динозавры» (черновики, ручная вычитка)",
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
  /** Исправить сам ответ (неверная форма). */
  newAnswer?: string;
};

const GAMES_SRC = "warppipes.com «Video game news digest» 12.12.2026, news.gameluma.com 12.12.2026";
const KASSA = "kinobusiness.com 13.12.2026, culturavrn.ru 13.12.2026 — «Сумерки. Сага. Рассвет: Часть 1» в повторном прокате с 10.12.2026";
const NMF = "exclaim.ca «New Album Releases for December 11, 2026», officialcharts.com New Music Friday 11.12.2026";

const FIXES: Fix[] = [
  // «Шахматы»: дубли банка и утечки
  { pack: NEW_CATS, category: "Шахматы", answer: "Ход королевы", reject: "дубль банка (Сериалы: мини-сериал с Аней Тейлор-Джой в роли Бет Хармон)" },
  { pack: NEW_CATS, category: "Шахматы", answer: "Deep Blue", reject: "дубль банка (Нейросети и ИИ: тот же вопрос про IBM 1997)" },
  { pack: NEW_CATS, category: "Шахматы", answer: "Chess.com", reject: "дубль банка (Блогеры: платформа трансляций Накамуры)" },
  { pack: NEW_CATS, category: "Шахматы", answer: "Stockfish", reject: "прозрачная подсказка-перевод названия («сушёная рыба») — так же LLM отклонил второй вариант" },
  { pack: NEW_CATS, category: "Шахматы", answer: "Взятие на проходе", variants: ["En passant", "Анпассан", "Взятие пешки на проходе"] },
  // «Динозавры»: дубли банка, повтор внутри пачки, правки
  { pack: NEW_CATS, category: "Динозавры", answer: "Парк Юрского периода", reject: "дубль банка (Кино: фильм Спилберга 1993 года о клонированных динозаврах)" },
  { pack: NEW_CATS, category: "Динозавры", answer: "Стивен Спилберг", reject: "дубль банка (Кино) и повтор внутри пачки (тот же факт про «Парк Юрского периода»)" },
  { pack: NEW_CATS, category: "Динозавры", answer: "Чиксулуб", reject: "дубль банка (Наука: кратер на Юкатане)" },
  { pack: NEW_CATS, category: "Динозавры", answer: "Трицератопс", prompt: "Какой растительноядный ящер мелового периода с огромным костяным воротником на черепе — вечный соперник тираннозавра в мультфильмах и наборах игрушек?" },
  { pack: NEW_CATS, category: "Динозавры", answer: "Тираннозавр", restore: "утечка снята правкой формулировки", prompt: "Какой двуногий хищник мелового периода с огромной пастью и крошечными передними лапами — самый знаменитый динозавр и главная звезда «Парка Юрского периода»?" },
  { pack: NEW_CATS, category: "Динозавры", answer: "Крошки-Ножки", newAnswer: "Литтлфут", variants: ["Крошка-Ножка", "Крошка Ножка", "Littlefoot", "Литтл Фут"] },
  // Тренды grow-bank: дубли банка, иноагенты/скандальные персоны, сомнительное
  { pack: KINO, category: "Кино", answer: "Марвел", reject: "слишком общий вопрос, пересечение с темой «Супергерои»" },
  { pack: KINO, category: "Кино", answer: "Танос", reject: "дубль банка (Супергерои: злодей «Войны бесконечности»)" },
  { pack: KINO, category: "Сериалы", answer: "Pied Piper", variants: ["Пайд Пайпер", "Пайд-Пайпер"] },
  { pack: KINO, category: "Сериалы", answer: "Хоумлендер", variants: ["Homelander", "Хоум-лендер"] },
  { pack: GAMES, category: "Блогеры", answer: "Юрий Хованский", reject: "иноагент и скандальная персона — не для семейного квиза" },
  { pack: GAMES, category: "Блогеры", answer: "Илья Варламов", reject: "иноагент, политический контекст" },
  { pack: GAMES, category: "Блогеры", answer: "Амиран Сардаров", reject: "оскорбительное этническое слово в названии блога" },
  { pack: GAMES, category: "Блогеры", answer: "Utopia Show", reject: "сомнительный факт (автор и тематика канала не подтверждаются)" },
  { pack: GAMES, category: "Блогеры", answer: "Брайн Мапс", reject: "сомнительный факт (фильм «Последний день школы» не подтверждается)" },
  { pack: CHARTS, category: "Чарты", answer: "Coldplay", reject: "дубль банка (Артисты: британская группа с хитом «Viva la Vida» 2008)" },
  { pack: CHARTS, category: "YouTube", answer: "Галилео", reject: "сомнительный факт (выгрузка архива на YouTube не подтверждается)" },
  { pack: CHARTS, category: "YouTube", answer: "Wylsacom", reject: "дубль банка (Блогеры) и неверная расшифровка названия" },
  { pack: CHARTS, category: "YouTube", answer: "А4", reject: "дубль банка (Блогеры: объединение Влада Бумаги)" },
  { pack: CHARTS, category: "YouTube", answer: "BadComedian", reject: "дубль банка (Блогеры: обзоры Евгения Баженова)" },
  { pack: GAMES, category: "Блогеры", answer: "Smosh", reject: "дубль банка (YouTube: комедийный канал Хекокса и Падильи)" },
  { pack: CHARTS, category: "Мемы", answer: "Гигачад", reject: "дубль банка (Угадай мем)" },
  { pack: CHARTS, category: "Мемы", answer: "Шрек", reject: "дубль банка (Мультфильмы: зелёный огр из болота)" },
  { pack: CHARTS, category: "Мемы", answer: "Шлёпа", reject: "дубль банка (Угадай мем: каракал «Большой Шлёпа»)" },
  { pack: CHARTS, category: "Мемы", answer: "Хасбик", reject: "дубль банка (Блогеры: дагестанский блогер)" },
  { pack: CHARTS, category: "Мемы", answer: "Мэрайя Кэри", reject: "дубль банка (Чарты: All I Want for Christmas Is You)" },
  // Ручные тренды: LLM не знает событий 2026 года — факты сверены по источникам
  { pack: MANUAL, category: "Кино", answer: "Сумерки", restore: KASSA },
  { pack: MANUAL, category: "Игры", answer: "Джанкарло Эспозито", restore: `${GAMES_SRC} (анонс IO Interactive: Elusive Target «The Standoff», февраль 2027)` },
  { pack: MANUAL_MEDIA, category: "Чарты", answer: "Black Sabbath", restore: NMF },
  { pack: MANUAL_MEDIA, category: "Чарты", answer: "Noah Kahan", restore: NMF },
  { pack: MANUAL_VIDEO, category: "Трейлеры", answer: "Hollow Knight: Silksong", restore: `${GAMES_SRC} (бесплатное дополнение Sea of Sorrow); официальный тизер Team Cherry`, prompt: "Трейлер какой игры на экране? В декабре 2026 года к этой метроидвании Team Cherry вышло бесплатное дополнение Sea of Sorrow." },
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
        notes: `ручная вычитка 14.12: ${fix.reject}`,
      });
      console.log("rejected:", fix.answer, "—", fix.reject);
      continue;
    }
    const patch: Record<string, unknown> = {};
    if (fix.restore) patch.status = "draft";
    if (fix.prompt) patch.prompt = fix.prompt;
    if (fix.value) patch.value = fix.value;
    if (fix.variants) patch.variants = fix.variants;
    if (fix.newAnswer) patch.answer = fix.newAnswer;
    await supabase.from("pack_items").update(patch).eq("id", item.id);
    if (fix.restore)
      await supabase.from("pack_reviews").insert({
        pack_id: fix.pack, item_id: item.id, pass: "fact", status: "passed",
        notes: `ручная вычитка 14.12: LLM-факт-чекер не знает событий 2026 года; факт сверен по источнику — ${fix.restore}`,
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
