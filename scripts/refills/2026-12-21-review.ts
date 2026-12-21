/**
 * Пополнение 21.12.2026 — ручная вычитка черновиков поверх LLM-ревью
 * (gpt-4.1-mini массово ставил ложные «утечки», дубли — оставлены отклонёнными)
 * + доп. пачка музыки iTunes (первая медиапачка целиком ушла в дубли).
 *
 *   OPENROUTER_MODEL=openai/gpt-4.1-mini \
 *     npx tsx --conditions=react-server scripts/refills/2026-12-21-review.ts
 */
import { loadExisting, reviewDrafts } from "@/lib/packs/pipeline";
import type { DraftQuestion } from "@/lib/packs/review";
import { getServiceSupabase } from "@/lib/supabase/admin";

const PACK = {
  "rebus": "422e9504-f0ec-4e03-b05b-190ec9da4d77",
  "emoji": "786c74d6-7447-4a9b-93b3-196fbdb982bd",
  "hidden": "bfcab72f-b843-4630-9452-d19089d0f00d",
  "fragment": "dde6754d-f292-4cfa-b745-0560b46fbd91",
  "blur": "289feb69-a49b-478f-856c-ddeaa280fc0c",
  "logo": "3de69577-b666-47af-8f8c-a969e0f63c94",
  "texts": "e2645384-9564-4ebe-b4eb-ffadf130b211",
  "music": "3461b7ea-7396-40dd-9bde-40246f171a11",
  "video": "2fe6cf36-b1b4-4fce-a32b-5a37dea56fce",
  "newcats": "22d95819-bbdd-42e3-9f05-e267b267dcfa"
} as const;

const A = "https://audio-ssl.itunes.apple.com/itunes-assets/";
const song = (value: number, prompt: string, answer: string, variants: string[], audio_url: string) =>
  ({ category: "Чарты", prompt, answer, variants, value, kind: "music", curtain: true, audio_url, start_seconds: 0, end_seconds: 30 }) as DraftQuestion;

const MUSIC_EXTRA: DraftQuestion[] = [
  song(300, "Кто исполняет этот трек с альбома, занявшего третье место в Billboard 200 от 19 декабря 2026 года?", "Оливия Родриго", ["Olivia Rodrigo", "Родриго"], A + "AudioPreview211/v4/89/57/ad/8957adf6-1862-4e4e-bcb5-810d6cf79cc4/mzaf_7752581374620577831.plus.aac.p.m4a"),
  song(400, "Кто исполняет этот трек — рэпер, чей новый альбом возглавил Billboard 200 в чарте от 19 декабря 2026 года?", "Дон Толивер", ["Don Toliver", "Толивер"], A + "AudioPreview211/v4/0d/4f/0f/0d4f0f87-a930-c4c9-99e8-0edce8e4f91a/mzaf_7455232474434756947.plus.aac.p.m4a"),
  song(400, "Кто исполняет эту кантри-песню — заглавный трек альбома из топ-10 Billboard 200 от 19 декабря 2026 года?", "Элла Лэнгли", ["Ella Langley", "Лэнгли", "Элла Лэнгли"], A + "AudioPreview211/v4/20/cf/6f/20cf6fb8-f9e4-674b-5a06-db44559da44a/mzaf_16191065150564774858.plus.aac.p.m4a"),
];

type Fix = { pack: string; category: string; answer: string; restore: string; prompt?: string; value?: number; variants?: string[] };

const LEAK = "ручная проверка: ложная «утечка» LLM — ответа в тексте вопроса нет";
const S_VAR = "Variety 20.12.2026 — «Дюндэй»: $365 млн «Мстители: Судный день», $78 млн «Дюна: Часть третья», Флоренс Пью в обоих";
const S_RU = "culturavrn.ru 20.12.2026 — касса России 17–20.12 («Три кота. Дальние страны» ~40,87 млн в первый день)";
const S_GAMES = "Outsider Gaming 18.12.2026 (Steam Awards 2026, финалисты GOTY); GameSpot 01.12.2026 (Rayman Legends Retold, 03.12)";
const S_TECH = "TIME 10.12.2026 (Person of the Year — Dario Amodei); sift.yasint.dev 18.12.2026 (Gemini Helium вместо Gemini 4 Hydrogen)";
const S_UK = "Official Charts 20.12.2026 — Wham! «Last Christmas» претендует на третий Christmas No. 1";
const S_COMMONS = "ручная проверка: имя файла Commons — не утечка (как во всех прошлых фрагментах/логотипах), лицензия свободная, 200";

