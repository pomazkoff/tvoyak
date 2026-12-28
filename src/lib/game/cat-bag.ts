/**
 * «Кот в мешке»: случайные интерактивы вместо обычного вопроса.
 * Выпадение, ставки и очки считает сервер. Здесь — правила, подписи и
 * эталонная арифметика для тестов и экранов.
 */

export const CAT_BAG_KINDS = [
  "duel",
  "auction",
  "bomb",
  "pickpocket",
  "draw",
  "lottery",
] as const;

export type CatBagKind = (typeof CAT_BAG_KINDS)[number];

export type CatBagStep =
  | "announce"
  | "bet"
  | "bid"
  | "answer"
  | "pass"
  | "steal"
  | "draw"
  | "guess"
  | "doors"
  | "result";

export const CAT_BAG_META: Record<
  CatBagKind,
  { title: string; blurb: string; minPlayers: number }
> = {
  duel: {
    title: "Дуэль",
    blurb: "Двое отвечают на скорость. Остальные ставят, кто успеет.",
    minPlayers: 2,
  },
  auction: {
    title: "Аукцион",
    blurb: "Тема уже на экране. Кто поставит больше, тот и отвечает.",
    minPlayers: 2,
  },
  bomb: {
    title: "Подарок или бомба",
    blurb: "Коробку нельзя держать. Таймер спрятан.",
    minPlayers: 3,
  },
  pickpocket: {
    title: "Карманник",
    blurb: "Кто первый ответит верно, снимет очки с любого игрока.",
    minPlayers: 2,
  },
  draw: {
    title: "Рисовалка",
    blurb: "Один рисует, остальные угадывают слово.",
    minPlayers: 3,
  },
  lottery: {
    title: "Три двери",
    blurb: "За одной дверью удвоение, за другой минус, за третьей пусто.",
    minPlayers: 2,
  },
};

/** Сколько обычных вопросов проходит между сюрпризами. */
export const CAT_BAG_GAP_MIN = 6;
export const CAT_BAG_GAP_MAX = 8;

export const ANNOUNCE_MS = 4000;
export const RESULT_MS = 6000;
export const DUEL_BET_MS = 8000;
export const DUEL_ANSWER_MS = 15000;
export const AUCTION_BID_MS = 12000;
export const AUCTION_ANSWER_MS = 18000;
export const BOMB_MIN_MS = 10000;
export const BOMB_MAX_MS = 25000;
export const PICKPOCKET_ANSWER_MS = 18000;
export const PICKPOCKET_STEAL_MS = 10000;
export const DRAW_MS = 20000;
export const LOTTERY_MS = 10000;

export const DUEL_STAKE = 300;
export const DUEL_BET_BONUS = 100;
export const BOMB_GIFT = 500;
export const BOMB_PENALTY = 300;
export const PICKPOCKET_SHARE = 0.2;
export const PICKPOCKET_MIN = 50;
export const PICKPOCKET_CAP = 400;
export const DRAW_GUESS_POINTS = 300;
export const DRAW_ARTIST_POINTS = 100;
export const LOTTERY_DOUBLE_CAP = 1000;

export const DRAW_WORDS = [
  "кот",
  "зонт",
  "торт",
  "ракета",
  "гитара",
  "сова",
  "якорь",
  "кактус",
  "чайник",
  "мороженое",
  "паровоз",
  "корона",
  "лестница",
  "бабочка",
  "снеговик",
  "пианино",
  "маяк",
  "воздушный шар",
  "велосипед",
  "карандаш",
] as const;

export type CatBagPlayer = {
  id: string;
  nickname: string;
  score: number;
};

export type ScoreChange = {
  player_id: string;
  nickname: string;
  delta: number;
  score: number;
};

export function isCatBagKind(value: unknown): value is CatBagKind {
  return (
    typeof value === "string" &&
    (CAT_BAG_KINDS as readonly string[]).includes(value)
  );
}

