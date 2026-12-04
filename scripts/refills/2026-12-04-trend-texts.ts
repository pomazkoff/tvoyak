/**
 * Пополнение 04.12.2026: текстовые и медиа-вопросы по трендам начала декабря 2026,
 * написанные вручную по открытым источникам: Spotify Wrapped 2026 (newsroom.spotify.com,
 * Афиша Daily 02.12), премия Яндекс Музыки «Распаковка 2026» (РБК Life, Т—Ж 23.11),
 * TopHit 01.12, номинанты The Game Awards 2026 (thegameawards.com, esports.ru 17.11),
 * рекорды GTA VI (РГ 30.11), касса и премьеры 3–6 декабря (kinometro 01–04.12,
 * culturavrn 03.12), сериальные премьеры декабря (click-or-die, Wink), слова года
 * 2026 (Oxford 01.12, Cambridge 18.11, Collins).
 * Генератор grow-bank.ts по тем же темам запущен отдельно
 * (GROW_ONLY="Кино,Сериалы,Игры,Чарты,YouTube,Мемы,Блогеры" GROW_ADD=6).
 *
 * Медиа — только легальные 30-секундные превью iTunes (audio-ssl, трек не скачиваем).
 * Черновики проходят reviewDrafts (безопасность, повторы, утечка, LLM-факты)
 * и ложатся пачками в question_packs: в банк — только после «Принять в пул» на /admin.
 *
 *   OPENROUTER_MODEL=google/gemini-3.6-flash \
 *     npx tsx --conditions=react-server scripts/refills/2026-12-04-trend-texts.ts
 */
import { loadExisting, reviewDrafts } from "@/lib/packs/pipeline";
import type { DraftQuestion } from "@/lib/packs/review";
import { getServiceSupabase } from "@/lib/supabase/admin";

const q = (category: string, value: number, prompt: string, answer: string, variants: string[] = []) =>
  ({ category, prompt, answer, variants, value, kind: "text", curtain: false }) as DraftQuestion;

const song = (value: number, prompt: string, answer: string, variants: string[], audio_url: string) =>
  ({ category: "Чарты", prompt, answer, variants, value, kind: "music", curtain: true, audio_url, start_seconds: 0, end_seconds: 30 }) as DraftQuestion;

const A = "https://audio-ssl.itunes.apple.com/itunes-assets/";

const TEXTS: DraftQuestion[] = [
  // Чарты
  q("Чарты", 300, "Какой пуэрториканский исполнитель в рекордный пятый раз стал самым прослушиваемым артистом мира по итогам Spotify Wrapped 2026?", "Bad Bunny", ["Бэд Банни", "Бед Банни"]),
  q("Чарты", 400, "Песня End of Beginning стала самой прослушиваемой в мире в Spotify по итогам 2026 года. Под каким псевдонимом её выпустил актёр, сыгравший Стива в «Очень странных делах»?", "Djo", ["Джо"]),
  q("Чарты", 300, "Какой рэпер получил награду «Артист года» Яндекс Музыки на премии «Распаковка 2026» и вместе с Zivert записал трек года на стримингах?", "Icegergert", ["Айсгергерт", "ICEGERGERT"]),
  q("Чарты", 300, "Какой дуэт второй раз получил награду «Группа года» по версии Яндекс Музыки на премии «Распаковка 2026»?", "Artik & Asti", ["Артик и Асти", "Artik и Asti", "Артик & Асти"]),
  q("Чарты", 400, "Какая группа, звезда дискотек 90-х, получила награду «Концертный тур года» на премии Яндекс Музыки «Распаковка 2026»?", "Руки Вверх!", ["Руки вверх"]),
  q("Чарты", 500, "Совместный альбом саундпродюсера Aarne и рэпера Toxi$ стал «Альбомом года» Яндекс Музыки 2026. Как он называется?", "Slaang", ["SLAANG", "Сланг"]),
  // Игры
  q("Игры", 300, "Какая игра Rockstar Games, вышедшая 19 ноября 2026 года, собрала больше всех номинаций The Game Awards 2026 — восемь?", "GTA VI", ["GTA 6", "Grand Theft Auto VI", "ГТА 6"]),
  q("Игры", 400, "Ремейк какой игры 1998 года для Nintendo 64 номинирован на «Игру года» The Game Awards 2026?", "The Legend of Zelda: Ocarina of Time", ["Ocarina of Time", "Зельда", "The Legend of Zelda"]),
  q("Игры", 400, "Какую среднюю оценку из 100 получила GTA VI на Metacritic на старте, повторив рекорд игры 1998 года?", "99", ["99 баллов"]),
  q("Игры", 400, "Какая девятая номерная часть хоррор-серии Capcom номинирована на «Игру года» The Game Awards 2026?", "Resident Evil Requiem", ["Resident Evil 9", "Resident Evil 9: Requiem", "Обитель зла"]),
  q("Игры", 300, "Какая RPG 2015 года от CD Projekt RED номинирована на The Game Awards 2026 в категории «Лучшая развивающаяся игра»?", "Ведьмак 3: Дикая Охота", ["Ведьмак 3", "The Witcher 3", "The Witcher 3: Wild Hunt"]),
  // Кино
  q("Кино", 300, "Какая пародийная комедия от команды ТНТ, чьё название отсылает к «Очень странным делам», стала лучшей премьерой российского проката 3 декабря 2026 года?", "Очень сказочные дела"),
  q("Кино", 400, "Байопик о братьях-основателях какой итальянской автомарки с Энтони Хопкинсом и Аль Пачино вышел в российский прокат 3 декабря 2026 года?", "Мазерати", ["Maserati"]),
  q("Кино", 400, "Какой российский режиссёр, автор фильмов «Дурак» и «Завод», снял триллер «Вершина», вышедший в прокат в декабре 2026 года?", "Юрий Быков", ["Быков"]),
  q("Кино", 400, "Какая американская студия кукольной анимации, создавшая «Коралину в Стране Кошмаров», выпустила мультфильм «Ведьмин лес» (Wildwood)?", "Laika", ["Лайка"]),
  // Сериалы
  q("Сериалы", 300, "Как называется фэнтези-комедия Okko с Сашей Бортич и Тимофеем Трибунцевым, вышедшая 3 декабря 2026 года? Название — советская аббревиатура предприятия и короткое слово.", "ФГУП «Луч»", ["ФГУП Луч", "Луч"]),
  q("Сериалы", 300, "Какой сериал Wink о колдуньях из подмосковного города выходит 16 декабря 2026 года?", "Химкинские ведьмы"),
  // Слова года
  q("Слова и сленг", 400, "Оксфордский словарь назвал словом 2026 года гибрид двух английских слов — так называют низкосортную пропаганду, сгенерированную ИИ. Что это за слово?", "Slopaganda", ["Слопаганда"]),
  q("Слова и сленг", 300, "Какое английское слово Кембриджский словарь выбрал словом 2026 года на фоне споров о границе между людьми и ИИ?", "Human", ["Человек", "Хьюман"]),
  q("Слова и сленг", 400, "Какое зумерское словечко, означающее «затмить, превзойти кого-то», стало словом 2026 года по версии словаря Collins?", "Mogging", ["Моггинг", "Могинг", "Mog"]),
  // YouTube
  q("YouTube", 400, "Около скольких миллионов просмотров за первые сутки набрал на YouTube первый трейлер GTA VI в декабре 2023 года, побив рекорд MrBeast? Округлите до десятков.", "90", ["90 млн", "90 миллионов"]),
  q("YouTube", 300, "Чей рекорд просмотров за сутки среди немузыкальных роликов YouTube (59,4 млн) побил первый трейлер GTA VI?", "MrBeast", ["Мистер Бист", "Джимми Дональдсон"]),
];

