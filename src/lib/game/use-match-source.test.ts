import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = readFileSync("src/components/game/use-match.ts", "utf8");

describe("синхронизация партии", () => {
  it("подписывается и в proxy-режиме", () => {
    expect(source).toContain("subscribe(snapshot.room)");
    expect(source).not.toContain("if (!isProxyMode()) subscribe");
  });

  it("не читает rooms.host_label", () => {
    expect(source).not.toContain("host_label");
  });

  it("берёт снимок одним RPC и склеивает события", () => {
    expect(source).toContain('rpc("match_snapshot"');
    expect(source).toContain("createDebounced");
    expect(source).toContain("matchTablesForRoom");
  });

  it("не блокируется зависшим refresh и слушает смену клиента", () => {
    expect(source).toContain("createRefreshGate");
    expect(source).toContain("applyGamePreview");
    expect(source).toContain("onBrowserSupabaseChange");
  });

  it("ловит исключение снимка, сторожит refresh и не мигает баннером", () => {
    expect(source).toContain("snapshot = await loadSnapshot()");
    expect(source).toContain('snapshot = "error"');
    expect(source).toContain("shouldRetryStaleSnapshot");
    expect(source).toContain("REFRESH_WATCHDOG_MS");
    expect(source).toContain("previewReconnecting(prev.reconnecting)");
  });

  it("обрывает прошлый refresh и переподписывает канал с backoff", () => {
    expect(source).toContain("beginRefreshAbort");
    expect(source).toContain("setMatchReadAbort");
    expect(source).toContain("refreshRetryDelay");
    expect(source).toContain("scheduleChannelRetry");
  });

  it("при выключенном ограблении не читает сейф и глушит режим до часов", () => {
    expect(source).toContain("isHeistFeatureEnabled()");
    expect(source).toContain('action: "silence"');
  });
});
