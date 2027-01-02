import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const hostScreen = readFileSync("src/components/host-screen.tsx", "utf8");
const hostPhone = readFileSync("src/components/host-phone-screen.tsx", "utf8");
const playScreen = readFileSync("src/components/play-screen.tsx", "utf8");
const heistUi = readFileSync("src/components/game/heist.tsx", "utf8");
const hostRoute = readFileSync("src/app/api/host/heist/route.ts", "utf8");
const playRoute = readFileSync("src/app/api/play/heist/route.ts", "utf8");
const turn = readFileSync("src/lib/game/turn.ts", "utf8");
const server = readFileSync("src/lib/game/heist-server.ts", "utf8");
const match = readFileSync("src/components/game/use-match.ts", "utf8");

describe("флаг ограбления прячет режим с прода", () => {
  it("экраны ведущего показывают выбор только при включённом флаге", () => {
    expect(hostScreen).toContain("isHeistFeatureEnabled()");
    expect(hostScreen).toContain("effectiveHeistMode");
    expect(hostPhone).toContain("isHeistFeatureEnabled()");
    expect(hostPhone).toContain("effectiveHeistMode");
    expect(heistUi).toContain("isHeistFeatureEnabled() && isHeistPhase(phase)");
  });

  it("телефон игрока не рисует сейф, пока флаг выключен", () => {
    expect(playScreen).toContain("isHeistMatch(game.phase)");
    expect(playScreen).toContain("isHeistFeatureEnabled()");
    expect(playScreen).toContain("isHeistPhase(game.phase)");
  });

  it("API отвергает любой режим кроме off и не стартует сейф", () => {
    expect(hostRoute).toContain('!isHeistFeatureEnabled() && mode !== "off"');
    expect(hostRoute).toContain("silenceDisabledHeist");
    expect(playRoute).toContain("silenceDisabledHeist");
    expect(server).toContain("effectiveHeistMode");
    expect(server).toContain("if (!isHeistFeatureEnabled()) return;");
  });

  it("ход партии глушит сохранённый heist_mode до SQL", () => {
    expect(turn).toContain("silenceDisabledHeist");
    expect(turn.indexOf("silenceDisabledHeist")).toBeLessThan(
      turn.indexOf('callRpc("start_game"'),
    );
    expect(turn.indexOf("silenceDisabledHeist")).toBeLessThan(
      turn.indexOf('callRpc("advance_clock"'),
    );
    expect(match).toContain('action: "silence"');
    expect(match).toContain("isHeistFeatureEnabled()");
  });
});
