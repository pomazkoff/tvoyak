import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const speech = vi.hoisted(() => {
  let speaking = false;
  const listeners = new Set<() => void>();
  return {
    isSpeaking: () => speaking,
    subscribeSpeaking: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    setSpeaking(value: boolean) {
      speaking = value;
      for (const listener of listeners) listener();
    },
    reset() {
      speaking = false;
      listeners.clear();
    },
  };
});

vi.mock("@/components/game/speech", () => ({
  isSpeaking: speech.isSpeaking,
  subscribeSpeaking: speech.subscribeSpeaking,
}));

import {
  DEFAULT_MUSIC_VOLUME,
  QUESTION_VOLUME_FACTOR,
  attachBackgroundMusic,
  getMusicSnapshotForTests,
  resetBackgroundMusicForTests,
  setBackgroundMusicFlags,
} from "@/components/game/background-music";

type Listener = () => void;

class FakeAudio {
  id = "";
  hidden = false;
  preload = "";
  volume = 0;
  paused = true;
  src = "";
  dataset: Record<string, string> = {};
  parentNode: { removeChild: (node: FakeAudio) => void } | null;
  play = vi.fn(() => {
    this.paused = false;
    return Promise.resolve();
  });
  pause = vi.fn(() => {
    this.paused = true;
  });
  addEventListener() {
    return undefined;
  }
  constructor() {
    this.parentNode = {
      removeChild: () => {
        this.parentNode = null;
      },
    };
  }
}

let lastAudio: FakeAudio | null;
let visibility: DocumentVisibilityState;
let documentListeners: Record<string, Listener[]>;
let windowListeners: Record<string, Listener[]>;

function emit(target: Record<string, Listener[]>, type: string) {
  for (const listener of [...(target[type] ?? [])]) listener();
}

function installDom() {
  lastAudio = null;
  visibility = "visible";
  documentListeners = {};
  windowListeners = {};
  vi.stubGlobal("document", {
    get visibilityState() {
      return visibility;
    },
    createElement: (tag: string) => {
      if (tag !== "audio") return {};
      lastAudio = new FakeAudio();
      return lastAudio;
    },
    body: { appendChild: () => undefined },
    addEventListener: (type: string, fn: Listener) => {
      (documentListeners[type] ??= []).push(fn);
    },
    removeEventListener: (type: string, fn: Listener) => {
      documentListeners[type] = (documentListeners[type] ?? []).filter(
        (item) => item !== fn,
      );
    },
  });
  vi.stubGlobal("window", {
    localStorage: {
      getItem: () => null,
      setItem: () => undefined,
    },
    addEventListener: (type: string, fn: Listener) => {
      (windowListeners[type] ??= []).push(fn);
    },
    removeEventListener: (type: string, fn: Listener) => {
      windowListeners[type] = (windowListeners[type] ?? []).filter(
        (item) => item !== fn,
      );
    },
    setTimeout: (handler: TimerHandler, timeout?: number, ...args: unknown[]) =>
      setTimeout(handler, timeout, ...args),
    clearTimeout: (id: ReturnType<typeof setTimeout>) => clearTimeout(id),
    requestAnimationFrame: (step: (now: number) => void) => {
      step(performance.now() + 10_000);
      return 1;
    },
    cancelAnimationFrame: () => undefined,
  });
  vi.stubGlobal("performance", { now: () => 0 });
}

async function flush() {
  await Promise.resolve();
  await Promise.resolve();
}

beforeEach(() => {
  speech.reset();
  installDom();
});

