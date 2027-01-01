import "server-only";
import { randomInt } from "node:crypto";
import { checkAgainstVariants } from "@/lib/answers/check";
import { hashSecret } from "@/lib/game/host-auth";
import { judgeText } from "@/lib/game/turn";
import {
  ANNOUNCE_MS,
  AUCTION_ANSWER_MS,
  AUCTION_BID_MS,
  CAT_BAG_META,
  DRAW_MS,
  DRAW_WORDS,
  DUEL_ANSWER_MS,
  DUEL_BET_MS,
  LOTTERY_MS,
  PICKPOCKET_ANSWER_MS,
  PICKPOCKET_STEAL_MS,
  RESULT_MS,
  applyDeltas,
  auctionWinner,
  bombFuseMs,
  canPassBomb,
  isCatBagKind,
  nextGap,
  pickKind,
  scoreAuction,
  scoreBomb,
  scoreDraw,
  scoreDuel,
  scoreLottery,
  scorePickpocket,
  shouldOfferCatBag,
  shuffleDoors,
  type CatBagKind,
  type CatBagPlayer,
  type CatBagPublic,
  type CatBagStep,
  type LotteryDoor,
  type ScoreChange,
} from "@/lib/game/cat-bag";
import { emitCatBagAnnounce } from "@/lib/game/cat-bag-hooks";
import { pickCatBagQuestion } from "@/lib/private-packs/pick";
import { getServiceSupabase } from "@/lib/supabase/admin";

type Db = ReturnType<typeof getServiceSupabase>;

type RoomBits = {
  id: string;
  code: string;
  cat_bag: boolean | null;
  play_mode: string | null;
};

type GameBits = {
  phase: string;
  round: number;
  version: number;
  chooser_player_id: string | null;
  deadline: string | null;
};

type SecretPayload = {
  answer?: string;
  variants?: string[];
  prompt?: string;
  category?: string;
  word?: string;
  gift?: boolean;
  fuseMs?: number;
  doors?: Record<string, LotteryDoor[]>;
  answers?: Record<string, { text: string; correct: boolean; at: number }>;
  bids?: Record<string, { amount: number; at: number }>;
  bets?: Record<string, string>;
  guesses?: Record<string, { text: string; correct: boolean; at: number }>;
  choices?: Record<string, number>;
};

function rand(): number {
  return randomInt(0, 1_000_000) / 1_000_000;
}

function later(ms: number): string {
  return new Date(Date.now() + ms).toISOString();
}

async function loadRoom(db: Db, code: string): Promise<RoomBits | null> {
  const normalized = code.trim().toUpperCase();
  const full = await db
    .from("rooms")
    .select("id, code, cat_bag, play_mode")
    .eq("code", normalized)
    .maybeSingle();
  if (!full.error && full.data) return full.data as RoomBits;
  const plain = await db
    .from("rooms")
    .select("id, code, play_mode")
    .eq("code", normalized)
    .maybeSingle();
  if (plain.error || !plain.data) return null;
  return { ...(plain.data as Omit<RoomBits, "cat_bag">), cat_bag: null };
}

async function loadGame(db: Db, roomId: string): Promise<GameBits | null> {
  const { data, error } = await db
    .from("game_states")
    .select("phase, round, version, chooser_player_id, deadline")
    .eq("room_id", roomId)
    .maybeSingle();
  if (error || !data) return null;
  return data as GameBits;
}

async function playersOf(db: Db, roomId: string): Promise<CatBagPlayer[]> {
  const { data } = await db
    .from("players")
    .select("id, nickname, score")
    .eq("room_id", roomId)
    .eq("role", "player")
    .order("joined_at", { ascending: true });
  return (data ?? []) as CatBagPlayer[];
}

async function bump(
  db: Db,
  roomId: string,
  patch: Record<string, unknown>,
): Promise<void> {
  const rpc = await db.rpc("bump_game_state", {
    p_room_id: roomId,
    p_patch: patch,
  });
  if (!rpc.error) return;
  const game = await loadGame(db, roomId);
  await db
    .from("game_states")
    .update({
      ...patch,
      version: (game?.version ?? 1) + 1,
      updated_at: new Date().toISOString(),
    })
    .eq("room_id", roomId);
}

