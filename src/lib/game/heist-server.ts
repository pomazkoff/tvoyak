import "server-only";
import { requireHostOrPhone, requirePlayer } from "@/lib/game/host-auth";
import {
  HEIST_MIN_PLAYERS,
  castVote,
  chooseTruthOrLie,
  createHeistState,
  effectiveHeistMode,
  finishChoice,
  heistPhaseFor,
  isHeistFeatureEnabled,
  isHeistPhase,
  isHeistQuestion,
  leaveWithLoot,
  notifyHeistEvent,
  payouts,
  pickHeistQuestions,
  playerHeistView,
  publicHeist,
  resolveVote,
  setupPublic,
  stayInHeist,
  submitCode,
  tickHeist,
  type HeistChoice,
  type HeistMode,
  type HeistQuestion,
  type HeistState,
} from "@/lib/game/heist";
import { loadHeistBankForRoom } from "@/lib/private-packs/pick";
import { getServiceSupabase } from "@/lib/supabase/admin";

type Fail = { ok: false; error: string };
type Ok = { ok: true; [key: string]: unknown };

function fail(error: string): Fail {
  return { ok: false, error };
}

async function loadRoom(code: string) {
  const supabase = getServiceSupabase();
  const normalized = code.trim().toUpperCase();
  const { data: room, error } = await supabase
    .from("rooms")
    .select("id, code, status, host_mode, play_mode, heist_mode")
    .eq("code", normalized)
    .maybeSingle();
  if (error || !room) return null;
  return { supabase, room };
}

async function loadPlayers(
  supabase: ReturnType<typeof getServiceSupabase>,
  roomId: string,
) {
  const { data } = await supabase
    .from("players")
    .select("id, nickname, role, score")
    .eq("room_id", roomId)
    .eq("role", "player")
    .order("joined_at", { ascending: true });
  return (data ?? []) as Array<{
    id: string;
    nickname: string;
    role: string;
    score: number;
  }>;
}

async function loadGame(
  supabase: ReturnType<typeof getServiceSupabase>,
  roomId: string,
) {
  const { data } = await supabase
    .from("game_states")
    .select("phase, version, round, deadline")
    .eq("room_id", roomId)
    .maybeSingle();
  return data as {
    phase: string;
    version: number;
    round: number;
    deadline: string | null;
  } | null;
}

async function loadSecrets(
  supabase: ReturnType<typeof getServiceSupabase>,
  roomId: string,
): Promise<HeistState | null> {
  const { data, error } = await supabase
    .from("heist_secrets")
    .select("payload")
    .eq("room_id", roomId)
    .maybeSingle();
  if (error || !data) return null;
  return data.payload as HeistState;
}

async function loadBank(
  supabase: ReturnType<typeof getServiceSupabase>,
): Promise<HeistQuestion[]> {
  const { data, error } = await supabase
    .from("question_bank")
    .select(
      "id, prompt, answer, category, kind, picture, enabled, audio_url, youtube_id",
    )
    .eq("enabled", true)
    .is("picture", null);
  if (error || !data) return [];
  return data.flatMap((row) => {
    if (!isHeistQuestion(row)) return [];
    return [
      {
        id: String(row.id),
        prompt: String(row.prompt),
        answer: String(row.answer),
        category: String(row.category ?? "Общее"),
      },
    ];
  });
}

async function bumpGame(
  supabase: ReturnType<typeof getServiceSupabase>,
  roomId: string,
  patch: Record<string, unknown>,
) {
  const rpc = await supabase.rpc("bump_game_state", {
    p_room_id: roomId,
    p_patch: patch,
  });
  if (!rpc.error && typeof rpc.data === "number") return rpc.data;
  const game = await loadGame(supabase, roomId);
  const version = (game?.version ?? 1) + 1;
  const { error } = await supabase
    .from("game_states")
    .update({
      ...patch,
      version,
      updated_at: new Date().toISOString(),
    })
    .eq("room_id", roomId);
  if (error) throw new Error("rpc_failed");
  return version;
}

