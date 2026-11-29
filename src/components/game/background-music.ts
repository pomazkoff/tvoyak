"use client";

/**
 * Фоновая музыка на главной и на экране ведущего (/host/КОД): чилл-хаус
 * вперемешку с энергичным хаусом — до создания комнаты, в лобби и во время
 * игры. Телефоны игроков (/play) молчат. Треки лежат у нас в /public/music
 * (CC BY 4.0, см. public/music/CREDITS.md) — никаких внешних CDN, всё с
 * нашего домена.
 *
 * Один <audio> на страницу. Громкость плавно уходит в ноль, когда:
 *  - музыку выключили кнопкой;
 *  - на экране вопрос с видео или треком (тогда пауза);
 * и приглушается, пока говорит голос ведущего (Марина / speechSynthesis).
 * Браузер может запретить автозапуск — тогда тихо ждём первого клика или
 * нажатия клавиши на странице и пробуем снова, без ошибок в консоль.
 */

import { useEffect, useSyncExternalStore } from "react";
import { isSpeaking, subscribeSpeaking } from "@/components/game/speech";

export const MUSIC_TRACKS = [
  "/music/uncan-new-friend.mp3",
  "/music/alex-morgan-tropical-house-paradise.mp3",
  "/music/uncan-aetheric.mp3",
  "/music/uncan-harx-hitter.mp3",
  // Энергичный хаус (CC BY 4.0, см. public/music/CREDITS.md).
  "/music/alex-morgan-neon-snap.mp3",
  "/music/1000-handz-clone.mp3",
  "/music/alex-morgan-house-music-classic.mp3",
  "/music/1000-handz-in-search-of-sunset.mp3",
  "/music/alex-morgan-dj-music.mp3",
  "/music/alex-morgan-hot-amapiano-beats.mp3",
  "/music/alex-morgan-exciting-music.mp3",
  "/music/alex-morgan-deep-house-sunset.mp3",
] as const;

export const DEFAULT_MUSIC_VOLUME = 0.18;
const STORAGE_KEY = "tvoyak:music";
/** Во сколько раз тише музыка под голосом ведущего. */
const DUCK_FACTOR = 0.3;
/** Приглушение фона на текстовом и картиночном вопросе (50–60% от обычного). */
export const QUESTION_VOLUME_FACTOR = 0.55;
const FADE_MS = 900;

export type MusicSettings = { on: boolean; volume: number };
export type MusicSnapshot = MusicSettings & {
  /** Браузер не дал включить звук без клика. */
  blocked: boolean;
  playing: boolean;
};

const SERVER_SNAPSHOT: MusicSnapshot = {
  on: true,
  volume: DEFAULT_MUSIC_VOLUME,
  blocked: false,
  playing: false,
};

function clampVolume(value: unknown): number {
  const number = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(number)) return DEFAULT_MUSIC_VOLUME;
  return Math.min(1, Math.max(0, number));
}

export function parseMusicSettings(raw: string | null): MusicSettings {
  if (!raw) return { on: true, volume: DEFAULT_MUSIC_VOLUME };
  try {
    const parsed = JSON.parse(raw) as Partial<MusicSettings>;
    return {
      on: parsed.on !== false,
      volume: clampVolume(parsed.volume ?? DEFAULT_MUSIC_VOLUME),
    };
  } catch {
    return { on: true, volume: DEFAULT_MUSIC_VOLUME };
  }
}

function readSettings(): MusicSettings {
  try {
    return parseMusicSettings(window.localStorage.getItem(STORAGE_KEY));
  } catch {
    return { on: true, volume: DEFAULT_MUSIC_VOLUME };
  }
}

function writeSettings(settings: MusicSettings) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Приватный режим без localStorage — просто не запоминаем.
  }
}

/** Целевая громкость с учётом кнопки, медиа-вопроса, фазы вопроса и голоса. */
export function targetVolume(input: {
  on: boolean;
  volume: number;
  active: boolean;
  suppressed: boolean;
  speaking: boolean;
  duringQuestion?: boolean;
}): number {
  if (!input.on || !input.active || input.suppressed) return 0;
  const bed =
    input.volume * (input.duringQuestion ? QUESTION_VOLUME_FACTOR : 1);
  return bed * (input.speaking ? DUCK_FACTOR : 1);
}

function shuffled<T>(items: readonly T[]): T[] {
  const copy = items.slice();
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const other = Math.floor(Math.random() * (index + 1));
    [copy[index], copy[other]] = [copy[other], copy[index]];
  }
  return copy;
}

let settings: MusicSettings | null = null;
let snapshot: MusicSnapshot = SERVER_SNAPSHOT;
const listeners = new Set<() => void>();

