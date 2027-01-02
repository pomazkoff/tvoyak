"use client";

import { useEffect, useRef, useState } from "react";
import type { BoardCell } from "@/components/game/board";
import {
  CLOCK_MAX_ATTEMPTS,
  clockDueAt,
  clockKey,
  clockRetryDelay,
} from "@/lib/game/clock";
import {
  createDebounced,
  isMissingRpc,
  isSchemaError,
  matchTablesForRoom,
} from "@/lib/game/match-sync";
import {
  MATCH_LAG_MS,
  REFRESH_WATCHDOG_MS,
  createRefreshGate,
  parseGamePayload,
  previewReconnecting,
  refreshRetryDelay,
  shouldRetryStaleSnapshot,
} from "@/lib/game/match-refresh";
import { normalizeRoomCode } from "@/lib/rooms/codes";
import {
  getBrowserSupabase,
  isSupabaseConfigured,
  onBrowserSupabaseChange,
  setMatchReadAbort,
} from "@/lib/supabase/browser";
import { MATCH_DEBOUNCE_MS, matchPollDelay } from "@/lib/supabase/mode";
import type { EffectRow, SurpriseRow } from "@/lib/game/surprises";
import type { CatBagPublic, CatBagStroke } from "@/lib/game/cat-bag";
import {
  isHeistFeatureEnabled,
  isHeistPhase,
  type HeistPublic,
} from "@/lib/game/heist";
import { parseVillainState, type VillainPublicState } from "@/lib/game/villain";
import type { PlayerRow, RoomRow } from "@/lib/supabase/types";

export type GameRow = {
  room_id: string;
  version: number;
  phase: string;
  round: number;
  current_question_id: string | null;
  buzz_winner_player_id: string | null;
  chooser_player_id: string | null;
  deadline: string | null;
  revealed_answer: string | null;
  updated_at: string | null;
};

export type BuzzMark = {
  question_id: string;
  player_id: string;
};

export type MatchState =
  | { status: "loading" }
  | { status: "invalid" }
  | { status: "unconfigured" }
  | { status: "missing" }
  | { status: "error"; message: string }
  | {
      status: "ready";
      room: RoomRow;
      players: PlayerRow[];
      game: GameRow;
      board: BoardCell[];
      buzzes: BuzzMark[];
      surprises: SurpriseRow[];
      effects: EffectRow[];
      catBag: CatBagPublic | null;
      catBagStrokes: CatBagStroke[];
      heist: HeistPublic | null;
      villain: VillainPublicState | null;
      reconnecting: boolean;
    };

const gameColumns =
  "room_id, version, phase, round, current_question_id, buzz_winner_player_id, chooser_player_id, deadline, revealed_answer, updated_at";

const roomColumns =
  "id, code, status, host_mode, host_starts_media, host_phone, host_voice, surprises, created_at";

const roomTogetherColumns =
  "play_mode, team_score, team_streak, team_best_streak, team_correct, team_played, team_record";

export function requestMatchReload(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(MATCH_RELOAD_EVENT));
}

const MATCH_RELOAD_EVENT = "tvoyak:match-reload";
const POLL_STUCK_MS = 8000;

type Snapshot = {
  room: RoomRow;
  players: PlayerRow[];
  game: GameRow;
  board: BoardCell[];
  buzzes: BuzzMark[];
  surprises: SurpriseRow[];
  effects: EffectRow[];
  catBag: CatBagPublic | null;
  catBagStrokes: CatBagStroke[];
  heist: HeistPublic | null;
  villain: VillainPublicState | null;
};

