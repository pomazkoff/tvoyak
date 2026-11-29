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
  STALL_MS,
  WATCHDOG_MS,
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
  loop = false;
  currentTime = 0;
  dataset: Record<string, string> = {};
  listeners: Record<string, Listener[]> = {};
  parentNode: { removeChild: (node: FakeAudio) => void } | null;
  play = vi.fn(() => {
    this.paused = false;
    return Promise.resolve();
  });
  pause = vi.fn(() => {
    this.paused = true;
  });
  addEventListener(type: string, fn: Listener) {
    (this.listeners[type] ??= []).push(fn);
  }
  fire(type: string) {
    for (const fn of [...(this.listeners[type] ?? [])]) fn();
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
    setTimeout: (handler: () => void, timeout?: number) =>
      setTimeout(handler, timeout),
    clearTimeout: (id: ReturnType<typeof setTimeout>) => clearTimeout(id),
    setInterval: (handler: () => void, timeout?: number) =>
      setInterval(handler, timeout),
    clearInterval: (id: ReturnType<typeof setInterval>) => clearInterval(id),
  });
  vi.stubGlobal("performance", { now: () => Date.now() });
}

async function flush() {
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
}

/** Дать доиграть затуханию громкости (FADE_MS = 900). */
async function settle(ms = 1000) {
  await flush();
  vi.advanceTimersByTime(ms);
  await flush();
}

beforeEach(() => {
  vi.useFakeTimers({
    toFake: [
      "setTimeout",
      "clearTimeout",
      "setInterval",
      "clearInterval",
      "Date",
    ],
  });
  speech.reset();
  installDom();
});

afterEach(() => {
  vi.clearAllTimers();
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
    await settle();
    expect(lastAudio!.paused).toBe(false);
    expect(lastAudio!.volume).toBeCloseTo(DEFAULT_MUSIC_VOLUME);

    lastAudio!.play.mockClear();
    setBackgroundMusicFlags({ duringQuestion: true });
    await settle();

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
    await settle();
    expect(lastAudio!.paused).toBe(true);
    expect(lastAudio!.volume).toBeCloseTo(0);
  });

  it("после возврата на поле или в финал возвращает обычную громкость", async () => {
    attachBackgroundMusic();
    await flush();
    setBackgroundMusicFlags({ duringQuestion: true });
    await settle();
    setBackgroundMusicFlags({ duringQuestion: false });
    await settle();
    expect(lastAudio!.paused).toBe(false);
    expect(lastAudio!.volume).toBeCloseTo(DEFAULT_MUSIC_VOLUME);
  });
});

describe("сторож фона", () => {
  it("снова включает фон, который поставила на паузу система", async () => {
    attachBackgroundMusic();
    await settle();
    lastAudio!.paused = true; // ролик/голос/звонок на ТВ поставил паузу
    lastAudio!.play.mockClear();
    vi.advanceTimersByTime(WATCHDOG_MS);
    await flush();
    expect(lastAudio!.play).toHaveBeenCalledTimes(1);
    expect(lastAudio!.paused).toBe(false);
  });

  it("не перебивает голос ведущего, а поднимает фон после фразы", async () => {
    attachBackgroundMusic();
    await settle();
    speech.setSpeaking(true);
    lastAudio!.paused = true; // Safari/ТВ: голос забрал звук
    lastAudio!.play.mockClear();
    vi.advanceTimersByTime(WATCHDOG_MS * 3);
    await flush();
    expect(lastAudio!.play).not.toHaveBeenCalled();
    speech.setSpeaking(false);
    await flush();
    expect(lastAudio!.play).toHaveBeenCalledTimes(1);
  });

  it("не трогает фон на вопросе с треком", async () => {
    attachBackgroundMusic();
    await settle();
    setBackgroundMusicFlags({ suppressed: true, duringQuestion: true });
    await settle();
    lastAudio!.play.mockClear();
    vi.advanceTimersByTime(WATCHDOG_MS * 5);
    await flush();
    expect(lastAudio!.play).not.toHaveBeenCalled();
    expect(lastAudio!.paused).toBe(true);
  });

  it("переключает трек, если воспроизведение зависло", async () => {
    attachBackgroundMusic();
    await settle();
    const first = lastAudio!.src;
    lastAudio!.currentTime = 12;
    vi.advanceTimersByTime(WATCHDOG_MS);
    // currentTime больше не растёт (сеть), хотя paused === false
    vi.advanceTimersByTime(STALL_MS + WATCHDOG_MS * 2);
    await flush();
    expect(lastAudio!.src).not.toBe(first);
  });

  it("в конце трека берёт следующий и играет дальше", async () => {
    attachBackgroundMusic();
    await settle();
    const first = lastAudio!.src;
    lastAudio!.paused = true;
    lastAudio!.play.mockClear();
    lastAudio!.fire("ended");
    await flush();
    expect(lastAudio!.src).not.toBe(first);
    expect(lastAudio!.play).toHaveBeenCalled();
  });

  it("AbortError не включает «Нажмите — музыка», сторож повторяет play", async () => {
    attachBackgroundMusic();
    await settle();
    lastAudio!.paused = true;
    const abort = Object.assign(new Error("interrupted"), {
      name: "AbortError",
    });
    lastAudio!.play.mockImplementationOnce(() => Promise.reject(abort));
    vi.advanceTimersByTime(WATCHDOG_MS);
    await flush();
    expect(getMusicSnapshotForTests().blocked).toBe(false);
    vi.advanceTimersByTime(WATCHDOG_MS);
    await flush();
    expect(lastAudio!.paused).toBe(false);
  });

  it("после запрета автоплея любой жест на странице включает фон", async () => {
    const denied = Object.assign(new Error("denied"), {
      name: "NotAllowedError",
    });
    installDom();
    attachBackgroundMusic();
    lastAudio!.play.mockImplementation(() => Promise.reject(denied));
    await flush();
    lastAudio!.paused = true;
    vi.advanceTimersByTime(WATCHDOG_MS);
    await flush();
    expect(getMusicSnapshotForTests().blocked).toBe(true);
    // Первый жест браузер не засчитал — слушатель остаётся.
    emit(windowListeners, "pointerdown");
    await flush();
    expect(windowListeners.pointerdown?.length).toBe(1);
    lastAudio!.play.mockImplementation(() => {
      lastAudio!.paused = false;
      return Promise.resolve();
    });
    emit(windowListeners, "keydown");
    await flush();
    expect(getMusicSnapshotForTests().blocked).toBe(false);
    expect(lastAudio!.paused).toBe(false);
    expect(windowListeners.pointerdown ?? []).toHaveLength(0);
  });

  it("затухание в ноль не ставит паузу, если фон снова нужен", async () => {
    attachBackgroundMusic();
    await settle();
    setBackgroundMusicFlags({ suppressed: true });
    vi.advanceTimersByTime(200);
    setBackgroundMusicFlags({ suppressed: false });
    await settle(2000);
    expect(lastAudio!.paused).toBe(false);
    expect(lastAudio!.volume).toBeCloseTo(DEFAULT_MUSIC_VOLUME);
  });

  it("после ухода со страницы сторож останавливается", async () => {
    const detach = attachBackgroundMusic();
    await settle();
    detach();
    vi.advanceTimersByTime(1500);
    await settle();
    lastAudio!.play.mockClear();
    vi.advanceTimersByTime(WATCHDOG_MS * 5);
    await flush();
    expect(lastAudio!.play).not.toHaveBeenCalled();
  });
});
