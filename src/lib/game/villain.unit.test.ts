import { describe, expect, it } from "vitest";
import {
  CURSE_GAP,
  MAX_LLM_CALLS,
  MAX_RULE_EVENTS,
  curseAppliesTo,
  curseFormatOk,
  curseRuleText,
  fallbackLine,
  lastCorrectWinner,
  llmBudgetLeft,
  reverseAnswer,
  sanitizeVillainLine,
  settleLastCorrect,
  shouldOfferCurse,
  shouldOfferRule,
  textForJudge,
  villainPrompt,
  villainScoreDelta,
} from "./villain";

describe("проверка условий злодея", () => {
  it("буква: первая буква ответа, ё и е совпадают", () => {
    expect(curseFormatOk({ kind: "letter", letter: "К" }, "кот")).toBe(true);
    expect(curseFormatOk({ kind: "letter", letter: "к" }, "  Кит")).toBe(true);
    expect(curseFormatOk({ kind: "letter", letter: "Е" }, "ёлка")).toBe(true);
    expect(curseFormatOk({ kind: "letter", letter: "К" }, "пёс")).toBe(false);
    expect(curseFormatOk({ kind: "letter", letter: "К" }, "123")).toBe(false);
  });

  it("одно слово, капс и задом наперёд", () => {
    expect(curseFormatOk({ kind: "one_word", letter: null }, "Пушкин")).toBe(
      true,
    );
    expect(
      curseFormatOk({ kind: "one_word", letter: null }, "Лев Толстой"),
    ).toBe(false);
    expect(curseFormatOk({ kind: "caps", letter: null }, "МОСКВА")).toBe(true);
    expect(curseFormatOk({ kind: "caps", letter: null }, "Москва")).toBe(false);
    expect(curseFormatOk({ kind: "reverse", letter: null }, "ток")).toBe(true);
    expect(reverseAnswer("кот")).toBe("ток");
    expect(textForJudge({ kind: "reverse" }, "ток", true)).toBe("кот");
    expect(textForJudge({ kind: "reverse" }, "кот", false)).toBe("кот");
  });

  it("таймер и очки формат ответа не требуют", () => {
    expect(
      curseFormatOk({ kind: "half_timer", letter: null }, "что угодно"),
    ).toBe(true);
    expect(
      curseFormatOk({ kind: "half_points", letter: null }, "два слова"),
    ).toBe(true);
  });

  it("условие на лидера не трогает остальных", () => {
    const curse = { target: "leader" as const, playerId: "a" };
    expect(curseAppliesTo(curse, "a")).toBe(true);
    expect(curseAppliesTo(curse, "b")).toBe(false);
    expect(curseAppliesTo({ target: "all", playerId: null }, "b")).toBe(true);
  });

  it("подпись условия называет игрока, не команду", () => {
    const text = curseRuleText({
      kind: "letter",
      letter: "К",
      target: "leader",
      playerName: "Маша",
    });
    expect(text).toContain("Маша");
    expect(text).toContain("К");
    expect(text.toLowerCase()).not.toContain("команд");
  });
});

