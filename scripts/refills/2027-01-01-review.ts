/**
 * Пополнение 01.01.2027: новые категории, текстовые и медиа-вопросы по трендам.
 * Текстовые вопросы созданы generateForCategory (несколько дополнений и правки
 * внесены вручную), медиа собраны по проверенным ссылкам.
 * Всё проходит reviewDrafts и остаётся черновиками до «Принять в пул» на /admin.
 *
 *   OPENROUTER_MODEL=anthropic/claude-haiku-5.5 node ... scripts/refills/2027-01-01-review.ts --check
 *   Для записи: --apply [--only=newcats,trends,music,video]
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { loadExisting, reviewDrafts } from "@/lib/packs/pipeline";
import { leakCheck, type DraftQuestion } from "@/lib/packs/review";
import { getServiceSupabase } from "@/lib/supabase/admin";

type Pack = { key: string; notes: string; items: DraftQuestion[] };
const base = "scripts/refills/2027-01-01";

async function main() {
  const input = process.argv.find((a) => a.startsWith("--input="))?.slice(8);
  const packs: Pack[] = JSON.parse(readFileSync(input ?? base + "-input.json", "utf8"));
  const only = process.argv.find((a) => a.startsWith("--only="))?.slice(7).split(",");
  const selected = packs.filter((p) => !only || only.includes(p.key));
  let leaks = 0;
  for (const p of selected) {
    for (const d of p.items) {
      const l = leakCheck(d);
      if (l.notes) {
        console.log(p.key, d.answer, "|", l.blocking ? "LEAK" : "partial", "|", l.notes);
        if (l.blocking) leaks++;
      }
    }
  }
  if (!process.argv.includes("--apply")) return;
  if (leaks) throw new Error("есть утечки ответа");
  const resultPath = base + "-result.json";
  const result: Record<string, { pack: string; accepted?: number; total: number }> =
    existsSync(resultPath) ? JSON.parse(readFileSync(resultPath, "utf8")) : {};
  const sb = getServiceSupabase();
  const existing = await loadExisting();

  await Promise.all(selected.map(async (p) => {
    if (result[p.key]) {
      console.log(p.key, "уже создан", result[p.key].pack);
      return;
    }
    const { data, error } = await sb.from("question_packs")
      .insert({ status: "reviewing", source_notes: p.notes }).select("id").single();
    if (error || !data) throw new Error(error?.message ?? "pack_insert");
    const id = data.id as string;
    result[p.key] = { pack: id, total: p.items.length };
    writeFileSync(resultPath, JSON.stringify(result, null, 2));
    const ok = await reviewDrafts(id, p.items, { concurrency: 6, existing });
    const { error: e2 } = await sb.from("question_packs")
      .update({ status: ok ? "ready" : "failed", error: ok ? null : "empty_after_review" })
      .eq("id", id);
    if (e2) throw new Error(e2.message);
    result[p.key].accepted = ok;
    writeFileSync(resultPath, JSON.stringify(result, null, 2));
    console.log(p.key, id, "принято", ok, "из", p.items.length);
  }));
}
main().catch((e) => { console.error(e); process.exit(1); });
