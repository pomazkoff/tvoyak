import { describe, expect, it } from "vitest";
import { parsePrivatePack } from "@/lib/private-packs/parse";

function pack(overrides: Record<string, unknown> = {}) {
  return {
    title: "Вечер",
    slug: "party-3012",
    categories: Array.from({ length: 6 }, (_, cat) => ({
      name: `Тема ${cat + 1}`,
      questions: Array.from({ length: 10 }, (_, index) => ({
        prompt: `Вопрос ${cat + 1}.${index + 1} про случай из поездки?`,
        answer: `Ответ ${cat + 1}-${index + 1}`,
        variants: [`вариант ${cat + 1}-${index + 1}`],
        value: 200,
      })),
    })),
    ...overrides,
  };
}

describe("разбор JSON приватного пака", () => {
  it("принимает категории, ответы, синонимы и номинал", () => {
    const parsed = parsePrivatePack(pack());
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.pack.slug).toBe("party-3012");
    expect(parsed.pack.questions).toHaveLength(60);
    expect(parsed.pack.questions[0]?.variants).toEqual(["вариант 1-1"]);
    expect(parsed.pack.questions[0]?.value).toBe(200);
  });

  it("не пускает ответ, который целиком стоит в вопросе", () => {
    const raw = pack();
    const categories = raw.categories as Array<{
      questions: Array<{ prompt: string; answer: string }>;
    }>;
    categories[0]!.questions[0] = {
      prompt: "Кто такой The Weeknd на этом фото?",
      answer: "The Weeknd",
    };
    const parsed = parsePrivatePack(raw);
    expect(parsed.ok).toBe(false);
    if (parsed.ok) return;
    expect(parsed.error).toBe("answer_leak");
  });
});