async function savePublic(
  db: Db,
  runId: string,
  roomId: string,
  state: CatBagPublic,
  deadline: string | null,
): Promise<void> {
  await db
    .from("cat_bag_runs")
    .update({
      step: state.step,
      public_state: state,
      updated_at: new Date().toISOString(),
    })
    .eq("id", runId);
  await bump(db, roomId, { phase: "cat_bag", deadline });
}

async function readSecret(db: Db, runId: string): Promise<SecretPayload> {
  const { data } = await db
    .from("cat_bag_secrets")
    .select("payload")
    .eq("run_id", runId)
    .maybeSingle();
  return ((data?.payload ?? {}) as SecretPayload) ?? {};
}

async function writeSecret(
  db: Db,
  runId: string,
  payload: SecretPayload,
): Promise<void> {
  await db.from("cat_bag_secrets").upsert({ run_id: runId, payload });
}

async function pickBankQuestion(
  db: Db,
  roomId: string,
): Promise<{
  prompt: string;
  answer: string;
  variants: string[];
  category: string;
} | null> {
  const used = await db
    .from("questions")
    .select("prompt")
    .eq("room_id", roomId);
  const taken = new Set(
    (used.data ?? []).map((row: { prompt: string }) => row.prompt),
  );
  return pickCatBagQuestion(db, roomId, taken, rand);
}

function basePublic(
  id: string,
  kind: CatBagKind,
  step: CatBagStep,
): CatBagPublic {
  return {
    id,
    kind,
    step,
    title: CAT_BAG_META[kind].title,
    blurb: CAT_BAG_META[kind].blurb,
    prompt: null,
    category: null,
    left_id: null,
    right_id: null,
    holder_id: null,
    from_id: null,
    artist_id: null,
    thief_id: null,
    acted: [],
    changes: [],
    note: null,
  };
}

async function ensureProgress(db: Db, roomId: string) {
  const { data } = await db
    .from("cat_bag_progress")
    .select("questions_since, gap, last_kind")
    .eq("room_id", roomId)
    .maybeSingle();
  if (data)
    return data as {
      questions_since: number;
      gap: number;
      last_kind: string | null;
    };
  const gap = nextGap(rand);
  await db.from("cat_bag_progress").insert({
    room_id: roomId,
    questions_since: 0,
    gap,
  });
  return { questions_since: 0, gap, last_kind: null };
}

async function playedQuestions(db: Db, roomId: string): Promise<number> {
  const { count } = await db
    .from("questions")
    .select("id", { count: "exact", head: true })
    .eq("room_id", roomId)
    .eq("status", "answered")
    .eq("cat_bag_skip", false);
  return count ?? 0;
}

async function startRun(
  db: Db,
  room: RoomBits,
  game: GameBits,
  questionId: string,
  players: CatBagPlayer[],
): Promise<boolean> {
  const progress = await ensureProgress(db, room.id);
  const last = isCatBagKind(progress.last_kind) ? progress.last_kind : null;
  const kind = pickKind(players.length, last, rand);
  if (!kind) return false;

  const claimed = await db.rpc("claim_hidden_cell", {
    p_code: room.code,
    p_question_id: questionId,
    p_player_token: null,
    p_host: true,
    p_mark_answered: true,
  });
  if (claimed.error) {
    const consumed = await db
      .from("questions")
      .update({ status: "answered", cat_bag_skip: true })
      .eq("id", questionId)
      .eq("status", "hidden")
      .select("id");
    if (consumed.error || !consumed.data?.length) return false;
  } else {
    const result = claimed.data as { ok?: boolean } | null;
    if (!result?.ok) return false;
  }

  const inserted = await db
    .from("cat_bag_runs")
    .insert({
      room_id: room.id,
      question_id: questionId,
      kind,
      step: "announce",
      public_state: {},
    })
    .select("id")
    .single();
  if (inserted.error || !inserted.data) {
    await db
      .from("questions")
      .update({ status: "hidden", cat_bag_skip: false })
      .eq("id", questionId);
    return false;
  }
  const runId = String(inserted.data.id);
  const state = basePublic(runId, kind, "announce");
  await writeSecret(db, runId, {});
  await db.from("cat_bag_runs").update({ public_state: state }).eq("id", runId);
  const played = await playedQuestions(db, room.id);
  await db.from("cat_bag_progress").upsert({
    room_id: room.id,
    questions_since: played,
    gap: nextGap(rand),
    last_kind: kind,
    updated_at: new Date().toISOString(),
  });
  await bump(db, room.id, {
    phase: "cat_bag",
    current_question_id: questionId,
    deadline: later(ANNOUNCE_MS),
    revealed_answer: null,
    buzz_winner_player_id: null,
  });
  emitCatBagAnnounce({
    roomId: room.id,
    code: room.code,
    kind,
    title: CAT_BAG_META[kind].title,
  });
  void game;
  return true;
}