async function persist(
  supabase: ReturnType<typeof getServiceSupabase>,
  roomId: string,
  state: HeistState,
) {
  if (!isHeistFeatureEnabled()) return;
  const pub = publicHeist(state);
  const { error: secretError } = await supabase.from("heist_secrets").upsert({
    room_id: roomId,
    payload: state,
    updated_at: new Date().toISOString(),
  });
  if (secretError) throw new Error("rpc_failed");
  const { error: publicError } = await supabase.from("heist_public").upsert({
    room_id: roomId,
    payload: pub,
    updated_at: new Date().toISOString(),
  });
  if (publicError) throw new Error("rpc_failed");

  const phase = heistPhaseFor(state.stage);
  const deadline =
    state.stage === "crack"
      ? state.endsAt
      : state.stage === "vote" || state.stage === "choice"
        ? state.stageEndsAt
        : null;
  await bumpGame(supabase, roomId, {
    phase,
    round: 4,
    deadline,
    revealed_answer: null,
    current_question_id: null,
    buzz_winner_player_id: null,
  });
  if (state.stage === "done") {
    await supabase
      .from("rooms")
      .update({ status: "finished" })
      .eq("id", roomId);
    await applyScores(supabase, roomId, state);
  } else {
    await supabase.from("rooms").update({ status: "final" }).eq("id", roomId);
  }
}

async function applyScores(
  supabase: ReturnType<typeof getServiceSupabase>,
  roomId: string,
  state: HeistState,
) {
  if (state.scoresApplied) return;
  const gains = payouts(state);
  const players = await loadPlayers(supabase, roomId);
  for (const player of players) {
    const add = gains[player.id] ?? 0;
    if (!add) continue;
    await supabase
      .from("players")
      .update({ score: player.score + add })
      .eq("id", player.id);
  }
  state.scoresApplied = true;
  await supabase
    .from("heist_secrets")
    .update({ payload: state })
    .eq("room_id", roomId);
  await supabase
    .from("heist_public")
    .update({ payload: publicHeist(state) })
    .eq("room_id", roomId);
}

/**
 * Пока флаг выключен, SQL всё ещё смотрит на rooms.heist_mode.
 * Сбрасываем сохранённый режим, чтобы start/continue/apply_final
 * не ставили заглушку сейфа. Если партия уже в фазе ограбления —
 * закрываем её без экрана сейфа.
 */
export async function silenceDisabledHeist(code: string): Promise<void> {
  if (isHeistFeatureEnabled()) return;
  const loaded = await loadRoom(code);
  if (!loaded) return;
  if (loaded.room.heist_mode && loaded.room.heist_mode !== "off") {
    await loaded.supabase
      .from("rooms")
      .update({ heist_mode: "off" })
      .eq("id", loaded.room.id);
  }
  const game = await loadGame(loaded.supabase, loaded.room.id);
  if (!game || !isHeistPhase(game.phase)) return;
  await bumpGame(loaded.supabase, loaded.room.id, {
    phase: "finished",
    deadline: null,
    revealed_answer: null,
    current_question_id: null,
    buzz_winner_player_id: null,
  });
  await loaded.supabase
    .from("rooms")
    .update({ status: "finished" })
    .eq("id", loaded.room.id);
}

export async function setHeistMode(
  code: string,
  credentials: { hostSecret?: string; phoneToken?: string },
  mode: HeistMode,
): Promise<Ok | Fail> {
  const auth = await requireHostOrPhone(code, credentials);
  if (!auth.ok) return fail(auth.error);
  if (auth.room.status !== "lobby") return fail("bad_phase");
  if (!isHeistFeatureEnabled() && mode !== "off") return fail("bad_heist_mode");
  const nextMode = isHeistFeatureEnabled() ? mode : "off";
  const { error } = await auth.supabase
    .from("rooms")
    .update({ heist_mode: nextMode })
    .eq("id", auth.room.id)
    .eq("status", "lobby");
  if (error) return fail("heist_unavailable");
  return { ok: true, heist_mode: nextMode };
}

