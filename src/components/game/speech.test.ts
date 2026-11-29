import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  PHRASE_GUARD_SLACK_MS,
  TTS_WAIT_MS,
  estimateSpeechMs,
  isSpeaking,
  resetSpeechForTests,
  speakRussian,
  stopSpeech,
} from "@/components/game/speech";

class FakeVoice {
  id = "";
  hidden = false;
  preload = "";
  isConnected = true;
  paused = true;
  duration = NaN;
  dataset: Record<string, string> = {};
  src = "";
  onplaying: (() => void) | null = null;
  onended: (() => void) | null = null;
  onerror: (() => void) | null = null;
  playImpl: () => Promise<void> = () => Promise.resolve();
  play = vi.fn(() => {
    const result = this.playImpl();
    return result.then(() => {
      this.paused = false;
      this.duration = 2;
      this.onplaying?.();
    });
  });
  pause = vi.fn(() => {
    this.paused = true;
  });
  removeAttribute(name: string) {
    if (name === "src") this.src = "";
  }
  /** Фраза доиграла. */
  end() {
    this.paused = true;
    this.onended?.();
  }
}

let voice: FakeVoice;
let fetchDelay: Record<string, number>;
let fetchFail: Set<string>;
let spoken: string[];
let synthSpoken: string[];

async function flush() {
  for (let i = 0; i < 6; i += 1) await Promise.resolve();
}

async function advance(ms: number) {
  await vi.advanceTimersByTimeAsync(ms);
  await flush();
}

beforeEach(() => {
  vi.useFakeTimers();
  voice = new FakeVoice();
  fetchDelay = {};
  fetchFail = new Set();
  spoken = [];
  synthSpoken = [];
  vi.stubGlobal("Audio", class {});
  vi.stubGlobal(
    "SpeechSynthesisUtterance",
    class {
      text: string;
      lang = "";
      rate = 1;
      onstart: (() => void) | null = null;
      onend: (() => void) | null = null;
      onerror: (() => void) | null = null;
      constructor(text: string) {
        this.text = text;
      }
    },
  );
  const synth = {
    cancel: vi.fn(),
    speak: vi.fn((u: { text: string }) => synthSpoken.push(u.text)),
  };
  vi.stubGlobal("window", {
    setTimeout: (fn: () => void, ms?: number) => setTimeout(fn, ms),
    clearTimeout: (id: ReturnType<typeof setTimeout>) => clearTimeout(id),
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    speechSynthesis: synth,
  });
  vi.stubGlobal("document", {
    createElement: () => voice,
    body: { appendChild: () => undefined },
  });
  vi.stubGlobal("URL", {
    createObjectURL: (blob: Blob & { text_?: string }) => `blob:${blob.text_}`,
    revokeObjectURL: () => undefined,
  });
  vi.stubGlobal(
    "fetch",
    vi.fn((_url: string, init: { body: string; signal?: AbortSignal }) => {
      const { text } = JSON.parse(init.body) as { text: string };
      return new Promise((resolve, reject) => {
        setTimeout(() => {
          if (init.signal?.aborted) return reject(new Error("aborted"));
          if (fetchFail.has(text))
            return resolve({ ok: false, status: 500 } as Response);
          const blob = Object.assign(new Blob([text]), { text_: text });
          resolve({ ok: true, blob: async () => blob } as unknown as Response);
        }, fetchDelay[text] ?? 300);
      });
    }),
  );
  // Что сейчас звучит из <audio>: текст фразы при каждом play().
  voice.play.mockImplementation(() => {
    spoken.push(voice.dataset.text ?? "");
    return voice.playImpl().then(() => {
      voice.paused = false;
      voice.duration = 2;
      voice.onplaying?.();
    });
  });
});

