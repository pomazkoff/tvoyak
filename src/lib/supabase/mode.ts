/**
 * Как браузер ходит в Supabase.
 *
 * У части провайдеров `*.supabase.co` недоступен, а сам сайт открывается.
 * Тогда REST/RPC/auth и realtime идут через тот же домен: `/sb/*`
 * (nginx на VPS и запасной rewrite). Вебсокет — `/sb/realtime/v1`.
 *
 * - `direct` — как раньше, прямо в Supabase (по умолчанию);
 * - `proxy` — через `${origin}/sb`.
 *
 * Режим выбирается пробой при старте и запоминается в sessionStorage.
 * Ручной выбор для проверки: `?sb=proxy`, `?sb=direct`, сброс — `?sb=auto`
 * (хранится в localStorage).
 */

export type SupabaseMode = "direct" | "proxy";

export const PROXY_PATH = "/sb";
export const MODE_SESSION_KEY = "tvoyak:sb-mode";
export const MODE_OVERRIDE_KEY = "tvoyak:sb";
export const PROBE_TIMEOUT_MS = 2500;

export function parseMode(
  value: string | null | undefined,
): SupabaseMode | null {
  return value === "direct" || value === "proxy" ? value : null;
}

/**
 * Ручной выбор из адреса страницы. `auto` — снять выбор
 * (возвращает "clear"), иначе null — ничего не менять.
 */
export function overrideFromSearch(
  search: string,
): SupabaseMode | "clear" | null {
  const value = new URLSearchParams(search).get("sb");
  if (value === "auto") return "clear";
  return parseMode(value);
}

/** Ручной выбор важнее запомненной пробы; без них нужна проба. */
export function pickMode(
  override: SupabaseMode | null,
  cached: SupabaseMode | null,
): SupabaseMode | "probe" {
  return override ?? cached ?? "probe";
}

/** Адрес запроса в режиме прокси: тот же путь, но через наш домен. */
export function toProxyUrl(
  url: string,
  supabaseUrl: string,
  origin: string,
): string {
  const base = supabaseUrl.replace(/\/+$/, "");
  if (
    url !== base &&
    !url.startsWith(`${base}/`) &&
    !url.startsWith(`${base}?`)
  )
    return url;
  return `${origin}${PROXY_PATH}${url.slice(base.length)}`;
}

/**
 * Проба прямого доступа: любой HTTP-ответ значит «Supabase виден»,
 * сетевая ошибка или таймаут — «режут».
 */
export async function probeDirect(
  supabaseUrl: string,
  fetchImpl: typeof fetch,
  timeoutMs = PROBE_TIMEOUT_MS,
): Promise<boolean> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    await fetchImpl(`${supabaseUrl.replace(/\/+$/, "")}/auth/v1/health`, {
      // no-cors: простой GET без предзапроса CORS, ответ нам не нужен —
      // важно только, что соединение состоялось.
      mode: "no-cors",
      cache: "no-store",
      signal: controller.signal,
    });
    return true;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

/** Опрос партии, когда realtime работает: только страховка. */
export const LIVE_POLL_MS = 8000;
/** Сокет ещё не поднялся или оборвался — догоняем чаще. */
export const FALLBACK_POLL_MS = 1500;
/** …а в фоновой вкладке реже. */
export const FALLBACK_HIDDEN_POLL_MS = 5000;
/** Склейка пачки realtime-событий. */
export const MATCH_DEBOUNCE_MS = 80;
/** Повтор после сорванного снимка, пока экран уже показывает партию. */
export const MATCH_RETRY_MS = 400;

/** Пауза до следующего опроса партии. */
export function matchPollDelay(live: boolean, hidden: boolean): number {
  if (live) return LIVE_POLL_MS;
  return hidden ? FALLBACK_HIDDEN_POLL_MS : FALLBACK_POLL_MS;
}
