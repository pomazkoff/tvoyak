"use client";

import { useEffect, useRef, useState } from "react";
import type { BoardCell } from "@/components/game/board";
import {
  CLOCK_MAX_ATTEMPTS,
  clockDueAt,
  clockKey,
  clockRetryDelay,
} from "@/lib/game/clock";
import { normalizeRoomCode } from "@/lib/rooms/codes";
import {
  getBrowserSupabase,
  getSupabaseMode,
  isProxyMode,
  isSupabaseConfigured,
} from "@/lib/supabase/browser";
import { matchPollDelay } from "@/lib/supabase/mode";
import type { EffectRow, SurpriseRow } from "@/lib/game/surprises";
import type { CatBagPublic, CatBagStroke } from "@/lib/game/cat-bag";
import type { HeistPublic } from "@/lib/game/heist";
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
      /** Сюрпризы партии (открытые клетки-сюрпризы). */
      surprises: SurpriseRow[];
      /** Действующие эффекты сюрпризов. */
      effects: EffectRow[];
      catBag: CatBagPublic | null;
      catBagStrokes: CatBagStroke[];
      /** Публичный снимок «Ограбления». null — раунда нет или нет миграции. */
      heist: HeistPublic | null;
      /** Состояние «Ведущего-злодея». null — режим выключен или миграции нет. */
      villain: VillainPublicState | null;
    };

const gameColumns =
  "room_id, version, phase, round, current_question_id, buzz_winner_player_id, chooser_player_id, deadline, revealed_answer, updated_at";

const roomColumns =
  "id, code, status, host_mode, host_starts_media, host_phone, host_voice, surprises, created_at";

const roomTogetherColumns =
  "play_mode, team_score, team_streak, team_best_streak, team_correct, team_played, team_record";

/** Попросить все открытые экраны партии перечитать состояние сейчас. */
export function requestMatchReload(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(MATCH_RELOAD_EVENT));
}

const MATCH_RELOAD_EVENT = "tvoyak:match-reload";
/** Опрос, пока предыдущий ещё идёт дольше этого, не копим. */
const POLL_STUCK_MS = 8000;

