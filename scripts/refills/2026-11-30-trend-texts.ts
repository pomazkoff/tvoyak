/**
 * Пополнение 30.11.2026: текстовые и медиа-вопросы по трендам конца ноября 2026,
 * написанные вручную по открытым источникам: касса уик-энда 26–29.11 (kinobusiness,
 * kinometro 30.11, culturavrn), карточки фильмов «Александр I» (doc.ru, vokrug.tv)
 * и «Дедмобиль» (mosfilm.ru, filmpro), рекорд трейлера «Мстители: Доктор Дум»
 * (soyuz.ru/Deadline 25.11), Dawn of War IV (PLAION, 3 декабря), Professor Layton
 * and the New World of Steam (ixbt.games 28.11), сериалы второй половины ноября
 * (newcinemadigest 18.11), чарт Яндекс Музыки 29.11 (musictracker, UpSound, Soundcharts).
 * Генератор grow-bank.ts по тем же темам запущен отдельно
 * (GROW_ONLY="Кино,Сериалы,Игры,Чарты,YouTube" GROW_ADD=6).
 *
 * Медиа — только легальные превью: 30-секундные превью iTunes (audio-ssl,
 * трек не скачиваем) и встраивание YouTube с таймкодом (официальные каналы,
 * проверены oEmbed; фрагмент выбран по раскадровке так, чтобы в кадре не было
 * титра с названием).
 * Черновики проходят reviewDrafts (безопасность, повторы, утечка, LLM-факты)
 * и ложатся пачками в question_packs: в банк — только после «Принять в пул» на /admin.
 *
 *   npx tsx --conditions=react-server scripts/refills/2026-11-30-trend-texts.ts
 *   npx tsx --conditions=react-server scripts/refills/2026-11-30-trend-texts.ts --retry=<текст>,<медиа>
 */
import { loadExisting, reviewDrafts } from "@/lib/packs/pipeline";
import type { DraftQuestion } from "@/lib/packs/review";
import { getServiceSupabase } from "@/lib/supabase/admin";

const q = (category: string, value: number, prompt: string, answer: string, variants: string[] = []) =>
  ({ category, prompt, answer, variants, value, kind: "text", curtain: false }) as DraftQuestion;

const song = (value: number, prompt: string, answer: string, variants: string[], audio_url: string) =>
  ({ category: "Чарты", prompt, answer, variants, value, kind: "music", curtain: true, audio_url, start_seconds: 0, end_seconds: 30 }) as DraftQuestion;

const trailer = (value: number, prompt: string, answer: string, variants: string[], youtube_id: string, start: number, end: number) =>
  ({ category: "Трейлеры", prompt, answer, variants, value, kind: "video", curtain: false, youtube_id, start_seconds: start, end_seconds: end }) as DraftQuestion;