afterEach(() => {
  resetSpeechForTests();
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const auth = { code: "TEST", hostSecret: "s" };

describe("очередь голоса ведущего", () => {
  it("вторая фраза ждёт конца первой, а не обрывает её", async () => {
    const ends: string[] = [];
    speakRussian("Неверно.", () => ends.push("1"), auth);
    await advance(300);
    expect(spoken).toEqual(["Неверно."]);
    const pauses = voice.pause.mock.calls.length;
    speakRussian("Правильный ответ: Волга.", () => ends.push("2"), auth);
    await advance(400);
    expect(voice.pause.mock.calls.length).toBe(pauses);
    expect(voice.paused).toBe(false);
    expect(spoken).toEqual(["Неверно."]);
    voice.end();
    await advance(10);
    expect(ends).toEqual(["1"]);
    expect(spoken).toEqual(["Неверно.", "Правильный ответ: Волга."]);
    voice.end();
    await advance(10);
    expect(ends).toEqual(["1", "2"]);
    expect(isSpeaking()).toBe(false);
  });

  it("новый вопрос (interrupt) обрывает текущую фразу и очередь", async () => {
    const ends: string[] = [];
    speakRussian("Верно! Правильный ответ: Немо.", () => ends.push("v"), auth);
    speakRussian("Ещё фраза", () => ends.push("x"), auth);
    await advance(300);
    speakRussian("Новый вопрос?", () => ends.push("q"), auth, {
      interrupt: true,
    });
    await advance(300);
    expect(spoken.at(-1)).toBe("Новый вопрос?");
    expect(spoken).not.toContain("Ещё фраза");
    voice.end();
    await advance(10);
    expect(ends).toEqual(["q"]);
  });

  it("stopSpeech(tag) убирает только чтение вопроса, вердикт доигрывает", async () => {
    speakRussian("Вопрос?", undefined, auth, { tag: "question" });
    await advance(300);
    speakRussian("Неверно.", undefined, auth);
    stopSpeech("question");
    await advance(300);
    expect(spoken).toEqual(["Вопрос?", "Неверно."]);
    expect(isSpeaking()).toBe(true);
  });

  it("медленный синтез (до TTS_WAIT_MS) — всё равно Марина, не робот", async () => {
    fetchDelay["Длинный вопрос"] = TTS_WAIT_MS - 500;
    speakRussian("Длинный вопрос", undefined, auth);
    await advance(TTS_WAIT_MS);
    expect(synthSpoken).toEqual([]);
    expect(spoken).toEqual(["Длинный вопрос"]);
  });

  it("Марина не пришла совсем — говорит браузер, onEnd по сторожу", async () => {
    fetchFail.add("Фраза");
    const onEnd = vi.fn();
    speakRussian("Фраза", onEnd, auth);
    await advance(400);
    expect(synthSpoken).toEqual(["Фраза"]);
    // onend синтеза так и не пришёл (баг Chrome) — сторож завершает фразу.
    await advance(estimateSpeechMs("Фраза") * 1.6 + PHRASE_GUARD_SLACK_MS);
    expect(onEnd).toHaveBeenCalledTimes(1);
    expect(isSpeaking()).toBe(false);
  });

  it("ended не пришёл — сторож снимает «говорит», фон не глохнет навсегда", async () => {
    const onEnd = vi.fn();
    speakRussian("Зависшая фраза", onEnd, auth);
    await advance(300);
    expect(isSpeaking()).toBe(true);
    await advance(2000 + PHRASE_GUARD_SLACK_MS + 10);
    expect(isSpeaking()).toBe(false);
    expect(onEnd).toHaveBeenCalledTimes(1);
  });

  it("AbortError у play() — повтор той же фразы, без робота", async () => {
    let first = true;
    voice.playImpl = () => {
      if (first) {
        first = false;
        return Promise.reject(
          Object.assign(new Error("x"), { name: "AbortError" }),
        );
      }
      return Promise.resolve();
    };
    speakRussian("Повтор", undefined, auth);
    await advance(300);
    await advance(300);
    expect(spoken).toEqual(["Повтор", "Повтор"]);
    expect(synthSpoken).toEqual([]);
    expect(isSpeaking()).toBe(true);
  });

  it("onEnd вызывается ровно один раз", async () => {
    const onEnd = vi.fn();
    speakRussian("Раз", onEnd, auth);
    await advance(300);
    voice.end();
    voice.onended?.();
    await advance(10_000);
    expect(onEnd).toHaveBeenCalledTimes(1);
  });
});