/**
 * Перед обычным открытием клетки: если пора, съедаем клетку и запускаем сюрприз.
 * Возвращает true, если вопрос открывать не нужно.
 */
export async function maybeStartCatBag(input: {
  code: string;
  questionId: string;
  playerToken?: string;
  host?: boolean;
}): Promise<{ started: boolean; error?: string }> {
  const db = getServiceSupabase();
  const room = await loadRoom(db, input.code);
  if (!room) return { started: false, error: "room_not_found" };
  const game = await loadGame(db, room.id);
  if (!game) return { started: false, error: "room_not_found" };
  const players = await playersOf(db, room.id);
  let progress;
  try {
    progress = await ensureProgress(db, room.id);
  } catch {
    return { started: false };
  }
  const played = await playedQuestions(db, room.id);
  const questionsSince = Math.max(0, played - progress.questions_since);
  if (
    !shouldOfferCatBag({
      enabled: room.cat_bag === true,
      playMode: room.play_mode,
      round: game.round,
      phase: game.phase,
      questionsSince,
      gap: progress.gap,
      playerCount: players.length,
    })
  ) {
    return { started: false };
  }

  const locked = await db.rpc("claim_hidden_cell", {
    p_code: input.code,
    p_question_id: input.questionId,
    p_player_token: input.playerToken ?? null,
    p_host: input.host === true,
    p_mark_answered: false,
  });
  if (!locked.error) {
    const claim = locked.data as { ok?: boolean; error?: string } | null;
    if (!claim?.ok) {
      return { started: false, error: claim?.error ?? "bad_cell" };
    }
  } else if (!input.host) {
    if (!input.playerToken)
      return { started: false, error: "player_not_found" };
    const { data: secret } = await db
      .from("player_secrets")
      .select("player_id")
      .eq("token_hash", hashSecret(input.playerToken))
      .maybeSingle();
    if (!secret || secret.player_id !== game.chooser_player_id) {
      return { started: false, error: "not_chooser" };
    }
    const { data: cell } = await db
      .from("questions")
      .select("id, round, status")
      .eq("id", input.questionId)
      .eq("room_id", room.id)
      .maybeSingle();
    if (!cell || cell.status !== "hidden" || cell.round !== game.round) {
      return { started: false, error: "bad_cell" };
    }
  } else {
    const { data: cell } = await db
      .from("questions")
      .select("id, round, status")
      .eq("id", input.questionId)
      .eq("room_id", room.id)
      .maybeSingle();
    if (!cell || cell.status !== "hidden" || cell.round !== game.round) {
      return { started: false, error: "bad_cell" };
    }
  }

  const started = await startRun(db, room, game, input.questionId, players);
  return { started };
}

async function currentRun(db: Db, roomId: string) {
  const { data } = await db
    .from("cat_bag_runs")
    .select("id, kind, step, public_state, question_id")
    .eq("room_id", roomId)
    .maybeSingle();
  return data as {
    id: string;
    kind: string;
    step: string;
    public_state: CatBagPublic;
    question_id: string | null;
  } | null;
}