const TEXTS: DraftQuestion[] = [
  // Кино
  q("Кино", 300, "Какой голливудский приквел о 50-х Играх, где побеждает будущий наставник Китнисс, собрал в России более 500 млн рублей за премьерный уик-энд в конце ноября 2026 года?", "Голодные игры: Рассвет жатвы", ["Рассвет жатвы", "Sunrise on the Reaping", "The Hunger Games: Sunrise on the Reaping"]),
  q("Кино", 300, "Какой австралийский актёр сыграл юного Хеймитча Эбернети в фильме «Голодные игры: Рассвет жатвы» (2026)?", "Джозеф Зада", ["Зада", "Joseph Zada"]),
  q("Кино", 400, "Кто снял «Голодные игры: Рассвет жатвы» (2026)? Этот режиссёр поставил и четыре предыдущих фильма серии, начиная с «И вспыхнет пламя».", "Фрэнсис Лоуренс", ["Лоуренс", "Francis Lawrence"]),
  q("Кино", 300, "Какой актёр, известный ролью Сергея Разумовского в «Майоре Громе: Чумном Докторе», сыграл императора в фильме «Александр I» (в прокате с 26 ноября 2026)?", "Сергей Горошко", ["Горошко"]),
  q("Кино", 200, "Какой народный артист России играет шофёра Валеру, который «работает водителем» у умного такси, в семейной комедии «Дедмобиль» (ноябрь 2026)?", "Юрий Стоянов", ["Стоянов"]),
  q("Кино", 400, "Чьим голосом говорит умное такси с искусственным интеллектом в комедии «Дедмобиль» (2026)? Этот актёр известен по «Полицейскому с Рублёвки».", "Сергей Бурунов", ["Бурунов"]),
  q("Кино", 400, "Кто снял исторический блокбастер «Рождение империи», который в ноябре 2026 года стал 47-м отечественным фильмом со сборами больше миллиарда рублей?", "Андрей Кравчук", ["Кравчук"]),
  q("Кино", 300, "Какой актёр вернулся в киновселенную Marvel в роли злодея Виктора фон Дума в фильме «Мстители: Доктор Дум» (премьера — 18 декабря 2026)?", "Роберт Дауни-младший", ["Роберт Дауни", "Дауни-младший", "Дауни", "Robert Downey Jr."]),
  // Сериалы
  q("Сериалы", 300, "Третий сезон какого фэнтези-сериала по книгам Рика Риордана о сыне Посейдона вышел 20 ноября 2026 года?", "Перси Джексон и олимпийцы", ["Перси Джексон", "Percy Jackson and the Olympians", "Percy Jackson"]),
  q("Сериалы", 300, "Какой актёр играет Витю Мясника в народной комедии, шестой сезон которой вышел 16 ноября 2026 года?", "Михаил Пореченков", ["Пореченков"]),
  q("Сериалы", 400, "Как называется детективная франшиза Первого канала, где Андрей Смоляков играет майора Черкасова? В ноябре 2026 года вышло её «Дело № 12: Южный порт».", "Мосгаз", ["«Мосгаз»"]),
  // Игры
  q("Игры", 400, "Какая немецкая студия разработала стратегию Warhammer 40,000: Dawn of War IV, выходящую 3 декабря 2026 года?", "KING Art Games", ["KING Art", "Кинг Арт", "King Art Games"]),
  q("Игры", 300, "Новая часть какой серии головоломок Level-5 — «...and the New World of Steam» — выходит 10 декабря 2026 года? Назовите героя-джентльмена в цилиндре.", "Профессор Лейтон", ["Professor Layton", "Лейтон", "Layton"]),
  // Чарты
  q("Чарты", 300, "Какая певица вместе с Toxi$ исполняет трек «ЗНАК» — он в топ-10 чарта Яндекс Музыки в конце ноября 2026 года?", "Дора", ["Dora", "Дарья Шиханова"]),
  q("Чарты", 400, "Трек «КИС Ю» — № 4 чарта Яндекс Музыки на 29 ноября 2026 года. Его исполняют Даник и какая группа?", "NEXTIME", ["Некстайм", "Nextime"]),
  // YouTube
  q("YouTube", 300, "Финальный трейлер какого фильма в ноябре 2026 года набрал 563 млн просмотров за первые сутки — рекорд для Disney?", "Мстители: Доктор Дум", ["Avengers: Doomsday", "Мстители 5", "Доктор Дум"]),
  q("YouTube", 400, "Трейлер какого фильма Sony и Marvel держит абсолютный рекорд — 718,6 млн просмотров за первые сутки?", "Человек-паук: Новый день", ["Spider-Man: Brand New Day", "Человек-паук 4", "Brand New Day"]),
];

const MEDIA: DraftQuestion[] = [
  song(300, "Кто исполняет этот трек — в конце ноября 2026 года он в топ-5 чарта Яндекс Музыки?", "МАЯК X", ["Маяк X", "Маяк Икс", "MAYAK X"], "https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/d0/b9/7e/d0b97eaf-aa86-c8e3-10a2-928f79f40e17/mzaf_11904352797900351803.plus.aac.p.m4a"),
  song(300, "Кто исполняет этот трек ноября 2026 года — он поднимался до 2-го места чарта Яндекс Музыки?", "MATRANG", ["Матранг", "Matrang"], "https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/1b/ff/1f/1bff1fff-0c43-3a64-5c0d-1db47f48c362/mzaf_14803919756102597629.plus.aac.p.m4a"),
  song(400, "Этот трек дуэта — в топ-10 чарта Яндекс Музыки в конце ноября 2026 года. Назовите любого из исполнителей.", "Toxi$", ["Токсис", "Toxis", "Дора", "Toxi$ и Дора"], "https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/8e/71/c0/8e71c053-2ea2-4b17-ec93-ce515b1728ae/mzaf_18307262092983093504.plus.aac.p.m4a"),
  song(400, "Как называется этот трек трёх исполнителей — он в топ-10 чарта Яндекс Музыки в конце ноября 2026 года? Одно слово.", "Шадэ", ["Шаде", "Shade"], "https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/96/af/bd/96afbdc4-6efb-e53e-184c-71f27bebd98c/mzaf_5432938911842789958.plus.aac.p.m4a"),
  trailer(300, "Трейлер какого фильма на экране? В конце ноября 2026 года он с огромным отрывом возглавил российский прокат.", "Голодные игры: Рассвет жатвы", ["Рассвет жатвы", "Голодные игры", "Sunrise on the Reaping"], "lYXtL5TreOE", 42, 58),
  trailer(300, "Трейлер какого фильма Marvel на экране? Его финальный ролик в ноябре 2026 года стал самым просматриваемым трейлером Disney за сутки.", "Мстители: Доктор Дум", ["Avengers: Doomsday", "Мстители 5", "Мстители"], "Wb8Tq_HD4E8", 58, 76),
  trailer(400, "Трейлер какой стратегии на экране? Она выходит 3 декабря 2026 года.", "Warhammer 40,000: Dawn of War IV", ["Dawn of War IV", "Dawn of War 4", "Dawn of War", "Warhammer 40000: Dawn of War IV"], "KYdXNpXnyus", 17, 31),
  trailer(300, "Трейлер какой игры Level-5 на экране? Она выходит 10 декабря 2026 года.", "Professor Layton and the New World of Steam", ["Профессор Лейтон", "Professor Layton", "Лейтон"], "NAxKrussGB4", 8, 17),
];