export function catBagSpeech(kind: CatBagKind): string {
  return `Кот в мешке! ${CAT_BAG_META[kind].title}. ${CAT_BAG_META[kind].blurb}`;
}

export const CAT_BAG_SPEECH: readonly string[] = [
  "Кот в мешке!",
  ...CAT_BAG_KINDS.map((kind) => catBagSpeech(kind)),
];

/** Следующий интервал: 6, 7 или 8 вопросов. */
export function nextGap(random: () => number): number {
  const span = CAT_BAG_GAP_MAX - CAT_BAG_GAP_MIN + 1;
  return CAT_BAG_GAP_MIN + Math.floor(random() * span);
}

export function eligibleKinds(
  playerCount: number,
  lastKind: CatBagKind | null,
): CatBagKind[] {
  return CAT_BAG_KINDS.filter((kind) => {
    if (CAT_BAG_META[kind].minPlayers > playerCount) return false;
    if (lastKind && kind === lastKind) return false;
    return true;
  });
}

export function pickKind(
  playerCount: number,
  lastKind: CatBagKind | null,
  random: () => number,
): CatBagKind | null {
  const pool = eligibleKinds(playerCount, lastKind);
  if (!pool.length) return null;
  return pool[Math.floor(random() * pool.length)] ?? null;
}

export function shouldOfferCatBag(input: {
  enabled: boolean;
  playMode: string | null | undefined;
  round: number;
  phase: string;
  questionsSince: number;
  gap: number;
  playerCount: number;
}): boolean {
  if (!input.enabled) return false;
  if (input.playMode === "together") return false;
  if (input.round !== 1 && input.round !== 2) return false;
  if (input.phase !== "board") return false;
  if (input.playerCount < 2) return false;
  return input.questionsSince >= input.gap;
}

/** Сколько победитель забирает у проигравшего: не больше 300 и не ниже нуля. */
export function duelTransfer(loserScore: number): number {
  if (loserScore <= 0) return 0;
  return Math.min(DUEL_STAKE, loserScore);
}

export function auctionDelta(bid: number, correct: boolean): number {
  const stake = Math.max(0, Math.floor(bid));
  return correct ? stake * 2 : -stake;
}

export function bombDelta(gift: boolean): number {
  return gift ? BOMB_GIFT : -BOMB_PENALTY;
}

/** 20% счёта жертвы, от 50 до 400, и не больше того, что есть. */
export function pickpocketAmount(victimScore: number): number {
  if (victimScore <= 0) return 0;
  const raw = Math.round(victimScore * PICKPOCKET_SHARE);
  const sized = Math.min(PICKPOCKET_CAP, Math.max(PICKPOCKET_MIN, raw));
  return Math.min(victimScore, sized);
}

export type LotteryDoor = "double" | "cut" | "empty";

export function lotteryDelta(score: number, door: LotteryDoor): number {
  if (door === "double") {
    if (score <= 0) return 0;
    return Math.min(score, LOTTERY_DOUBLE_CAP);
  }
  if (door === "cut") {
    if (score <= 0) return 0;
    return -Math.round(score * 0.2);
  }
  return 0;
}

export function shuffleDoors(random: () => number): LotteryDoor[] {
  const doors: LotteryDoor[] = ["double", "cut", "empty"];
  for (let index = doors.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(random() * (index + 1));
    [doors[index], doors[swap]] = [doors[swap], doors[index]];
  }
  return doors;
}

export function bombFuseMs(random: () => number): number {
  return BOMB_MIN_MS + Math.floor(random() * (BOMB_MAX_MS - BOMB_MIN_MS + 1));
}

export function applyDeltas(
  players: readonly CatBagPlayer[],
  deltas: Record<string, number>,
): { players: CatBagPlayer[]; changes: ScoreChange[] } {
  const next = players.map((player) => {
    const delta = deltas[player.id] ?? 0;
    return { ...player, score: player.score + delta };
  });
  const changes = next
    .map((player, index) => ({
      player_id: player.id,
      nickname: player.nickname,
      delta: player.score - players[index].score,
      score: player.score,
    }))
    .filter((change) => change.delta !== 0);
  return { players: next, changes };
}

