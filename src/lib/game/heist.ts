/**
 * Раунд «Ограбление»: чистая логика без базы.
 * Сейф с четырьмя замками, кусочки подсказок на телефонах, ложь, голосование
 * и уход с добычей. Сервер хранит полное состояние; экраны видят только
 * публичный снимок и свой кусочек.
 */

export const HEIST_LOCK_COUNT = 4;
export const HEIST_SECONDS = 180;
export const HEIST_PENALTY_SECONDS = 15;
export const HEIST_MAX_STRIKES = 3;
export const HEIST_OPENER_SHARE = 0.5;
export const HEIST_MIN_PLAYERS = 3;
export const HEIST_MAX_PLAYERS = 8;
export const HEIST_VOTE_SECONDS = 25;
export const HEIST_CHOICE_SECONDS = 20;
export const HEIST_TIME_BONUS_PER_SECOND = 5;
export const HEIST_LOCK_VALUES = [800, 1200, 1600, 2400] as const;
export const HEIST_CODE_LENGTHS = [3, 3, 4, 4] as const;

export const HEIST_PHASES = ["heist", "heist_vote", "heist_choice"] as const;
export type HeistPhase = (typeof HEIST_PHASES)[number];

/**
 * Раунд «Ограбление» на проде выключен. Включить: NEXT_PUBLIC_HEIST_ENABLED=1
 * (после правки нужен новый деплой: значение вшивается в клиент).
 */
export const HEIST_ENABLED = false;

export function isHeistFeatureEnabled(): boolean {
  return process.env.NEXT_PUBLIC_HEIST_ENABLED === "1" || HEIST_ENABLED;
}

export type HeistMode = "off" | "final" | "extra" | "only";
export type HeistStage = "setup" | "crack" | "vote" | "choice" | "done";
export type ClueKind = "question" | "hint" | "slot" | "rule";
export type HeistChoice = "truth" | "lie";
export type HeistDoneReason = "opened" | "security" | "timeout" | "empty";

export type HeistQuestion = {
  id: string;
  prompt: string;
  answer: string;
  category: string;
};

export type CluePiece = {
  id: string;
  lock: number;
  slot: number;
  kind: ClueKind;
  text: string;
};

export type HeistLock = {
  code: string;
  value: number;
  length: number;
  questions: HeistQuestion[];
  pieces: CluePiece[];
};

export type HeistPlayer = {
  id: string;
  nickname: string;
};

export type HeistState = {
  stage: HeistStage;
  mode: HeistMode;
  lockIndex: number;
  locks: HeistLock[];
  opened: boolean[];
  playerIds: string[];
  nicknames: Record<string, string>;
  remaining: string[];
  left: string[];
  assignments: Record<string, string[]>;
  choices: Record<string, HeistChoice | null>;
  lies: Record<string, string>;
  shown: Record<string, CluePiece[]>;
  strikes: number;
  sirenUntil: string | null;
  loot: Record<string, number>;
  secured: Record<string, number>;
  lastShares: Record<string, number>;
  lastOpenerId: string | null;
  votes: Record<string, string>;
  stayed: string[];
  liarsThisLock: string[];
  voteCaughtId: string | null;
  voteResolved: boolean;
  endsAt: string | null;
  stageEndsAt: string | null;
  doneReason: HeistDoneReason | null;
  scoresApplied: boolean;
  lastEvent: string;
  decoys: HeistQuestion[];
};

export type HeistPublicLock = {
  open: boolean;
  length: number;
  value: number;
};

export type HeistPublic = {
  stage: HeistStage;
  mode: HeistMode;
  lockIndex: number;
  locks: HeistPublicLock[];
  remaining: string[];
  left: string[];
  nicknames: Record<string, string>;
  strikes: number;
  maxStrikes: number;
  sirenUntil: string | null;
  loot: Record<string, number>;
  secured: Record<string, number>;
  lastOpenerId: string | null;
  lastShares: Record<string, number>;
  voteCaughtId: string | null;
  voteResolved: boolean;
  votedIds: string[];
  choseIds: string[];
  decidedIds: string[];
  endsAt: string | null;
  stageEndsAt: string | null;
  doneReason: HeistDoneReason | null;
  lastEvent: string;
  scoresApplied: boolean;
};