export function useMatch(code: string): MatchState {
  const [state, setState] = useState<MatchState>({ status: "loading" });
  const reloadRef = useRef<(() => Promise<void>) | null>(null);

  useEffect(() => {
    const normalized = normalizeRoomCode(code);
    if (!normalized || !isSupabaseConfigured()) return;

    const supabase = getBrowserSupabase();
    let cancelled = false;
    let channel: ReturnType<typeof supabase.channel> | null = null;
    let roomId: string | null = null;
    // Ответы могут прийти не по порядку: применяем только самый свежий
    // запрос и никогда не откатываем версию партии назад.
    let requested = 0;
    let applied = 0;
    let shownVersion = -1;
    let ready = false;
    let lastFingerprint = "";
    // Realtime подписан и живой. Пока нет — опрос идёт чаще.
    let live = false;

    async function readRoom(): Promise<RoomRow | null | "error"> {
      // host_label и колонки «Вместе» появляются миграциями. Нет колонки —
      // PostgREST отвергает весь select, поэтому пробуем наборы от полного
      // к старому. Старая база остаётся соревновательной и без имени ведущего.
      const selects = [
        `${roomColumns}, cat_bag, heist_mode, villain, host_label, ${roomTogetherColumns}`,
        // В проде нет host_label: новые колонки читаем и без неё.
        `${roomColumns}, cat_bag, heist_mode, villain, ${roomTogetherColumns}`,
        `${roomColumns}, cat_bag, heist_mode, host_label, ${roomTogetherColumns}`,
        `${roomColumns}, cat_bag, heist_mode, ${roomTogetherColumns}`,
        `${roomColumns}, cat_bag, host_label, ${roomTogetherColumns}`,
        `${roomColumns}, cat_bag, ${roomTogetherColumns}`,
        `${roomColumns}, heist_mode, ${roomTogetherColumns}`,
        `${roomColumns}, host_label, ${roomTogetherColumns}`,
        `${roomColumns}, ${roomTogetherColumns}`,
        `${roomColumns}, host_label`,
        roomColumns,
      ];
      let failed = false;
      for (const columns of selects) {
        const result = await supabase
          .from("rooms")
          .select(columns)
          .eq("code", normalized)
          .maybeSingle();
        if (!result.error) return (result.data as RoomRow | null) ?? null;
        failed = true;
      }
      return failed ? "error" : null;
    }

    async function load(room: RoomRow) {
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
        supabase
          .from("room_surprises")
          .select(
            "id, question_id, round, opener_player_id, effect, status, outcome, created_at",
          )
          .eq("room_id", room.id)
          .order("created_at", { ascending: true }),
        supabase
          .from("room_effects")
          .select("id, player_id, effect, question_id, status")
          .eq("room_id", room.id)
          .eq("status", "active")
          .order("created_at", { ascending: true }),
        supabase
          .from("cat_bag_runs")
          .select("public_state")
          .eq("room_id", room.id)
          .maybeSingle(),
        supabase
          .from("cat_bag_strokes")
          .select("seq, points")
          .eq("room_id", room.id)
          .order("seq", { ascending: true }),
        supabase
          .from("heist_public")
          .select("payload")
          .eq("room_id", room.id)
          .maybeSingle(),
        supabase
          .from("room_villain")
          .select(
            "line, line_seq, event, curse, rule, llm_calls, questions_played",
          )
          .eq("room_id", room.id)
          .maybeSingle(),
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
        players: (playersResult.data ?? []) as PlayerRow[],
        game: gameResult.data as GameRow,
        board: (boardResult.data ?? []) as BoardCell[],
        buzzes: (buzzResult.data ?? []) as BuzzMark[],
        // Таблиц сюрпризов может не быть на старой базе — тогда пусто.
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
        heist: heistResult.error
          ? null
          : ((heistResult.data?.payload as HeistPublic | undefined) ?? null),
        villain:
          room.villain === true && !villainResult.error
            ? parseVillainState(villainResult.data)
            : null,
      };
    }

    // Каждый раз перечитываем и комнату (статус, режим ведущего, «трек
    // включает ведущий»), и партию целиком.
    async function refresh() {
      const ticket = ++requested;
      const room = await readRoom();
      if (cancelled) return;
      if (room === "error" || room === null) {
        if (!ready && ticket > applied) {
          applied = ticket;
          setState(
            room === null
              ? { status: "missing" }
              : { status: "error", message: "Не удалось прочитать комнату." },
          );
        }
        return;
      }
      let snapshot: Awaited<ReturnType<typeof load>>;
      try {
        snapshot = await load(room);
      } catch {
        if (!cancelled && !ready && ticket > applied) {
          applied = ticket;
          setState({
            status: "error",
            message: "Не удалось загрузить партию.",
          });
        }
        return;
      }
      if (cancelled || ticket < applied) return;
      if (snapshot.game.version < shownVersion) return;
      applied = ticket;
      shownVersion = snapshot.game.version;
      ready = true;
      // Опрос каждые 3 с: без изменений не перерисовываем экраны.
      const fingerprint = JSON.stringify([room, snapshot]);
      if (fingerprint === lastFingerprint) return;
      lastFingerprint = fingerprint;
      setState({ status: "ready", room, ...snapshot });
      if (!roomId) {
        roomId = room.id;
        // Через прокси вебсокет не пройдёт: остаёмся на частом опросе.
        if (!isProxyMode()) subscribe(room.id);
      }
    }

    function subscribe(id: string) {
      const onChange = () => void refresh().catch(() => undefined);
      const nextChannel = supabase.channel(`match:${id}`);
      for (const table of [
        "players",
        "game_states",
        "buzzes",
        "room_surprises",
        "room_effects",
        "cat_bag_runs",
        "cat_bag_strokes",
        "heist_public",
        "room_villain",
      ]) {
        nextChannel.on(
          "postgres_changes",
          { event: "*", schema: "public", table, filter: `room_id=eq.${id}` },
          onChange,
        );
      }
      nextChannel.on(
        "postgres_changes",
        { event: "*", schema: "public", table: "rooms", filter: `id=eq.${id}` },
        onChange,
      );
      // После переподключения сокета могли пропустить события — перечитываем.
      nextChannel.subscribe((status) => {
        live = status === "SUBSCRIBED";
        if (live) onChange();
      });
      if (cancelled) void supabase.removeChannel(nextChannel);
      else channel = nextChannel;
    }

    reloadRef.current = refresh;
    // Режим (напрямую или через прокси) выбирается до первого чтения.
    void getSupabaseMode()
      .then(() => refresh())
      .catch(() => undefined);

    // Страховка, если realtime не доставил событие или сокет уснул; без
    // realtime это основной способ узнать о ходах.
    let poll: ReturnType<typeof setTimeout> | undefined;
    let polling = 0;
    const schedule = () => {
      poll = setTimeout(
        () => {
          if (cancelled) return;
          // Медленная сеть: не наслаиваем опросы друг на друга.
          if (!polling || Date.now() - polling > POLL_STUCK_MS) {
            polling = Date.now();
            void refresh()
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
      if (poll) clearTimeout(poll);
      window.removeEventListener(MATCH_RELOAD_EVENT, onRequest);
      window.removeEventListener("focus", onRequest);
      window.removeEventListener("online", onRequest);
      document.removeEventListener("visibilitychange", onWake);
      reloadRef.current = null;
      if (channel) void supabase.removeChannel(channel);
    };
  }, [code]);

  // Серверные сроки: когда локальный таймер дошёл до нуля, просим сервер
  // сдвинуть партию (advance_clock идемпотентна и сверяет версию), потом
  // перечитываем состояние. Пока версия та же — повторяем с растущей паузой:
  // это спасает от сна вкладки, потерянного realtime и расхождения часов.
  const clockGame = state.status === "ready" ? state.game : null;
  const clockId = clockGame ? clockKey(clockGame) : null;
  const clockMode = state.status === "ready" ? state.room.host_mode : undefined;
  const clockDue = clockGame ? clockDueAt(clockGame, clockMode) : null;
  const clockVersion = clockGame?.version ?? null;
  useEffect(() => {
    if (clockId === null || clockDue === null || clockVersion === null) return;
    const normalized = normalizeRoomCode(code);
    if (!normalized || !isSupabaseConfigured()) return;
    const heistClock = clockId.includes(":heist");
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

  // Финал у бота: сервер проверяет ответы сам (fuzzy + LLM), даже если
  // телевизор закрыт. Просим об этом один раз на версию партии.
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
    // Небольшой разброс, чтобы все телефоны не стучались разом.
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
