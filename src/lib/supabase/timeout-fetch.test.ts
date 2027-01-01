import { describe, expect, it } from "vitest";
import { fetchWithTimeout, timeoutForRequest } from "./timeout-fetch";

describe("тайм-аут запросов", () => {
  it("чтение короче записи", () => {
    expect(timeoutForRequest("https://x", { method: "GET" })).toBe(5000);
    expect(timeoutForRequest("https://x", { method: "POST" })).toBe(8000);
    expect(
      timeoutForRequest("https://x/rest/v1/rpc/match_snapshot", {
        method: "POST",
      }),
    ).toBe(5000);
  });

  it("обрывает зависший fetch через AbortController", async () => {
    const started = Date.now();
    await expect(
      fetchWithTimeout(
        (_input, init) =>
          new Promise((_resolve, reject) => {
            init?.signal?.addEventListener("abort", () =>
              reject(new DOMException("aborted", "AbortError")),
            );
          }),
        "https://example.test",
        undefined,
        40,
      ),
    ).rejects.toMatchObject({ name: "AbortError" });
    expect(Date.now() - started).toBeLessThan(500);
  });

  it("обрывает зависшее тело ответа", async () => {
    const started = Date.now();
    const stalled = new ReadableStream({
      start(controller) {
        controller.enqueue(new TextEncoder().encode("{"));
      },
    });
    await expect(
      fetchWithTimeout(
        async () =>
          new Response(stalled, {
            status: 200,
            headers: { "Content-Type": "application/json" },
          }),
        "https://example.test",
        undefined,
        40,
      ),
    ).rejects.toMatchObject({ name: "AbortError" });
    expect(Date.now() - started).toBeLessThan(500);
  });
});
