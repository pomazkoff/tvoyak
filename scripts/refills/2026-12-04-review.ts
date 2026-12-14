/**
 * Пополнение 04.12.2026 — ручная вычитка черновиков поверх LLM-ревью.
 *
 * 1) Новые категории «Нейросети и ИИ» и «Фантастика» (темы добавлены в grow-bank.ts):
 *      GROW_ONLY="Нейросети и ИИ,Фантастика" GROW_ADD=20 \
 *        npx tsx --conditions=react-server scripts/grow-bank.ts
 * 2) Тренды: GROW_ONLY="Кино,Сериалы,Игры,Чарты,YouTube,Мемы,Блогеры" GROW_ADD=6.
 * 3) Ручные тренд-вопросы scripts/refills/2026-12-04-trend-texts.ts.
 *
 * OPENROUTER_MODEL=google/gemini-2.5-flash в OpenRouter больше нет (404), запуски шли
 * с OPENROUTER_MODEL=google/gemini-3.6-flash. Факт-чекер не знает событий 2025–2026
 * («2026 год ещё не наступил») и отбраковал проверенные вручную свежие факты —
 * такие вопросы возвращаем в черновики (restore) с источником в pack_reviews.
 * Дубли банка, сомнительные факты, 18+/азарт и утечки — отклоняем.
 * В банк (и в выбор тем) вопросы попадут только после «Принять в пул» на /admin.
 *
 *   npx tsx --conditions=react-server scripts/refills/2026-12-04-review.ts
 */
import { getServiceSupabase } from "@/lib/supabase/admin";

const NEW_CATS = "0bbf0374-abc0-4f5f-ac3f-05bf54adfcb9";
const KINO = "b8153527-c510-4669-9992-05ec52e7b13f";
const GAMES = "6f6cd365-5749-4eb5-b5da-860a0d2298e5";
const CHARTS = "6dd02772-23a8-4c98-bb87-a40377695349";
const MANUAL = "cb7deb63-4df7-4d36-9f1c-9e0ea3327459";
const MANUAL_MEDIA = "9c6f2001-0634-4c8a-b19d-cb9b770b97fe";