let audio: HTMLAudioElement | null = null;
let queue: string[] = [];
let active = false;
let suppressed = false;
let duringQuestion = false;
let blocked = false;
let playPending = false;
let fadeTimer = 0;
let fadeTarget: number | null = null;
let watchdogTimer = 0;
let errorStreak = 0;
let errorTimer = 0;
let lastTime = -1;
let lastProgressAt = 0;
let lastBlockedRetry = 0;
let unlockArmed = false;
let stopSpeakingSub: (() => void) | null = null;

/** Сторож проверяет фон раз в секунду. */
export const WATCHDOG_MS = 1000;
/** Трек «играет», но currentTime стоит дольше этого — переключаем трек. */
export const STALL_MS = 6000;
/** Пока браузер не пускает звук без жеста — пробуем снова не чаще этого. */
const BLOCKED_RETRY_MS = 5000;

function clock(): number {
  return typeof performance !== "undefined" ? performance.now() : Date.now();
}

function currentSettings(): MusicSettings {
  if (!settings) settings = readSettings();
  return settings;
}

function publish() {
  const { on, volume } = currentSettings();
  const playing = Boolean(audio && !audio.paused);
  if (
    snapshot.on !== on ||
    snapshot.volume !== volume ||
    snapshot.blocked !== blocked ||
    snapshot.playing !== playing
  ) {
    snapshot = { on, volume, blocked, playing };
    for (const listener of listeners) listener();
  }
}

function nextTrack(): string {
  if (queue.length === 0) queue = shuffled(MUSIC_TRACKS);
  return queue.shift() ?? MUSIC_TRACKS[0];
}

/** Следующий трек (конец, битый файл, зависшая загрузка). */
function advanceTrack() {
  const element = audio;
  if (!element) return;
  element.src = nextTrack();
  lastTime = -1;
  lastProgressAt = clock();
  if (goal() > 0) void tryPlay();
}

function ensureAudio(): HTMLAudioElement {
  if (audio) {
    // Разметку страницы перерисовали целиком — возвращаем тот же элемент.
    if (audio.isConnected === false) document.body.appendChild(audio);
    return audio;
  }
  const element = document.createElement("audio");
  element.id = "host-music";
  element.hidden = true;
  // Ничего не качаем заранее: трек (1–4 МБ) грузится только после play(),
  // то есть после первого клика, а не при открытии главной на телефоне.
  element.preload = "none";
  element.loop = false;
  element.volume = 0;
  element.dataset.role = "background-music";
  element.src = nextTrack();
  element.addEventListener("ended", () => advanceTrack());
  // Битый файл или обрыв сети — следующий трек; подряд много ошибок —
  // пауза 5 с, чтобы не крутить сеть впустую.
  element.addEventListener("error", () => {
    if (!active) return;
    errorStreak += 1;
    window.clearTimeout(errorTimer);
    errorTimer = window.setTimeout(
      () => advanceTrack(),
      errorStreak > MUSIC_TRACKS.length ? 5000 : 200,
    );
  });
  element.addEventListener("playing", () => {
    errorStreak = 0;
    publish();
  });
  element.addEventListener("play", publish);
  element.addEventListener("pause", publish);
  document.body.appendChild(element);
  audio = element;
  return element;
}

function goal(): number {
  const { on, volume } = currentSettings();
  return targetVolume({
    on,
    volume,
    active,
    suppressed,
    duringQuestion,
    speaking: isSpeaking(),
  });
}

let unlockHandler: (() => void) | null = null;

/**
 * Браузер не дал включить звук: ждём ЛЮБОГО жеста на странице. Слушатель
 * снимается только когда play() действительно прошёл — жест, который
 * браузер не засчитал, не «съедает» разблокировку.
 */
function armUnlock() {
  if (unlockArmed || typeof window === "undefined") return;
  unlockArmed = true;
  const unlock = () => {
    if (goal() > 0) void tryPlay();
  };
  unlockHandler = unlock;
  for (const type of UNLOCK_EVENTS) window.addEventListener(type, unlock, true);
}

const UNLOCK_EVENTS = ["pointerdown", "keydown", "touchend", "click"] as const;

function disarmUnlock() {
  if (!unlockHandler || typeof window === "undefined") return;
  for (const type of UNLOCK_EVENTS)
    window.removeEventListener(type, unlockHandler, true);
  unlockHandler = null;
  unlockArmed = false;
}