export function useMatch(code: string): MatchState {
  const [state, setState] = useState<MatchState>({ status: "loading" });
  const reloadRef = useRef<(() => Promise<void>) | null>(null);

  useEffect(() => {
    const normalized = normalizeRoomCode(code);
    if (!normalized || !isSupabaseConfigured()) return;

    let cancelled = false;
    let channel: { unsubscribe?: () => void } | null = null;
    let supabase = getBrowserSupabase();
    let roomId: string | null = null;
    let lastRoom: RoomRow | null = null;
    let roomSelect: string | null = null;
    let roomsDirty = true;
    let requested = 0;
    let applied = 0;
    let shownVersion = -1;
    let snapshotVersion = -1;
    let knownVersion = -1;
    let lagSince: number | null = null;
    let ready = false;
    let lastFingerprint = "";
    let live = false;
    const gate = createRefreshGate();
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    let lagTimer: ReturnType<typeof setTimeout> | undefined;
    let snapshotRpc: boolean | null = null;

    function markReconnect(on: boolean) {
      setState((prev) =>
        prev.status === "ready" ? { ...prev, reconnecting: on } : prev,
      );
    }

    function noteKnownVersion(version: number) {
      if (version > knownVersion) knownVersion = version;
      if (knownVersion > snapshotVersion) {
        if (lagSince === null) lagSince = Date.now();
        if (!lagTimer) {
          lagTimer = setTimeout(() => {
            lagTimer = undefined;
            if (!cancelled && knownVersion > snapshotVersion)
              markReconnect(true);
          }, MATCH_LAG_MS);
        }
      } else {
        lagSince = null;
        if (lagTimer) {
          clearTimeout(lagTimer);
          lagTimer = undefined;
        }
      }
    }

    function applyGamePreview(raw: unknown) {
      const game = parseGamePayload(raw);
      if (!game || game.version < shownVersion) return;
      noteKnownVersion(game.version);
      if (!ready) return;
      shownVersion = Math.max(shownVersion, game.version);
      setState((prev) =>
        prev.status === "ready"
          ? {
              ...prev,
              game: { ...prev.game, ...game },
              reconnecting: previewReconnecting(prev.reconnecting),
            }
          : prev,
      );
    }

    let refreshFails = 0;
    let refreshAbort: AbortController | null = null;
    function scheduleRetry() {
      if (cancelled || retryTimer) return;
      const delay = refreshRetryDelay(refreshFails);
      refreshFails += 1;
      retryTimer = setTimeout(() => {
        retryTimer = undefined;
        void refresh().catch(() => undefined);
      }, delay);
    }

    function beginRefreshAbort() {
      refreshAbort?.abort();
      refreshAbort = new AbortController();
      setMatchReadAbort(refreshAbort.signal);
    }

    async function readRoom(): Promise<RoomRow | null | "error"> {
      if (!roomsDirty && lastRoom) return lastRoom;
      const selects = [
        roomSelect,
        `${roomColumns}, cat_bag, heist_mode, villain, ${roomTogetherColumns}`,
        `${roomColumns}, cat_bag, heist_mode, ${roomTogetherColumns}`,
        `${roomColumns}, cat_bag, ${roomTogetherColumns}`,
        `${roomColumns}, heist_mode, ${roomTogetherColumns}`,
        `${roomColumns}, ${roomTogetherColumns}`,
        roomColumns,
      ].filter((columns, index, all): columns is string =>
        Boolean(columns && all.indexOf(columns) === index),
      );
      for (const columns of selects) {
        const result = await supabase
          .from("rooms")
          .select(columns)
          .eq("code", normalized)
          .maybeSingle();
        if (!result.error) {
          roomSelect = columns;
          lastRoom = (result.data as RoomRow | null) ?? null;
          roomsDirty = false;
          return lastRoom;
        }
        if (!isSchemaError(result.error)) return "error";
      }
      return "error";
    }

    async function loadFallback(room: RoomRow): Promise<Snapshot> {
      const wantCat = room.cat_bag === true;
      const wantHeist =
        isHeistFeatureEnabled() &&
        Boolean(room.heist_mode && room.heist_mode !== "off");
      const wantVillain = room.villain === true;
      const wantSurprises = room.surprises === true;
      const [
        playersResult,
        gameResult,
        boardResult,
        buzzResult,
        surpriseResult,
        effectResult,
        catBagResult,
        strokeResult,
        heistResult,
        villainResult,
      ] = await Promise.all([
        supabase
          .from("players")
          .select("id, nickname, role, score, joined_at, remote")
          .eq("room_id", room.id)
          .order("joined_at", { ascending: true }),
        supabase
          .from("game_states")
          .select(gameColumns)
          .eq("room_id", room.id)
          .single(),
        supabase
          .from("question_board")
          .select(
            "id, round, category, value, row_index, col_index, status, prompt, special, assigned_player_id, revealed_answer, kind, youtube_id, vk_url, rutube_url, image_url, audio_url, audio_fx, start_seconds, end_seconds, vk_start_seconds, vk_end_seconds, curtain, picture, picture_fx, reveal_seconds, opened_at, media_started_at, image_license, image_credit, image_page",
          )
          .eq("room_id", room.id),
        supabase
          .from("buzzes")
          .select("question_id, player_id")
          .eq("room_id", room.id),
        wantSurprises
          ? supabase
              .from("room_surprises")
              .select(
                "id, question_id, round, opener_player_id, effect, status, outcome, created_at",
              )
              .eq("room_id", room.id)
              .order("created_at", { ascending: true })
          : Promise.resolve({ data: [], error: null }),
        wantSurprises
          ? supabase
              .from("room_effects")
              .select("id, player_id, effect, question_id, status")
              .eq("room_id", room.id)
              .eq("status", "active")
              .order("created_at", { ascending: true })
          : Promise.resolve({ data: [], error: null }),
        wantCat
          ? supabase
              .from("cat_bag_runs")
              .select("public_state")
              .eq("room_id", room.id)
              .maybeSingle()
          : Promise.resolve({ data: null, error: null }),
        wantCat
          ? supabase
              .from("cat_bag_strokes")
              .select("seq, points")
              .eq("room_id", room.id)
              .order("seq", { ascending: true })
          : Promise.resolve({ data: [], error: null }),
        wantHeist
          ? supabase
              .from("heist_public")
              .select("payload")
              .eq("room_id", room.id)
              .maybeSingle()
          : Promise.resolve({ data: null, error: null }),
        wantVillain
          ? supabase
              .from("room_villain")
              .select(
                "line, line_seq, event, curse, rule, llm_calls, questions_played",
              )
              .eq("room_id", room.id)
              .maybeSingle()
          : Promise.resolve({ data: null, error: null }),
      ]);
      if (
        playersResult.error ||
        gameResult.error ||
        boardResult.error ||
        buzzResult.error
      ) {
        throw new Error("load");
      }
      return {
        room,
        players: (playersResult.data ?? []) as PlayerRow[],
        game: gameResult.data as GameRow,
        board: (boardResult.data ?? []) as BoardCell[],
        buzzes: (buzzResult.data ?? []) as BuzzMark[],
        surprises: surpriseResult.error
          ? []
          : ((surpriseResult.data ?? []) as SurpriseRow[]),
        effects: effectResult.error
          ? []
          : ((effectResult.data ?? []) as EffectRow[]),
        catBag: catBagResult.error
          ? null
          : ((catBagResult.data?.public_state as CatBagPublic | undefined) ??
            null),
        catBagStrokes: strokeResult.error
          ? []
          : ((strokeResult.data ?? []) as CatBagStroke[]),
        heist:
          !isHeistFeatureEnabled() || heistResult.error
            ? null
            : ((heistResult.data?.payload as HeistPublic | undefined) ?? null),
        villain:
          wantVillain && !villainResult.error
            ? parseVillainState(villainResult.data)
            : null,
      };
    }

    function parseSnapshot(data: unknown): Snapshot | "missing" | null {
      if (!data || typeof data !== "object") return null;
      const row = data as Record<string, unknown>;
      if (row.ok === false && row.error === "missing") return "missing";
      if (row.ok !== true || !row.room || !row.game) return null;
      const room = row.room as RoomRow;
      return {
        room,
        players: (Array.isArray(row.players) ? row.players : []) as PlayerRow[],
        game: row.game as GameRow,
        board: (Array.isArray(row.board) ? row.board : []) as BoardCell[],
        buzzes: (Array.isArray(row.buzzes) ? row.buzzes : []) as BuzzMark[],
        surprises: (Array.isArray(row.surprises)
          ? row.surprises
          : []) as SurpriseRow[],
        effects: (Array.isArray(row.effects) ? row.effects : []) as EffectRow[],
        catBag: (row.cat_bag as CatBagPublic | null) ?? null,
        catBagStrokes: (Array.isArray(row.cat_bag_strokes)
          ? row.cat_bag_strokes
          : []) as CatBagStroke[],
        heist: isHeistFeatureEnabled()
          ? ((row.heist as HeistPublic | null) ?? null)
          : null,
        villain: room.villain === true ? parseVillainState(row.villain) : null,
      };
    }

    async function loadSnapshot(): Promise<Snapshot | "missing" | "error"> {
      if (snapshotRpc !== false) {
        const rpc = await supabase.rpc("match_snapshot", {
          p_code: normalized,
        });
        if (!rpc.error) {
          snapshotRpc = true;
          const parsed = parseSnapshot(rpc.data);
          if (parsed === "missing") return "missing";
          if (parsed) return parsed;
          return "error";
        }
        if (isMissingRpc(rpc.error) || isSchemaError(rpc.error)) {
          snapshotRpc = false;
        } else {
          return "error";
        }
      }
      const room = await readRoom();
      if (room === "error") return "error";
      if (room === null) return "missing";
      try {
        return await loadFallback(room);
      } catch {
        return "error";
      }
    }

    let watchdog: ReturnType<typeof setTimeout> | undefined;
    function armWatchdog() {
      if (watchdog) clearTimeout(watchdog);
      watchdog = setTimeout(() => {
        watchdog = undefined;
        if (!cancelled) void refresh().catch(() => undefined);
      }, REFRESH_WATCHDOG_MS);
    }

    async function refresh() {
      const gateTicket = gate.begin();
      if (gateTicket === null) return;
      const ticket = ++requested;
      beginRefreshAbort();
      armWatchdog();
      try {
        let snapshot: Snapshot | "missing" | "error";
        try {
          snapshot = await loadSnapshot();
        } catch {
          snapshot = "error";
        }
        if (cancelled) return;
        if (snapshot === "missing" || snapshot === "error") {
          if (!ready && ticket > applied) {
            applied = ticket;
            setState(
              snapshot === "missing"
                ? { status: "missing" }
                : {
                    status: "error",
                    message: "Не удалось загрузить партию.",
                  },
            );
          } else if (ready) {
            markReconnect(true);
            scheduleRetry();
          }
          return;
        }
        if (ticket < applied) return;
        if (snapshot.game.version < shownVersion) {
          if (
            shouldRetryStaleSnapshot(
              snapshot.game.version,
              shownVersion,
              knownVersion,
            )
          ) {
            scheduleRetry();
          }
          return;
        }
        applied = ticket;
        shownVersion = snapshot.game.version;
        snapshotVersion = snapshot.game.version;
        noteKnownVersion(snapshot.game.version);
        ready = true;
        refreshFails = 0;
        lastRoom = snapshot.room;
        const fingerprint = JSON.stringify(snapshot);
        const lagging = knownVersion > snapshotVersion;
        if (fingerprint !== lastFingerprint) {
          lastFingerprint = fingerprint;
          setState({ status: "ready", reconnecting: lagging, ...snapshot });
        } else {
          markReconnect(lagging);
        }
        if (
          !isHeistFeatureEnabled() &&
          ((snapshot.room.heist_mode && snapshot.room.heist_mode !== "off") ||
            isHeistPhase(snapshot.game.phase))
        ) {
          void fetch("/api/play/heist", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "silence", code: normalized }),
          }).catch(() => undefined);
        }
        if (!roomId) {
          roomId = snapshot.room.id;
          subscribe(snapshot.room);
        }
        if (watchdog && snapshot.game.version >= knownVersion) {
          clearTimeout(watchdog);
          watchdog = undefined;
        }
      } finally {
        if (gate.end(gateTicket) && !cancelled) {
          void refresh().catch(() => undefined);
        }
      }
    }

    const debounced = createDebounced(() => {
      void refresh().catch(() => undefined);
    }, MATCH_DEBOUNCE_MS);

    function subscribe(room: RoomRow) {
      const onChange = () => debounced.trigger();
      const nextChannel = supabase.channel(`match:${room.id}`);
      for (const table of matchTablesForRoom(room)) {
        nextChannel.on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table,
            filter: `room_id=eq.${room.id}`,
          },
          (payload) => {
            if (table === "game_states") applyGamePreview(payload.new);
            onChange();
          },
        );
      }
      nextChannel.on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "rooms",
          filter: `id=eq.${room.id}`,
        },
        () => {
          roomsDirty = true;
          onChange();
        },
      );
      nextChannel.subscribe((status) => {
        live = status === "SUBSCRIBED";
        if (live) {
          channelFails = 0;
          if (knownVersion <= shownVersion) markReconnect(false);
          onChange();
          return;
        }
        if (
          status === "CHANNEL_ERROR" ||
          status === "TIMED_OUT" ||
          status === "CLOSED"
        ) {
          if (cancelled || switching) return;
          live = false;
          if (ready) markReconnect(true);
          void refresh().catch(() => undefined);
          scheduleChannelRetry();
        }
      });
      if (cancelled) void supabase.removeChannel(nextChannel);
      else channel = nextChannel;
    }

    let channelFails = 0;
    let channelTimer: ReturnType<typeof setTimeout> | undefined;
    function scheduleChannelRetry() {
      if (cancelled || channelTimer || !lastRoom) return;
      const delay = refreshRetryDelay(channelFails);
      channelFails += 1;
      channelTimer = setTimeout(() => {
        channelTimer = undefined;
        if (!cancelled) resubscribe();
      }, delay);
    }

    let switching = false;
    function resubscribe() {
      if (switching) return;
      switching = true;
      try {
        supabase = getBrowserSupabase();
        if (channel) {
          void supabase.removeChannel(channel as never);
          channel = null;
        }
        roomsDirty = true;
        if (lastRoom) subscribe(lastRoom);
        void refresh().catch(() => undefined);
      } finally {
        switching = false;
      }
    }

    reloadRef.current = refresh;
    const stopClientWatch = onBrowserSupabaseChange(() => {
      if (!cancelled) resubscribe();
    });
    void import("@/lib/supabase/browser")
      .then(({ getSupabaseMode }) => getSupabaseMode())
      .then(() => {
        supabase = getBrowserSupabase();
        return refresh();
      })
      .catch(() => undefined);

    let poll: ReturnType<typeof setTimeout> | undefined;
    let polling = 0;
    const schedule = () => {
      poll = setTimeout(
        () => {
          if (cancelled) return;
          if (!polling || Date.now() - polling > POLL_STUCK_MS) {
            polling = Date.now();
            void (async () => {
              if (live && ready && roomId && shownVersion >= 0) {
                const probe = await supabase
                  .from("game_states")
                  .select("version")
                  .eq("room_id", roomId)
                  .maybeSingle();
                const version = probe.data?.version;
                if (
                  !probe.error &&
                  typeof version === "number" &&
                  version <= snapshotVersion &&
                  knownVersion <= snapshotVersion
                ) {
                  return;
                }
                if (typeof version === "number") noteKnownVersion(version);
              }
              await refresh();
            })()
              .catch(() => undefined)
              .finally(() => {
                polling = 0;
              });
          }
          schedule();
        },
        matchPollDelay(live, document.visibilityState === "hidden"),
      );
    };
    schedule();
    const onWake = () => {
      if (document.visibilityState === "visible")
        void refresh().catch(() => undefined);
    };
    const onRequest = () => void refresh().catch(() => undefined);
    window.addEventListener(MATCH_RELOAD_EVENT, onRequest);
    window.addEventListener("focus", onRequest);
    window.addEventListener("online", onRequest);
    document.addEventListener("visibilitychange", onWake);

    return () => {
      cancelled = true;
      stopClientWatch();
      debounced.cancel();
      if (poll) clearTimeout(poll);
      if (retryTimer) clearTimeout(retryTimer);
      if (lagTimer) clearTimeout(lagTimer);
      if (watchdog) clearTimeout(watchdog);
      if (channelTimer) clearTimeout(channelTimer);
      refreshAbort?.abort();
      setMatchReadAbort(null);
      window.removeEventListener(MATCH_RELOAD_EVENT, onRequest);
      window.removeEventListener("focus", onRequest);
      window.removeEventListener("online", onRequest);
      document.removeEventListener("visibilitychange", onWake);
      reloadRef.current = null;
      if (channel) void supabase.removeChannel(channel as never);
    };
  }, [code]);

  const clockGame = state.status === "ready" ? state.game : null;
  const clockId = clockGame ? clockKey(clockGame) : null;
  const clockMode = state.status === "ready" ? state.room.host_mode : undefined;
  const clockDue = clockGame ? clockDueAt(clockGame, clockMode) : null;
  const clockVersion = clockGame?.version ?? null;
  useEffect(() => {
    if (clockId === null || clockDue === null || clockVersion === null) return;
    const normalized = normalizeRoomCode(code);
    if (!normalized || !isSupabaseConfigured()) return;
    const heistClock = isHeistFeatureEnabled() && clockId.includes(":heist");
    let attempt = 0;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    async function fire() {
      if (stopped) return;
      try {
        if (heistClock) {
          await fetch("/api/play/heist", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "tick", code: normalized }),
          });
        } else if (clockGame?.phase === "cat_bag") {
          await fetch("/api/play/cat-bag", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ code: normalized, action: "tick" }),
          });
        } else {
          if (!isHeistFeatureEnabled()) {
            await fetch("/api/play/heist", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ action: "silence", code: normalized }),
            });
          }
          await getBrowserSupabase().rpc("advance_clock", {
            p_code: normalized,
            p_version: clockVersion,
          });
        }
        await reloadRef.current?.();
      } catch {
        // Сеть мигнула — попробуем ещё раз.
      }
      if (stopped) return;
      attempt += 1;
      if (attempt < CLOCK_MAX_ATTEMPTS) {
        timer = setTimeout(() => void fire(), clockRetryDelay(attempt - 1));
      }
    }

    timer = setTimeout(() => void fire(), Math.max(0, clockDue - Date.now()));
    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
    };
  }, [clockId, clockDue, clockVersion, clockGame?.phase, code]);

  const settleVersion =
    clockGame &&
    clockMode === "bot" &&
    clockGame.phase === "judging" &&
    clockGame.round === 3
      ? clockGame.version
      : null;
  useEffect(() => {
    if (settleVersion === null) return;
    const normalized = normalizeRoomCode(code);
    if (!normalized) return;
    const timer = setTimeout(
      () => {
        void fetch("/api/play/settle", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ code: normalized }),
        })
          .catch(() => undefined)
          .finally(() => void reloadRef.current?.());
      },
      Math.floor(Math.random() * 1200),
    );
    return () => clearTimeout(timer);
  }, [settleVersion, code]);

  const normalized = normalizeRoomCode(code);
  if (!normalized) return { status: "invalid" };
  if (!isSupabaseConfigured()) return { status: "unconfigured" };
  return state;
}

export function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(timer);
  }, []);
  return now;
}

export function secondsLeft(
  deadline: string | null,
  now: number,
): number | null {
  if (!deadline) return null;
  return Math.max(0, Math.ceil((new Date(deadline).getTime() - now) / 1000));
}
