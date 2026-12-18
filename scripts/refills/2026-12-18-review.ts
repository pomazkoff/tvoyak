/**
 * Пополнение 18.12.2026 — ручная вычитка черновиков поверх LLM-ревью.
 *
 * 1) Новые категории «Космос» и «Психология» (pack 37c97bac-33d3-4f3d-a409-bf5ff53ad8ec).
 * 2) Тренды grow-bank (packs 94f61f75, 5aa0fbc9, b3148495).
 * 3) Ручные тренды 14–18.12.2026: текст (75feda18), музыка iTunes (1fdeafc1), видео YouTube (f3cfc806).
 *
 *   npx tsx --conditions=react-server scripts/refills/2026-12-18-review.ts
 */
import { getServiceSupabase } from "@/lib/supabase/admin";

const NEW_CATS = "37c97bac-33d3-4f3d-a409-bf5ff53ad8ec";
const KINO = "94f61f75-c85c-4d26-83eb-044a03f3acbd";
const GAMES = "5aa0fbc9-0f58-423e-a39a-88280dda8772";
const CHARTS = "b3148495-0d1a-4247-82aa-f88ff59ccbfe";
const MANUAL = "75feda18-a435-4c26-a8a8-c0fe69657463";
const MANUAL_MEDIA = "1fdeafc1-9b79-4a7d-8a5e-de8daba16cf9";

type Fix = {
  pack: string;
  category: string;
  answer: string;
  reject?: string;
  restore?: string;
  prompt?: string;
  value?: number;
  variants?: string[];
  newAnswer?: string;
};

const SRC_DUNESDAY = "CNBC 17.12.2026 — 'Dunesday': Avengers: Doomsday & Dune: Part Three (18.12.2026); Dec 2027 Avengers: Secret Wars vs The Hunt for Gollum";
const SRC_KASSA = "culturavrn.ru 17.12.2026 — касса России за 17.12.2026 («Зима в Простоквашино» № 1, «Три богатыря и гуси-лебеди» старт 17.12)";
const SRC_TGA = "Variety 10.12.2026 — The Game Awards 2026 (GTA VI побила рекорд Clair Obscur: Expedition 33)";
const SRC_CHARTS = "Billboard Hot 100 19.12.2026 (Mariah Carey 24-я неделя № 1); Official Charts New Music Friday 18.12.2026 (Natalie Imbruglia)";
const SRC_ITUNES = "iTunes Search API audio-ssl 30s preview; утечка снята удалением названия трека из prompt";

