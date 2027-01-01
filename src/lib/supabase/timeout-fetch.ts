/** Тайм-аут fetch через AbortController: AbortSignal.timeout нет в Chrome 79. */

export const SUPABASE_READ_TIMEOUT_MS = 5000;
export const SUPABASE_WRITE_TIMEOUT_MS = 8000;

export function requestMethod(
  input: RequestInfo | URL,
  init?: RequestInit,
): string {
  return (
    init?.method ?? (input instanceof Request ? input.method : "GET")
  ).toUpperCase();
}

function requestUrl(input: RequestInfo | URL): string {
  if (typeof input === "string") return input;
  if (input instanceof URL) return input.href;
  return input.url;
}

export function timeoutForRequest(
  input: RequestInfo | URL,
  init?: RequestInit,
): number {
  const method = requestMethod(input, init);
  // match_snapshot только читает, хотя RPC идёт POST-ом.
  if (requestUrl(input).includes("/rpc/match_snapshot")) {
    return SUPABASE_READ_TIMEOUT_MS;
  }
  return method === "GET" || method === "HEAD"
    ? SUPABASE_READ_TIMEOUT_MS
    : SUPABASE_WRITE_TIMEOUT_MS;
}

export function withTimeoutSignal(
  init: RequestInit | undefined,
  timeoutMs: number,
): { init: RequestInit; clear: () => void } {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const upstream = init?.signal;
  if (upstream) {
    if (upstream.aborted) controller.abort();
    else
      upstream.addEventListener("abort", () => controller.abort(), {
        once: true,
      });
  }
  return {
    init: { ...init, signal: controller.signal },
    clear: () => clearTimeout(timer),
  };
}

export async function fetchWithTimeout(
  fetchImpl: typeof fetch,
  input: RequestInfo | URL,
  init: RequestInit | undefined,
  timeoutMs = timeoutForRequest(input, init),
): Promise<Response> {
  const timed = withTimeoutSignal(init, timeoutMs);
  try {
    return await fetchImpl(input, timed.init);
  } finally {
    timed.clear();
  }
}