async function finishRun(
  db: Db,
  room: RoomBits,
  runId: string,
  questionId: string | null,
  state: CatBagPublic,
  deltas: Record<string, number>,
): Promise<void> {
  const players = await playersOf(db, room.id);
  const applied = applyDeltas(players, deltas);
  for (const change of applied.changes) {
    await db
      .from("players")
      .update({ score: change.score })
      .eq("id", change.player_id);
  }
  const next: CatBagPublic = {
    ...state,
    step: "result",
    changes: applied.changes,
  };
  await savePublic(db, runId, room.id, next, later(RESULT_MS));
  void questionId;
}

async function closeRun(db: Db, room: RoomBits, questionId: string | null) {
  await db.from("cat_bag_runs").delete().eq("room_id", room.id);
  const game = await loadGame(db, room.id);
  const { count } = await db
    .from("questions")
    .select("id", { count: "exact", head: true })
    .eq("room_id", room.id)
    .eq("round", game?.round ?? 1)
    .eq("status", "hidden");
  if ((count ?? 0) > 0) {
    await bump(db, room.id, {
      phase: "board",
      current_question_id: null,
      deadline: null,
      revealed_answer: null,
    });
    return;
  }
  await bump(db, room.id, {
    phase: "reveal",
    current_question_id: questionId,
    deadline: later(500),
    revealed_answer: null,
  });
  await db.rpc("continue_game", { p_code: room.code });
}

async function beginPlay(
  db: Db,
  room: RoomBits,
  run: { id: string; kind: string; public_state: CatBagPublic },
  players: CatBagPlayer[],
): Promise<void> {
  const kind = run.kind as CatBagKind;
  const state = {
    ...basePublic(run.id, kind, "announce"),
    ...run.public_state,
  };
  const secret: SecretPayload = {};

  if (kind === "lottery") {
    const doors: Record<string, LotteryDoor[]> = {};
    for (const player of players) doors[player.id] = shuffleDoors(rand);
    secret.doors = doors;
    secret.choices = {};
    await writeSecret(db, run.id, secret);
    await savePublic(
      db,
      run.id,
      room.id,
      { ...state, step: "doors" },
      later(LOTTERY_MS),
    );
    return;
  }

  if (kind === "bomb") {
    const holder = players[Math.floor(rand() * players.length)];
    secret.gift = rand() < 0.5;
    secret.fuseMs = bombFuseMs(rand);
    await writeSecret(db, run.id, secret);
    await savePublic(
      db,
      run.id,
      room.id,
      {
        ...state,
        step: "pass",
        holder_id: holder?.id ?? null,
        from_id: null,
        note: "Коробка у игрока. Передайте её дальше.",
      },
      later(secret.fuseMs),
    );
    return;
  }

  if (kind === "draw") {
    const artist = players[Math.floor(rand() * players.length)];
    secret.word = DRAW_WORDS[Math.floor(rand() * DRAW_WORDS.length)];
    secret.guesses = {};
    await writeSecret(db, run.id, secret);
    await db.from("cat_bag_strokes").delete().eq("run_id", run.id);
    await savePublic(
      db,
      run.id,
      room.id,
      {
        ...state,
        step: "draw",
        artist_id: artist?.id ?? null,
        note: "Слово видит только художник.",
      },
      later(DRAW_MS),
    );
    return;
  }

  const question = await pickBankQuestion(db, room.id);
  secret.answer = question?.answer ?? "кот";
  secret.variants = question?.variants ?? [];
  secret.prompt = question?.prompt ?? "Как называется этот сюрприз?";
  secret.category = question?.category ?? "Сюрприз";
  secret.answers = {};
  secret.bids = {};
  secret.bets = {};

  if (kind === "duel") {
    const shuffled = players.slice().sort(() => rand() - 0.5);
    await writeSecret(db, run.id, secret);
    await savePublic(
      db,
      run.id,
      room.id,
      {
        ...state,
        step: "bet",
        left_id: shuffled[0]?.id ?? null,
        right_id: shuffled[1]?.id ?? null,
        prompt: "Кто победит в дуэли?",
      },
      later(DUEL_BET_MS),
    );
    return;
  }

  if (kind === "auction") {
    await writeSecret(db, run.id, secret);
    await savePublic(
      db,
      run.id,
      room.id,
      {
        ...state,
        step: "bid",
        category: secret.category ?? null,
        prompt: null,
        note: "Ставка вслепую: тему видно, вопрос — нет.",
      },
      later(AUCTION_BID_MS),
    );
    return;
  }

  await writeSecret(db, run.id, secret);
  await savePublic(
    db,
    run.id,
    room.id,
    {
      ...state,
      step: "answer",
      prompt: secret.prompt ?? null,
      category: secret.category ?? null,
    },
    later(PICKPOCKET_ANSWER_MS),
  );
}

