import type { PrivatePackItemRow } from "@/lib/private-packs/types";

export const PRIVATE_BOARD_SLOTS = 12;
export const PRIVATE_COLUMN_SIZE = 5;

export type PrivateBoardPlan =
  | { ok: true; categories: string[] }
  | { ok: false; error: "private_pack_short" };

function countsByCategory(items: PrivatePackItemRow[]): Map<string, number> {
  const counts = new Map<string, number>();
  const order = new Map<string, number>();
  items.forEach((item, index) => {
    const name = item.category.trim();
    if (!name) return;
    counts.set(name, (counts.get(name) ?? 0) + 1);
    if (!order.has(name)) order.set(name, index);
  });
  return counts;
}

function categoryOrder(items: PrivatePackItemRow[]): string[] {
  const seen = new Set<string>();
  const names: string[] = [];
  for (const item of items) {
    const name = item.category.trim();
    if (!name || seen.has(name)) continue;
    seen.add(name);
    names.push(name);
  }
  return names;
}

/**
 * 12 колонок поля из тем пака. 12+ тем — первые 12, у каждой ≥5 вопросов.
 * 6–11 тем — колонки по кругу; тема на два раунда должна дать 10 вопросов.
 */
export function planPrivateBoard(
  items: PrivatePackItemRow[],
): PrivateBoardPlan {
  const counts = countsByCategory(items);
  const ready = categoryOrder(items).filter(
    (name) => (counts.get(name) ?? 0) >= PRIVATE_COLUMN_SIZE,
  );
  if (ready.length < 6) return { ok: false, error: "private_pack_short" };

  if (ready.length >= PRIVATE_BOARD_SLOTS) {
    const categories = ready.slice(0, PRIVATE_BOARD_SLOTS);
    if (
      categories.some((name) => (counts.get(name) ?? 0) < PRIVATE_COLUMN_SIZE)
    ) {
      return { ok: false, error: "private_pack_short" };
    }
    return { ok: true, categories };
  }

  const categories: string[] = [];
  for (let slot = 0; slot < PRIVATE_BOARD_SLOTS; slot += 1) {
    categories.push(ready[slot % ready.length] as string);
  }
  for (const name of ready) {
    const times = categories.filter((item) => item === name).length;
    if ((counts.get(name) ?? 0) < times * PRIVATE_COLUMN_SIZE) {
      return { ok: false, error: "private_pack_short" };
    }
  }
  return { ok: true, categories };
}

export type DealtQuestion = {
  id: string;
  category: string;
  prompt: string;
  answer: string;
  variants: string[];
  value: number | null;
};

/** Раздача 5 вопросов темы без повторов уже взятых id. */
export function dealPrivateColumn(
  items: PrivatePackItemRow[],
  category: string,
  usedIds: ReadonlySet<string>,
): DealtQuestion[] | null {
  const pool = items
    .filter((item) => item.category === category && !usedIds.has(item.id))
    .slice()
    .sort((left, right) => (left.value ?? 400) - (right.value ?? 400));
  if (pool.length < PRIVATE_COLUMN_SIZE) return null;
  return pool.slice(0, PRIVATE_COLUMN_SIZE).map((item) => ({
    id: item.id,
    category: item.category,
    prompt: item.prompt,
    answer: item.answer,
    variants: Array.isArray(item.variants) ? item.variants : [],
    value: item.value,
  }));
}

export function dealPrivateBoard(items: PrivatePackItemRow[]):
  | {
      ok: true;
      questions: DealtQuestion[];
    }
  | { ok: false; error: "private_pack_short" } {
  const plan = planPrivateBoard(items);
  if (!plan.ok) return plan;
  const used = new Set<string>();
  const questions: DealtQuestion[] = [];
  for (const category of plan.categories) {
    const column = dealPrivateColumn(items, category, used);
    if (!column) return { ok: false, error: "private_pack_short" };
    for (const question of column) {
      used.add(question.id);
      questions.push(question);
    }
  }
  return { ok: true, questions };
}

/** Сначала вопросы пака, при нехватке — нейтральные из общего банка. */
export function pickPrivateThenBank<T>(
  privateRows: T[],
  bankRows: T[],
  need: number,
): T[] {
  if (privateRows.length >= need) return privateRows;
  return [...privateRows, ...bankRows];
}

export const HEIST_PACK_NEED = 18;
export const SPARE_CAT_CATEGORY = "Сюрприз";
export const SPARE_FINAL_CATEGORY = "Финал";
export const SPARE_HEIST_CATEGORY = "Общее";

export function boardPromptSet(
  questions: Array<{ prompt: string }>,
): Set<string> {
  return new Set(questions.map((row) => row.prompt));
}

export function boardCategorySet(
  questions: Array<{ category: string }>,
): Set<string> {
  return new Set(questions.map((row) => row.category));
}

/** Вопросы пака, которых нет на доске этой комнаты. */
export function offBoardPackItems<T extends { prompt: string }>(
  items: T[],
  boardPrompts: ReadonlySet<string>,
): T[] {
  return items.filter((item) => !boardPrompts.has(item.prompt));
}

export function onBoardPackItems<T extends { prompt: string }>(
  items: T[],
  boardPrompts: ReadonlySet<string>,
): T[] {
  return items.filter((item) => boardPrompts.has(item.prompt));
}

/**
 * Ограбление: сначала текстовые вопросы пака не с доски.
 * Если их меньше 18 — добор с доски, затем нейтральные из общего банка.
 */
export function pickHeistPackQuestions<T>(
  offBoard: T[],
  onBoard: T[],
  publicBank: T[],
  need = HEIST_PACK_NEED,
): T[] {
  if (offBoard.length >= need) return offBoard;
  const fromPack = [...offBoard, ...onBoard];
  if (fromPack.length >= need) return fromPack;
  return [...fromPack, ...publicBank];
}

/** Название запасной темы не светим: на поле его нет. */
export function publicPackCategory(
  category: string,
  boardCategories: ReadonlySet<string>,
  spareLabel: string,
): string {
  return boardCategories.has(category) ? category : spareLabel;
}
