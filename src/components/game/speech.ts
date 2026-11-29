/**
 * Голос ведущего на телевизоре: Марина из Yandex SpeechKit через /api/tts
 * (mp3 в одном постоянном <audio id="host-voice">). Встроенный
 * speechSynthesis браузера — только запасной вариант, когда Марина не
 * пришла совсем (ошибка API, таймаут 6,5 с) или браузер не дал её включить.
 *
 * Фразы идут ОЧЕРЕДЬЮ: новая реплика не обрывает текущую, а ждёт её конца
 * (звук следующей фразы при этом уже качается). Оборвать можно только явно:
 * `interrupt: true` (новый вопрос) или stopSpeech() / stopSpeech(tag).
 *
 * Голос звучит из ОДНОГО <audio>, который «разблокируется» на первом
 * касании/клике/кнопке пульта (armSpeechUnlock). Телевизоры с Android
 * WebView и Safari пускают звук без жеста только у уже разблокированного
 * элемента.
 *
 * У каждой фразы есть сторожевой таймер: если `ended`/`onend` так и не
 * пришёл (сеть, баг браузера), фраза считается законченной, флаг «говорит»
 * снимается и фоновая музыка не остаётся приглушённой навсегда.
 */

/** Экран ведущего (ключ комнаты) или телефон игрока «не у экрана». */
export type TtsAuth =
  { code: string; hostSecret: string } | { code: string; playerToken: string };

export type SpeakOptions = {
  /** Оборвать текущую фразу и очередь (новый вопрос). */
  interrupt?: boolean;
  /** Метка для выборочной отмены: stopSpeech("question"). */
  tag?: string;
};

/** Сколько ждём mp3 Марины, прежде чем говорить голосом браузера. */
export const TTS_WAIT_MS = 6500;
/** Запас сверх длительности фразы до принудительного завершения. */
export const PHRASE_GUARD_SLACK_MS = 2500;
/** Повторы play() при AbortError/сбое загрузки. */
const PLAY_RETRIES = 2;

/** Примерная длительность фразы, пока длительность mp3 неизвестна. */
export function estimateSpeechMs(text: string): number {
  return Math.max(1200, text.length * 85);
}

type Job = {
  text: string;
  tts: TtsAuth | null;
  tag: string | null;
  onEnd?: () => void;
  abort: AbortController | null;
  blob: Promise<Blob | null> | null;
  state: "queued" | "playing" | "done";
  timers: number[];
  url: string | null;
  browser: boolean;
};

let queue: Job[] = [];
let current: Job | null = null;
let voiceElement: HTMLAudioElement | null = null;
let voiceUnlocked = false;
let unlockArmed = false;
// «Верно!» и «Неверно.» звучат много раз за игру — держим mp3 в памяти.
const blobCache = new Map<string, Blob>();

// Говорит ли сейчас ведущий — под голос приглушается фоновая музыка.
let speaking = false;
const speakingListeners = new Set<() => void>();

function setSpeaking(value: boolean) {
  if (speaking === value) return;
  speaking = value;
  for (const listener of speakingListeners) listener();
}

export function isSpeaking(): boolean {
  return speaking;
}

export function subscribeSpeaking(listener: () => void): () => void {
  speakingListeners.add(listener);
  return () => {
    speakingListeners.delete(listener);
  };
}

function fetchSpeech(
  text: string,
  tts: TtsAuth,
  signal: AbortSignal,
): Promise<Blob> {
  const cached = blobCache.get(text);
  if (cached) return Promise.resolve(cached);
  return fetch("/api/tts", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text, ...tts }),
    signal,
  }).then(async (response) => {
    if (!response.ok) throw new Error(`tts_${response.status}`);
    const blob = await response.blob();
    blobCache.set(text, blob);
    if (blobCache.size > 24) {
      const oldest = blobCache.keys().next().value;
      if (oldest !== undefined) blobCache.delete(oldest);
    }
    return blob;
  });
}

function ensureVoiceElement(): HTMLAudioElement {
  if (voiceElement && voiceElement.isConnected) return voiceElement;
  const audio = voiceElement ?? document.createElement("audio");
  audio.id = "host-voice";
  audio.hidden = true;
  audio.preload = "auto";
  document.body.appendChild(audio);
  voiceElement = audio;
  return audio;
}

