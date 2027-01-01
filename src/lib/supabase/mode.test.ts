import { describe, expect, it } from "vitest";
import {
  matchPollDelay,
  overrideFromSearch,
  parseMode,
  pickMode,
  probeDirect,
  toProxyUrl,
} from "@/lib/supabase/mode";

const SB = "https://abc.supabase.co";

describe("выбор режима Supabase", () => {
  it("читает только известные режимы", () => {
    expect(parseMode("proxy")).toBe("proxy");
    expect(parseMode("direct")).toBe("direct");
    expect(parseMode("PROXY")).toBeNull();
    expect(parseMode(null)).toBeNull();
  });

  it("берёт ручной выбор из адреса", () => {
    expect(overrideFromSearch("?sb=proxy")).toBe("proxy");
    expect(overrideFromSearch("?code=ABCD&sb=direct")).toBe("direct");
    expect(overrideFromSearch("?sb=auto")).toBe("clear");
    expect(overrideFromSearch("?sb=oops")).toBeNull();
    expect(overrideFromSearch("")).toBeNull();
  });

  it("ручной выбор важнее запомненной пробы, без них — проба", () => {
    expect(pickMode("proxy", "direct")).toBe("proxy");
    expect(pickMode(null, "proxy")).toBe("proxy");
    expect(pickMode(null, null)).toBe("probe");
  });

  it("переписывает только адреса Supabase", () => {
    const origin = "https://tvoyak.ru";
    expect(
      toProxyUrl(`${SB}/rest/v1/rooms?select=id&code=eq.ABCD`, SB, origin),
    ).toBe("https://tvoyak.ru/sb/rest/v1/rooms?select=id&code=eq.ABCD");
    expect(toProxyUrl(`${SB}/auth/v1/user`, `${SB}/`, origin)).toBe(
      "https://tvoyak.ru/sb/auth/v1/user",
    );
    expect(toProxyUrl("https://abc.supabase.com/x", SB, origin)).toBe(
      "https://abc.supabase.com/x",
    );
    expect(toProxyUrl("https://example.org/a", SB, origin)).toBe(
      "https://example.org/a",
    );
  });
});

describe("проба прямого доступа", () => {
  it("любой ответ — доступно", async () => {
    const ok = await probeDirect(
      SB,
      async () => new Response(null, { status: 401 }),
    );
    expect(ok).toBe(true);
  });

  it("сетевая ошибка — недоступно", async () => {
    const ok = await probeDirect(SB, async () => {
      throw new TypeError("Failed to fetch");
    });
    expect(ok).toBe(false);
  });

  it("зависание обрывается по таймауту", async () => {
    const started = Date.now();
    const ok = await probeDirect(
      SB,
      (_input, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () =>
            reject(new DOMException("aborted", "AbortError")),
          );
        }),
      50,
    );
    expect(ok).toBe(false);
    expect(Date.now() - started).toBeLessThan(1000);
  });

  it("стучится в health без ключа", async () => {
    let seen = "";
    await probeDirect(`${SB}/`, async (input) => {
      seen = String(input);
      return new Response(null);
    });
    expect(seen).toBe(`${SB}/auth/v1/health`);
  });
});

describe("частота опроса партии", () => {
  it("с realtime редкая страховка, без него чаще, в фоне реже", () => {
    expect(matchPollDelay(true, false)).toBe(8000);
    expect(matchPollDelay(true, true)).toBe(8000);
    expect(matchPollDelay(false, false)).toBe(1500);
    expect(matchPollDelay(false, true)).toBe(5000);
  });
});