export type HeistPlayerView = {
  playerId: string;
  stage: HeistStage;
  inRound: boolean;
  left: boolean;
  choice: HeistChoice | null;
  pieces: CluePiece[];
  loot: number;
  secured: number;
  canSubmit: boolean;
  canVote: boolean;
  canChoose: boolean;
  votedFor: string | null;
  lastEvent: string;
};

export type HeistEvent = {
  type: string;
  detail?: string;
};

/** Хук для режима «ведущий-злодей»: сейчас ничего не делает. */
export function notifyHeistEvent(event: HeistEvent): void {
  void event;
}

export function isHeistPhase(phase: string | null | undefined): boolean {
  return (
    phase === "heist" || phase === "heist_vote" || phase === "heist_choice"
  );
}

export function parseHeistMode(value: unknown): HeistMode | null {
  if (value === undefined || value === null || value === "off") return "off";
  if (value === "final" || value === "extra" || value === "only") return value;
  return null;
}

/** Режим комнаты для хода партии: при выключенном флаге всегда «off». */
export function effectiveHeistMode(value: unknown): HeistMode {
  if (!isHeistFeatureEnabled()) return "off";
  return parseHeistMode(value) ?? "off";
}

export function heistPhaseFor(stage: HeistStage): string {
  if (stage === "vote") return "heist_vote";
  if (stage === "choice") return "heist_choice";
  if (stage === "done") return "finished";
  return "heist";
}

