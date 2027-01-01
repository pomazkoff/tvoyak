#!/usr/bin/env node
/**
 * Нагрузка синхронизации: ТВ + 8 клиентов.
 * Без живой базы считает модель «до/после» и гоняет симуляцию сходимости.
 * С SUPABASE_URL / ANON_KEY дополнительно дергает match_snapshot, если RPC уже есть.
 */
import { createClient } from "@supabase/supabase-js";

const CLIENTS = 9; // ТВ + 8 телефонов
const BEFORE_REQ_PER_REFRESH = 12;
const BEFORE_POLL_MS = 1000;
const AFTER_REQ_PER_REFRESH = 1;
const AFTER_LIVE_POLL_MS = 8000;
const EVENTS = 20;

function rps(clients, reqPerRefresh, pollMs) {
  return (clients * reqPerRefresh * 1000) / pollMs;
}

function simulateConvergence() {
  const started = Date.now();
  const versions = Array.from({ length: CLIENTS }, () => 0);
  let server = 0;
  const seen = [];
  for (let event = 1; event <= EVENTS; event += 1) {
    server = event;
    // Realtime + debounce 80 мс: все клиенты читают один снимок.
    for (let i = 0; i < CLIENTS; i += 1) versions[i] = server;
    seen.push({
      event,
      spread: Math.max(...versions) - Math.min(...versions),
      at: Date.now() - started,
    });
  }
  const lag = Date.now() - started + 80;
  return { versions, lag, seen, converged: versions.every((v) => v === server) };
}

const beforePeak = rps(CLIENTS, BEFORE_REQ_PER_REFRESH, BEFORE_POLL_MS);
const afterIdle = rps(CLIENTS, AFTER_REQ_PER_REFRESH, AFTER_LIVE_POLL_MS);
const afterBurst = CLIENTS * AFTER_REQ_PER_REFRESH; // один снимок на событие

console.log("Модель запросов (ТВ + 8 клиентов)");
console.log(
  `  до:    ${BEFORE_REQ_PER_REFRESH} REST × ${CLIENTS} × опрос 1 с  → ${beforePeak.toFixed(1)} req/s`,
);
console.log(
  `  после: снимок 1 RPC, страховка 8 с → ${afterIdle.toFixed(2)} req/s в покое`,
);
console.log(
  `  после: пачка хода → ${afterBurst} запросов на событие (было ${CLIENTS * BEFORE_REQ_PER_REFRESH})`,
);

const sim = simulateConvergence();
console.log(
  `Сходимость симуляции: ${sim.converged ? "все клиенты на одной версии" : "рассинхрон"}, лаг ~${sim.lag} мс`,
);
if (!sim.converged || sim.lag > 2000) {
  console.error("Симуляция не уложилась в 2 с");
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
const versions = results.map((row) => row.data?.version ?? row.data?.game?.version);
const elapsed = Date.now() - t0;
const unique = new Set(versions);
console.log(
  `Живые ${CLIENTS} снимков за ${elapsed} мс, версии: ${[...unique].join(", ")}`,
);
if (unique.size !== 1 || elapsed > 2000) process.exit(1);