async function tryPlay(): Promise<void> {
  const element = ensureAudio();
  if (!element.paused) {
    fadeTo(goal());
    return;
  }
  // Один play() за раз: повторный вызов до ответа браузера только
  // порождал AbortError.
  if (playPending) return;
  playPending = true;
  try {
    await element.play();
    blocked = false;
    disarmUnlock();
    lastProgressAt = clock();
    // Пока ждали play(), цель могла уйти в ноль (вопрос с треком).
    fadeTo(goal());
  } catch (error) {
    const name = (error as { name?: string } | null)?.name;
    if (name === "NotAllowedError" || name === undefined || name === "Error") {
      // Автоплей запрещён: кнопка «Нажмите — музыка», ждём жеста.
      blocked = true;
      lastBlockedRetry = clock();
      armUnlock();
    }
    // AbortError / NotSupportedError: play() перебили сменой трека или
    // паузой — сторож повторит сам через секунду.
  } finally {
    playPending = false;
    publish();
  }
}

function setElementVolume(element: HTMLAudioElement, value: number) {
  try {
    element.volume = Math.min(1, Math.max(0, value));
  } catch {
    // iOS не даёт менять громкость — тогда только пауза/плей.
  }
}

/**
 * Плавная громкость на таймере, не на requestAnimationFrame: rAF не
 * тикает в скрытой вкладке и на части телевизоров, и затухание «в ноль»
 * зависало посередине. Пауза в конце затухания — только если цель всё ещё
 * ноль (иначе гонка «затухание → снова играть» оставляла фон на паузе).
 */
function fadeTo(target: number) {
  const element = audio;
  if (!element) return;
  if (fadeTimer && fadeTarget === target) return;
  window.clearTimeout(fadeTimer);
  fadeTimer = 0;
  fadeTarget = target;
  const from = element.volume;
  const started = clock();
  const distance = Math.abs(target - from);
  const duration = Math.max(120, FADE_MS * Math.min(1, distance / 0.2));
  const step = () => {
    const progress = Math.min(1, (clock() - started) / duration);
    setElementVolume(element, from + (target - from) * progress);
    if (progress < 1) {
      fadeTimer = window.setTimeout(step, 40);
      return;
    }
    fadeTimer = 0;
    fadeTarget = null;
    if (target === 0 && goal() === 0 && !element.paused) element.pause();
  };
  step();
}

function apply() {
  if (typeof window === "undefined") return;
  const target = goal();
  if (target > 0) void tryPlay();
  else if (audio) fadeTo(0);
  publish();
}

/**
 * Сторож: раз в секунду сверяет «должно играть» с тем, что на самом деле.
 * Ловит паузу от системы (голос, ролик, звонок, другая вкладка), зависшую
 * загрузку трека и громкость, застрявшую не на своём уровне.
 */
export function musicWatchdogTick(): void {
  if (!active || typeof window === "undefined") return;
  const element = audio;
  const target = goal();
  if (target <= 0) {
    if (element && !element.paused && !fadeTimer) fadeTo(0);
    return;
  }
  if (
    typeof document !== "undefined" &&
    document.visibilityState === "hidden"
  ) {
    return;
  }
  const now = clock();
  if (!element || element.paused) {
    // Пока звучит голос, на ТВ/Safari play() фона может перебить Марину —
    // поднимем после фразы (onHostVoiceChanged).
    if (isSpeaking()) return;
    if (blocked && now - lastBlockedRetry < BLOCKED_RETRY_MS) return;
    if (blocked) lastBlockedRetry = now;
    void tryPlay();
    return;
  }
  if (element.currentTime !== lastTime) {
    lastTime = element.currentTime;
    lastProgressAt = now;
  } else if (now - lastProgressAt > STALL_MS) {
    advanceTrack();
    return;
  }
  if (!fadeTimer && Math.abs(element.volume - target) > 0.005) fadeTo(target);
}

function armWatchdog() {
  if (watchdogTimer || typeof window === "undefined") return;
  watchdogTimer = window.setInterval(musicWatchdogTick, WATCHDOG_MS);
}