const FIXES: Fix[] = [
  // «Космос»: 4 фактические ошибки / дубли внутри пачки + 2 правки формулировки
  { pack: NEW_CATS, category: "Космос", answer: "Деймос", reject: "фактическая ошибка: крупнейший спутник Марса — Фобос (уже в пачке)" },
  { pack: NEW_CATS, category: "Космос", answer: "затмение", reject: "дубль внутри пачки (Солнечное затмение)" },
  { pack: NEW_CATS, category: "Космос", answer: "Восход", reject: "некорректная формулировка и дубль факта про выход Леонова в открытый космос" },
  { pack: NEW_CATS, category: "Космос", answer: "Луноход", reject: "фактическая ошибка: первую мягкую посадку на Луну совершила «Луна-9», а не «Луноход»" },
  { pack: NEW_CATS, category: "Космос", answer: "Леонов", newAnswer: "Алексей Леонов", variants: ["Леонов", "А. Леонов"], prompt: "Кто стал первым человеком, вышедшим в открытый космос?" },
  { pack: NEW_CATS, category: "Космос", answer: "Полярное сияние", prompt: "Как называется природное разноцветное свечение в верхних слоях атмосферы, которое чаще всего наблюдают на крайнем севере и юге?", variants: ["Северное сияние", "Аврора"] },

  // «Психология»: 3 дубля внутри пачки + 4 правки формулировки/ответа
  { pack: NEW_CATS, category: "Психология", answer: "Парадоксальный", reject: "дубль внутри пачки (REM)" },
  { pack: NEW_CATS, category: "Психология", answer: "Эффект Форера", reject: "дубль внутри пачки (эффект Барнума)" },
  { pack: NEW_CATS, category: "Психология", answer: "Зейгарник", reject: "дубль внутри пачки (эффект Зейгарник)" },
  { pack: NEW_CATS, category: "Психология", answer: "REM", variants: ["REM-сон", "Быстрый сон", "Парадоксальный сон"] },
  { pack: NEW_CATS, category: "Психология", answer: "эффект Барнума", variants: ["Эффект Форера", "Эффект Барнума — Форера", "Барнума"] },
  { pack: NEW_CATS, category: "Психология", answer: "синдром самозванца", prompt: "Как называется психологическое явление, при котором человек сомневается в своих достижениях и боится, что окружающие раскроют его мнимую некомпетентность?" },
  { pack: NEW_CATS, category: "Психология", answer: "Маслоу", newAnswer: "Абрахам Маслоу", variants: ["Маслоу", "Maslow"], prompt: "Какой психолог создал теорию иерархии потребностей, часто изображаемую в виде пирамиды?" },
  { pack: NEW_CATS, category: "Психология", answer: "Юнг", newAnswer: "Карл Юнг", variants: ["Юнг", "Карл Густав Юнг", "Jung"] },
  { pack: NEW_CATS, category: "Психология", answer: "конфирмация", newAnswer: "Предвзятость подтверждения", variants: ["Конфирмация", "Эффект подтверждения", "Confirmation bias"], value: 500 },

  // Тренды grow-bank: чистка галлюцинаций LLM
  { pack: KINO, category: "Кино", answer: "Место встречи изменить нельзя", reject: "фактическая ошибка в описании (действие в Москве, а не в провинциальном городе)" },
  { pack: GAMES, category: "Блогеры", answer: "Александр", reject: "фактическая ошибка (КликКлак — творческое объединение, не сольный обзорщик)" },
  { pack: GAMES, category: "Блогеры", answer: "Тайлер", newAnswer: "Тайлер Блевинс", variants: ["Тайлер", "Tyler Blevins", "Блевинс"] },
  { pack: GAMES, category: "Блогеры", answer: "Феликс", newAnswer: "Феликс Ленгиел", variants: ["Феликс", "Felix Lengyel", "Ленгиел"] },
  { pack: CHARTS, category: "Чарты", answer: "EllaLangley", reject: "галлюцинация LLM (Лучший новый артист Грэмми 2025 — Chappell Roan)" },
  { pack: CHARTS, category: "Чарты", answer: "Butter", reject: "галлюцинация LLM (клип 2021 года, не 2025)" },
  { pack: CHARTS, category: "Чарты", answer: "Olivia Rodrigo", reject: "фактическая ошибка по рекорду Billboard Hot 100" },
  { pack: CHARTS, category: "Чарты", answer: "Billie Eilish", reject: "неточный/сомнительный факт про первый миллиард в 2020-х" },
  { pack: CHARTS, category: "Чарты", answer: "Beyoncé", reject: "фактическая ошибка (10 наград VMA за год — Питер Гэбриел, 1987)" },
  { pack: CHARTS, category: "YouTube", answer: "Канал с подпиской", reject: "неточное название функции (официально — Спонсорство / Channel Memberships)" },
  { pack: CHARTS, category: "YouTube", answer: "Premium", newAnswer: "YouTube Premium", variants: ["Premium", "Ютуб Премиум", "Премиум"] },
  { pack: CHARTS, category: "Мемы", answer: "Dancing Pallbearers", reject: "галлюцинация LLM (описание не соответствует мему)" },
  { pack: CHARTS, category: "Мемы", answer: "Pepe", reject: "галлюцинация LLM (описание не соответствует мему)" },
  { pack: CHARTS, category: "Мемы", answer: "Skeptical", reject: "слишком расплывчатый вопрос без однозначного ответа" },
  { pack: CHARTS, category: "Мемы", answer: "Скептик", reject: "слишком расплывчатый вопрос и дубль Skeptical" },
  { pack: CHARTS, category: "Мемы", answer: "Тролльфейс", reject: "неточное описание мема" },
  { pack: CHARTS, category: "Мемы", answer: "Gangnam", newAnswer: "Gangnam Style", variants: ["Gangnam", "Гангнам Стайл"] },

  // Ручные тренды 14–18.12.2026: восстановление проверенных вручную свежих фактов
  { pack: MANUAL, category: "Кино", answer: "Дюндэй", restore: SRC_DUNESDAY },
  { pack: MANUAL, category: "Кино", answer: "Зима в Простоквашино", restore: SRC_KASSA },
  { pack: MANUAL, category: "Мультфильмы", answer: "Три богатыря и гуси-лебеди", restore: SRC_KASSA, variants: ["Гуси-лебеди", "Три богатыря и гуси лебеди"], prompt: "Какая новая часть популярной российской анимационной франшизы студии «Мельница» стартовала в прокате 17 декабря 2026 года?" },
  { pack: MANUAL, category: "Кино", answer: "Охота на Голлума", restore: SRC_DUNESDAY },
  { pack: MANUAL, category: "Игры", answer: "Clair Obscur: Expedition 33", restore: SRC_TGA },
  { pack: MANUAL, category: "Чарты", answer: "24", restore: SRC_CHARTS },
  { pack: MANUAL, category: "Чарты", answer: "Натали Имбрулья", restore: SRC_CHARTS },

  // Ручная музыка iTunes: убираем название трека из prompt (снятие утечки)
  { pack: MANUAL_MEDIA, category: "Чарты", answer: "Benson Boone", restore: SRC_ITUNES, prompt: "Кто исполняет этот мировой хит чартов?" },
  { pack: MANUAL_MEDIA, category: "Чарты", answer: "Teddy Swims", restore: SRC_ITUNES, prompt: "Кто исполняет этот соул-поп хит мировых чартов?" },
  { pack: MANUAL_MEDIA, category: "Чарты", answer: "Gracie Abrams", restore: SRC_ITUNES, prompt: "Кто исполняет этот популярный поп-хит последних лет?" },
];

