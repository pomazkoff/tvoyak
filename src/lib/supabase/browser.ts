import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import {
  MODE_OVERRIDE_KEY,
  MODE_SESSION_KEY,
  PROXY_PATH,
  overrideFromSearch,
  parseMode,
  pickMode,
  probeDirect,
  toProxyUrl,
  type SupabaseMode,
} from "@/lib/supabase/mode";
import {
  fetchWithTimeout,
  requestMethod,
} from "@/lib/supabase/timeout-fetch";

let matchReadAbort: AbortSignal | null = null;

/** Новый refresh обрывает чтения предыдущего снимка, запись не трогает. */
export function setMatchReadAbort(signal: AbortSignal | null): void {
  matchReadAbort = signal;
}

function requestUrl(input: RequestInfo | URL): string {
  if (typeof input === "string") return input;
  if (input instanceof URL) return input.href;
  return input.url;
}

function isMatchRead(input: RequestInfo | URL, init?: RequestInit): boolean {
  const method = requestMethod(input, init);
  if (method === "GET" || method === "HEAD") return true;
  return requestUrl(input).includes("/rpc/match_snapshot");
}

function withMatchAbort(
  input: RequestInfo | URL,
  init?: RequestInit,
): RequestInit | undefined {
  if (!matchReadAbort || !isMatchRead(input, init)) return init;
  if (!init?.signal) return { ...init, signal: matchReadAbort };
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (init.signal.aborted || matchReadAbort.aborted) controller.abort();
  else {
    init.signal.addEventListener("abort", abort, { once: true });
    matchReadAbort.addEventListener("abort", abort, { once: true });
  }
  return { ...init, signal: controller.signal };
}

let client: SupabaseClient | null = null;
let clientUrl: string | null = null;
let modePromise: Promise<SupabaseMode> | null = null;
let currentMode: SupabaseMode | null = null;
let manual = false;
let reprobe: Promise<void> | null = null;
const clientListeners = new Set<() => void>();

function notifyClientListeners(): void {
  for (const listener of clientListeners) listener();
}

/** Смена клиента после перехода direct → proxy: экраны переподписывают realtime. */
export function onBrowserSupabaseChange(listener: () => void): () => void {
  clientListeners.add(listener);
  return () => {
    clientListeners.delete(listener);
  };
}

export function isSupabaseConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  );
}

function readStorage(storage: () => Storage, key: string): string | null {
  try {
    return storage().getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(
  storage: () => Storage,
  key: string,
  value: string | null,
): void {
  try {
    if (value === null) storage().removeItem(key);
    else storage().setItem(key, value);
  } catch {
    // Приватный режим без хранилища — просто не запоминаем.
  }
}

function manualMode(): SupabaseMode | null {
  const fromUrl = overrideFromSearch(window.location.search);
  if (fromUrl === "clear") {
    writeStorage(() => localStorage, MODE_OVERRIDE_KEY, null);
    writeStorage(() => sessionStorage, MODE_SESSION_KEY, null);
    return null;
  }
  if (fromUrl) {
    writeStorage(() => localStorage, MODE_OVERRIDE_KEY, fromUrl);
    return fromUrl;
  }
  return parseMode(readStorage(() => localStorage, MODE_OVERRIDE_KEY));
}

function setMode(mode: SupabaseMode): SupabaseMode {
  currentMode = mode;
  return mode;
}

/** Режим доступа к Supabase для этой вкладки (проба один раз). */
export function getSupabaseMode(): Promise<SupabaseMode> {
  if (modePromise) return modePromise;
  if (typeof window === "undefined") return Promise.resolve("direct");
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  const forced = manualMode();
  manual = forced !== null;
  const picked = pickMode(
    forced,
    parseMode(readStorage(() => sessionStorage, MODE_SESSION_KEY)),
  );
  if (picked !== "probe") {
    modePromise = Promise.resolve(setMode(picked));
    return modePromise;
  }
  modePromise = probeDirect(url, window.fetch.bind(window)).then((ok) => {
    const mode: SupabaseMode = ok ? "direct" : "proxy";
    writeStorage(() => sessionStorage, MODE_SESSION_KEY, mode);
    return setMode(mode);
  });
  return modePromise;
}

/** Уже известно, что ходим через прокси (`/sb`, включая websocket). */
export function isProxyMode(): boolean {
  return currentMode === "proxy";
}

function resolvedSupabaseUrl(): string {
  const direct = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  if (typeof window !== "undefined" && currentMode === "proxy") {
    return `${window.location.origin}${PROXY_PATH}`;
  }
  return direct;
}

/**
 * fetch для supabase-js: дожидается выбора режима и в режиме прокси
 * отправляет запрос на `${origin}/sb/...`. Realtime берёт базовый URL
 * клиента: в прокси это тот же `/sb`, вебсокет идёт на `/sb/realtime/v1`.
 */
export const supabaseFetch: typeof fetch = async (input, init) => {
  const guarded = withMatchAbort(input, init);
  const mode = await getSupabaseMode();
  if (mode === "proxy") return proxyFetch(input, guarded);
  try {
    return await fetchWithTimeout(fetch, input, guarded);
  } catch (error) {
    // Прямой доступ пропал посреди партии (оператор начал резать) —
    // перепроверяем и дальше ходим через прокси. Повторяем сразу только
    // чтение: запись могла дойти до базы, её не дублируем.
    const aborted =
      guarded?.signal?.aborted ||
      init?.signal?.aborted ||
      (error instanceof DOMException && error.name === "AbortError");
    if (manual || aborted) throw error;
    await recheckDirect();
    const method = requestMethod(input, init);
    if (currentMode === "proxy" && (method === "GET" || method === "HEAD"))
      return proxyFetch(input, guarded);
    throw error;
  }
};

function proxyFetch(
  input: RequestInfo | URL,
  init?: RequestInit,
): Promise<Response> {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  const origin = window.location.origin;
  if (typeof input === "string" || input instanceof URL) {
    return fetchWithTimeout(
      fetch,
      toProxyUrl(String(input), base, origin),
      init,
    );
  }
  const target = toProxyUrl(input.url, base, origin);
  return fetchWithTimeout(
    fetch,
    target === input.url ? input : new Request(target, input),
    init,
  );
}

function recheckDirect(): Promise<void> {
  if (reprobe) return reprobe;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  reprobe = probeDirect(url, window.fetch.bind(window))
    .then((ok) => {
      if (ok) return;
      setMode("proxy");
      modePromise = Promise.resolve<SupabaseMode>("proxy");
      writeStorage(() => sessionStorage, MODE_SESSION_KEY, "proxy");
      client = null;
      clientUrl = null;
      notifyClientListeners();
    })
    .finally(() => {
      // Следующую перепроверку разрешаем не раньше чем через 10 с.
      setTimeout(() => {
        reprobe = null;
      }, 10_000);
    });
  return reprobe;
}

export function getBrowserSupabase(): SupabaseClient {
  const url = resolvedSupabaseUrl();
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) {
    throw new Error("Supabase не настроен");
  }
  if (client && clientUrl === url) return client;

  const previous = clientUrl;
  client = createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
    global: { fetch: supabaseFetch },
    db: { retry: false },
  });
  clientUrl = url;
  if (previous && previous !== url) notifyClientListeners();
  return client;
}