function disarmWatchdog() {
  if (!watchdogTimer || typeof window === "undefined") return;
  window.clearInterval(watchdogTimer);
  watchdogTimer = 0;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function getSnapshot(): MusicSnapshot {
  if (snapshot === SERVER_SNAPSHOT) {
    const { on, volume } = currentSettings();
    snapshot = { on, volume, blocked, playing: false };
  }
  return snapshot;
}

export function setMusicOn(on: boolean) {
  settings = { ...currentSettings(), on };
  writeSettings(settings);
  apply();
}

export function setMusicVolume(volume: number) {
  settings = { ...currentSettings(), volume: clampVolume(volume) };
  writeSettings(settings);
  if (audio && !audio.paused) fadeTo(goal());
  else apply();
  publish();
}

export function useMusicState(): MusicSnapshot {
  return useSyncExternalStore(subscribe, getSnapshot, () => SERVER_SNAPSHOT);
}

/** Пауза между страницами: успевает смонтироваться следующий экран. */
const HANDOFF_MS = 1500;
let users = 0;
let releaseTimer = 0;

/**
 * Голос ведущего идёт из другого <audio> (#host-voice). На телевизорах,
 * Safari и Android WebView это часто ставит фон на паузу. Пока фраза
 * звучит, только приглушаем, если трек ещё играет — не вызываем play(),
 * чтобы не перебить Марину. После речи — apply(): если цель > 0, фон
 * снова запускается.
 */
function onHostVoiceChanged() {
  if (isSpeaking()) {
    if (audio && !audio.paused) fadeTo(goal());
    return;
  }
  apply();
}

/** Вкладка снова видна: если музыке сейчас положено играть — пробуем play(). */
function onPageForeground() {
  if (
    typeof document !== "undefined" &&
    document.visibilityState === "hidden"
  ) {
    return;
  }
  if (goal() > 0) apply();
}

let foregroundArmed = false;

function armForeground() {
  if (foregroundArmed || typeof window === "undefined") return;
  foregroundArmed = true;
  document.addEventListener("visibilitychange", onPageForeground);
  window.addEventListener("pageshow", onPageForeground);
}

function disarmForeground() {
  if (!foregroundArmed || typeof window === "undefined") return;
  foregroundArmed = false;
  document.removeEventListener("visibilitychange", onPageForeground);
  window.removeEventListener("pageshow", onPageForeground);
}

/**
 * Включает плеер на вкладке: подписка на голос, возврат вкладки в фокус и
 * сторож. Хук вызывает это на монтировании; тесты — напрямую, без React.
 * Плеер — синглтон модуля: ремаунт экрана и смена фаз его не пересоздают.
 */
export function attachBackgroundMusic(): () => void {
  users += 1;
  window.clearTimeout(releaseTimer);
  active = true;
  if (!stopSpeakingSub) {
    stopSpeakingSub = subscribeSpeaking(onHostVoiceChanged);
  }
  armForeground();
  armWatchdog();
  apply();
  return () => {
    users -= 1;
    window.clearTimeout(releaseTimer);
    releaseTimer = window.setTimeout(() => {
      if (users > 0) return;
      active = false;
      suppressed = false;
      duringQuestion = false;
      stopSpeakingSub?.();
      stopSpeakingSub = null;
      disarmForeground();
      disarmWatchdog();
      disarmUnlock();
      apply();
    }, HANDOFF_MS);
  };
}

/** Только для тестов: полный сброс плеера и слушателей. */
export function resetBackgroundMusicForTests(): void {
  if (typeof window !== "undefined") {
    window.clearTimeout(releaseTimer);
    window.clearTimeout(fadeTimer);
    window.clearTimeout(errorTimer);
  }
  disarmWatchdog();
  stopSpeakingSub?.();
  stopSpeakingSub = null;
  disarmForeground();
  disarmUnlock();
  if (audio?.parentNode) audio.parentNode.removeChild(audio);
  audio = null;
  queue = [];
  active = false;
  suppressed = false;
  duringQuestion = false;
  blocked = false;
  playPending = false;
  fadeTimer = 0;
  fadeTarget = null;
  errorStreak = 0;
  errorTimer = 0;
  lastTime = -1;
  lastProgressAt = 0;
  lastBlockedRetry = 0;
  users = 0;
  releaseTimer = 0;
  settings = null;
  snapshot = SERVER_SNAPSHOT;
  listeners.clear();
}

export function getMusicSnapshotForTests(): MusicSnapshot {
  return getSnapshot();
}

/**
 * Включает фон на время жизни компонента (главная и экран ведущего).
 * `suppressed` — вопрос с видео или треком: музыка уходит на паузу до
 * возврата на поле. `duringQuestion` — текстовый или картиночный вопрос:
 * фон играет тише (QUESTION_VOLUME_FACTOR), под голосом ведущего ещё тише.
 * Плеер один на вкладку и переживает клиентский переход «главная → /host».
 * На страницах без этого хука (телефоны игроков) музыка гаснет.
 */
export function setBackgroundMusicFlags(flags: {
  suppressed?: boolean;
  duringQuestion?: boolean;
}): void {
  if (flags.suppressed !== undefined) suppressed = flags.suppressed;
  if (flags.duringQuestion !== undefined) duringQuestion = flags.duringQuestion;
  apply();
}

export function useBackgroundMusic({
  suppressed: hold,
  duringQuestion: quiet = false,
}: {
  suppressed: boolean;
  duringQuestion?: boolean;
}) {
  useEffect(() => attachBackgroundMusic(), []);

  useEffect(() => {
    setBackgroundMusicFlags({ suppressed: hold, duringQuestion: quiet });
  }, [hold, quiet]);
}