async function main() {
  const sb = getServiceSupabase();
  await sb.from("question_packs").update({
    source_notes: "Новые категории 18.12.2026 — «Космос» и «Психология» (черновики, ручная вычитка)",
  }).eq("id", NEW_CATS);

  let applied = 0;
  for (const fix of FIXES) {
    const { data: rows } = await sb
      .from("pack_items")
      .select("id,status")
      .eq("pack_id", fix.pack)
      .eq("category", fix.category)
      .eq("answer", fix.answer);
    const row = rows?.[0];
    if (!row) {
      console.log("NOT FOUND:", fix.pack.slice(0, 8), fix.category, fix.answer);
      continue;
    }
    const patch: Record<string, unknown> = {};
    if (fix.reject) patch.status = "rejected";
    if (fix.restore) patch.status = "draft";
    if (fix.prompt) patch.prompt = fix.prompt;
    if (fix.value) patch.value = fix.value;
    if (fix.variants) patch.variants = fix.variants;
    if (fix.newAnswer) patch.answer = fix.newAnswer;
    const { error } = await sb.from("pack_items").update(patch).eq("id", row.id);
    if (error) throw new Error(error.message);
    if (fix.reject || fix.restore) {
      await sb.from("pack_reviews").insert({
        pack_id: fix.pack,
        item_id: row.id,
        pass: "manual",
        status: fix.reject ? "failed" : "passed",
        notes: fix.reject ?? fix.restore ?? "",
      });
    }
    applied++;
  }
  console.log("Applied fixes:", applied + "/" + FIXES.length);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
