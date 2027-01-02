import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import {
  HEIST_ENABLED,
  HEIST_LOCK_COUNT,
  HEIST_MAX_STRIKES,
  HEIST_PENALTY_SECONDS,
  applyWrongCode,
  castVote,
  chooseTruthOrLie,
  codesMatch,
  createHeistState,
  dealPieces,
  effectiveHeistMode,
  finishChoice,
  isHeistFeatureEnabled,
  isHeistQuestion,
  leaveWithLoot,
  pickHeistQuestions,
  playerHeistView,
  publicHeist,
  resolveVote,
  splitLoot,
  stayInHeist,
  submitCode,
  tallyLiarVote,
  timeoutHeist,
  type HeistQuestion,
} from "./heist";

const BANK: HeistQuestion[] = [
  { id: "1", prompt: "Столица Франции?", answer: "Париж", category: "Города" },
  { id: "2", prompt: "Столица Италии?", answer: "Рим", category: "Города" },
  { id: "3", prompt: "Столица Испании?", answer: "Мадрид", category: "Города" },
  {
    id: "4",
    prompt: "Столица Германии?",
    answer: "Берлин",
    category: "Города",
  },
  {
    id: "5",
    prompt: "Планета ближе всех к Солнцу?",
    answer: "Меркурий",
    category: "Космос",
  },
  { id: "6", prompt: "Спутник Земли?", answer: "Луна", category: "Космос" },
  {
    id: "7",
    prompt: "Газ которым дышат люди?",
    answer: "Кислород",
    category: "Наука",
  },
  {
    id: "8",
    prompt: "Самый твёрдый минерал?",
    answer: "Алмаз",
    category: "Наука",
  },
  {
    id: "9",
    prompt: "Автор Евгения Онегина?",
    answer: "Пушкин",
    category: "Литература",
  },
  {
    id: "10",
    prompt: "Сколько цветов у радуги принято считать?",
    answer: "Семь",
    category: "Наука",
  },
  {
    id: "11",
    prompt: "Как называется замёрзшая вода?",
    answer: "Лёд",
    category: "Наука",
  },
  {
    id: "12",
    prompt: "Как называется кипяток в чайнике?",
    answer: "Пар",
    category: "Наука",
  },
  {
    id: "13",
    prompt: "Цвет спелого банана?",
    answer: "Жёлтый",
    category: "Еда",
  },
  {
    id: "14",
    prompt: "Цвет чистого неба днём?",
    answer: "Голубой",
    category: "Природа",
  },
  {
    id: "15",
    prompt: "Как называют детёныша коровы?",
    answer: "Телёнок",
    category: "Животные",
  },
  {
    id: "16",
    prompt: "Как называют детёныша лошади?",
    answer: "Жеребёнок",
    category: "Животные",
  },
  {
    id: "17",
    prompt: "Инструмент с клавишами и струнами?",
    answer: "Пианино",
    category: "Музыка",
  },
  {
    id: "18",
    prompt: "Инструмент с шестью струнами?",
    answer: "Гитара",
    category: "Музыка",
  },
  {
    id: "19",
    prompt: "Как называется суп из свёклы?",
    answer: "Борщ",
    category: "Еда",
  },
  {
    id: "20",
    prompt: "Как называется варёный рис с рыбой в Японии?",
    answer: "Суши",
    category: "Еда",
  },
];

// Тесты завязаны на фиксированное время старта, а часть вызовов берёт
// текущее время по умолчанию — замораживаем часы.
beforeAll(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-28T10:00:00.000Z"));
});
afterAll(() => {
  vi.useRealTimers();
});

function players(count: number) {
  return Array.from({ length: count }, (_, index) => ({
    id: `p${index + 1}`,
    nickname: `Игрок ${index + 1}`,
  }));
}

function started(count = 4, now = new Date("2026-12-28T10:00:00.000Z")) {
  const picked = pickHeistQuestions(BANK, "seed");
  return createHeistState({
    mode: "only",
    players: players(count),
    locks: picked.locks,
    decoys: picked.decoys,
    now,
  });
}

function revealAll(state: ReturnType<typeof started>) {
  let next = state;
  for (const id of next.remaining) {
    next = chooseTruthOrLie(next, id, "truth");
  }
  return next;
}

describe("ограбление: флаг", () => {
  afterAll(() => {
    vi.unstubAllEnvs();
  });

  it("по умолчанию выключен и любой режим комнаты читается как off", () => {
    vi.unstubAllEnvs();
    expect(HEIST_ENABLED).toBe(false);
    expect(isHeistFeatureEnabled()).toBe(false);
    expect(effectiveHeistMode("final")).toBe("off");
    expect(effectiveHeistMode("extra")).toBe("off");
    expect(effectiveHeistMode("only")).toBe("off");
    expect(effectiveHeistMode("off")).toBe("off");
  });

  it("включается только через NEXT_PUBLIC_HEIST_ENABLED=1", () => {
    vi.stubEnv("NEXT_PUBLIC_HEIST_ENABLED", "1");
    expect(isHeistFeatureEnabled()).toBe(true);
    expect(effectiveHeistMode("final")).toBe("final");
    vi.stubEnv("NEXT_PUBLIC_HEIST_ENABLED", "true");
    expect(isHeistFeatureEnabled()).toBe(false);
    expect(effectiveHeistMode("only")).toBe("off");
  });
});

