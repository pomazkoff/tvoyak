import { hasBlockingLeak } from "@/lib/game/bank-leaks";
import type {
  ParsedPrivatePack,
  PrivatePackInput,
  PrivatePackQuestion,
} from "@/lib/private-packs/types";

const SLUG = /^[a-z0-9][a-z0-9_-]{1,62}$/;

export type ParsePackResult =
  | { ok: true; pack: ParsedPrivatePack }
  | { ok: false; error: string; detail?: string };

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function asString(value: unknown): string | null {
  return typeof value === "string" ? value.trim() : null;
}

function slugify(title: string): string {
  const map: Record<string, string> = {
    а: "a",
    б: "b",
    в: "v",
    г: "g",
    д: "d",
    е: "e",
    ё: "e",
    ж: "zh",
    з: "z",
    и: "i",
    й: "y",
    к: "k",
    л: "l",
    м: "m",
    н: "n",
    о: "o",
    п: "p",
    р: "r",
    с: "s",
    т: "t",
    у: "u",
    ф: "f",
    х: "h",
    ц: "ts",
    ч: "ch",
    ш: "sh",
    щ: "sch",
    ъ: "",
    ы: "y",
    ь: "",
    э: "e",
    ю: "yu",
    я: "ya",
  };
  const latin = [...title.toLowerCase()]
    .map((char) => map[char] ?? char)
    .join("")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 63);
  return SLUG.test(latin) ? latin : `pack-${Date.now().toString(36)}`;
}

function parseVariants(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const variants: string[] = [];
  for (const item of value) {
    if (typeof item !== "string") continue;
    const text = item.trim();
    if (!text || seen.has(text.toLowerCase())) continue;
    seen.add(text.toLowerCase());
    variants.push(text);
  }
  return variants;
}

function parseValue(value: unknown): number | null {
  if (value === undefined || value === null || value === "") return null;
  const number = typeof value === "number" ? value : Number(value);
  if (!Number.isInteger(number) || number < 100 || number > 1000) return null;
  return number;
}

/** Разбор JSON пака. Пишет только в private_packs, не в question_bank. */
export function parsePrivatePack(raw: unknown): ParsePackResult {
  const root = asRecord(raw);
  if (!root) return { ok: false, error: "bad_json" };

  const title = asString(root.title);
  if (!title || title.length > 120) {
    return { ok: false, error: "bad_title" };
  }

  const slugRaw = asString(root.slug);
  const slug = slugRaw ? slugRaw.toLowerCase() : slugify(title);
  if (!SLUG.test(slug)) return { ok: false, error: "bad_slug" };

  let expiresAt: string | null = null;
  if (root.expiresAt !== undefined && root.expiresAt !== null) {
    const stamp = asString(root.expiresAt);
    if (!stamp || Number.isNaN(Date.parse(stamp))) {
      return { ok: false, error: "bad_expires" };
    }
    expiresAt = new Date(stamp).toISOString();
  }

  if (!Array.isArray(root.categories) || root.categories.length < 6) {
    return { ok: false, error: "need_categories" };
  }

  const questions: PrivatePackQuestion[] = [];
  const names = new Set<string>();
  let sortOrder = 0;

  for (const categoryRaw of root.categories) {
    const category = asRecord(categoryRaw);
    const name = asString(category?.name);
    if (!name || name.length > 100) {
      return { ok: false, error: "bad_category" };
    }
    if (names.has(name)) return { ok: false, error: "duplicate_category" };
    names.add(name);
    if (!Array.isArray(category?.questions) || category.questions.length < 5) {
      return { ok: false, error: "theme_short", detail: name };
    }
    const prompts = new Set<string>();
    for (const questionRaw of category.questions) {
      const question = asRecord(questionRaw);
      const prompt = asString(question?.prompt);
      const answer = asString(question?.answer);
      if (!prompt || !answer) {
        return { ok: false, error: "bad_question", detail: name };
      }
      if (prompts.has(prompt)) {
        return { ok: false, error: "duplicate_prompt", detail: prompt };
      }
      prompts.add(prompt);
      const variants = parseVariants(question?.variants);
      if (
        hasBlockingLeak(prompt, answer, variants) ||
        hasBlockingLeak(name, answer, variants)
      ) {
        return { ok: false, error: "answer_leak", detail: prompt };
      }
      const image = asString(question?.image);
      const imageBase64 = asString(question?.imageBase64);
      const imageMime = asString(question?.imageMime);
      const hasImage = Boolean(image || imageBase64);
      questions.push({
        category: name,
        prompt,
        answer,
        variants,
        value: parseValue(question?.value),
        kind: hasImage ? "image" : "text",
        image,
        imageBase64,
        imageMime,
        sortOrder,
      });
      sortOrder += 1;
    }
  }

  return {
    ok: true,
    pack: { title, slug, expiresAt, questions },
  };
}

export function parsePrivatePackJson(text: string): ParsePackResult {
  try {
    return parsePrivatePack(JSON.parse(text) as unknown);
  } catch {
    return { ok: false, error: "bad_json" };
  }
}

export function isPrivatePackInput(value: unknown): value is PrivatePackInput {
  return parsePrivatePack(value).ok;
}