async function judge(text: string, secret: SecretPayload): Promise<boolean> {
  const verdict = await judgeText(
    text,
    secret.answer ?? secret.word ?? "",
    secret.variants ?? [],
  );
  if (verdict.correct) return true;
  const local = checkAgainstVariants(
    text,
    secret.word ?? secret.answer ?? "",
    secret.variants ?? [],
  );
  return local.correct;
}

async function resolveDuel(
  db: Db,
  room: RoomBits,
  runId: string,
  state: CatBagPublic,
  secret: SecretPayload,
) {
  const answers = secret.answers ?? {};
  const left = state.left_id;
  const right = state.right_id;
  const leftHit = left ? answers[left] : undefined;
  const rightHit = right ? answers[right] : undefined;
  let winner: string | null = null;
  if (left && leftHit?.correct && right && rightHit?.correct) {
    winner = leftHit.at <= rightHit.at ? left : right;
  } else if (left && leftHit?.correct) winner = left;
  else if (right && rightHit?.correct) winner = right;
  const players = await playersOf(db, room.id);
  const deltas = scoreDuel({
    players,
    leftId: left ?? "",
    rightId: right ?? "",
    winnerId: winner,
    bets: secret.bets ?? {},
  });
  await finishRun(
    db,
    room,
    runId,
    null,
    {
      ...state,
      note: winner ? "Дуэль закрыта." : "Никто не ответил верно.",
    },
    deltas,
  );
}