describe("очки при смене правил", () => {
  it("обычный вопрос без злодея считает как раньше", () => {
    expect(villainScoreDelta({ value: 400, correct: true })).toBe(400);
    expect(villainScoreDelta({ value: 400, correct: false })).toBe(-400);
  });

  it("удвоение и половина не ломают знак", () => {
    expect(
      villainScoreDelta({
        value: 400,
        correct: true,
        curse: "double_points",
        curseApplies: true,
      }),
    ).toBe(800);
    expect(
      villainScoreDelta({
        value: 400,
        correct: false,
        curse: "half_points",
        curseApplies: true,
      }),
    ).toBe(-200);
    expect(
      villainScoreDelta({
        value: 500,
        correct: true,
        rule: "double_next",
      }),
    ).toBe(1000);
    expect(
      villainScoreDelta({
        value: 500,
        correct: true,
        curse: "double_points",
        curseApplies: true,
        rule: "double_next",
      }),
    ).toBe(2000);
  });

  it("условие на одного игрока не меняет чужие очки", () => {
    expect(
      villainScoreDelta({
        value: 300,
        correct: true,
        curse: "half_points",
        curseApplies: false,
      }),
    ).toBe(300);
  });

  it("последний правильный забирает номинал, ранний верный получает ноль", () => {
    const answers = [
      { playerId: "a", correct: true, order: 1 },
      { playerId: "b", correct: false, order: 2 },
      { playerId: "c", correct: true, order: 3 },
    ];
    expect(lastCorrectWinner(answers)).toBe("c");
    expect(
      settleLastCorrect({
        value: 200,
        answers,
        rule: "last_correct",
      }),
    ).toEqual({ a: 0, b: -200, c: 200 });
  });

  it("последний правильный вместе с удвоением вопроса", () => {
    expect(
      settleLastCorrect({
        value: 200,
        answers: [
          { playerId: "a", correct: true, order: 1 },
          { playerId: "c", correct: true, order: 2 },
        ],
        rule: "double_next",
      }),
    ).toEqual({ a: 0, c: 400 });
  });
});

describe("частота, лимиты и фолбэки", () => {
  it("условие не чаще чем раз в три вопроса и не в финале", () => {
    expect(
      shouldOfferCurse({
        questionsPlayed: 2,
        lastCurseAt: 0,
        cursesOn: true,
        round: 1,
      }),
    ).toBe(false);
    expect(
      shouldOfferCurse({
        questionsPlayed: CURSE_GAP,
        lastCurseAt: 0,
        cursesOn: true,
        round: 1,
      }),
    ).toBe(true);
    expect(
      shouldOfferCurse({
        questionsPlayed: 5,
        lastCurseAt: 3,
        cursesOn: true,
        round: 1,
      }),
    ).toBe(false);
    expect(
      shouldOfferCurse({
        questionsPlayed: 12,
        lastCurseAt: 6,
        cursesOn: true,
        round: 3,
      }),
    ).toBe(false);
  });

  it("смена правил максимум дважды за игру", () => {
    expect(
      shouldOfferRule({ questionsPlayed: 7, ruleEvents: 0, round: 1 }),
    ).toBe(false);
    expect(
      shouldOfferRule({ questionsPlayed: 8, ruleEvents: 0, round: 1 }),
    ).toBe(true);
    expect(
      shouldOfferRule({ questionsPlayed: 18, ruleEvents: 1, round: 2 }),
    ).toBe(true);
    expect(
      shouldOfferRule({
        questionsPlayed: 20,
        ruleEvents: MAX_RULE_EVENTS,
        round: 2,
      }),
    ).toBe(false);
    expect(llmBudgetLeft(MAX_LLM_CALLS - 1)).toBe(true);
    expect(llmBudgetLeft(MAX_LLM_CALLS)).toBe(false);
  });

  it("запасная фраза короткая и обращается по имени", () => {
    const line = fallbackLine("wrong", { name: "Олег", salt: 0 });
    expect(line).toContain("Олег");
    expect(line.length).toBeLessThanOrEqual(180);
    expect(sanitizeVillainLine(line)).toBe(line);
  });

  it("модель не проходит с матом, политическими ярлыками и простынёй", () => {
    expect(sanitizeVillainLine("Олег, ну ты даёшь.")).toBe(
      "Олег, ну ты даёшь.",
    );
    expect(sanitizeVillainLine("ты иноагент")).toBeNull();
    expect(sanitizeVillainLine("коротко")).toBeNull();
    expect(
      sanitizeVillainLine(
        "Раз. Два. Три предложения уже слишком длинно для эфира.",
      ),
    ).toBe("Раз. Два.");
  });

  it("промпт короткий и без названий телешоу", () => {
    const prompt = villainPrompt({
      event: "lead",
      name: "Маша",
      scores: "Маша 800, Олег 200",
    });
    expect(prompt.system.length).toBeLessThan(400);
    expect(prompt.user).toContain("Маша");
    expect(prompt.system + prompt.user).not.toMatch(
      /Своя игра|Jeopardy|миллионер/i,
    );
  });
});
