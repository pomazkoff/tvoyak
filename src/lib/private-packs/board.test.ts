import { describe, expect, it } from "vitest";
import {
  dealPrivateBoard,
  pickPrivateThenBank,
  planPrivateBoard,
} from "@/lib/private-packs/board";
import type { PrivatePackItemRow } from "@/lib/private-packs/types";

function items(categories: Record<string, number>): PrivatePackItemRow[] {
  const rows: PrivatePackItemRow[] = [];
  let n = 0;
  for (const [category, count] of Object.entries(categories)) {
    for (let index = 0; index < count; index += 1) {
      n += 1;
      rows.push({
        id: `q${n}`,
        category,
        prompt: `${category} ${index + 1}`,
        answer: `ответ ${n}`,
        variants: [],
        value: 100 + (index % 5) * 100,
        kind: "text",
        image_path: null,
      });
    }
  }
  return rows;
}

describe("поле из приватного пака", () => {
  it("берёт 12 тем пака и не подмешивает чужие названия", () => {
    const pack = items(
      Object.fromEntries(
        Array.from({ length: 12 }, (_, index) => [`Тема ${index + 1}`, 5]),
      ),
    );
    const plan = planPrivateBoard(pack);
    expect(plan.ok).toBe(true);
    if (!plan.ok) return;
    expect(plan.categories).toHaveLength(12);
    expect(new Set(plan.categories).size).toBe(12);
    const dealt = dealPrivateBoard(pack);
    expect(dealt.ok).toBe(true);
    if (!dealt.ok) return;
    expect(dealt.questions).toHaveLength(60);
    expect(
      dealt.questions.every((row) => row.category.startsWith("Тема")),
    ).toBe(true);
    expect(new Set(dealt.questions.map((row) => row.id)).size).toBe(60);
  });

  it("шесть тем ставит в оба раунда, если у каждой есть 10 вопросов", () => {
    const pack = items(
      Object.fromEntries(
        Array.from({ length: 6 }, (_, index) => [`Свои ${index + 1}`, 10]),
      ),
    );
    const plan = planPrivateBoard(pack);
    expect(plan.ok).toBe(true);
    if (!plan.ok) return;
    expect(plan.categories).toHaveLength(12);
    expect(plan.categories.slice(0, 6)).toEqual(plan.categories.slice(6));
    const dealt = dealPrivateBoard(pack);
    expect(dealt.ok).toBe(true);
    if (!dealt.ok) return;
    expect(new Set(dealt.questions.map((row) => row.prompt)).size).toBe(60);
  });

  it("не собирает поле, если тем меньше шести", () => {
    expect(planPrivateBoard(items({ А: 10, Б: 10, В: 10 })).ok).toBe(false);
  });

  it("для сюрприза и сейфа сначала берёт пак, банк — только на добор", () => {
    expect(pickPrivateThenBank(["п1", "п2"], ["б1"], 2)).toEqual(["п1", "п2"]);
    expect(pickPrivateThenBank(["п1"], ["б1", "б2"], 3)).toEqual([
      "п1",
      "б1",
      "б2",
    ]);
  });
});