afterEach(() => {
  resetBackgroundMusicForTests();
  speech.reset();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("возобновление фоновой музыки", () => {
  it("после конца речи поднимает фон, если он на паузе", async () => {
    attachBackgroundMusic();
    await flush();
    expect(lastAudio).toBeTruthy();
    lastAudio!.paused = true;
    lastAudio!.play.mockClear();

    speech.setSpeaking(true);
    await flush();
    expect(lastAudio!.play).not.toHaveBeenCalled();

    speech.setSpeaking(false);
    await flush();
    expect(lastAudio!.play).toHaveBeenCalled();
  });

  it("не вызывает play, пока говорит ведущий и фон ещё играет", async () => {
    attachBackgroundMusic();
    await flush();
    expect(lastAudio!.paused).toBe(false);
    lastAudio!.play.mockClear();

    speech.setSpeaking(true);
    await flush();
    expect(lastAudio!.play).not.toHaveBeenCalled();
  });

  it("по visibilitychange снова вызывает play, если вкладка видима", async () => {
    attachBackgroundMusic();
    await flush();
    lastAudio!.paused = true;
    lastAudio!.play.mockClear();

    visibility = "hidden";
    emit(documentListeners, "visibilitychange");
    await flush();
    expect(lastAudio!.play).not.toHaveBeenCalled();

    visibility = "visible";
    emit(documentListeners, "visibilitychange");
    await flush();
    expect(lastAudio!.play).toHaveBeenCalled();
  });

  it("по pageshow вызывает play, если музыке положено играть", async () => {
    attachBackgroundMusic();
    await flush();
    lastAudio!.paused = true;
    lastAudio!.play.mockClear();

    emit(windowListeners, "pageshow");
    await flush();
    expect(lastAudio!.play).toHaveBeenCalled();
  });

  it("если автоплей отверг play, кнопка получает blocked", async () => {
    attachBackgroundMusic();
    await flush();
    lastAudio!.paused = true;
    lastAudio!.play.mockImplementation(() =>
      Promise.reject(new Error("NotAllowedError")),
    );
    lastAudio!.play.mockClear();

    speech.setSpeaking(false);
    // Прикрепили уже с говорящим=false; форсируем повторный apply через «конец речи»
    speech.setSpeaking(true);
    speech.setSpeaking(false);
    await flush();

    expect(getMusicSnapshotForTests().blocked).toBe(true);
  });

  it("снимает слушатели visibilitychange и pageshow после ухода со страницы", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const detach = attachBackgroundMusic();
    await flush();
    expect(documentListeners.visibilitychange).toHaveLength(1);
    expect(windowListeners.pageshow).toHaveLength(1);

    detach();
    expect(documentListeners.visibilitychange).toHaveLength(1);
    vi.advanceTimersByTime(1500);
    expect(documentListeners.visibilitychange).toHaveLength(0);
    expect(windowListeners.pageshow).toHaveLength(0);
  });
});

describe("громкость во время вопроса", () => {
  it("на текстовом вопросе продолжает играть тише, не ставя на паузу", async () => {
    attachBackgroundMusic();
    await flush();
    expect(lastAudio!.paused).toBe(false);
    expect(lastAudio!.volume).toBeCloseTo(DEFAULT_MUSIC_VOLUME);

    lastAudio!.play.mockClear();
    setBackgroundMusicFlags({ duringQuestion: true });
    await flush();

    expect(lastAudio!.paused).toBe(false);
    expect(lastAudio!.play).not.toHaveBeenCalled();
    expect(lastAudio!.volume).toBeCloseTo(
      DEFAULT_MUSIC_VOLUME * QUESTION_VOLUME_FACTOR,
    );
  });

  it("на вопросе с треком или видео всё ещё уходит на паузу", async () => {
    attachBackgroundMusic();
    await flush();
    setBackgroundMusicFlags({ duringQuestion: true, suppressed: true });
    await flush();
    expect(lastAudio!.paused).toBe(true);
    expect(lastAudio!.volume).toBeCloseTo(0);
  });

  it("после возврата на поле или в финал возвращает обычную громкость", async () => {
    attachBackgroundMusic();
    await flush();
    setBackgroundMusicFlags({ duringQuestion: true });
    await flush();
    setBackgroundMusicFlags({ duringQuestion: false });
    await flush();
    expect(lastAudio!.paused).toBe(false);
    expect(lastAudio!.volume).toBeCloseTo(DEFAULT_MUSIC_VOLUME);
  });
});