export async function startHeistIfNeeded(code: string): Promise<Ok | Fail> {
  if (!isHeistFeatureEnabled()) {
    await silenceDisabledHeist(code);
    return { ok: true, skipped: true };
  }
  const loaded = await loadRoom(code);
  if (!loaded) return fail("room_not_found");
  const mode = effectiveHeistMode(loaded.room.heist_mode);
  if (mode === "off") return { ok: true, skipped: true };
  const game = await loadGame(loaded.supabase, loaded.room.id);
  if (!game) return fail("room_not_found");
  if (
    game.phase === "heist" ||
    game.phase === "heist_vote" ||
    game.phase === "heist_choice"
  ) {
    return ensureHeistReady(code);
  }
  if (mode === "only" && (game.phase === "board" || game.phase === "lobby")) {
    return beginHeist(code, mode);
  }
  if (
    mode === "final" &&
    (game.phase === "wager" || game.phase === "finished")
  ) {
    const state = await loadGame(loaded.supabase, loaded.room.id);
    if (
      state &&
      (state.round === 2 || state.round === 3 || game.phase === "wager")
    ) {
      return beginHeist(code, mode);
    }
  }
  if (mode === "extra" && game.phase === "finished") {
    return beginHeist(code, mode);
  }
  return { ok: true, skipped: true };
}

export async function beginHeist(
  code: string,
  mode?: HeistMode,
): Promise<Ok | Fail> {
  if (!isHeistFeatureEnabled()) {
    await silenceDisabledHeist(code);
    return fail("bad_phase");
  }
  const loaded = await loadRoom(code);
  if (!loaded) return fail("room_not_found");
  const heistMode = mode ?? effectiveHeistMode(loaded.room.heist_mode);
  if (heistMode === "off") return fail("bad_phase");
  const existing = await loadSecrets(loaded.supabase, loaded.room.id);
  if (existing && existing.stage !== "setup") {
    return { ok: true, already: true };
  }
  const players = await loadPlayers(loaded.supabase, loaded.room.id);
  if (players.length < HEIST_MIN_PLAYERS) return fail("need_players_heist");
  const bank = await loadHeistBankForRoom(
    loaded.supabase,
    loaded.room.id,
    await loadBank(loaded.supabase),
  );
  let picked;
  try {
    picked = pickHeistQuestions(bank, `${loaded.room.id}:${Date.now()}`);
  } catch {
    return fail("heist_bank_short");
  }
  const state = createHeistState({
    mode: heistMode,
    players: players.map((player) => ({
      id: player.id,
      nickname: player.nickname,
    })),
    locks: picked.locks,
    decoys: picked.decoys,
  });
  await persist(loaded.supabase, loaded.room.id, state);
  notifyHeistEvent({ type: "heist_ready", detail: loaded.room.code });
  return { ok: true, phase: "heist" };
}

export async function ensureHeistReady(code: string): Promise<Ok | Fail> {
  if (!isHeistFeatureEnabled()) {
    await silenceDisabledHeist(code);
    return { ok: true, skipped: true };
  }
  const loaded = await loadRoom(code);
  if (!loaded) return fail("room_not_found");
  const game = await loadGame(loaded.supabase, loaded.room.id);
  if (!game) return fail("room_not_found");
  const secrets = await loadSecrets(loaded.supabase, loaded.room.id);
  if (secrets) {
    const ticked = tickHeist(secrets);
    if (ticked !== secrets) {
      await persist(loaded.supabase, loaded.room.id, ticked);
    }
    return { ok: true, public: publicHeist(ticked) };
  }
  if (
    game.phase === "heist" ||
    game.phase === "heist_vote" ||
    game.phase === "heist_choice"
  ) {
    return beginHeist(code);
  }
  return startHeistIfNeeded(code);
}