export async function tickCatBag(code: string): Promise<{ ok: boolean }> {
  const db = getServiceSupabase();
  const room = await loadRoom(db, code);
  if (!room) return { ok: false };
  const game = await loadGame(db, room.id);
  if (!game || game.phase !== "cat_bag") return { ok: true };
  if (game.deadline && Date.parse(game.deadline) > Date.now()) {
    return { ok: true };
  }
  const run = await currentRun(db, room.id);
  if (!run || !isCatBagKind(run.kind)) return { ok: true };
  const state = run.public_state;
  const secret = await readSecret(db, run.id);
  const players = await playersOf(db, room.id);

  if (state.step === "announce") {
    await beginPlay(db, room, run, players);
    return { ok: true };
  }
  if (state.step === "result") {
    await closeRun(db, room, run.question_id);
    return { ok: true };
  }
  if (state.step === "bet" && run.kind === "duel") {
    await savePublic(
      db,
      run.id,
      room.id,
      {
        ...state,
        step: "answer",
        prompt: secret.prompt ?? null,
        category: secret.category ?? null,
      },
      later(DUEL_ANSWER_MS),
    );
    return { ok: true };
  }
  if (state.step === "answer" && run.kind === "duel") {
    await resolveDuel(db, room, run.id, state, secret);
    return { ok: true };
  }
  if (state.step === "bid" && run.kind === "auction") {
    const bids = Object.entries(secret.bids ?? {}).map(([playerId, bid]) => ({
      playerId,
      amount: bid.amount,
      at: bid.at,
    }));
    const winner = auctionWinner(bids);
    if (!winner) {
      await finishRun(
        db,
        room,
        run.id,
        null,
        {
          ...state,
          note: "Никто не рискнул.",
        },
        {},
      );
      return { ok: true };
    }
    await savePublic(
      db,
      run.id,
      room.id,
      {
        ...state,
        step: "answer",
        thief_id: winner.playerId,
        prompt: secret.prompt ?? null,
        category: secret.category ?? null,
        note: `Ставка ${winner.amount}. Отвечает один игрок.`,
      },
      later(AUCTION_ANSWER_MS),
    );
    return { ok: true };
  }
  if (state.step === "answer" && run.kind === "auction") {
    const winnerId = state.thief_id;
    const bid = winnerId ? (secret.bids?.[winnerId]?.amount ?? 0) : 0;
    const correct = winnerId
      ? secret.answers?.[winnerId]?.correct === true
      : false;
    await finishRun(
      db,
      room,
      run.id,
      null,
      {
        ...state,
        note: correct ? "Верно: ставка удваивается." : "Мимо: ставка сгорает.",
      },
      winnerId ? scoreAuction({ winnerId, bid, correct }) : {},
    );
    return { ok: true };
  }
  if (state.step === "pass" && run.kind === "bomb") {
    const holder = state.holder_id;
    await finishRun(
      db,
      room,
      run.id,
      null,
      {
        ...state,
        note: secret.gift ? "В коробке подарок." : "В коробке бомба.",
      },
      holder ? scoreBomb(holder, secret.gift === true) : {},
    );
    return { ok: true };
  }
  if (state.step === "answer" && run.kind === "pickpocket") {
    const hits = Object.entries(secret.answers ?? {})
      .filter(([, row]) => row.correct)
      .sort((a, b) => a[1].at - b[1].at);
    const thief = hits[0]?.[0] ?? null;
    if (!thief) {
      await finishRun(
        db,
        room,
        run.id,
        null,
        {
          ...state,
          note: "Никто не успел.",
        },
        {},
      );
      return { ok: true };
    }
    await savePublic(
      db,
      run.id,
      room.id,
      {
        ...state,
        step: "steal",
        thief_id: thief,
        note: "Карманник выбирает, у кого снять очки.",
      },
      later(PICKPOCKET_STEAL_MS),
    );
    return { ok: true };
  }
  if (state.step === "steal") {
    await finishRun(
      db,
      room,
      run.id,
      null,
      {
        ...state,
        note: "Карманник не успел выбрать.",
      },
      {},
    );
    return { ok: true };
  }
  if (state.step === "draw") {
    const guessers = Object.entries(secret.guesses ?? {})
      .filter(([, row]) => row.correct)
      .map(([id]) => id);
    await finishRun(
      db,
      room,
      run.id,
      null,
      { ...state, note: `Слово: ${secret.word ?? ""}` },
      scoreDraw({ artistId: state.artist_id ?? "", guesserIds: guessers }),
    );
    return { ok: true };
  }
  if (state.step === "doors") {
    const chosen: Record<string, LotteryDoor> = {};
    for (const player of players) {
      const index = secret.choices?.[player.id];
      const row = secret.doors?.[player.id];
      chosen[player.id] =
        typeof index === "number" && row ? (row[index] ?? "empty") : "empty";
    }
    await finishRun(
      db,
      room,
      run.id,
      null,
      { ...state, note: "Двери открыты." },
      scoreLottery(players, chosen),
    );
    return { ok: true };
  }
  return { ok: true };
}

async function playerByToken(db: Db, roomId: string, token: string) {
  const { data } = await db
    .from("player_secrets")
    .select("player_id")
    .eq("token_hash", hashSecret(token))
    .maybeSingle();
  if (!data) return null;
  const { data: player } = await db
    .from("players")
    .select("id, nickname, score, role, room_id")
    .eq("id", data.player_id)
    .maybeSingle();
  if (!player || player.room_id !== roomId || player.role !== "player") {
    return null;
  }
  return player as CatBagPlayer & { role: string; room_id: string };
}

export async function catBagPrivate(code: string, token: string) {
  const db = getServiceSupabase();
  const room = await loadRoom(db, code);
  if (!room) return { ok: false, error: "room_not_found" };
  const player = await playerByToken(db, room.id, token);
  if (!player) return { ok: false, error: "player_not_found" };
  const run = await currentRun(db, room.id);
  if (!run) return { ok: true, word: null };
  const secret = await readSecret(db, run.id);
  const state = run.public_state;
  return {
    ok: true,
    word: state.artist_id === player.id ? (secret.word ?? null) : null,
    myBid: secret.bids?.[player.id]?.amount ?? null,
    myBet: secret.bets?.[player.id] ?? null,
    myDoor: secret.choices?.[player.id] ?? null,
  };
}

