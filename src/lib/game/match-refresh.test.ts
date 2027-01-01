import { describe, expect, it } from "vitest";
import {
  createRefreshGate,
  isLagging,
  parseGamePayload,
  previewReconnecting,
  refreshRetryDelay,
  shouldRetryStaleSnapshot,
} from "./match-refresh";

describe("refresh gate", () => {
  it("склеивает свежий in-flight и пускает новый после протухания", () => {
    const gate = createRefreshGate(1000);
    expect(gate.begin(0)).toBe(1);
    expect(gate.begin(200)).toBeNull();
    expect(gate.begin(1200)).toBe(2);
    expect(gate.end(1)).toBe(false);
    expect(gate.end(2)).toBe(false);
  });
});

describe("realtime payload", () => {
  it("читает версию хода", () => {
    expect(
      parseGamePayload({
        version: 4,
        phase: "question",
        round: 1,
        current_question_id: "q",
      })?.version,
    ).toBe(4);
    expect(parseGamePayload({ phase: "board" })).toBeNull();
  });
});

describe("баннер отставания", () => {
  it("включается только после порога", () => {
    expect(isLagging(3, 4, 1000, 1500)).toBe(false);
    expect(isLagging(3, 4, 1000, 1900)).toBe(true);
    expect(isLagging(4, 4, 1000, 5000)).toBe(false);
  });

  it("превью фазы не включает баннер само", () => {
    expect(previewReconnecting(false)).toBe(false);
    expect(previewReconnecting(true)).toBe(true);
  });
});

describe("устаревший снимок", () => {
  it("просит повтор, если версия ниже уже известной", () => {
    expect(shouldRetryStaleSnapshot(4, 5, 6)).toBe(true);
    expect(shouldRetryStaleSnapshot(5, 5, 6)).toBe(false);
    expect(shouldRetryStaleSnapshot(4, 5, 4)).toBe(false);
  });
});

describe("backoff повторов", () => {
  it("растёт до потолка 4 с", () => {
    expect(refreshRetryDelay(0, () => 0)).toBe(400);
    expect(refreshRetryDelay(1, () => 0)).toBe(800);
    expect(refreshRetryDelay(2, () => 0)).toBe(1600);
    expect(refreshRetryDelay(8, () => 0)).toBe(4000);
  });
});