export function scoreDuel(input: {
  players: readonly CatBagPlayer[];
  leftId: string;
  rightId: string;
  winnerId: string | null;
  bets: Record<string, string>;
}): Record<string, number> {
  const deltas: Record<string, number> = {};
  if (!input.winnerId) return deltas;
  const loserId =
    input.winnerId === input.leftId ? input.rightId : input.leftId;
  const loser = input.players.find((player) => player.id === loserId);
  const taken = duelTransfer(loser?.score ?? 0);
  if (taken > 0) {
    deltas[input.winnerId] = (deltas[input.winnerId] ?? 0) + taken;
    deltas[loserId] = (deltas[loserId] ?? 0) - taken;
  }
  for (const [playerId, pick] of Object.entries(input.bets)) {
    if (playerId === input.leftId || playerId === input.rightId) continue;
    if (pick === input.winnerId) {
      deltas[playerId] = (deltas[playerId] ?? 0) + DUEL_BET_BONUS;
    }
  }
  return deltas;
}

export function scoreAuction(input: {
  winnerId: string;
  bid: number;
  correct: boolean;
}): Record<string, number> {
  return { [input.winnerId]: auctionDelta(input.bid, input.correct) };
}

export function scoreBomb(holderId: string, gift: boolean): Record<string, number> {
  return { [holderId]: bombDelta(gift) };
}

export function scorePickpocket(input: {
  thiefId: string;
  victimId: string;
  victimScore: number;
}): Record<string, number> {
  if (input.thiefId === input.victimId) return {};
  const amount = pickpocketAmount(input.victimScore);
  if (amount <= 0) return {};
  return {
    [input.thiefId]: amount,
    [input.victimId]: -amount,
  };
}

export function scoreDraw(input: {
  artistId: string;
  guesserIds: readonly string[];
}): Record<string, number> {
  const deltas: Record<string, number> = {};
  for (const id of input.guesserIds) {
    if (id === input.artistId) continue;
    deltas[id] = (deltas[id] ?? 0) + DRAW_GUESS_POINTS;
  }
  const artists = Object.keys(deltas).length * DRAW_ARTIST_POINTS;
  if (artists > 0) deltas[input.artistId] = artists;
  return deltas;
}

export function scoreLottery(
  players: readonly CatBagPlayer[],
  doors: Record<string, LotteryDoor>,
): Record<string, number> {
  const deltas: Record<string, number> = {};
  for (const player of players) {
    const door = doors[player.id] ?? "empty";
    const delta = lotteryDelta(player.score, door);
    if (delta !== 0) deltas[player.id] = delta;
  }
  return deltas;
}

/** Победитель аукциона: большая ставка, при равенстве — кто раньше. */
export function auctionWinner(
  bids: ReadonlyArray<{ playerId: string; amount: number; at: number }>,
): { playerId: string; amount: number } | null {
  const positive = bids.filter((bid) => bid.amount > 0);
  if (!positive.length) return null;
  return positive.reduce((best, bid) => {
    if (bid.amount > best.amount) return bid;
    if (bid.amount === best.amount && bid.at < best.at) return bid;
    return best;
  });
}

export function canPassBomb(
  holderId: string,
  fromId: string | null,
  targetId: string,
): boolean {
  if (targetId === holderId) return false;
  if (fromId && targetId === fromId) return false;
  return true;
}

export type CatBagPublic = {
  id: string;
  kind: CatBagKind;
  step: CatBagStep;
  title: string;
  blurb: string;
  prompt: string | null;
  category: string | null;
  left_id: string | null;
  right_id: string | null;
  holder_id: string | null;
  from_id: string | null;
  artist_id: string | null;
  thief_id: string | null;
  acted: string[];
  changes: ScoreChange[];
  note: string | null;
};

export type CatBagStroke = {
  seq: number;
  points: Array<{ x: number; y: number }>;
};
