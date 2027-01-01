export type GamePreview = {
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

/** Если refresh висит дольше этого, следующий может стартовать параллельно. */
export const REFRESH_STALE_MS = 1200;
/** Сторож: если refresh не завершился, сами запускаем новый. */
export const REFRESH_WATCHDOG_MS = 3000;
/** Баннер, если известная версия так и не догнала показанную. */
export const MATCH_LAG_MS = 800;

/** Устаревший снимок всё ещё отстаёт от уже известной версии — нужен повтор. */
export function shouldRetryStaleSnapshot(
  snapshotVersion: number,
  shownVersion: number,
  knownVersion: number,
): boolean {
  return snapshotVersion < shownVersion && snapshotVersion < knownVersion;
}

/** Превью фазы не включает баннер: его показывает только таймер отставания. */
export function previewReconnecting(previous: boolean): boolean {
  return previous;
}

export const MATCH_RETRY_BASE_MS = 400;
export const MATCH_RETRY_MAX_MS = 4000;

/** Пауза после серии неудачных refresh: 0.4 → 0.8 → 1.6 → потолок 4 с, плюс джиттер. */
export function refreshRetryDelay(
  attempt: number,
  random: () => number = Math.random,
): number {
  const exp = Math.min(
    MATCH_RETRY_MAX_MS,
    MATCH_RETRY_BASE_MS * 2 ** Math.max(0, attempt),
  );
  return exp + Math.floor(random() * 120);
}

export function parseGamePayload(value: unknown): GamePreview | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  if (typeof row.version !== "number" || typeof row.phase !== "string") {
    return null;
  }
  return {
    room_id: typeof row.room_id === "string" ? row.room_id : "",
    version: row.version,
    phase: row.phase,
    round: typeof row.round === "number" ? row.round : 0,
    current_question_id:
      typeof row.current_question_id === "string"
        ? row.current_question_id
        : null,
    buzz_winner_player_id:
      typeof row.buzz_winner_player_id === "string"
        ? row.buzz_winner_player_id
        : null,
    chooser_player_id:
      typeof row.chooser_player_id === "string" ? row.chooser_player_id : null,
    deadline: typeof row.deadline === "string" ? row.deadline : null,
    revealed_answer:
      typeof row.revealed_answer === "string" ? row.revealed_answer : null,
    updated_at: typeof row.updated_at === "string" ? row.updated_at : null,
  };
}

export function isLagging(
  shownVersion: number,
  knownVersion: number,
  lagSince: number | null,
  now: number,
  lagMs = MATCH_LAG_MS,
): boolean {
  if (knownVersion <= shownVersion) return false;
  if (lagSince === null) return false;
  return now - lagSince >= lagMs;
}

/**
 * Не даёт одному зависшему refresh заблокировать следующие.
 * Свежий in-flight склеивается, протухший — нет.
 */
export function createRefreshGate(staleMs = REFRESH_STALE_MS) {
  let inFlight = 0;
  let startedAt = 0;
  let queued = false;
  let seq = 0;

  return {
    begin(now = Date.now()): number | null {
      if (inFlight > 0 && now - startedAt < staleMs) {
        queued = true;
        return null;
      }
      inFlight += 1;
      startedAt = now;
      queued = false;
      seq += 1;
      return seq;
    },
    end(ticket: number): boolean {
      inFlight = Math.max(0, inFlight - 1);
      if (ticket !== seq) return false;
      if (!queued) return false;
      queued = false;
      return true;
    },
    get busy() {
      return inFlight > 0;
    },
  };
}
