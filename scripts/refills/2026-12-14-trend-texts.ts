/**
 * Пополнение 14.12.2026: текстовые и медиа-вопросы по трендам 9–14 декабря 2026,
 * написанные вручную по открытым источникам: касса России за уик-энд 10–13.12
 * (kinobusiness.com 13.12, culturavrn.ru 13.12), первые рецензии «Дюны: Части третьей»
 * (editorial.rottentomatoes.com 09.12), игровые новости 11–12.12 (warppipes.com,
 * news.gameluma.com, levelupgamings.com 12.12), статистика канала MrBeast (channeldb.com 14.12),
 * релизы 11.12 (exclaim.ca, officialcharts.com «New Music Friday»), Billboard Hot 100 от 12.12,
 * сериал Netflix «Гордость и предубеждение» (npr.org 03.12, netflix.com/tudum).
 * Генератор grow-bank.ts по тем же темам запущен отдельно
 * (GROW_ONLY="Кино,Сериалы,Игры,Чарты,YouTube,Мемы,Блогеры" GROW_ADD=5).
 *
 * Медиа — только легальные 30-секундные превью iTunes (audio-ssl, трек не скачиваем)
 * и официальные ролики YouTube (embed с таймкодом, ничего не скачиваем).
 * Черновики проходят reviewDrafts (безопасность, повторы, утечка, LLM-факты, встраивание)
 * и ложатся пачками в question_packs: в банк — только после «Принять в пул» на /admin.
 *
 *   OPENROUTER_MODEL=google/gemini-3.6-flash \
 *     npx tsx --conditions=react-server scripts/refills/2026-12-14-trend-texts.ts
 */
import { loadExisting, reviewDrafts } from "@/lib/packs/pipeline";
import type { DraftQuestion } from "@/lib/packs/review";
import { getServiceSupabase } from "@/lib/supabase/admin";

const q = (category: string, value: number, prompt: string, answer: string, variants: string[] = []) =>
  ({ category, prompt, answer, variants, value, kind: "text", curtain: false }) as DraftQuestion;

const song = (value: number, prompt: string, answer: string, variants: string[], audio_url: string) =>
  ({ category: "Чарты", prompt, answer, variants, value, kind: "music", curtain: true, audio_url, start_seconds: 0, end_seconds: 30 }) as DraftQuestion;

const A = "https://audio-ssl.itunes.apple.com/itunes-assets/";

const video = (value: number, prompt: string, answer: string, variants: string[], youtube_id: string, start_seconds: number, end_seconds: number) =>
  ({ category: "Трейлеры", prompt, answer, variants, value, kind: "video", curtain: false, youtube_id, start_seconds, end_seconds }) as DraftQuestion;

const TEXTS: DraftQuestion[] = [
  // Кино — касса России 10–13 декабря и премьеры
  q("Кино", 200, "Какой голливудский приквел в выходные 10–13 декабря 2026 года уступил первое место российского проката новогодней комедии «Ёлки 13»?", "Голодные игры: Рассвет жатвы", ["Голодные игры", "Рассвет жатвы", "The Hunger Games: Sunrise on the Reaping"]),
  q("Кино", 300, "Четвёртый фильм какой вампирской саги с Кристен Стюарт вышел в повторный российский прокат 10 декабря 2026 года — вслед за тремя предыдущими частями, перевыпущенными осенью?", "Сумерки", ["Twilight", "Сумерки. Сага", "Сумерки. Сага: Рассвет"]),
  q("Кино", 200, "По сказке какого датского писателя снят норвежский мультфильм «Кай и Герда: Путешествие к Снежной королеве», вышедший в российский прокат в декабре 2026 года?", "Ганс Христиан Андерсен", ["Андерсен", "Hans Christian Andersen", "Ханс Кристиан Андерсен"]),
  q("Кино", 300, "Какой британский актёр, сыгравший вампира Эдварда Каллена и Брюса Уэйна, впервые появляется в саге Дени Вильнёва в её третьей части (в прокате с 18 декабря 2026 года)?", "Роберт Паттинсон", ["Паттинсон", "Robert Pattinson"]),
  q("Кино", 400, "Какой актёр, звезда «Аквамена», в третьей части «Дюны» Дени Вильнёва играет Хайта — воскрешённую копию погибшего Дункана Айдахо?", "Джейсон Момоа", ["Момоа", "Jason Momoa"]),
  // Сериалы
  q("Сериалы", 400, "Какая британская актриса, сыгравшая юную принцессу Диану в «Короне», исполнила роль Элизабет Беннет в сериале Netflix «Гордость и предубеждение» (декабрь 2026 года)?", "Эмма Коррин", ["Коррин", "Emma Corrin"]),
  // Игры — новости 11–12 декабря
  q("Игры", 300, "Какая японская студия, создатель Dark Souls и Elden Ring, выпустит эксклюзив Switch 2 The Duskbloods 18 марта 2027 года — дату объявили в декабре 2026-го?", "FromSoftware", ["From Software", "Фромсофт", "ФромСофтвер"]),
  q("Игры", 400, "Какой актёр, сыгравший Гуса Фринга в «Во все тяжкие», станет первой «неуловимой целью» 2027 года в Hitman: World of Assassination — об этом объявили в декабре 2026-го?", "Джанкарло Эспозито", ["Эспозито", "Giancarlo Esposito"]),
  q("Игры", 300, "Героиня какой серии Square Enix — Тифа Локхарт — станет бойцом Street Fighter 6 26 января 2027 года?", "Final Fantasy", ["Final Fantasy VII", "Последняя фантазия", "FF7", "Файнал Фэнтези", "FF VII"]),
  // YouTube
  q("YouTube", 200, "Канал какого ютубера 13 декабря 2026 года перешагнул отметку 150 миллиардов просмотров — при 530 миллионах подписчиков?", "MrBeast", ["Мистер Бист", "Джимми Дональдсон", "Mr Beast", "Мистербист"]),
];