const NOTES: Record<string, string> = {
  [NEW_CATS]: "Новые категории 04.12.2026 — «Нейросети и ИИ» и «Фантастика» (черновики, ручная вычитка)",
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

const FIXES: Fix[] = [
  // «Нейросети и ИИ»
  { pack: NEW_CATS, category: "Нейросети и ИИ", answer: "Алиса", reject: "дубль банка (Технологии: голосовой помощник «Яндекса»)" },
  { pack: NEW_CATS, category: "Нейросети и ИИ", answer: "ChatGPT", reject: "дубль банка (Технологии: чат-бот OpenAI)" },
  { pack: NEW_CATS, category: "Нейросети и ИИ", answer: "Midjourney", reject: "дубль банка (Технологии: /imagine)" },
  { pack: NEW_CATS, category: "Нейросети и ИИ", answer: "Терминатор", reject: "дубль банка (Кино: фильм 1984 года Кэмерона)" },
  { pack: NEW_CATS, category: "Нейросети и ИИ", answer: "HAL 9000", reject: "дубль той же пачки (Фантастика: HAL 9000)" },
  { pack: NEW_CATS, category: "Нейросети и ИИ", answer: "Галлюцинация", prompt: "Каким медицинским термином называют ситуацию, когда чат-бот уверенно выдумывает несуществующие факты?" },
  { pack: NEW_CATS, category: "Нейросети и ИИ", answer: "Тест Тьюринга", variants: ["Turing test", "Тьюринг-тест"] },
  // «Фантастика»
  { pack: NEW_CATS, category: "Фантастика", answer: "Нормандия", reject: "дубль банка (Игры: корабль Mass Effect)" },
  { pack: NEW_CATS, category: "Фантастика", answer: "Джонни Сильверхенд", reject: "дубль банка (Игры: рокер из Cyberpunk 2077)" },
  // Тренды grow-bank: дубли банка и сомнительное
  { pack: KINO, category: "Кино", answer: "Шрек", reject: "дубль банка (Мультфильмы: зелёный огр, друг Осла)" },
  { pack: KINO, category: "Сериалы", answer: "Кинопоиск", prompt: "Какой российский стриминговый сервис выпустил оригинальные сериалы «Пищеблок», «Топи» и «Последний министр»?" },
  { pack: GAMES, category: "Блогеры", answer: "Kick", reject: "реклама криптоказино в тексте — азартные игры (18+)" },
  { pack: GAMES, category: "Блогеры", answer: "Amouranth", reject: "18+ контекст (стримы в бассейнах)" },
  { pack: GAMES, category: "Блогеры", answer: "Брайн Мапс", reject: "непроверяемые детали (персонажи скетчей)" },
  { pack: GAMES, category: "Блогеры", answer: "Сыендук", reject: "сомнительные факты (официальный дубляж, настоящая фамилия)" },
  { pack: GAMES, category: "Блогеры", answer: "Кай Сенат", reject: "неточность (длительность марафона 2024 года)" },
  { pack: GAMES, category: "Блогеры", answer: "SlivkiShow", reject: "непроверяемая деталь (кот Куки)" },
  { pack: GAMES, category: "Игры", answer: "Xbox", reject: "дубль банка (Технологии: консоль Microsoft 2001 года)" },
  { pack: GAMES, category: "Игры", answer: "Doom", prompt: "Как называется культовый шутер 1993 года от id Software, в котором безымянный десантник сражается с полчищами демонов на спутниках Марса?" },
  { pack: GAMES, category: "Игры", answer: "Papers, Please", prompt: "Как называется инди-симулятор 2013 года, в котором игрок проверяет документы въезжающих на КПП вымышленной страны Арстоцка?" },
  { pack: CHARTS, category: "Мемы", answer: "Шрек", reject: "дубль банка (Мультфильмы: зелёный огр)" },
  { pack: CHARTS, category: "Мемы", answer: "Наташа", reject: "дубль банка (Угадай мем: «Наташа, вставай»)" },
  { pack: CHARTS, category: "Мемы", answer: "Гигачад", reject: "дубль банка (Угадай мем: гипермужественный человек)" },
  { pack: CHARTS, category: "Мемы", answer: "Хасбик", reject: "формулировка про особенность развития — не для вечеринки" },
  { pack: CHARTS, category: "Мемы", answer: "Пенёк", reject: "сомнительный факт (цитата и год ролика)" },
  { pack: CHARTS, category: "Чарты", answer: "Джастин Бибер", reject: "дубль банка (Артисты: канадский певец, прославившийся подростком)" },
  { pack: CHARTS, category: "Чарты", answer: "Леди Гага", reject: "дубль банка (Артисты/Клипы)" },
  { pack: CHARTS, category: "Чарты", answer: "Инстасамка", reject: "дубль банка (Артисты) и откровенные тексты трека" },
  { pack: CHARTS, category: "YouTube", answer: "Wylsacom", reject: "неверный факт (расшифровка псевдонима) и дубль банка (Блогеры)" },
  { pack: CHARTS, category: "YouTube", answer: "BadComedian", reject: "дубль банка (Блогеры: проект Евгения Баженова)" },
  { pack: CHARTS, category: "YouTube", answer: "Куплинов", reject: "дубль банка (Блогеры: летсплейщик Kuplinov Play)" },
  // Ручные тренды: LLM не знает 2026 год — факты сверены вручную
  { pack: MANUAL, category: "Чарты", answer: "Bad Bunny", restore: "Spotify Newsroom 02.12.2026, Афиша Daily: Bad Bunny — Global Top Artist в 5-й раз (2020–2022, 2025, 2026)" },
  { pack: MANUAL, category: "Чарты", answer: "Djo", restore: "Афиша Daily 02.12.2026: самая прослушиваемая песня Spotify 2026 — End of Beginning (Djo, актёр Джо Кири)" },
  { pack: MANUAL, category: "Чарты", answer: "Icegergert", restore: "РБК Life / Т—Ж 23.11.2026: «Распаковка 2026», «Артист года» — ICEGERGERT; трек года «Банк» (Zivert и ICEGERGERT)" },
  { pack: MANUAL, category: "Чарты", answer: "Artik & Asti", restore: "РБК Life 23.11.2026: «Группа года» Яндекс Музыки — ARTIK & ASTI, второй раз" },
  { pack: MANUAL, category: "Чарты", answer: "Руки Вверх!", restore: "Т—Ж 23.11.2026: «Концертный тур года» — «Руки вверх!»" },
  { pack: MANUAL, category: "Чарты", answer: "Slaang", restore: "РБК Life 23.11.2026: «Альбом года» — SLAANG (Aarne и Toxi$)" },
  { pack: MANUAL, category: "Игры", answer: "The Legend of Zelda: Ocarina of Time", restore: "thegameawards.com / esports.ru 17.11.2026: номинанты «Игры года» TGA 2026" },
  { pack: MANUAL, category: "Игры", answer: "99", restore: "Российская газета 30.11.2026: GTA VI — 99/100 на Metacritic, как Ocarina of Time (1998)" },
  { pack: MANUAL, category: "Игры", answer: "Resident Evil Requiem", restore: "thegameawards.com / Чемпионат 17.11.2026: Resident Evil 9: Requiem — номинант «Игры года» TGA 2026" },
  { pack: MANUAL, category: "Игры", answer: "Ведьмак 3: Дикая Охота", restore: "esports.ru 17.11.2026: TGA 2026, «Лучшая развивающаяся игра» — в т. ч. «Ведьмак 3: Дикая Охота»" },
  { pack: MANUAL, category: "Кино", answer: "Очень сказочные дела", restore: "kinometro 04.12.2026: лучшая премьера четверга 3 декабря; формулировка без слов ответа",
    prompt: "Какая музыкальная пародийная комедия от команды ТНТ, чьё название обыгрывает заголовок хитового сериала Netflix, стала лучшей премьерой российского проката 3 декабря 2026 года?" },
  { pack: MANUAL, category: "Слова и сленг", answer: "Human", restore: "Cambridge University Press 18.11.2026: Word of the Year 2026 — human; формулировка без перевода ответа",
    prompt: "Какое английское слово Кембриджский словарь выбрал словом 2026 года на фоне споров о том, чем мы отличаемся от машин?", variants: ["Хьюман"] },
  { pack: MANUAL, category: "Слова и сленг", answer: "Mogging", restore: "TIME 19.11.2026: Collins Word of the Year 2026 — mogging" },
  { pack: MANUAL_MEDIA, category: "Чарты", answer: "Банк", restore: "Т—Ж / РБК Life 23.11.2026: «Трек года на стримингах» — «Банк» (Zivert, ICEGERGERT); превью iTunes" },
  { pack: MANUAL_MEDIA, category: "Чарты", answer: "Hollyflame", restore: "muz-tv / TopHit 01.12.2026: главный радиохит 2026 — «Тону» (Hollyflame); превью iTunes" },
  { pack: MANUAL_MEDIA, category: "Чарты", answer: "Ваня Дмитриенко", reject: "дубль банка (Узнай по мелодии: автор «Шёлка»)" },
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
        notes: `ручная вычитка 04.12: ${fix.reject}`,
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
        notes: `ручная вычитка 04.12: LLM-факт-чекер не знает событий 2026 года; факт сверен по источнику — ${fix.restore}`,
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
