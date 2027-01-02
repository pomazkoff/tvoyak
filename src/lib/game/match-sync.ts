import { isHeistFeatureEnabled } from "@/lib/game/heist";

/** Разбор ошибок PostgREST и склейка частых обновлений партии. */

export const SCHEMA_ERROR_CODES = new Set([
  "42703",
  "42883",
  "42P01",
  "PGRST202",
  "PGRST204",
  "PGRST205",
]);

export function isSchemaError(
  error: { code?: string; message?: string } | null | undefined,
): boolean {
  if (!error) return false;
  if (error.code && SCHEMA_ERROR_CODES.has(error.code)) return true;
  const message = (error.message ?? "").toLowerCase();
  return (
    message.includes("does not exist") ||
    message.includes("could not find") ||
    message.includes("schema cache")
  );
}

export function isMissingRpc(
  error: { code?: string; message?: string } | null | undefined,
): boolean {
  if (!error) return false;
  return (
    error.code === "PGRST202" ||
    error.code === "42883" ||
    (error.message ?? "").toLowerCase().includes("match_snapshot")
  );
}

/** Склеивает пачку realtime-событий в один refresh. */
export function createDebounced(
  fn: () => void,
  waitMs: number,
): { trigger: () => void; cancel: () => void } {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return {
    trigger() {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        timer = undefined;
        fn();
      }, waitMs);
    },
    cancel() {
      if (timer) clearTimeout(timer);
      timer = undefined;
    },
  };
}

export const MATCH_TABLES_CORE = [
  "players",
  "game_states",
  "buzzes",
  "room_surprises",
  "room_effects",
] as const;

export function matchTablesForRoom(room: {
  cat_bag?: boolean | null;
  heist_mode?: string | null;
  villain?: boolean | null;
}): string[] {
  const tables: string[] = [...MATCH_TABLES_CORE];
  if (room.cat_bag === true) {
    tables.push("cat_bag_runs", "cat_bag_strokes");
  }
  if (isHeistFeatureEnabled() && room.heist_mode && room.heist_mode !== "off") {
    tables.push("heist_public");
  }
  if (room.villain === true) {
    tables.push("room_villain");
  }
  return tables;
}