/**
 * Повторная проверка (--retry=<текстовая пачка>,<медиа-пачка>): LLM-ревью
 * в первом проходе отбраковало часть вопросов с ложной «утечкой» (название
 * игры или трека в тексте, написания ответа в variants). Формулировки упрощены,
 * variants сокращены; черновики дописываются в те же пачки и проходят тот же
 * reviewDrafts. «Человек-паук: Новый день» не повторяем: факт-чекер не знает
 * фильм 2026 года и переписывает эталон.
 */
const RETRY_TEXTS: DraftQuestion[] = [
  q("Игры", 300, "Какой персонаж-джентльмен в цилиндре, мастер головоломок, — герой новой игры Level-5, которая выходит 10 декабря 2026 года?", "Профессор Лейтон", ["Лейтон", "Professor Layton"]),
  q("Игры", 400, "Какая студия из Бремена, авторы стратегии Iron Harvest, сделала новую часть стратегии по Warhammer 40 000, которая выходит 3 декабря 2026 года?", "KING Art Games", ["KING Art", "Кинг Арт"]),
  q("YouTube", 300, "Финальный трейлер какого фильма братьев Руссо в ноябре 2026 года набрал 563 млн просмотров за сутки — рекорд для Disney?", "Мстители: Доктор Дум", ["Avengers: Doomsday"]),
  q("Сериалы", 300, "Третий сезон какого сериала по книгам Рика Риордана вышел на Disney+ 20 ноября 2026 года?", "Перси Джексон и олимпийцы", ["Перси Джексон"]),
  q("Чарты", 300, "Какая певица записала с Toxi$ трек «ЗНАК» — один из хитов чарта Яндекс Музыки в конце ноября 2026 года?", "Дора", ["Dora"]),
];

const RETRY_MEDIA: DraftQuestion[] = [
  song(400, "Этот трек дуэта — в топ-10 чарта Яндекс Музыки в конце ноября 2026 года. Назовите любого из исполнителей.", "Toxi$", ["Токсис", "Дора"], "https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/8e/71/c0/8e71c053-2ea2-4b17-ec93-ce515b1728ae/mzaf_18307262092983093504.plus.aac.p.m4a"),
  trailer(300, "Трейлер какого фильма Marvel на экране? Премьера — 18 декабря 2026 года.", "Мстители: Доктор Дум", ["Avengers: Doomsday"], "Wb8Tq_HD4E8", 58, 76),
  trailer(300, "Трейлер какой игры-головоломки на экране? Её герой — джентльмен в цилиндре.", "Professor Layton and the New World of Steam", ["Профессор Лейтон", "Professor Layton"], "NAxKrussGB4", 8, 17),
];

async function retry(packId: string, drafts: DraftQuestion[], existing: Awaited<ReturnType<typeof loadExisting>>) {
  const ok = await reviewDrafts(packId, drafts, { concurrency: 4, existing });
  console.log(`retry pack ${packId}: +${ok}/${drafts.length}`);
}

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
  const again = process.argv.find((arg) => arg.startsWith("--retry="))?.slice(8);
  if (again) {
    const [textPack, mediaPack] = again.split(",");
    if (textPack) await retry(textPack, RETRY_TEXTS, existing);
    if (mediaPack) await retry(mediaPack, RETRY_MEDIA, existing);
    return;
  }
  await pack("Пополнение 30.11.2026 — тренды конца ноября 2026 вручную: Кино, Сериалы, Игры, Чарты, YouTube", TEXTS, existing);
  await pack("Пополнение 30.11.2026 — медиа (тренды конца ноября 2026): превью iTunes и трейлеры YouTube; Чарты, Трейлеры", MEDIA, existing);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