export async function actCatBag(input: {
  code: string;
  token: string;
  action: string;
  targetId?: string;
  amount?: number;
  text?: string;
  door?: number;
  points?: Array<{ x: number; y: number }>;
}): Promise<{ ok: boolean; error?: string }> {
  await tickCatBag(input.code);
  const db = getServiceSupabase();
  const room = await loadRoom(db, input.code);
  if (!room) return { ok: false, error: "room_not_found" };
  const game = await loadGame(db, room.id);
  if (!game || game.phase !== "cat_bag")
    return { ok: false, error: "bad_phase" };
  const player = await playerByToken(db, room.id, input.token);
  if (!player) return { ok: false, error: "player_not_found" };
  const run = await currentRun(db, room.id);
  if (!run) return { ok: false, error: "bad_phase" };
  const state = { ...run.public_state };
  const secret = await readSecret(db, run.id);
  const now = Date.now();

  if (input.action === "bet" && state.step === "bet") {
    if (player.id === state.left_id || player.id === state.right_id) {
      return { ok: false, error: "not_your_turn" };
    }
    if (input.targetId !== state.left_id && input.targetId !== state.right_id) {
      return { ok: false, error: "bad_cell" };
    }
    secret.bets = { ...(secret.bets ?? {}), [player.id]: input.targetId };
    await writeSecret(db, run.id, secret);
    await savePublic(
      db,
      run.id,
      room.id,
      {
        ...state,
        acted: Array.from(new Set([...state.acted, player.id])),
      },
      game.deadline,
    );
    return { ok: true };
  }

  if (input.action === "bid" && state.step === "bid") {
    const amount = Math.floor(Number(input.amount));
    if (
      !Number.isFinite(amount) ||
      amount < 0 ||
      amount > Math.max(0, player.score)
    ) {
      return { ok: false, error: "bad_wager" };
    }
    if (secret.bids?.[player.id])
      return { ok: false, error: "already_answered" };
    secret.bids = {
      ...(secret.bids ?? {}),
      [player.id]: { amount, at: now },
    };
    await writeSecret(db, run.id, secret);
    const acted = Array.from(new Set([...state.acted, player.id]));
    await savePublic(db, run.id, room.id, { ...state, acted }, game.deadline);
    const players = await playersOf(db, room.id);
    if (acted.length >= players.length) {
      await bump(db, room.id, { deadline: new Date(now - 1000).toISOString() });
      await tickCatBag(input.code);
    }
    return { ok: true };
  }

  if (input.action === "answer" && state.step === "answer") {
    const text = (input.text ?? "").trim();
    if (!text) return { ok: false, error: "empty_answer" };
    if (run.kind === "duel") {
      if (player.id !== state.left_id && player.id !== state.right_id) {
        return { ok: false, error: "not_your_turn" };
      }
    }
    if (run.kind === "auction" && player.id !== state.thief_id) {
      return { ok: false, error: "not_your_turn" };
    }
    if (secret.answers?.[player.id])
      return { ok: false, error: "already_answered" };
    const correct = await judge(text, secret);
    secret.answers = {
      ...(secret.answers ?? {}),
      [player.id]: { text, correct, at: now },
    };
    await writeSecret(db, run.id, secret);
    await savePublic(
      db,
      run.id,
      room.id,
      {
        ...state,
        acted: Array.from(new Set([...state.acted, player.id])),
      },
      game.deadline,
    );

    if (run.kind === "duel") {
      const leftDone = state.left_id ? secret.answers[state.left_id] : true;
      const rightDone = state.right_id ? secret.answers[state.right_id] : true;
      if (leftDone && rightDone) {
        await bump(db, room.id, {
          deadline: new Date(now - 1000).toISOString(),
        });
        await tickCatBag(input.code);
      }
    }
    if (run.kind === "auction") {
      await bump(db, room.id, { deadline: new Date(now - 1000).toISOString() });
      await tickCatBag(input.code);
    }
    if (run.kind === "pickpocket" && correct) {
      await bump(db, room.id, { deadline: new Date(now - 1000).toISOString() });
      await tickCatBag(input.code);
    }
    return { ok: true };
  }

  if (input.action === "pass" && state.step === "pass") {
    if (player.id !== state.holder_id)
      return { ok: false, error: "not_your_turn" };
    if (
      !input.targetId ||
      !canPassBomb(player.id, state.from_id, input.targetId)
    ) {
      return { ok: false, error: "cat_needs_other" };
    }
    await savePublic(
      db,
      run.id,
      room.id,
      {
        ...state,
        holder_id: input.targetId,
        from_id: player.id,
        acted: [],
      },
      game.deadline,
    );
    return { ok: true };
  }

  if (input.action === "steal" && state.step === "steal") {
    if (player.id !== state.thief_id)
      return { ok: false, error: "not_your_turn" };
    if (!input.targetId || input.targetId === player.id) {
      return { ok: false, error: "cat_needs_other" };
    }
    const players = await playersOf(db, room.id);
    const victim = players.find((row) => row.id === input.targetId);
    if (!victim) return { ok: false, error: "player_not_found" };
    await finishRun(
      db,
      room,
      run.id,
      null,
      { ...state, note: "Карманник снял очки." },
      scorePickpocket({
        thiefId: player.id,
        victimId: victim.id,
        victimScore: victim.score,
      }),
    );
    return { ok: true };
  }

  if (input.action === "stroke" && state.step === "draw") {
    if (player.id !== state.artist_id)
      return { ok: false, error: "not_your_turn" };
    const points = (input.points ?? [])
      .filter(
        (point) =>
          Number.isFinite(point.x) &&
          Number.isFinite(point.y) &&
          point.x >= 0 &&
          point.x <= 1 &&
          point.y >= 0 &&
          point.y <= 1,
      )
      .slice(0, 80);
    if (points.length < 2) return { ok: false, error: "empty_answer" };
    const { data: last } = await db
      .from("cat_bag_strokes")
      .select("seq")
      .eq("run_id", run.id)
      .order("seq", { ascending: false })
      .limit(1)
      .maybeSingle();
    const seq = (last?.seq ?? 0) + 1;
    if (seq > 400) return { ok: false, error: "too_long" };
    await db.from("cat_bag_strokes").insert({
      run_id: run.id,
      room_id: room.id,
      seq,
      points,
    });
    await bump(db, room.id, {});
    return { ok: true };
  }

  if (input.action === "guess" && state.step === "draw") {
    if (player.id === state.artist_id)
      return { ok: false, error: "not_your_turn" };
    const text = (input.text ?? "").trim();
    if (!text) return { ok: false, error: "empty_answer" };
    const correct = await judge(text, { ...secret, answer: secret.word });
    secret.guesses = {
      ...(secret.guesses ?? {}),
      [player.id]: { text, correct, at: now },
    };
    await writeSecret(db, run.id, secret);
    if (correct) {
      await savePublic(
        db,
        run.id,
        room.id,
        {
          ...state,
          acted: Array.from(new Set([...state.acted, player.id])),
        },
        game.deadline,
      );
    }
    return { ok: true };
  }

  if (input.action === "door" && state.step === "doors") {
    const door = Math.floor(Number(input.door));
    if (door < 0 || door > 2) return { ok: false, error: "bad_cell" };
    if (secret.choices?.[player.id] !== undefined) {
      return { ok: false, error: "already_answered" };
    }
    secret.choices = { ...(secret.choices ?? {}), [player.id]: door };
    await writeSecret(db, run.id, secret);
    const acted = Array.from(new Set([...state.acted, player.id]));
    await savePublic(db, run.id, room.id, { ...state, acted }, game.deadline);
    const players = await playersOf(db, room.id);
    if (acted.length >= players.length) {
      await bump(db, room.id, { deadline: new Date(now - 1000).toISOString() });
      await tickCatBag(input.code);
    }
    return { ok: true };
  }

  return { ok: false, error: "bad_phase" };
}

export type { ScoreChange };