describe("ограбление: банк и код", () => {
  it("берёт только короткие текстовые ответы", () => {
    expect(
      isHeistQuestion({
        prompt: "Столица Франции?",
        answer: "Париж",
        kind: "text",
        enabled: true,
      }),
    ).toBe(true);
    expect(
      isHeistQuestion({
        prompt: "Длинный ответ?",
        answer: "очень длинная фраза из многих слов сразу",
        kind: "text",
      }),
    ).toBe(false);
    expect(
      isHeistQuestion({
        prompt: "Картинка?",
        answer: "Кот",
        picture: "kids",
      }),
    ).toBe(false);
  });

  it("собирает код из первых букв и сверяет ввод", () => {
    const { locks } = pickHeistQuestions(BANK, "seed-a");
    expect(locks).toHaveLength(HEIST_LOCK_COUNT);
    expect(locks[0].code).toHaveLength(3);
    expect(locks[2].code).toHaveLength(4);
    expect(codesMatch(locks[0].code.toLowerCase(), locks[0].code)).toBe(true);
    expect(codesMatch("XXXX", locks[0].code)).toBe(false);
    const pub = publicHeist(
      createHeistState({
        mode: "only",
        players: players(3),
        locks,
        decoys: [],
      }),
    );
    expect(JSON.stringify(pub)).not.toContain(locks[0].code);
  });
});

describe("ограбление: раздача кусочков", () => {
  it.each([3, 4, 5, 6, 7, 8])(
    "при %i игроках каждому достаётся хотя бы один кусочек",
    (count) => {
      const state = started(count);
      const ids = state.remaining;
      const dealt = ids.flatMap((id) => state.assignments[id] ?? []);
      expect(new Set(dealt).size).toBe(state.locks[0].pieces.length);
      for (const id of ids) {
        expect((state.assignments[id] ?? []).length).toBeGreaterThan(0);
      }
    },
  );

  it("после ухода кусочки переходят оставшимся", () => {
    let state = revealAll(started(4));
    const code = state.locks[0].code;
    state = submitCode(state, "p1", code);
    state = resolveVote(state);
    state = leaveWithLoot(state, "p4");
    state = stayInHeist(state, "p1");
    state = stayInHeist(state, "p2");
    state = stayInHeist(state, "p3");
    expect(state.lockIndex).toBe(1);
    expect(state.remaining).toEqual(["p1", "p2", "p3"]);
    const dealt = state.remaining.flatMap((id) => state.assignments[id] ?? []);
    expect(dealt.length).toBe(state.locks[1].pieces.length);
    for (const id of state.remaining) {
      expect((state.assignments[id] ?? []).length).toBeGreaterThan(0);
    }
    expect(state.assignments.p4 ?? []).toEqual([]);
  });

  it("dealPieces покрывает все кусочки", () => {
    const pieces = started(3).locks[0].pieces;
    const dealt = dealPieces(pieces, ["a", "b", "c", "d"], "x");
    const all = Object.values(dealt).flat();
    expect(all.sort()).toEqual(pieces.map((piece) => piece.id).sort());
  });
});

describe("ограбление: код, штраф и охрана", () => {
  it("верный код открывает замок", () => {
    let state = revealAll(started(3));
    state = submitCode(state, "p2", state.locks[0].code);
    expect(state.opened[0]).toBe(true);
    expect(state.stage).toBe("vote");
    expect(state.lastOpenerId).toBe("p2");
  });

  it("неверный код включает сирену и снимает 15 секунд", () => {
    const now = new Date("2026-12-28T10:00:00.000Z");
    let state = started(3, now);
    const before = new Date(state.endsAt ?? "").getTime();
    state = submitCode(state, "p1", "ZZZ", now);
    expect(state.strikes).toBe(1);
    expect(state.sirenUntil).toBeTruthy();
    expect(new Date(state.endsAt ?? "").getTime()).toBe(
      before - HEIST_PENALTY_SECONDS * 1000,
    );
    expect(state.stage).toBe("crack");
  });

  it("после трёх неверных кодов приезжает охрана", () => {
    let state = started(3);
    state = applyWrongCode(state);
    state = applyWrongCode(state);
    expect(state.strikes).toBe(HEIST_MAX_STRIKES - 1);
    state = applyWrongCode(state);
    expect(state.strikes).toBe(HEIST_MAX_STRIKES);
    expect(state.doneReason).toBe("security");
    expect(state.stage).toBe("vote");
  });

  it("охрана снимает добычу у оставшихся, ушедшие сохраняют свою", () => {
    let state = revealAll(started(3));
    state = submitCode(state, "p1", state.locks[0].code);
    state = resolveVote(state);
    const kept = state.loot.p3;
    state = leaveWithLoot(state, "p3");
    state = stayInHeist(state, "p1");
    state = stayInHeist(state, "p2");
    state = revealAll(state);
    const p1loot = state.loot.p1;
    expect(p1loot).toBeGreaterThan(0);
    state = applyWrongCode(state);
    state = applyWrongCode(state);
    state = applyWrongCode(state);
    expect(state.loot.p1).toBe(0);
    expect(state.loot.p2).toBe(0);
    expect(state.secured.p3).toBe(kept);
    expect(state.loot.p3).toBe(kept);
  });
});

