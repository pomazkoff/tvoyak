import { specialCategory } from "@/lib/packs/categories";
import { NO_LEAK_RULE } from "@/lib/packs/review";

export type ReviewPass =
  | "safety"
  | "fact"
  | "freshness"
  | "difficulty"
  | "duplicates"
  | "leak"
  | "picture"
  | "media";

export const GENERATION_SYSTEM = `Ты составитель вопросов для квиза на табло «Твояк» для компании в России. Пиши по-русски. Без политики, войны, выборов и тем 18+. Если человек — иноагент, добавь в формулировку пометку «(иноагент)». ${NO_LEAK_RULE} Перед ответом перечитай каждый вопрос и перепиши тот, что нарушает правило. Верни только JSON-массив.`;

export function generationUser(topics: string[]): string {
  return `Темы: ${topics.join("; ")}. Составь 8 коротких вопросов. Поля: category, prompt, answer, variants (массив строк — другие написания того же правильного ответа: латиница/кириллица, сокращение, полное имя; НЕ варианты для выбора и НЕ неправильные ответы), value (100–1000), kind ("text").`;
}

export function reviewSystem(
  pass: "fact" | "freshness" | "difficulty",
): string {
  // Каждый агент дополнительно проверяет утечку ответа: дешевле отсеять
  // вопрос на любом проходе, чем показать игрокам ответ в тексте.
  const leak = `Тебе приходит JSON: поля answer и variants — это эталон, он и должен там быть. Утечкой считается только ответ (или его часть, транслит, прозрачная подсказка) в полях prompt или category. Поле media_note видит только ведущий — это не утечка. Также проверь: ${NO_LEAK_RULE} Если правило нарушено — ok: false и в notes напиши «утечка: …» с цитатой из prompt. Если variants содержат неправильные ответы, а не написания правильного — ok: false.`;
  if (pass === "fact") {
    return `Проверь факт. ${leak} Верни JSON {"ok": true|false, "notes": "", "answer": "эталон если надо поправить"}.`;
  }
  if (pass === "freshness") {
    return `Вопрос должен быть понятен сейчас, не про вчерашнюю новость-однодневку и не про политику. ${leak} Верни JSON {"ok": true|false, "notes": ""}.`;
  }
  return `Оцени сложность для компании. value только 100, 200, 300, 400, 500, 600, 800 или 1000. Утечка ответа делает вопрос бесплатным — тогда ok: false. ${leak} Верни JSON {"ok": true|false, "value": 300, "notes": ""}. Если человек иноагент, добавь agent_mark.`;
}

/**
 * Пачка на одну тему: ровно эта category, лесенка сложности 100…1000 и
 * список уже занятых эталонов, чтобы не повторяться.
 */
export function themedGenerationUser(
  category: string,
  brief: string,
  count: number,
  avoidAnswers: string[],
  trends: string[] = [],
): string {
  const avoid = avoidAnswers.length
    ? ` Эти ответы уже есть, не используй их: ${avoidAnswers.slice(0, 150).join("; ")}.`
    : "";
  const fresh = trends.length
    ? ` Можно опереться на то, что сейчас в трендах (без политики): ${trends.slice(0, 12).join("; ")}.`
    : "";
  const special = specialCategory(category);
  if (special) {
    const kind = special.media ?? "text";
    return `Тема (поле category, ровно так): «${category}». О чём: ${special.brief}. Аудитория — компания друзей 18–40 лет в России, мейнстрим, то, что знают многие; без политики, войны, религии и 18+. ${special.format} Составь ${count} вопросов разной сложности: примерно поровну value 100, 200, 300, 400, 500 (100 — знает почти каждый, 500 — знаток); больше 500 не ставь. Факт проверяемый и верный на 2026 год.${avoid}${fresh} Поля: category, prompt, answer, variants (массив строк — другие написания того же правильного ответа; НЕ неправильные ответы), value, kind ("${kind}")${kind === "music" ? ", audio_fx, itunes_query" : kind === "video" ? ", curtain, vk_query, youtube_id, start_seconds, end_seconds, media_note" : ""}.`;
  }
  return `Тема (поле category, ровно так): «${category}». О чём: ${brief}. Аудитория — компания друзей 18–40 лет в России, мейнстрим, то, что знают многие; без политики, войны, религии и 18+. Составь ${count} коротких вопросов разной сложности: примерно поровну value 100, 200, 300, 400, 500, 600, 800, 1000 (100 — знает почти каждый, 1000 — знает знаток). Ответ — одно слово или короткое имя/название, однозначный, факт проверяемый и верный на 2026 год.${avoid}${fresh} Поля: category, prompt, answer, variants (массив строк — другие написания того же правильного ответа: латиница/кириллица, сокращение, полное имя; НЕ варианты для выбора и НЕ неправильные ответы), value, kind ("text").`;
}
