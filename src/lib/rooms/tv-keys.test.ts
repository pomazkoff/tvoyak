import { describe, expect, it } from "vitest";
import { tvRemoteAction } from "./tv-keys";

describe("пульт телевизора", () => {
  it("читает цифры из key, code и keyCode", () => {
    expect(tvRemoteAction({ key: "7" })).toEqual({ type: "digit", digit: "7" });
    expect(tvRemoteAction({ key: "Unidentified", code: "Digit3" })).toEqual({
      type: "digit",
      digit: "3",
    });
    expect(tvRemoteAction({ key: "Unidentified", keyCode: 52 })).toEqual({
      type: "digit",
      digit: "4",
    });
    expect(tvRemoteAction({ which: 101 })).toEqual({
      type: "digit",
      digit: "5",
    });
  });

  it("стрелки, Enter и Backspace", () => {
    expect(tvRemoteAction({ keyCode: 37 })).toEqual({
      type: "arrow",
      key: "ArrowLeft",
    });
    expect(tvRemoteAction({ key: "Enter" })).toEqual({ type: "enter" });
    expect(tvRemoteAction({ keyCode: 8 })).toEqual({ type: "backspace" });
  });
});
