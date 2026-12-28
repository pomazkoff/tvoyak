import { describe, expect, it } from "vitest";
import {
  CAT_BAG_KINDS,
  auctionDelta,
  auctionWinner,
  bombDelta,
  canPassBomb,
  duelTransfer,
  eligibleKinds,
  lotteryDelta,
  nextGap,
  pickKind,
  pickpocketAmount,
  scoreAuction,
  scoreBomb,
  scoreDraw,
  scoreDuel,
  scoreLottery,
  scorePickpocket,
  shouldOfferCatBag,
  shuffleDoors,
} from "./cat-bag";

const players = [
  { id: "a", nickname: "Анна", score: 800 },
  { id: "b", nickname: "Боря", score: 200 },
  { id: "c", nickname: "Кира", score: 0 },
  { id: "d", nickname: "Дима", score: 1200 },
];

describe("выпадение", () => {
  it("интервал всегда от 6 до 8", () => {
    expect(nextGap(() => 0)).toBe(6);
    expect(nextGap(() => 0.99)).toBe(8);
  });

  it("дуэль и рисовалка не выпадают при малом столе, повтор подряд запрещён", () => {
    expect(eligibleKinds(2, null)).toEqual([
      "duel",
      "auction",
      "pickpocket",
      "lottery",
    ]);
    expect(eligibleKinds(3, "bomb")).not.toContain("bomb");
    expect(eligibleKinds(3, "bomb")).toContain("draw");
    expect(pickKind(2, "lottery", () => 0)).toBe("duel");
  });

  it("сюрприз только в личной игре на поле и после паузы", () => {
    const base = {
      enabled: true,
      playMode: "versus",
      round: 1,
      phase: "board",
      questionsSince: 6,
      gap: 6,
      playerCount: 4,
    };
    expect(shouldOfferCatBag(base)).toBe(true);
    expect(shouldOfferCatBag({ ...base, enabled: false })).toBe(false);
    expect(shouldOfferCatBag({ ...base, playMode: "together" })).toBe(false);
    expect(shouldOfferCatBag({ ...base, round: 3 })).toBe(false);
    expect(shouldOfferCatBag({ ...base, questionsSince: 5 })).toBe(false);
  });
});

describe("очки дуэли", () => {
  it("победитель забирает 300, не уводя проигравшего ниже нуля", () => {
    expect(duelTransfer(200)).toBe(200);
    expect(duelTransfer(900)).toBe(300);
    expect(duelTransfer(0)).toBe(0);
    expect(duelTransfer(-40)).toBe(0);
  });

  it("угадавшие ставку получают бонус, дуэлянты ставку не получают", () => {
    const deltas = scoreDuel({
      players,
      leftId: "a",
      rightId: "b",
      winnerId: "a",
      bets: { c: "a", d: "b", a: "a" },
    });
    expect(deltas).toEqual({ a: 200, b: -200, c: 100 });
  });

  it("без победителя очки не двигаются", () => {
    expect(
      scoreDuel({
        players,
        leftId: "a",
        rightId: "b",
        winnerId: null,
        bets: { c: "a" },
      }),
    ).toEqual({});
  });
});

describe("аукцион", () => {
  it("верно — плюс две ставки, мимо — минус ставка", () => {
    expect(auctionDelta(150, true)).toBe(300);
    expect(auctionDelta(150, false)).toBe(-150);
    expect(scoreAuction({ winnerId: "b", bid: 80, correct: true })).toEqual({
      b: 160,
    });
  });

  it("при равной ставке отвечает тот, кто поставил раньше", () => {
    expect(
      auctionWinner([
        { playerId: "a", amount: 100, at: 20 },
        { playerId: "b", amount: 100, at: 10 },
        { playerId: "c", amount: 40, at: 1 },
      ]),
    ).toEqual({ playerId: "b", amount: 100, at: 10 });
    expect(auctionWinner([{ playerId: "a", amount: 0, at: 1 }])).toBeNull();
  });
});

describe("коробка, карманник, рисовалка, двери", () => {
  it("подарок +500, бомба −300", () => {
    expect(bombDelta(true)).toBe(500);
    expect(bombDelta(false)).toBe(-300);
    expect(scoreBomb("c", false)).toEqual({ c: -300 });
  });

  it("коробку нельзя вернуть тому, кто только что передал", () => {
    expect(canPassBomb("b", "a", "a")).toBe(false);
    expect(canPassBomb("b", "a", "b")).toBe(false);
    expect(canPassBomb("b", "a", "c")).toBe(true);
  });

  it("карманник берёт долю и не уводит в минус", () => {
    expect(pickpocketAmount(1000)).toBe(200);
    expect(pickpocketAmount(100)).toBe(50);
    expect(pickpocketAmount(40)).toBe(40);
    expect(pickpocketAmount(0)).toBe(0);
    expect(pickpocketAmount(5000)).toBe(400);
    expect(
      scorePickpocket({ thiefId: "a", victimId: "b", victimScore: 200 }),
    ).toEqual({ a: 50, b: -50 });
  });

  it("рисовалка: угадавший 300, художник 100 за каждого", () => {
    expect(scoreDraw({ artistId: "a", guesserIds: ["b", "d"] })).toEqual({
      b: 300,
      d: 300,
      a: 200,
    });
  });

  it("двери: удвоение с потолком, минус 20%, пусто", () => {
    expect(lotteryDelta(400, "double")).toBe(400);
    expect(lotteryDelta(2500, "double")).toBe(1000);
    expect(lotteryDelta(0, "double")).toBe(0);
    expect(lotteryDelta(500, "cut")).toBe(-100);
    expect(lotteryDelta(500, "empty")).toBe(0);
    expect(
      scoreLottery(players, {
        a: "double",
        b: "cut",
        c: "empty",
        d: "double",
      }),
    ).toEqual({ a: 800, b: -40, d: 1000 });
  });

  it("расклад дверей — перестановка трёх исходов", () => {
    const doors = shuffleDoors(() => 0.3);
    expect(doors.slice().sort()).toEqual(["cut", "double", "empty"]);
    expect(CAT_BAG_KINDS).toHaveLength(6);
  });
});
