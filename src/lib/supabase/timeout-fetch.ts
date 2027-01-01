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
): { init: RequestInit; clear: () => void; signal: AbortSignal } {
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
    signal: controller.signal,
    clear: () => clearTimeout(timer),
  };
}

function abortError(): DOMException {
  return new DOMException("aborted", "AbortError");
}

async function readBody(
  response: Response,
  signal: AbortSignal,
): Promise<ArrayBuffer> {
  if (signal.aborted) throw abortError();
  const body = response.arrayBuffer();
  return await new Promise<ArrayBuffer>((resolve, reject) => {
    const onAbort = () => reject(abortError());
    signal.addEventListener("abort", onAbort, { once: true });
    body.then(resolve, reject).finally(() => {
      signal.removeEventListener("abort", onAbort);
    });
  });
}

export async function fetchWithTimeout(
  fetchImpl: typeof fetch,
  input: RequestInfo | URL,
  init: RequestInit | undefined,
  timeoutMs = timeoutForRequest(input, init),
): Promise<Response> {
  const timed = withTimeoutSignal(init, timeoutMs);
  try {
    const response = await fetchImpl(input, timed.init);
    // Таймер живёт до конца тела: иначе заголовки пришли, а body висит вечно.
    const body = await readBody(response, timed.signal);
    return new Response(body, {
      status: response.status,
      statusText: response.statusText,
      headers: response.headers,
    });
  } finally {
    timed.clear();
  }
}
