/**
 * Пополнение 11.12.2026: текстовые и медиа-вопросы по трендам 7–11 декабря 2026,
 * написанные вручную по открытым источникам: победители и анонсы The Game Awards 2026
 * (10.12; polygon.com «all winners» и «biggest reveals», 10–11.12), чарты Billboard от 12.12
 * (billboard.com, Gary Trust, 08.12), Spotify Wrapped 2026 (newsroom.spotify.com, 02.12),
 * премьеры проката 10.12 (sobaka.ru 09.12, film.ru «Ёлки 13»), Beast Games S3
 * (пресс-релиз Prime Video, 03.12).
 * Генератор grow-bank.ts по тем же темам запущен отдельно
 * (GROW_ONLY="Кино,Сериалы,Игры,Чарты,YouTube,Мемы,Блогеры" GROW_ADD=5).
 *
 * Медиа — только легальные 30-секундные превью iTunes (audio-ssl, трек не скачиваем).
 * Черновики проходят reviewDrafts (безопасность, повторы, утечка, LLM-факты)
 * и ложатся пачками в question_packs: в банк — только после «Принять в пул» на /admin.
 *
 *   OPENROUTER_MODEL=google/gemini-3.6-flash \
 *     npx tsx --conditions=react-server scripts/refills/2026-12-11-trend-texts.ts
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
  // Игры — The Game Awards 2026 (10 декабря)
  q("Игры", 300, "Какой американский стример, фанат Криштиану Роналду, получил награду «Автор контента года» на The Game Awards 10 декабря 2026 года?", "IShowSpeed", ["Speed", "Спид", "Даррен Уоткинс", "Айшоуспид"]),
  q("Игры", 400, "Какой керри Team Spirit в Dota 2 стал «Лучшим киберспортсменом» на The Game Awards 2026?", "Yatoro", ["Ятора", "Илья Мулярчук", "Мулярчук"]),
  q("Игры", 300, "Какая поп-звезда, исполнительница Bad Romance, на The Game Awards 2026 вышла на сцену в костюме своей героини из четвёртой части ведьмачьей саги CD Projekt Red?", "Леди Гага", ["Lady Gaga", "Гага"]),
  q("Игры", 300, "Студия Hazelight на The Game Awards 2026 анонсировала продолжение своего кооперативного хита про супругов Коди и Мэй, превращённых в кукол, — «Игры года» TGA 2021. Как называется оригинальная игра?", "It Takes Two", ["Ит тейкс ту"]),
  q("Игры", 400, "Какая серия про подводный город Восторг получила первую новую часть с 2013 года — подзаголовок Memento Mori показали на The Game Awards 2026?", "BioShock", ["Биошок", "Bioshock"]),
  q("Игры", 500, "Какая пиксельная готическая игра от авторов Shovel Knight (Yacht Club Games) стала «Лучшей независимой игрой» The Game Awards 2026?", "Mina the Hollower", ["Mina", "Мина"]),
  q("Игры", 300, "Какая приёмная дочь Геральта — главная героиня нового трейлера четвёртой части «Ведьмака», показанного на The Game Awards 2026?", "Цири", ["Цирилла", "Ciri", "Цирилла Фиона Элен Рианнон"]),
  q("Игры", 400, "Какая зомби-серия Capcom вернулась на The Game Awards 2026 с игрой Wreckoning, где эпидемия начинается на киностудии?", "Dead Rising", ["Дэд Райзинг", "Дед Райзинг"]),
  q("Игры", 300, "Мир какого мультфильма Disney, где крольчиха служит в полиции, появится в Kingdom Hearts 4 — это показали в трейлере на The Game Awards 2026?", "Зверополис", ["Zootopia", "Zootopia 2", "Зверополис 2"]),
  // Чарты — Billboard от 12.12.2026
  q("Чарты", 300, "Альбом с музыкой из какой игры Rockstar в конце 2026 года стал первым саундтреком видеоигры, возглавившим Billboard 200, и продержался на вершине две недели подряд?", "GTA VI", ["GTA 6", "Grand Theft Auto VI", "Grand Theft Auto 6", "ГТА 6", "ГТА VI"]),
  q("Чарты", 400, "Рождественский хит Мэрайи Кэри в чарте Billboard от 12 декабря 2026 года вернулся на первое место Hot 100. Сколько всего недель песня провела на вершине с учётом этой?", "23", ["двадцать три", "23 недели", "23-я"]),
  // Кино — премьеры 10 декабря 2026
  q("Кино", 200, "Какая новогодняя франшиза 10 декабря 2026 года выпустила 13-ю часть по сценарию Жоры Крыжовникова и Петра Внукова?", "Ёлки", ["Елки", "Ёлки 13", "Елки 13"]),
  q("Кино", 400, "Какой британский режиссёр, автор «На игле» и «Миллионера из трущоб», снял фильм «Чернила» о становлении таблоида The Sun (в прокате с 10 декабря 2026)?", "Дэнни Бойл", ["Бойл", "Danny Boyle"]),
  q("Кино", 500, "Какой австралийский актёр, звезда «Помни» и «Бруталиста», сыграл медиамагната Руперта Мердока в фильме Дэнни Бойла «Чернила» (2026)?", "Гай Пирс", ["Пирс", "Guy Pearce"]),
  // YouTube / Сериалы
  q("YouTube", 300, "Третий сезон реалити-шоу самого популярного ютубера мира на Prime Video — с участниками из 196 стран и призом 5 млн долларов — стартует 16 декабря 2026 года. Как называется шоу?", "Beast Games", ["Игры Биста", "Бист Геймс", "Beast Games: World Champions"]),
  q("Сериалы", 300, "Тизер третьего сезона какого сериала Amazon о жизни после ядерной войны, снятого по игровой серии с убежищами Vault-Tec, показали на The Game Awards 2026?", "Fallout", ["Фоллаут", "Фолаут"]),
];

const MEDIA: DraftQuestion[] = [
  song(300, "Кто исполняет эту рождественскую песню 1973 года, которая в декабре 2026 года впервые попала в Billboard Hot 100 благодаря новой дуэтной версии с CMAT?", "Элтон Джон", ["Elton John"], `${A}AudioPreview211/v4/a9/50/a4/a950a451-5123-83bf-d872-ac1696242aa8/mzaf_1649266591766498565.plus.aac.p.m4a`),
  song(400, "Кто исполняет эту песню 2018 года длиной всего 99 секунд — вторую по прослушиваниям в мире на Spotify в 2026 году?", "Dominic Fike", ["Доминик Файк", "Доминик Файк"], `${A}AudioPreview211/v4/1e/bb/88/1ebb8866-ba1f-1a8b-8e82-90bc9ba0c1ed/mzaf_10828213515596552720.plus.aac.p.m4a`),
  song(400, "Кто исполняет этот трек из топ-10 песен Spotify 2026 года — британская соул-певица, чей альбом The Art of Loving вошёл в пятёрку самых прослушиваемых альбомов года?", "Olivia Dean", ["Оливия Дин"], `${A}AudioPreview221/v4/42/bb/5b/42bb5b21-2550-6205-bf3c-334b0e7d6199/mzaf_17462928687872215879.plus.aac.p.m4a`),
  song(300, "Кто исполняет эту песню 2026 года — в декабре она стала 12-м хитом №1 певицы в чарте Billboard Pop Airplay?", "Ariana Grande", ["Ариана Гранде", "Ариана"], `${A}AudioPreview221/v4/f8/e7/49/f8e7493f-646b-032d-70b2-c3097a0d18c6/mzaf_1782513975775586053.plus.aac.p.m4a`),
  song(400, "Какая американская поп-панк-группа исполняет этот трек 2026 года — её второй №1 в чарте Billboard Alternative Airplay?", "Fall Out Boy", ["Фолл Аут Бой", "FOB"], `${A}AudioPreview211/v4/c5/40/db/c540db6b-d9b7-3c81-3e5d-7a1875fc7bb5/mzaf_1609647278591636330.plus.aac.p.m4a`),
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
  await pack("Пополнение 11.12.2026 — тренды 7–11 декабря 2026 вручную (The Game Awards, Billboard, премьеры 10.12): Игры, Чарты, Кино, YouTube, Сериалы", TEXTS, existing);
  await pack("Пополнение 11.12.2026 — медиа (тренды): превью iTunes; Чарты", MEDIA, existing);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
