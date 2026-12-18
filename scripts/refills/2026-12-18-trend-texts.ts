/**
 * Пополнение 18.12.2026: текстовые и медиа-вопросы по трендам 14–18 декабря 2026,
 * собранные по открытым источникам:
 * - «Дюндэй» (Dunesday, 18.12.2026): CNBC 17.12.2026 (Avengers: Doomsday vs Dune: Part Three)
 * - Касса России за 17.12.2026: culturavrn.ru 17.12.2026 («Зима в Простоквашино», «Три богатыря и гуси-лебеди»)
 * - The Game Awards 2026: Variety 10.12.2026 (GTA VI, Manni L. Perez, Clair Obscur: Expedition 33)
 * - YouTube тренды декабря 2026: MrBeast «GTA 6 Without Breaking Any Laws!»
 * - Чарты: Billboard Hot 100 19.12.2026 (Mariah Carey 24-я неделя № 1), Official Charts New Music Friday 18.12.2026
 *
 * Медиа: только легальные 30-секундные превью iTunes (audio-ssl) и официальные
 * YouTube-трейлеры (embed с таймкодом). Всё проходит reviewDrafts и ложится
 * черновиками (pending) в question_packs — в банк попадает только после
 * «Принять в пул» на /admin.
 *
 *   OPENROUTER_MODEL=openai/gpt-4.1-mini \
 *     npx tsx --conditions=react-server scripts/refills/2026-12-18-trend-texts.ts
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
  q("Кино", 200, "Как в СМИ и соцсетях прозвали премьерную дуэль 18 декабря 2026 года, когда в один день в мировой прокат вышли «Дюна: Часть третья» и «Мстители: Судный день» (по аналогии с «Барбенгеймером»)?", "Дюндэй", ["Dunesday", "Дунсдэй", "Дюнсдей", "Дюнсдэй"]),
  q("Кино", 200, "Какой семейный фильм режиссёра Сарика Андреасяна вышел в российский прокат 17 декабря 2026 года и возглавил кассовые сборы четверга, сместив «Ёлки-13» на второе место?", "Зима в Простоквашино", ["Простоквашино"]),
  q("Мультфильмы", 200, "Какая новая часть анимационной франшизы студии «Мельница» о русских героях стартовала в российском прокате 17 декабря 2026 года?", "Три богатыря и гуси-лебеди", ["Три богатыря", "Гуси-лебеди"]),
  q("Кино", 300, "Какой фильм по вселенной «Властелина колец» студии Warner Bros. уже назначен на декабрь 2027 года в один день с «Мстителями: Секретные войны» — новой дуэлью после «Дюндэя» 2026-го?", "Охота на Голлума", ["Властелин колец: Охота на Голлума", "The Hunt for Gollum", "The Lord of the Rings: The Hunt for Gollum"]),
  q("Игры", 200, "Какая игра студии Rockstar Games в декабре 2026 года выиграла главный приз «Игра года» и ещё семь статуэток на церемонии The Game Awards?", "GTA VI", ["GTA 6", "Grand Theft Auto VI", "Grand Theft Auto 6", "ГТА 6"]),
  q("Игры", 400, "Какая актриса получила награду за лучшую актёрскую работу на The Game Awards 2026 за роль Люсии — главной героини Grand Theft Auto VI?", "Мэнни Л. Перес", ["Мэнни Перес", "Manni L. Perez", "Manni Perez"]),
  q("Игры", 300, "Какой инди-хит 2025 года с девятью наградами держал рекорд The Game Awards, пока в декабре 2026-го его не обошла Grand Theft Auto VI?", "Clair Obscur: Expedition 33", ["Expedition 33", "Экспедиция 33", "Clair Obscur"]),
  q("Игры", 300, "Какой игре студия Rockstar уступила главный приз «Игра года» на The Game Awards 2018 с Red Dead Redemption 2 — и взяла реванш только в декабре 2026-го?", "God of War", ["Бог войны"]),
  q("YouTube", 200, "Видео какого самого популярного англоязычного блогера под названием «GTA 6 Without Breaking Any Laws!» в декабре 2026 года возглавило тренды YouTube сразу в 98 странах?", "MrBeast", ["Мистер Бист", "Джимми Дональдсон", "Mr. Beast"]),
  q("Чарты", 300, "Сколько недель в общей сложности рождественский хит Мэрайи Кэри «All I Want for Christmas Is You» возглавляет чарт Billboard Hot 100 по итогам выпуска от 19 декабря 2026 года?", "24", ["24 недели", "Двадцать четыре"]),
  q("Чарты", 300, "Какая южнокорейская мужская K-pop-группа из восьми участников отметилась релизом в декабрьском «New Music Friday» 2026 года в чартах Великобритании?", "Stray Kids", ["Стрей Кидс"]),
  q("Чарты", 300, "Какая австралийская певица, прославившаяся в конце 90-х хитом «Torn», вернулась с новым релизом в подборку «New Music Friday» 18 декабря 2026 года?", "Натали Имбрулья", ["Natalie Imbruglia"]),
];

const MUSIC: DraftQuestion[] = [
  song(200, "Кто исполняет этот мировой хит чартов «Beautiful Things»?", "Benson Boone", ["Бенсон Бун"], A + "AudioPreview211/v4/4d/d5/00/4dd5006f-ee02-c3f1-94db-0ed4b8dd68f1/mzaf_14250561294796027079.plus.aac.p.m4a"),
  song(300, "Кто исполняет этот хит мировых чартов «Lose Control»?", "Teddy Swims", ["Тедди Свимс"], A + "AudioPreview221/v4/9f/65/d6/9f65d67d-db40-d7da-c954-9a23d28dfe1a/mzaf_7625794503195542708.plus.aac.p.m4a"),
  song(300, "Кто исполняет этот сингл «Good Luck, Babe!», ставший одним из главных поп-хитов последних лет?", "Chappell Roan", ["Чаппелл Роан", "Чеппелл Роан"], A + "AudioPreview221/v4/c3/6d/4f/c36d4f23-b87f-046d-7a0e-e3e05d180b2a/mzaf_17235999651335214399.plus.aac.p.m4a"),
  song(400, "Кто исполняет этот хит чартов «That’s So True»?", "Gracie Abrams", ["Грейси Абрамс"], A + "AudioPreview211/v4/87/35/09/87350944-6e13-4249-dd75-70a878ced764/mzaf_11536442585660644927.plus.aac.p.m4a"),
  song(300, "Какая корейская K-pop-группа, попавшая в декабрьский New Music Friday 2026 года, исполняет этот трек?", "Stray Kids", ["Стрей Кидс"], A + "AudioPreview221/v4/94/03/1c/94031cfd-3330-1461-7910-ba9435fb2ad8/mzaf_15122032738176315693.plus.aac.p.m4a"),
];

const VIDEOS: DraftQuestion[] = [
  video(200, "Угадайте игру по фрагменту официального второго трейлера — триумфатора The Game Awards 2026.", "GTA VI", ["GTA 6", "Grand Theft Auto VI", "Grand Theft Auto 6", "ГТА 6"], "VQRLujxTm3c", 15, 35),
  video(200, "Угадайте мультфильм студии Disney по фрагменту официального трейлера.", "Зверополис 2", ["Zootopia 2", "Зверополис"], "BjkIOU5PhyQ", 10, 30),
  video(300, "Угадайте супергеройский фильм Marvel по фрагменту официального трейлера.", "Фантастическая четвёрка: Первые шаги", ["Фантастическая четвёрка", "Фантастическая четверка", "The Fantastic Four: First Steps", "Fantastic Four"], "pAsmrKyMqaA", 15, 35),
  video(200, "Угадайте супергеройский фильм DC режиссёра Джеймса Ганна по фрагменту официального тизер-трейлера.", "Супермен", ["Superman"], "uhUht6vAsMY", 15, 35),
  video(300, "Угадайте научно-фантастический блокбастер Джеймса Кэмерона по фрагменту официального трейлера.", "Аватар: Пламя и пепел", ["Аватар 3", "Avatar: Fire and Ash", "Аватар"], "nb_fFj_0rq8", 15, 35),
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
  await pack("Пополнение 18.12.2026 — тренды 14–18 декабря 2026 вручную («Дюндэй», касса 17.12, TGA 2026, YouTube, чарты)", TEXTS, existing);
  await pack("Пополнение 18.12.2026 — медиа (тренды): превью iTunes; Чарты", MUSIC, existing);
  await pack("Пополнение 18.12.2026 — видео (тренды): YouTube embed; Трейлеры", VIDEOS, existing);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