const FIXES: Fix[] = [
  { pack: PACK.texts, category: "Кино", answer: "78", restore: S_VAR },
  { pack: PACK.texts, category: "Кино", answer: "Флоренс Пью", restore: S_VAR },
  { pack: PACK.texts, category: "Мультфильмы", answer: "Три кота. Дальние страны", restore: S_RU, value: 100 },
  { pack: PACK.texts, category: "Игры", answer: "007: First Light", restore: S_GAMES, value: 200 },
  { pack: PACK.texts, category: "Игры", answer: "Rayman Legends", restore: S_GAMES },
  { pack: PACK.texts, category: "Технологии", answer: "Дарио Амодеи", restore: S_TECH },
  { pack: PACK.texts, category: "Технологии", answer: "Gemini Helium", restore: S_TECH,
    prompt: "Как называется новая модель ИИ от Google, выпущенная 18 декабря 2026 года на замену модели Hydrogen, — тоже в честь химического элемента?" },
  { pack: PACK.music, category: "Чарты", answer: "Wham!", restore: S_UK },
  { pack: PACK.video, category: "Трейлеры", answer: "Rayman Legends Retold", restore: S_GAMES },
  { pack: PACK.video, category: "Трейлеры", answer: "007 First Light", restore: S_GAMES },
  { pack: PACK.video, category: "Трейлеры", answer: "Forza Horizon 6", restore: S_GAMES },
  ...["9¾", "Букля", "Гриффиндор", "Квиддич", "Гринготтс", "Дэниел Рэдклифф", "Джеймс Поттер", "Гаррик Олливандер", "Феликс Фелицис", "Диадема Кандиды Когтевран"]
    .map((answer) => ({ pack: PACK.newcats, category: "Гарри Поттер", answer, restore: LEAK })),
  ...["iPhone", "Альфред Нобель", "Печатный станок", "Эрнё Рубик", "Александр Попов", "Мартин Купер", "Джек Килби"]
    .map((answer) => ({ pack: PACK.newcats, category: "Изобретения", answer, restore: LEAK })),
  { pack: PACK.fragment, category: "По фрагменту", answer: "Айя-София", restore: S_COMMONS },
  { pack: PACK.logo, category: "Логотипы", answer: "Netflix", restore: S_COMMONS },
  { pack: PACK.logo, category: "Логотипы", answer: "Pinterest", restore: S_COMMONS },
];

async function main() {
  const sb = getServiceSupabase();
  if (!process.argv.includes("--fixes-only")) {
    const existing = await loadExisting();
    const { data, error } = await sb
      .from("question_packs")
      .insert({ status: "reviewing", source_notes: "Пополнение 21.12.2026 — медиа (тренды, доп.): превью iTunes; Чарты (Billboard 200 от 19.12.2026)" })
      .select("id")
      .single();
    if (error || !data) throw new Error(error?.message ?? "pack_insert");
    const ok = await reviewDrafts(data.id as string, MUSIC_EXTRA, { concurrency: 3, existing });
    await sb.from("question_packs").update({ status: ok ? "ready" : "failed", error: ok ? null : "empty_after_review" }).eq("id", data.id);
    console.log("music extra — pack", data.id, `+${ok}/${MUSIC_EXTRA.length}`);
  }
  await sb.from("question_packs").update({ status: "ready", error: null }).eq("id", PACK.music);
  let applied = 0;
  for (const fix of FIXES) {
    const { data: rows } = await sb.from("pack_items").select("id,status").eq("pack_id", fix.pack).eq("category", fix.category).eq("answer", fix.answer);
    const row = rows?.[0];
    if (!row) { console.log("NOT FOUND:", fix.category, fix.answer); continue; }
    const patch: Record<string, unknown> = { status: "draft" };
    if (fix.prompt) patch.prompt = fix.prompt;
    if (fix.value) patch.value = fix.value;
    if (fix.variants) patch.variants = fix.variants;
    const { error } = await sb.from("pack_items").update(patch).eq("id", row.id);
    if (error) throw new Error(error.message);
    await sb.from("pack_reviews").insert({ pack_id: fix.pack, item_id: row.id, pass: "manual", status: "passed", notes: fix.restore });
    applied++;
  }
  console.log("Applied fixes:", applied + "/" + FIXES.length);
}

main().catch((e) => { console.error(e); process.exit(1); });
