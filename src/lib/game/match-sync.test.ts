import { describe, expect, it, vi } from "vitest";
import {
  createDebounced,
  isMissingRpc,
  isSchemaError,
  matchTablesForRoom,
} from "./match-sync";

describe("ошибки схемы и сети", () => {
  it("42703 и отсутствие RPC — схема, не сеть", () => {
    expect(isSchemaError({ code: "42703" })).toBe(true);
    expect(isSchemaError({ code: "PGRST204" })).toBe(true);
    expect(isMissingRpc({ code: "PGRST202" })).toBe(true);
    expect(isSchemaError({ message: "Failed to fetch" })).toBe(false);
    expect(isSchemaError(null)).toBe(false);
  });
});

describe("таблицы подписки", () => {
  it("не слушает выключенные режимы", () => {
    expect(matchTablesForRoom({})).toEqual([
      "players",
      "game_states",
      "buzzes",
      "room_surprises",
      "room_effects",
    ]);
    expect(
      matchTablesForRoom({
        cat_bag: true,
        heist_mode: "final",
        villain: true,
      }),
    ).not.toContain("heist_public");
  });

  it("слушает heist_public только при включённом флаге", () => {
    vi.stubEnv("NEXT_PUBLIC_HEIST_ENABLED", "1");
    expect(
      matchTablesForRoom({
        cat_bag: true,
        heist_mode: "final",
        villain: true,
      }),
    ).toContain("heist_public");
    vi.unstubAllEnvs();
  });
});

describe("debounce", () => {
  it("схлопывает пачку вызовов", async () => {
    vi.useFakeTimers();
    const fn = vi.fn();
    const debounced = createDebounced(fn, 50);
    debounced.trigger();
    debounced.trigger();
    debounced.trigger();
    expect(fn).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(50);
    expect(fn).toHaveBeenCalledTimes(1);
    debounced.cancel();
    vi.useRealTimers();
  });
});