async function mutate(
  code: string,
  playerId: string | null,
  run: (state: HeistState) => HeistState,
): Promise<Ok | Fail> {
  if (!isHeistFeatureEnabled()) {
    await silenceDisabledHeist(code);
    return { ok: true, skipped: true };
  }
  const loaded = await loadRoom(code);
  if (!loaded) return fail("room_not_found");
  await ensureHeistReady(code);
  const secrets = await loadSecrets(loaded.supabase, loaded.room.id);
  if (!secrets) return fail("heist_unavailable");
  let next: HeistState;
  try {
    next = tickHeist(secrets);
    next = run(next);
    next = tickHeist(next);
  } catch (error) {
    const message = error instanceof Error ? error.message : "bad_phase";
    return fail(message);
  }
  await persist(loaded.supabase, loaded.room.id, next);
  return {
    ok: true,
    public: publicHeist(next),
    view: playerId ? playerHeistView(next, playerId) : null,
  };
}

export async function heistPlayerAction(input: {
  code: string;
  token: string;
  action: string;
  choice?: unknown;
  codeText?: unknown;
  targetId?: unknown;
}): Promise<Ok | Fail> {
  if (!isHeistFeatureEnabled()) {
    await silenceDisabledHeist(input.code);
    return { ok: true, skipped: true };
  }
  if (input.action === "tick" || input.action === "view") {
    const auth = input.token
      ? await requirePlayer(input.code, input.token)
      : null;
    await ensureHeistReady(input.code);
    const loaded = await loadRoom(input.code);
    if (!loaded) return fail("room_not_found");
    const secrets = await loadSecrets(loaded.supabase, loaded.room.id);
    if (!secrets) return fail("heist_unavailable");
    const playerId = auth && auth.ok ? auth.playerId : null;
    return {
      ok: true,
      public: publicHeist(secrets),
      view: playerId ? playerHeistView(secrets, playerId) : null,
    };
  }

  const auth = await requirePlayer(input.code, input.token);
  if (!auth.ok) return fail(auth.error);

  if (input.action === "choose") {
    const choice =
      input.choice === "lie"
        ? "lie"
        : input.choice === "truth"
          ? "truth"
          : null;
    if (!choice) return fail("bad_choice");
    return mutate(input.code, auth.playerId, (state) =>
      chooseTruthOrLie(state, auth.playerId, choice as HeistChoice),
    );
  }
  if (input.action === "submit") {
    if (typeof input.codeText !== "string" || !input.codeText.trim()) {
      return fail("empty_answer");
    }
    return mutate(input.code, auth.playerId, (state) =>
      submitCode(state, auth.playerId, String(input.codeText)),
    );
  }
  if (input.action === "vote") {
    if (typeof input.targetId !== "string") return fail("player_not_found");
    return mutate(input.code, auth.playerId, (state) =>
      castVote(state, auth.playerId, String(input.targetId)),
    );
  }
  if (input.action === "leave") {
    return mutate(input.code, auth.playerId, (state) =>
      leaveWithLoot(state, auth.playerId),
    );
  }
  if (input.action === "stay") {
    return mutate(input.code, auth.playerId, (state) =>
      stayInHeist(state, auth.playerId),
    );
  }
  return fail("bad_phase");
}

export async function heistHostAction(input: {
  code: string;
  hostSecret?: string;
  phoneToken?: string;
  action: string;
}): Promise<Ok | Fail> {
  const auth = await requireHostOrPhone(input.code, {
    hostSecret: input.hostSecret,
    phoneToken: input.phoneToken,
  });
  if (!auth.ok) return fail(auth.error);
  if (!isHeistFeatureEnabled()) {
    await silenceDisabledHeist(input.code);
    return { ok: true, skipped: true };
  }
  if (input.action === "ensure" || input.action === "tick") {
    return ensureHeistReady(input.code);
  }
  if (input.action === "resolve_vote") {
    return mutate(input.code, null, (state) => resolveVote(state));
  }
  if (input.action === "finish_choice") {
    return mutate(input.code, null, (state) => finishChoice(state));
  }
  return fail("bad_phase");
}

export async function writeSetupPublic(
  roomId: string,
  mode: HeistMode,
): Promise<void> {
  if (!isHeistFeatureEnabled()) return;
  const supabase = getServiceSupabase();
  await supabase.from("heist_public").upsert({
    room_id: roomId,
    payload: setupPublic(mode),
    updated_at: new Date().toISOString(),
  });
}
