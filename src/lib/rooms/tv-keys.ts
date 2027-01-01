/** Клавиши пульта старых ТВ: key, code, keyCode и which. */

export type TvRemoteAction =
  | { type: "digit"; digit: string }
  | { type: "arrow"; key: "ArrowLeft" | "ArrowRight" | "ArrowUp" | "ArrowDown" }
  | { type: "enter" }
  | { type: "backspace" };

const DIGIT_KEYS = new Set(["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"]);

export function tvRemoteAction(event: {
  key?: string;
  code?: string;
  keyCode?: number;
  which?: number;
}): TvRemoteAction | null {
  const key = event.key ?? "";
  if (DIGIT_KEYS.has(key)) return { type: "digit", digit: key };
  if (key.startsWith("Arrow")) {
    if (
      key === "ArrowLeft" ||
      key === "ArrowRight" ||
      key === "ArrowUp" ||
      key === "ArrowDown"
    ) {
      return { type: "arrow", key };
    }
  }
  if (key === "Enter" || key === "OK") return { type: "enter" };
  if (key === "Backspace" || key === "Delete" || key === "BrowserBack") {
    return { type: "backspace" };
  }

  const code = event.code ?? "";
  if (/^Digit[0-9]$/.test(code)) return { type: "digit", digit: code.slice(5) };
  if (/^Numpad[0-9]$/.test(code)) return { type: "digit", digit: code.slice(6) };
  if (code === "Enter" || code === "NumpadEnter") return { type: "enter" };
  if (code === "Backspace") return { type: "backspace" };
  if (
    code === "ArrowLeft" ||
    code === "ArrowRight" ||
    code === "ArrowUp" ||
    code === "ArrowDown"
  ) {
    return { type: "arrow", key: code };
  }

  const keyCode = event.keyCode || event.which || 0;
  if (keyCode >= 48 && keyCode <= 57) {
    return { type: "digit", digit: String(keyCode - 48) };
  }
  if (keyCode >= 96 && keyCode <= 105) {
    return { type: "digit", digit: String(keyCode - 96) };
  }
  if (keyCode === 13) return { type: "enter" };
  if (keyCode === 8 || keyCode === 46) return { type: "backspace" };
  if (keyCode === 37) return { type: "arrow", key: "ArrowLeft" };
  if (keyCode === 38) return { type: "arrow", key: "ArrowUp" };
  if (keyCode === 39) return { type: "arrow", key: "ArrowRight" };
  if (keyCode === 40) return { type: "arrow", key: "ArrowDown" };
  return null;
}
