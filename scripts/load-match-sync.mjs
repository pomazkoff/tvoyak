#!/usr/bin/env node
/**
 * Нагрузка синхронизации: ТВ + 10 игроков.
 * 1) модель запросов до/после
 * 2) симуляция сходимости с инъекцией зависших запросов
 * 3) живой snapshot, если есть ключи
 */
import { createClient } from "@supabase/supabase-js";

const CLIENTS = 11; // ТВ + 10 игроков
const TURNS = 12;
const BEFORE_REQ_PER_REFRESH = 12;
const BEFORE_POLL_MS = 1000;
const AFTER_REQ_PER_REFRESH = 1;
const AFTER_LIVE_POLL_MS = 8000;
const HANG_RATE = 0.04;
const HANG_MS = 30_000;
const READ_TIMEOUT_MS = 2500;
const STALE_MS = 1200;
const REALTIME_MS = 50;
const FETCH_MS = 90;

function rps(clients, reqPerRefresh, pollMs) {
  return (clients * reqPerRefresh * 1000) / pollMs;
}

function percentile(values, p) {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.min(
    sorted.length - 1,
    Math.max(0, Math.ceil((p / 100) * sorted.length) - 1),
  );
  return sorted[index];
}

function createRng(seed) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 0x1_0000_0000;
  };
}

/**
 * Старое поведение PR: один inFlight, без тайм-аута, realtime только триггерит refresh.
 * Новое: тайм-аут, протухший inFlight не блокирует, версия из payload сразу на экране.
 */
async function simulate({ hardened, hangRate, seed }) {
  const rng = createRng(seed);
  const lags = [];
  let requests = 0;
  let hangs = 0;

  const timers = new Set();
  function later(ms, fn) {
    const timer = setTimeout(() => {
      timers.delete(timer);
      fn();
    }, ms);
    timers.add(timer);
  }

  function fetchOnce() {
    requests += 1;
    const hang = requests % Math.max(1, Math.round(1 / hangRate)) === 0;
    if (hang) hangs += 1;
    const wait = hang ? HANG_MS : FETCH_MS + Math.floor(rng() * 40);
    if (!hardened) {
      return new Promise((resolve) => later(wait, resolve));
    }
    return new Promise((resolve, reject) => {
      if (wait > READ_TIMEOUT_MS) {
        later(READ_TIMEOUT_MS, () => reject(new Error("timeout")));
        return;
      }
      later(wait, resolve);
    });
  }

  const clients = Array.from({ length: CLIENTS }, () => ({
    shown: 0,
    inFlight: false,
    startedAt: 0,
    queued: false,
  }));

  async function refresh(client, serverVersion) {
    const now = Date.now();
    if (client.inFlight) {
      if (!hardened || now - client.startedAt < STALE_MS) {
        client.queued = true;
        return;
      }
    }
    client.inFlight = true;
    client.startedAt = now;
    client.queued = false;
    try {
      await fetchOnce();
      if (serverVersion.current > client.shown) client.shown = serverVersion.current;
    } catch {
      client.queued = true;
    } finally {
      client.inFlight = false;
      if (client.queued) {
        client.queued = false;
        void refresh(client, serverVersion);
      }
    }
  }

  const serverVersion = { current: 0 };
  for (let turn = 1; turn <= TURNS; turn += 1) {
    serverVersion.current = turn;
    const started = Date.now();
    await Promise.all(
      clients.map(async (client) => {
        await new Promise((resolve) => later(REALTIME_MS, resolve));
        if (hardened && serverVersion.current > client.shown) {
          client.shown = serverVersion.current;
        }
        void refresh(client, serverVersion);
      }),
    );
    const waitUntil = Date.now() + (hardened ? 2000 : 4000);
    while (
      clients.some((client) => client.shown < serverVersion.current) &&
      Date.now() < waitUntil
    ) {
      await new Promise((resolve) => later(20, resolve));
    }
    lags.push(Date.now() - started);
  }

  for (const timer of timers) clearTimeout(timer);
  timers.clear();

  return {
    lags,
    requests,
    hangs,
    p50: percentile(lags, 50),
    p95: percentile(lags, 95),
    max: Math.max(...lags),
    over: lags.filter((lag) => lag > 1500).length,
  };
}

const beforePeak = rps(CLIENTS, BEFORE_REQ_PER_REFRESH, BEFORE_POLL_MS);
const afterIdle = rps(CLIENTS, AFTER_REQ_PER_REFRESH, AFTER_LIVE_POLL_MS);
const afterBurst = CLIENTS * AFTER_REQ_PER_REFRESH;

console.log("Модель запросов (ТВ + 10 игроков)");
console.log(
  `  до:    ${BEFORE_REQ_PER_REFRESH} REST × ${CLIENTS} × опрос 1 с  → ${beforePeak.toFixed(1)} req/s`,
);
console.log(
  `  после: снимок 1 RPC, страховка 8 с → ${afterIdle.toFixed(2)} req/s в покое`,
);
console.log(
  `  после: пачка хода → ${afterBurst} запросов на событие (было ${CLIENTS * BEFORE_REQ_PER_REFRESH})`,
);

const baseline = await simulate({ hardened: false, hangRate: HANG_RATE, seed: 7 });
const hardened = await simulate({ hardened: true, hangRate: HANG_RATE, seed: 7 });

function report(label, row) {
  console.log(
    `${label}: p50/p95/max ${row.p50}/${row.p95}/${row.max} мс, >1.5 с: ${row.over}/${TURNS}, запросов ${row.requests}, зависаний ${row.hangs}`,
  );
}

console.log(
  `Инъекция зависаний: ${(HANG_RATE * 100).toFixed(0)}% запросов висят ${HANG_MS / 1000} с`,
);
report("  без защиты", baseline);
report("  с тайм-аутом и payload", hardened);

if (hardened.p95 >= 1500) {
  console.error("Целевой p95 < 1.5 с не достигнут");
  process.exit(1);
}

const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
const key =
  process.env.SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
if (!url || !key) {
  console.log("Живой snapshot пропущен: нет SUPABASE_URL / ANON_KEY.");
  process.exit(0);
}

const supabase = createClient(url, key, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const code = process.env.LOAD_ROOM_CODE;
if (!code) {
  const probe = await supabase.rpc("match_snapshot", { p_code: "AAAA" });
  if (probe.error) {
    console.log(
      `RPC match_snapshot пока недоступен (${probe.error.code ?? probe.error.message}). Это нормально до миграции.`,
    );
  } else {
    console.log("RPC match_snapshot отвечает.");
  }
  process.exit(0);
}

const t0 = Date.now();
const results = await Promise.all(
  Array.from({ length: CLIENTS }, () =>
    supabase.rpc("match_snapshot", { p_code: code }),
  ),
);
const versions = results.map(
  (row) => row.data?.version ?? row.data?.game?.version,
);
const elapsed = Date.now() - t0;
const unique = new Set(versions);
console.log(
  `Живые ${CLIENTS} снимков за ${elapsed} мс, версии: ${[...unique].join(", ")}`,
);
if (unique.size !== 1 || elapsed > 2000) process.exit(1);