const MEDIA: DraftQuestion[] = [
  song(300, "Как называется эта песня Zivert и Icegergert — трек года на российских стримингах 2026?", "Банк", ["БАНК"], `${A}AudioPreview211/v4/5e/54/b1/5e54b16c-1f8f-5939-2c96-b2b092e2e75a/mzaf_7003698644501381311.plus.aac.p.m4a`),
  song(400, "Кто исполняет этот главный радиохит 2026 года по версии TopHit?", "Hollyflame", ["HOLLYFLAME", "Холлифлейм", "Владислав Лапай"], `${A}AudioPreview221/v4/c9/64/ba/c964bade-ae68-ffc3-8b33-a77faa323939/mzaf_5429911266961290296.plus.aac.p.m4a`),
  song(400, "Кто исполняет этот летний хит 2026 года — «Искра года» Яндекс Музыки?", "Sayan", ["SAYAN", "Саян", "Армен Есаян"], `${A}AudioPreview211/v4/9d/ae/da/9daeda32-5aec-1fba-616b-498606447047/mzaf_13212260773432549742.plus.aac.p.m4a`),
  song(300, "Кто исполняет этот трек — один из самых популярных на Яндекс Музыке в 2026 году?", "Ваня Дмитриенко", ["Дмитриенко"], `${A}AudioPreview221/v4/09/dd/9b/09dd9bcc-10e2-e984-6bf2-1389a894dbcb/mzaf_17538719212029605979.plus.aac.p.m4a`),
];

async function pack(notes: string, drafts: DraftQuestion[], existing: Awaited<ReturnType<typeof loadExisting>>) {
  const supabase = getServiceSupabase();
  const { data, error } = await supabase
    .from("question_packs")
    .insert({ status: "reviewing", source_notes: notes })
    .select("id")
    .single();
  if (error || !data) throw new Error(error?.message ?? "pack_insert");
  const ok = await reviewDrafts(data.id as string, drafts, { concurrency: 4, existing });
  await supabase
    .from("question_packs")
    .update({ status: ok ? "ready" : "failed", error: ok ? null : "empty_after_review" })
    .eq("id", data.id);
  console.log(`${notes} — pack ${data.id}: +${ok}/${drafts.length}`);
}

async function main() {
  const existing = await loadExisting();
  await pack("Пополнение 04.12.2026 — тренды начала декабря 2026 вручную: Чарты, Игры, Кино, Сериалы, Слова года, YouTube", TEXTS, existing);
  await pack("Пополнение 04.12.2026 — медиа (тренды): превью iTunes; Чарты", MEDIA, existing);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
