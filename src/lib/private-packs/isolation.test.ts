import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const migration = readFileSync(
  "supabase/migrations/20261229130000_private_room_pack.sql",
  "utf8",
);
const catBag = readFileSync("src/lib/game/cat-bag-server.ts", "utf8");
const heist = readFileSync("src/lib/game/heist-server.ts", "utf8");
const store = readFileSync("src/lib/private-packs/store.ts", "utf8");
const rooms = readFileSync("src/app/api/rooms/route.ts", "utf8");
const sitemap = readFileSync("src/app/sitemap.ts", "utf8");

describe("изоляция приватного пака", () => {
  it("кладёт вопросы в свои таблицы и не пишет в общий банк", () => {
    expect(migration).toContain(
      "create table if not exists public.private_packs",
    );
    expect(migration).toContain(
      "create table if not exists public.private_pack_items",
    );
    expect(migration).not.toMatch(/insert into public\.question_bank/i);
    expect(migration).not.toMatch(/insert into public\.pack_items/i);
    expect(store).toContain('.from("private_pack_items")');
    expect(store).not.toContain('.from("question_bank")');
    expect(store).not.toContain('.from("pack_items")');
    expect(store).not.toContain('.from("question_packs")');
  });

  it("закрывает таблицы от anon и не кладёт ответы в realtime", () => {
    expect(migration).toContain(
      "revoke all on table public.private_packs from anon, authenticated, public",
    );
    expect(migration).toContain(
      "revoke all on table public.private_pack_items from anon, authenticated, public",
    );
    expect(migration).not.toMatch(
      /alter publication supabase_realtime add table public\.private_pack/,
    );
    expect(migration).toContain("game_states_phase_check не трогаем");
    const sql = migration
      .split("\n")
      .filter((line) => !line.trim().startsWith("--"))
      .join("\n");
    expect(sql).not.toMatch(/host_label/);
  });

  it("старт комнаты с паком идёт в start_private_game, а не в общий банк", () => {
    expect(migration).toContain("return public.start_private_game(p_code)");
    expect(migration).toContain("from public.private_pack_items i");
    expect(migration).toContain("insert into public.question_secrets");
  });

  it("сюрприз и ограбление сначала смотрят пак комнаты", () => {
    expect(catBag).toContain("pickCatBagQuestion");
    expect(heist).toContain("loadHeistBankForRoom");
    expect(readFileSync("src/lib/private-packs/pick.ts", "utf8")).toContain(
      "pickHeistPackQuestions",
    );
    expect(migration).toContain("else 'Финал'");
  });

  it("создание комнаты принимает код пака и не светит его в sitemap", () => {
    expect(rooms).toContain("privatePack");
    expect(sitemap).not.toContain("private");
    expect(sitemap).not.toContain("pack");
  });
});