// 0,02 с тишины (WAV 8 кГц) — чтобы проиграть что-то внутри жеста.
function silentWavUrl(): string {
  const samples = 160;
  const bytes = new Uint8Array(44 + samples * 2);
  const view = new DataView(bytes.buffer);
  const text = (offset: number, value: string) => {
    for (let i = 0; i < value.length; i += 1)
      bytes[offset + i] = value.charCodeAt(i);
  };
  text(0, "RIFF");
  view.setUint32(4, 36 + samples * 2, true);
  text(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, 8000, true);
  view.setUint32(28, 16000, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  text(36, "data");
  view.setUint32(40, samples * 2, true);
  return URL.createObjectURL(new Blob([bytes], { type: "audio/wav" }));
}

function voiceBusy(): boolean {
  return Boolean(current && current.state === "playing" && !current.browser);
}

function unlockVoice(): Promise<void> {
  const audio = ensureVoiceElement();
  // Уже звучит фраза Марины — элемент и так разблокирован.
  if (voiceBusy() && !audio.paused) return Promise.resolve();
  if (voiceBusy()) return Promise.reject(new Error("busy"));
  const url = silentWavUrl();
  audio.src = url;
  return audio
    .play()
    .then(() => {
      if (!voiceBusy()) audio.pause();
    })
    .finally(() => {
      URL.revokeObjectURL(url);
      if (!voiceBusy()) audio.removeAttribute("src");
    });
}

/**
 * Разблокировать голос на первом жесте пользователя (клик, тач, кнопка
 * пульта). Безопасно вызывать сколько угодно раз.
 */
export function armSpeechUnlock(): void {
  if (voiceUnlocked || unlockArmed || typeof window === "undefined") return;
  unlockArmed = true;
  const unlock = () => {
    window.removeEventListener("pointerdown", unlock, true);
    window.removeEventListener("keydown", unlock, true);
    window.removeEventListener("touchend", unlock, true);
    unlockArmed = false;
    unlockVoice().then(
      () => {
        voiceUnlocked = true;
      },
      () => armSpeechUnlock(),
    );
  };
  window.addEventListener("pointerdown", unlock, true);
  window.addEventListener("keydown", unlock, true);
  window.addEventListener("touchend", unlock, true);
}

function later(job: Job, fn: () => void, ms: number) {
  job.timers.push(window.setTimeout(fn, ms));
}

function clearJob(job: Job) {
  for (const timer of job.timers) window.clearTimeout(timer);
  job.timers = [];
  if (job.url) {
    URL.revokeObjectURL(job.url);
    job.url = null;
  }
}

/** Отпустить <audio>/speechSynthesis текущей фразы (без onEnd). */
function silence(job: Job) {
  if (job.browser) {
    try {
      window.speechSynthesis?.cancel();
    } catch {
      // нет синтеза — нечего отменять
    }
  }
  const audio = voiceElement;
  if (audio && audio.dataset.job === "1") {
    audio.onended = null;
    audio.onerror = null;
    audio.onplaying = null;
    audio.pause();
    audio.removeAttribute("src");
    delete audio.dataset.job;
  }
}

function settle() {
  // Следующая фраза уже в очереди — не отпускаем приглушение между ними.
  if (!current && queue.length === 0) setSpeaking(false);
}

/** Фраза закончилась (или сторож решил, что закончилась). */
function finishJob(job: Job, callEnd: boolean) {
  if (job.state === "done") return;
  const wasCurrent = current === job;
  job.state = "done";
  clearJob(job);
  job.abort?.abort();
  if (wasCurrent) {
    silence(job);
    current = null;
  } else {
    queue = queue.filter((item) => item !== job);
  }
  settle();
  if (callEnd) job.onEnd?.();
  pump();
}

function speakBrowserJob(job: Job) {
  if (job.state === "done") return;
  const synth = typeof window !== "undefined" ? window.speechSynthesis : null;
  if (!synth || typeof SpeechSynthesisUtterance === "undefined") {
    finishJob(job, true);
    return;
  }
  // Марина больше не нужна — её mp3 уже не включим.
  silence(job);
  job.browser = true;
  clearJob(job);
  synth.cancel();
  const utterance = new SpeechSynthesisUtterance(job.text);
  utterance.lang = "ru-RU";
  utterance.rate = 0.95;
  utterance.onstart = () => setSpeaking(true);
  utterance.onend = () => finishJob(job, true);
  utterance.onerror = () => finishJob(job, true);
  // Chrome теряет onend у собранных сборщиком мусора фраз — держим ссылку.
  (job as Job & { utterance?: SpeechSynthesisUtterance }).utterance = utterance;
  setSpeaking(true);
  synth.speak(utterance);
  later(
    job,
    () => finishJob(job, true),
    estimateSpeechMs(job.text) * 1.6 + PHRASE_GUARD_SLACK_MS,
  );
}

function playBlob(job: Job, blob: Blob, attempt: number) {
  if (job.state === "done") return;
  const audio = ensureVoiceElement();
  if (job.url) URL.revokeObjectURL(job.url);
  const url = URL.createObjectURL(blob);
  job.url = url;
  audio.pause();
  audio.dataset.text = job.text;
  audio.dataset.job = "1";
  audio.src = url;
  let started = false;
  const guard = () => {
    const seconds = Number.isFinite(audio.duration) ? audio.duration : 0;
    const ms =
      (seconds > 0 ? seconds * 1000 : estimateSpeechMs(job.text)) +
      PHRASE_GUARD_SLACK_MS;
    later(job, () => finishJob(job, true), ms);
  };
  audio.onplaying = () => {
    if (job.state === "done") return;
    setSpeaking(true);
    if (!started) {
      started = true;
      guard();
    }
  };
  audio.onended = () => finishJob(job, true);
  audio.onerror = () => {
    if (job.state === "done") return;
    if (started) finishJob(job, true);
    else if (attempt < PLAY_RETRIES) retry();
    else speakBrowserJob(job);
  };
  const retry = () => {
    audio.onerror = null;
    audio.onplaying = null;
    audio.onended = null;
    audio.pause();
    clearJob(job);
    later(job, () => playBlob(job, blob, attempt + 1), 250);
  };
  // play() так и не запустил звук (зависла загрузка) — повтор или браузер.
  later(
    job,
    () => {
      if (started || job.state === "done") return;
      if (attempt < PLAY_RETRIES) retry();
      else speakBrowserJob(job);
    },
    5000,
  );
  audio.play().then(
    () => undefined,
    (error: unknown) => {
      if (job.state === "done" || audio.dataset.job !== "1") return;
      const name = (error as { name?: string } | null)?.name;
      if (name === "NotAllowedError") {
        // Жеста ещё не было — разблокируем на следующем, сейчас браузером.
        voiceUnlocked = false;
        armSpeechUnlock();
        speakBrowserJob(job);
      } else if (attempt < PLAY_RETRIES) retry();
      else speakBrowserJob(job);
    },
  );
}

function startJob(job: Job) {
  job.state = "playing";
  if (!job.blob) {
    speakBrowserJob(job);
    return;
  }
  // Марина не пришла за TTS_WAIT_MS — говорим браузером, чтобы не молчать.
  later(job, () => speakBrowserJob(job), TTS_WAIT_MS);
  void job.blob.then((blob) => {
    if (job.state !== "playing" || job.browser) return;
    clearJob(job);
    if (blob) playBlob(job, blob, 0);
    else speakBrowserJob(job);
  });
}

function pump() {
  if (current || queue.length === 0) return;
  const job = queue.shift()!;
  current = job;
  startJob(job);
}

/** Оборвать всё (без тега) или только фразы с этим тегом. onEnd не зовётся. */
export function stopSpeech(tag?: string): void {
  if (typeof window === "undefined") return;
  const victims = [...(current ? [current] : []), ...queue].filter(
    (job) => tag === undefined || job.tag === tag,
  );
  for (const job of victims) {
    if (job.state === "done") continue;
    job.state = "done";
    clearJob(job);
    job.abort?.abort();
    if (job === current) {
      silence(job);
      current = null;
    }
  }
  queue = queue.filter((job) => job.state !== "done");
  if (tag === undefined) {
    try {
      window.speechSynthesis?.cancel();
    } catch {
      // нет синтеза
    }
  }
  settle();
  pump();
}

/**
 * Сказать фразу. По умолчанию — в очередь за текущей; `interrupt` обрывает
 * всё, что звучит и ждёт. onEnd вызывается не больше одного раза, когда
 * фраза доиграла (или сторож решил, что доиграла); при отмене — нет.
 */
export function speakRussian(
  text: string,
  onEnd?: () => void,
  tts?: TtsAuth | null,
  options: SpeakOptions = {},
): boolean {
  if (typeof window === "undefined") return false;
  if (options.interrupt) stopSpeech();
  const canFetch =
    Boolean(tts) &&
    typeof Audio !== "undefined" &&
    typeof fetch !== "undefined";
  if (!canFetch && !window.speechSynthesis) return false;
  const abort = canFetch ? new AbortController() : null;
  const job: Job = {
    text,
    tts: tts ?? null,
    tag: options.tag ?? null,
    onEnd,
    abort,
    // Качаем сразу, даже если фраза ждёт в очереди.
    blob:
      canFetch && tts && abort
        ? fetchSpeech(text, tts, abort.signal).catch(() => null)
        : null,
    state: "queued",
    timers: [],
    url: null,
    browser: false,
  };
  queue.push(job);
  pump();
  return true;
}

/** Фоновый прогрев голоса на раунд — без ожидания и без ошибок наружу. */
export function prewarmSpeech(tts: TtsAuth): void {
  if (typeof fetch === "undefined") return;
  void fetch("/api/tts/prewarm", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(tts),
    keepalive: true,
  }).catch(() => undefined);
}

/** Только для тестов. */
export function resetSpeechForTests(): void {
  for (const job of [...(current ? [current] : []), ...queue]) clearJob(job);
  queue = [];
  current = null;
  voiceElement = null;
  voiceUnlocked = false;
  unlockArmed = false;
  blobCache.clear();
  speaking = false;
  speakingListeners.clear();
}