const MEDIA: DraftQuestion[] = [
  song(400, "Кто исполняет этот трек 2007 года? 11 декабря 2026 года этот французский электронный дуэт выпустил оригинальную музыку к GTA VI.", "Justice", ["Джастис"], `${A}AudioPreview211/v4/63/b1/af/63b1af61-3560-ba2c-2a00-93ec85ab468b/mzaf_3622860630613781873.plus.aac.p.m4a`),
  song(400, "Кто исполняет эту песню 2022 года? 11 декабря 2026 года американский фолк-певец из Вермонта выпустил концертный альбом Live from the Great Divide.", "Noah Kahan", ["Ноа Кахан", "Ной Кахан"], `${A}AudioPreview211/v4/a0/ed/8d/a0ed8d32-ed28-75b7-8de7-6555e84f5617/mzaf_8530395673130453138.plus.aac.p.m4a`),
  song(300, "Какая группа исполняет эту песню 1970 года? 11 декабря 2026 года вышел концертный альбом Back to the Beginning с её прощального шоу в Бирмингеме.", "Black Sabbath", ["Блэк Саббат", "Блэк Сабат", "Ozzy Osbourne & Black Sabbath"], `${A}AudioPreview211/v4/be/9d/07/be9d07a7-0e2b-7973-a503-87e12c564d22/mzaf_11577128408735924283.plus.aac.p.m4a`),
  song(200, "Кто исполняет эту рождественскую песню 2014 года? В чарте Billboard Hot 100 от 12 декабря 2026 года она поднялась на 6-е место.", "Ariana Grande", ["Ариана Гранде", "Ариана"], `${A}AudioPreview221/v4/6b/d2/1d/6bd21d64-998e-592a-2b7e-f1a42674ce80/mzaf_1649361025127586646.plus.aac.p.m4a`),
  song(400, "Кто исполняет эту рождественскую песню 1958 года? Певица записала её в 13 лет, а в чарте Billboard Hot 100 от 12 декабря 2026 года песня стоит на 4-м месте.", "Brenda Lee", ["Бренда Ли"], `${A}AudioPreview211/v4/84/68/e9/8468e940-0879-0d51-6a44-b6544844626e/mzaf_6862615322479610965.plus.aac.p.m4a`),
];

const VIDEO: DraftQuestion[] = [
  video(300, "Трейлер какого фильма на экране? Финал трилогии Дени Вильнёва выходит в прокат 18 декабря 2026 года.", "Дюна: Часть третья", ["Дюна 3", "Dune: Part Three", "Дюна. Часть 3", "Дюна: Часть 3"], "uJqaGLmZpGo", 20, 36),
  video(300, "Трейлер какой игры на экране? Это бесплатное дополнение Sea of Sorrow для метроидвании Team Cherry, вышедшее в декабре 2026 года.", "Hollow Knight: Silksong", ["Silksong", "Силксонг", "Hollow Knight Silksong", "Холлоу Найт: Силксонг"], "qDFEeeLy6ws", 8, 24),
  video(400, "Трейлер какой игры на экране? 11 декабря 2026 года эта action-RPG новозеландской студии Grinding Gear Games вышла из раннего доступа.", "Path of Exile 2", ["PoE 2", "PoE2", "Пас оф Экзайл 2"], "NpK-q2hoazc", 30, 46),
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
  await pack("Пополнение 14.12.2026 — тренды 9–14 декабря 2026 вручную (касса 10–13.12, «Дюна 3», игровые новости 11–12.12): Кино, Сериалы, Игры, YouTube", TEXTS, existing);
  await pack("Пополнение 14.12.2026 — медиа (тренды): превью iTunes; Чарты", MEDIA, existing);
  await pack("Пополнение 14.12.2026 — видео (тренды): YouTube embed; Трейлеры", VIDEO, existing);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