function hashSeed(seed: string): number {
  let hash = 2166136261;
  for (let index = 0; index < seed.length; index += 1) {
    hash ^= seed.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function mulberry32(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffleWithSeed<T>(items: readonly T[], seed: string): T[] {
  const random = mulberry32(hashSeed(seed));
  const next = items.slice();
  for (let index = next.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(random() * (index + 1));
    [next[index], next[swap]] = [next[swap], next[index]];
  }
  return next;
}

const LETTER = /\p{L}|\p{N}/u;

/** Первая буква или цифра ответа — символ кода. */
export function codeCharFromAnswer(answer: string): string | null {
  const trimmed = answer.normalize("NFKC").replace(/ё/gi, "е").trim();
  for (const char of trimmed) {
    if (LETTER.test(char)) return char.toLocaleUpperCase("ru-RU");
  }
  return null;
}

export function normalizeCode(input: string): string {
  return input
    .normalize("NFKC")
    .replace(/ё/gi, "е")
    .toLocaleUpperCase("ru-RU")
    .replace(/[^\p{L}\p{N}]+/gu, "");
}

export function codesMatch(given: string, expected: string): boolean {
  const left = normalizeCode(given);
  const right = normalizeCode(expected);
  return left.length > 0 && left === right;
}

export function answerLetterCount(answer: string): number {
  return [...normalizeCode(answer)].length;
}

/** Короткий однозначный текстовый ответ, из которого можно взять символ кода. */
export function isHeistAnswer(answer: string): boolean {
  const trimmed = answer.trim();
  if (trimmed.length < 2 || trimmed.length > 18) return false;
  if (/\s{2,}/.test(trimmed)) return false;
  const words = trimmed.split(/\s+/).filter(Boolean);
  if (words.length === 0 || words.length > 2) return false;
  return codeCharFromAnswer(trimmed) !== null;
}

export function isHeistQuestion(row: {
  prompt?: string | null;
  answer?: string | null;
  kind?: string | null;
  picture?: string | null;
  enabled?: boolean | null;
  audio_url?: string | null;
  youtube_id?: string | null;
}): boolean {
  if (row.enabled === false) return false;
  if (row.picture) return false;
  if (row.kind && row.kind !== "text") return false;
  if (row.audio_url || row.youtube_id) return false;
  if (typeof row.prompt !== "string" || row.prompt.trim().length < 8)
    return false;
  if (typeof row.answer !== "string") return false;
  return isHeistAnswer(row.answer);
}

export function hintFor(question: HeistQuestion): string {
  const letters = answerLetterCount(question.answer);
  const words = question.answer.trim().split(/\s+/).filter(Boolean).length;
  const wordBit = words === 1 ? "одно слово" : "два слова";
  return `Тема «${question.category}». Ответ — ${wordBit}, ${letters} букв.`;
}

export function buildLock(
  lockIndex: number,
  questions: HeistQuestion[],
): HeistLock {
  const length = HEIST_CODE_LENGTHS[lockIndex] ?? 3;
  const picked = questions.slice(0, length);
  const chars = picked.map((question) => codeCharFromAnswer(question.answer));
  if (picked.length < length || chars.some((char) => !char)) {
    throw new Error("heist_bank_short");
  }
  const code = chars.join("");
  const pieces: CluePiece[] = [
    {
      id: `l${lockIndex}-rule`,
      lock: lockIndex,
      slot: -1,
      kind: "rule",
      text: `Замок ${lockIndex + 1}: код из ${length} символов. Каждый символ — первая буква ответа, по порядку.`,
    },
  ];
  picked.forEach((question, slot) => {
    pieces.push({
      id: `l${lockIndex}-q${slot}`,
      lock: lockIndex,
      slot,
      kind: "question",
      text: question.prompt,
    });
    pieces.push({
      id: `l${lockIndex}-h${slot}`,
      lock: lockIndex,
      slot,
      kind: "hint",
      text: hintFor(question),
    });
    pieces.push({
      id: `l${lockIndex}-s${slot}`,
      lock: lockIndex,
      slot,
      kind: "slot",
      text: `Символ №${slot + 1} в коде замка ${lockIndex + 1}.`,
    });
  });
  return {
    code,
    value: HEIST_LOCK_VALUES[lockIndex] ?? 800,
    length,
    questions: picked,
    pieces,
  };
}

export function pickHeistQuestions(
  bank: HeistQuestion[],
  seed: string,
): { locks: HeistLock[]; decoys: HeistQuestion[] } {
  const usable = shuffleWithSeed(
    bank.filter((row) => isHeistQuestion(row)),
    seed,
  );
  const need = HEIST_CODE_LENGTHS.reduce((sum, length) => sum + length, 0);
  if (usable.length < need + 4) {
    throw new Error("heist_bank_short");
  }
  const locks: HeistLock[] = [];
  let cursor = 0;
  for (let lock = 0; lock < HEIST_LOCK_COUNT; lock += 1) {
    const length = HEIST_CODE_LENGTHS[lock];
    locks.push(buildLock(lock, usable.slice(cursor, cursor + length)));
    cursor += length;
  }
  return { locks, decoys: usable.slice(cursor, cursor + 12) };
}

/**
 * Раздача кусочков текущего замка. Каждому игроку — хотя бы одна полезная
 * часть, если кусочков не меньше, чем игроков (для 3–8 так всегда).
 */
export function dealPieces(
  pieces: readonly CluePiece[],
  playerIds: readonly string[],
  seed: string,
): Record<string, string[]> {
  const assignments: Record<string, string[]> = {};
  for (const id of playerIds) assignments[id] = [];
  if (playerIds.length === 0) return assignments;
  const order = shuffleWithSeed(playerIds, `${seed}:players`);
  const deck = shuffleWithSeed(pieces, `${seed}:pieces`);
  deck.forEach((piece, index) => {
    const playerId = order[index % order.length];
    assignments[playerId].push(piece.id);
  });
  return assignments;
}

export function pieceById(
  pieces: readonly CluePiece[],
  id: string,
): CluePiece | undefined {
  return pieces.find((piece) => piece.id === id);
}

export function falsePiece(
  piece: CluePiece,
  decoys: readonly HeistQuestion[],
  seed: string,
): CluePiece {
  const random = mulberry32(hashSeed(`${seed}:${piece.id}`));
  if (piece.kind === "question") {
    const decoy = decoys[Math.floor(random() * Math.max(decoys.length, 1))];
    return {
      ...piece,
      text: decoy?.prompt ?? "Как называется столица Австралии?",
    };
  }
  if (piece.kind === "hint") {
    const letters = 3 + Math.floor(random() * 6);
    const fakeCats = ["Кино", "Спорт", "Музыка", "Еда", "Города"];
    const category = fakeCats[Math.floor(random() * fakeCats.length)];
    return {
      ...piece,
      text: `Тема «${category}». Ответ — одно слово, ${letters} букв.`,
    };
  }
  if (piece.kind === "slot") {
    const fakeSlot = ((piece.slot + 1 + Math.floor(random() * 2)) % 4) + 1;
    return {
      ...piece,
      text: `Символ №${fakeSlot} в коде замка ${piece.lock + 1}.`,
    };
  }
  return {
    ...piece,
    text: `Замок ${piece.lock + 1}: код читается справа налево, символ — последняя буква ответа.`,
  };
}

export function splitLoot(input: {
  value: number;
  openerId: string;
  remainingIds: readonly string[];
}): Record<string, number> {
  const shares: Record<string, number> = {};
  for (const id of input.remainingIds) shares[id] = 0;
  if (input.remainingIds.length === 0 || input.value <= 0) return shares;
  const openerIn = input.remainingIds.includes(input.openerId);
  const openerCut = Math.round(input.value * HEIST_OPENER_SHARE);
  const rest = input.value - openerCut;
  if (openerIn) shares[input.openerId] += openerCut;
  const pool = openerIn ? rest : input.value;
  const base = Math.floor(pool / input.remainingIds.length);
  let leftover = pool - base * input.remainingIds.length;
  for (const id of input.remainingIds) {
    shares[id] += base;
    if (leftover > 0) {
      shares[id] += 1;
      leftover -= 1;
    }
  }
  return shares;
}

export function tallyLiarVote(
  votes: Record<string, string>,
  liars: readonly string[],
): string | null {
  const counts = new Map<string, number>();
  for (const target of Object.values(votes)) {
    counts.set(target, (counts.get(target) ?? 0) + 1);
  }
  if (counts.size === 0) return null;
  let bestId: string | null = null;
  let best = 0;
  let tie = false;
  for (const [id, count] of counts) {
    if (count > best) {
      best = count;
      bestId = id;
      tie = false;
    } else if (count === best) {
      tie = true;
    }
  }
  if (!bestId || tie) return null;
  return liars.includes(bestId) ? bestId : null;
}

function zeroMap(ids: readonly string[]): Record<string, number> {
  return Object.fromEntries(ids.map((id) => [id, 0]));
}

function addShares(
  loot: Record<string, number>,
  shares: Record<string, number>,
): Record<string, number> {
  const next = { ...loot };
  for (const [id, value] of Object.entries(shares)) {
    next[id] = (next[id] ?? 0) + value;
  }
  return next;
}

export function createHeistState(input: {
  mode: HeistMode;
  players: HeistPlayer[];
  locks: HeistLock[];
  decoys: HeistQuestion[];
  now?: Date;
}): HeistState {
  const playerIds = input.players.map((player) => player.id);
  const nicknames = Object.fromEntries(
    input.players.map((player) => [player.id, player.nickname]),
  );
  const now = input.now ?? new Date();
  const state: HeistState = {
    stage: "crack",
    mode: input.mode,
    lockIndex: 0,
    locks: input.locks,
    opened: input.locks.map(() => false),
    playerIds,
    nicknames,
    remaining: playerIds.slice(),
    left: [],
    assignments: {},
    choices: Object.fromEntries(playerIds.map((id) => [id, null])),
    lies: {},
    shown: {},
    strikes: 0,
    sirenUntil: null,
    loot: zeroMap(playerIds),
    secured: zeroMap(playerIds),
    lastShares: {},
    lastOpenerId: null,
    votes: {},
    stayed: [],
    liarsThisLock: [],
    voteCaughtId: null,
    voteResolved: false,
    endsAt: new Date(now.getTime() + HEIST_SECONDS * 1000).toISOString(),
    stageEndsAt: null,
    doneReason: null,
    scoresApplied: false,
    lastEvent: "Сейф на месте. Можно вскрывать замки.",
    decoys: input.decoys,
  };
  dealCurrentLock(state, "start");
  notifyHeistEvent({ type: "heist_start" });
  return state;
}

function currentLock(state: HeistState): HeistLock {
  return state.locks[state.lockIndex];
}

function dealCurrentLock(state: HeistState, seed: string): void {
  const lock = currentLock(state);
  state.assignments = dealPieces(
    lock.pieces,
    state.remaining,
    `${seed}:${state.lockIndex}:${state.remaining.join(",")}`,
  );
  state.choices = Object.fromEntries(
    state.playerIds.map((id) => [
      id,
      state.remaining.includes(id) ? null : (state.choices[id] ?? null),
    ]),
  );
  state.lies = {};
  state.shown = {};
  state.votes = {};
  state.stayed = [];
  state.liarsThisLock = [];
  state.voteCaughtId = null;
  state.voteResolved = false;
  state.lastShares = {};
  state.lastOpenerId = null;
}

function visiblePieces(state: HeistState, playerId: string): CluePiece[] {
  const lock = currentLock(state);
  const ids = state.assignments[playerId] ?? [];
  const liedId = state.lies[playerId];
  return ids.flatMap((id) => {
    const piece = pieceById(lock.pieces, id);
    if (!piece) return [];
    if (liedId === id) {
      return [
        falsePiece(piece, state.decoys, `${playerId}:${state.lockIndex}`),
      ];
    }
    return [piece];
  });
}

export function chooseTruthOrLie(
  state: HeistState,
  playerId: string,
  choice: HeistChoice,
): HeistState {
  if (state.stage !== "crack") throw new Error("bad_phase");
  if (!state.remaining.includes(playerId)) throw new Error("not_in_round");
  if (state.choices[playerId]) throw new Error("already_chosen");
  const next = cloneState(state);
  next.choices[playerId] = choice;
  if (choice === "lie") {
    const held = next.assignments[playerId] ?? [];
    if (held.length > 0) {
      const pick =
        held[
          Math.floor(
            mulberry32(hashSeed(`${playerId}:${next.lockIndex}:lie`))() *
              held.length,
          )
        ];
      next.lies[playerId] = pick;
      if (!next.liarsThisLock.includes(playerId)) {
        next.liarsThisLock.push(playerId);
      }
    }
    notifyHeistEvent({ type: "heist_lie", detail: playerId });
  }
  next.shown[playerId] = visiblePieces(next, playerId);
  return next;
}

export function applyWrongCode(
  state: HeistState,
  now: Date = new Date(),
): HeistState {
  if (state.stage !== "crack") throw new Error("bad_phase");
  const next = cloneState(state);
  next.strikes += 1;
  next.sirenUntil = new Date(now.getTime() + 4000).toISOString();
  if (next.endsAt) {
    const ends = new Date(next.endsAt).getTime() - HEIST_PENALTY_SECONDS * 1000;
    next.endsAt = new Date(Math.max(now.getTime(), ends)).toISOString();
  }
  next.lastEvent = `Неверный код. Сирена и минус ${HEIST_PENALTY_SECONDS} секунд.`;
  notifyHeistEvent({ type: "heist_wrong", detail: String(next.strikes) });
  if (next.strikes >= HEIST_MAX_STRIKES) {
    return catchBySecurity(next, now);
  }
  return next;
}

export function submitCode(
  state: HeistState,
  playerId: string,
  code: string,
  now: Date = new Date(),
): HeistState {
  if (state.stage !== "crack") throw new Error("bad_phase");
  if (!state.remaining.includes(playerId)) throw new Error("not_in_round");
  if (state.endsAt && now.getTime() >= new Date(state.endsAt).getTime()) {
    return timeoutHeist(state, now);
  }
  const lock = currentLock(state);
  if (!codesMatch(code, lock.code)) {
    return applyWrongCode(state, now);
  }
  const next = cloneState(state);
  next.opened[next.lockIndex] = true;
  next.lastOpenerId = playerId;
  const shares = splitLoot({
    value: lock.value,
    openerId: playerId,
    remainingIds: next.remaining,
  });
  next.lastShares = shares;
  next.loot = addShares(next.loot, shares);
  const openerName = next.nicknames[playerId] ?? "Игрок";
  next.lastEvent = `${openerName} открыл замок ${next.lockIndex + 1}.`;
  notifyHeistEvent({ type: "heist_open", detail: String(next.lockIndex + 1) });
  return beginVote(next, now);
}

function beginVote(state: HeistState, now: Date): HeistState {
  state.stage = "vote";
  state.votes = {};
  state.voteCaughtId = null;
  state.voteResolved = false;
  state.stageEndsAt = new Date(
    now.getTime() + HEIST_VOTE_SECONDS * 1000,
  ).toISOString();
  state.lastEvent = `${state.lastEvent} Голосуйте, кто врал.`;
  notifyHeistEvent({ type: "heist_vote" });
  return state;
}

export function castVote(
  state: HeistState,
  voterId: string,
  targetId: string,
): HeistState {
  if (state.stage !== "vote") throw new Error("bad_phase");
  if (
    !state.playerIds.includes(voterId) ||
    !state.playerIds.includes(targetId)
  ) {
    throw new Error("player_not_found");
  }
  if (state.votes[voterId]) throw new Error("already_voted");
  const next = cloneState(state);
  next.votes[voterId] = targetId;
  const pending = next.playerIds.filter((id) => !next.votes[id]);
  if (pending.length === 0) return resolveVote(next);
  return next;
}

export function resolveVote(
  state: HeistState,
  now: Date = new Date(),
): HeistState {
  if (state.stage !== "vote") throw new Error("bad_phase");
  const next = cloneState(state);
  const caught = tallyLiarVote(next.votes, next.liarsThisLock);
  next.voteCaughtId = caught;
  next.voteResolved = true;
  if (caught) {
    const lost = next.lastShares[caught] ?? 0;
    next.loot[caught] = Math.max(0, (next.loot[caught] ?? 0) - lost);
    const name = next.nicknames[caught] ?? "Игрок";
    next.lastEvent = `${name} врал — доля за этот замок сгорает.`;
    notifyHeistEvent({ type: "heist_caught_liar", detail: caught });
  } else {
    next.lastEvent = "Лжеца не назвали. Доли остаются как есть.";
    notifyHeistEvent({ type: "heist_vote_miss" });
  }
  if (next.doneReason === "security" || next.doneReason === "timeout") {
    return finishHeist(next, next.doneReason, now);
  }
  if (next.opened.every(Boolean)) {
    return finishHeist(next, "opened", now);
  }
  next.stage = "choice";
  next.stageEndsAt = new Date(
    now.getTime() + HEIST_CHOICE_SECONDS * 1000,
  ).toISOString();
  next.lastEvent = `${next.lastEvent} Можно уйти с добычей или остаться.`;
  return next;
}

export function leaveWithLoot(state: HeistState, playerId: string): HeistState {
  if (state.stage !== "choice") throw new Error("bad_phase");
  if (!state.remaining.includes(playerId)) throw new Error("not_in_round");
  const next = cloneState(state);
  next.remaining = next.remaining.filter((id) => id !== playerId);
  next.left = next.left.concat(playerId);
  next.stayed = next.stayed.filter((id) => id !== playerId);
  next.secured[playerId] = next.loot[playerId] ?? 0;
  const name = next.nicknames[playerId] ?? "Игрок";
  next.lastEvent = `${name} уходит с добычей.`;
  notifyHeistEvent({ type: "heist_leave", detail: playerId });
  if (next.remaining.length === 0) {
    return finishHeist(next, "empty");
  }
  if (next.remaining.every((id) => next.stayed.includes(id))) {
    return finishChoice(next);
  }
  return next;
}

export function stayInHeist(state: HeistState, playerId: string): HeistState {
  if (state.stage !== "choice") throw new Error("bad_phase");
  if (!state.remaining.includes(playerId)) throw new Error("not_in_round");
  const next = cloneState(state);
  if (!next.stayed.includes(playerId)) next.stayed.push(playerId);
  if (next.remaining.every((id) => next.stayed.includes(id))) {
    return finishChoice(next);
  }
  return next;
}

export function finishChoice(
  state: HeistState,
  now: Date = new Date(),
): HeistState {
  if (state.stage !== "choice") throw new Error("bad_phase");
  const next = cloneState(state);
  if (next.remaining.length === 0) return finishHeist(next, "empty", now);
  next.lockIndex += 1;
  if (next.lockIndex >= next.locks.length) {
    return finishHeist(next, "opened", now);
  }
  next.stage = "crack";
  next.stageEndsAt = null;
  dealCurrentLock(next, `lock${next.lockIndex}`);
  next.lastEvent = `Замок ${next.lockIndex + 1}. Кусочки снова на телефонах.`;
  notifyHeistEvent({ type: "heist_next_lock", detail: String(next.lockIndex) });
  return next;
}

function catchBySecurity(state: HeistState, now: Date): HeistState {
  for (const id of state.remaining) {
    state.loot[id] = state.secured[id] ?? 0;
  }
  state.doneReason = "security";
  state.lastEvent = "Охрана на месте. Кто не ушёл — теряет добычу раунда.";
  notifyHeistEvent({ type: "heist_security" });
  return beginVote(state, now);
}

export function timeoutHeist(
  state: HeistState,
  now: Date = new Date(),
): HeistState {
  if (state.stage === "done") return state;
  const next = cloneState(state);
  next.doneReason = "timeout";
  next.lastEvent = "Время вышло.";
  notifyHeistEvent({ type: "heist_timeout" });
  if (next.stage === "vote") return resolveVote(next, now);
  return finishHeist(next, "timeout", now);
}

export function finishHeist(
  state: HeistState,
  reason: HeistDoneReason,
  now: Date = new Date(),
): HeistState {
  const next = cloneState(state);
  next.stage = "done";
  next.doneReason = reason;
  next.stageEndsAt = null;
  if (reason === "opened" && next.opened.every(Boolean) && next.endsAt) {
    const left = Math.max(
      0,
      Math.ceil((new Date(next.endsAt).getTime() - now.getTime()) / 1000),
    );
    const bonus = left * HEIST_TIME_BONUS_PER_SECOND;
    if (bonus > 0) {
      for (const id of next.remaining) {
        next.loot[id] = (next.loot[id] ?? 0) + bonus;
      }
      next.lastEvent = `Все замки открыты. Бонус за время: ${bonus}.`;
    } else {
      next.lastEvent = "Все замки открыты.";
    }
  } else if (reason === "security") {
    next.lastEvent = "Раунд закрыт: охрана.";
  } else if (reason === "timeout") {
    next.lastEvent = "Раунд закрыт: время вышло.";
  } else if (reason === "empty") {
    next.lastEvent = "Все ушли с добычей.";
  }
  for (const id of next.remaining) {
    next.secured[id] = next.loot[id] ?? 0;
  }
  notifyHeistEvent({ type: "heist_done", detail: reason });
  return next;
}

export function tickHeist(
  state: HeistState,
  now: Date = new Date(),
): HeistState {
  if (state.stage === "done" || state.stage === "setup") return state;
  if (
    state.endsAt &&
    now.getTime() >= new Date(state.endsAt).getTime() &&
    (state.stage === "crack" ||
      state.stage === "vote" ||
      state.stage === "choice")
  ) {
    if (state.stage === "crack") return timeoutHeist(state, now);
  }
  if (
    state.stageEndsAt &&
    now.getTime() >= new Date(state.stageEndsAt).getTime()
  ) {
    if (state.stage === "vote") return resolveVote(state, now);
    if (state.stage === "choice") return finishChoice(state, now);
  }
  return state;
}

export function publicHeist(state: HeistState): HeistPublic {
  return {
    stage: state.stage,
    mode: state.mode,
    lockIndex: state.lockIndex,
    locks: state.locks.map((lock, index) => ({
      open: state.opened[index] === true,
      length: lock.length,
      value: lock.value,
    })),
    remaining: state.remaining.slice(),
    left: state.left.slice(),
    nicknames: { ...state.nicknames },
    strikes: state.strikes,
    maxStrikes: HEIST_MAX_STRIKES,
    sirenUntil: state.sirenUntil,
    loot: { ...state.loot },
    secured: { ...state.secured },
    lastOpenerId: state.lastOpenerId,
    lastShares: { ...state.lastShares },
    voteCaughtId: state.voteResolved ? state.voteCaughtId : null,
    voteResolved: state.voteResolved,
    votedIds: Object.keys(state.votes),
    choseIds: state.remaining.filter((id) => state.choices[id] != null),
    decidedIds: Object.keys(state.choices).filter(
      (id) => state.choices[id] != null,
    ),
    endsAt: state.endsAt,
    stageEndsAt: state.stageEndsAt,
    doneReason: state.doneReason,
    lastEvent: state.lastEvent,
    scoresApplied: state.scoresApplied,
  };
}

export function playerHeistView(
  state: HeistState,
  playerId: string,
): HeistPlayerView {
  const inRound = state.remaining.includes(playerId);
  const left = state.left.includes(playerId);
  const choice = state.choices[playerId] ?? null;
  const pieces =
    state.stage === "crack" && inRound && choice
      ? (state.shown[playerId] ?? visiblePieces(state, playerId))
      : [];
  return {
    playerId,
    stage: state.stage,
    inRound,
    left,
    choice,
    pieces,
    loot: state.loot[playerId] ?? 0,
    secured: state.secured[playerId] ?? 0,
    canSubmit: state.stage === "crack" && inRound,
    canVote:
      state.stage === "vote" &&
      !state.votes[playerId] &&
      (inRound || left || state.playerIds.includes(playerId)),
    canChoose: state.stage === "choice" && inRound,
    votedFor: state.votes[playerId] ?? null,
    lastEvent: state.lastEvent,
  };
}

export function payouts(state: HeistState): Record<string, number> {
  const result: Record<string, number> = {};
  for (const id of state.playerIds) {
    result[id] = state.secured[id] || state.loot[id] || 0;
    if (state.left.includes(id)) result[id] = state.secured[id] ?? 0;
  }
  return result;
}

function cloneState(state: HeistState): HeistState {
  return structuredClone(state);
}

export function setupPublic(mode: HeistMode): HeistPublic {
  return {
    stage: "setup",
    mode,
    lockIndex: 0,
    locks: HEIST_LOCK_VALUES.map((value, index) => ({
      open: false,
      length: HEIST_CODE_LENGTHS[index],
      value,
    })),
    remaining: [],
    left: [],
    nicknames: {},
    strikes: 0,
    maxStrikes: HEIST_MAX_STRIKES,
    sirenUntil: null,
    loot: {},
    secured: {},
    lastOpenerId: null,
    lastShares: {},
    voteCaughtId: null,
    voteResolved: false,
    votedIds: [],
    choseIds: [],
    decidedIds: [],
    endsAt: null,
    stageEndsAt: null,
    doneReason: null,
    lastEvent: "Собираем сейф…",
    scoresApplied: false,
  };
}