describe("ограбление: добыча", () => {
  it("первый получает половину, остальное делится между оставшимися", () => {
    const shares = splitLoot({
      value: 1000,
      openerId: "a",
      remainingIds: ["a", "b", "c"],
    });
    expect(shares.a).toBe(500 + 167);
    expect(shares.b).toBe(167);
    expect(shares.c).toBe(166);
    expect(shares.a + shares.b + shares.c).toBe(1000);
  });

  it("бонус за время, если открыты все замки", () => {
    const now = new Date("2026-12-28T10:00:00.000Z");
    let state = started(3, now);
    for (let lock = 0; lock < HEIST_LOCK_COUNT; lock += 1) {
      state = revealAll(state);
      state = submitCode(state, "p1", state.locks[state.lockIndex].code, now);
      state = resolveVote(state, now);
      if (state.stage === "choice") state = finishChoice(state, now);
    }
    expect(state.stage).toBe("done");
    expect(state.doneReason).toBe("opened");
    expect(state.loot.p1).toBeGreaterThan(
      state.locks.reduce((sum, lock) => sum + lock.value, 0) / 3,
    );
  });
});

describe("ограбление: ложь и голосование", () => {
  it("ложь подменяет кусочек, пойманный лжец теряет долю", () => {
    let state = started(3);
    state = chooseTruthOrLie(state, "p1", "lie");
    state = chooseTruthOrLie(state, "p2", "truth");
    state = chooseTruthOrLie(state, "p3", "truth");
    const view = playerHeistView(state, "p1");
    const honest = state.locks[0].pieces.find(
      (piece) => piece.id === state.lies.p1,
    );
    expect(view.pieces.some((piece) => piece.text !== honest?.text)).toBe(true);
    const shareBefore = (() => {
      const opened = submitCode(state, "p2", state.locks[0].code);
      return opened.lastShares.p1;
    })();
    state = submitCode(state, "p2", state.locks[0].code);
    state = castVote(state, "p1", "p1");
    state = castVote(state, "p2", "p1");
    state = castVote(state, "p3", "p1");
    expect(state.voteCaughtId).toBe("p1");
    expect(state.loot.p1).toBe(0);
    expect(shareBefore).toBeGreaterThan(0);
  });

  it("если лжеца не поймали, доля остаётся", () => {
    let state = revealAll(started(3));
    state = submitCode(state, "p1", state.locks[0].code);
    const loot = state.loot.p1;
    state = castVote(state, "p1", "p2");
    state = castVote(state, "p2", "p3");
    state = castVote(state, "p3", "p2");
    expect(state.voteCaughtId).toBe(null);
    expect(state.loot.p1).toBe(loot);
  });

  it("ничья никого не ловит", () => {
    expect(tallyLiarVote({ a: "x", b: "y" }, ["x"])).toBe(null);
    expect(tallyLiarVote({ a: "x", b: "x", c: "y" }, ["y"])).toBe(null);
    expect(tallyLiarVote({ a: "x", b: "x" }, ["x"])).toBe("x");
  });
});

describe("ограбление: уход с добычей", () => {
  it("ушедший сохраняет накопленное и выходит из раунда", () => {
    let state = revealAll(started(4));
    state = submitCode(state, "p1", state.locks[0].code);
    state = resolveVote(state);
    const loot = state.loot.p2;
    state = leaveWithLoot(state, "p2");
    expect(state.left).toContain("p2");
    expect(state.remaining).not.toContain("p2");
    expect(state.secured.p2).toBe(loot);
    expect(() => submitCode(state, "p2", "AAA")).toThrow();
  });

  it("повторный вход отдаёт тот же кусочек", () => {
    let state = started(3);
    state = chooseTruthOrLie(state, "p1", "truth");
    const first = playerHeistView(state, "p1").pieces.map((piece) => piece.id);
    const again = playerHeistView(state, "p1").pieces.map((piece) => piece.id);
    expect(again).toEqual(first);
    expect(first.length).toBeGreaterThan(0);
  });

  it("по истечении времени раунд закрывается", () => {
    const now = new Date("2026-12-28T10:00:00.000Z");
    let state = started(3, now);
    state = timeoutHeist(state, new Date("2026-12-28T10:04:00.000Z"));
    expect(state.stage).toBe("done");
    expect(state.doneReason).toBe("timeout");
  });
});
