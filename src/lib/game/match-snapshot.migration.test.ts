import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const sql = readFileSync(
  "supabase/migrations/20270101180000_match_snapshot.sql",
  "utf8",
);

describe("миграция снимка партии", () => {
  it("добавляет RPC снимка, bump и захват клетки", () => {
    expect(sql).toContain("create or replace function public.match_snapshot");
    expect(sql).toContain("create or replace function public.bump_game_state");
    expect(sql).toContain("create or replace function public.claim_hidden_cell");
    expect(sql).toContain("for update");
    expect(sql).toContain("grant execute on function public.match_snapshot");
  });

  it("не опирается на host_label и кладёт клиентские таблицы в realtime", () => {
    const code = sql
      .split("\n")
      .filter((line) => !line.trim().startsWith("--"))
      .join("\n");
    expect(code).toContain("to_jsonb(r) - 'host_label'");
    expect(code).toContain("alter publication supabase_realtime add table");
    expect(code).not.toMatch(/add column[\s\S]*host_label/);
  });
});
