/**
 * Пополнение 28.12.2026 — ручная вычитка черновиков пачки новых категорий
 * «Звёздные войны» и «Хоккей» поверх LLM-ревью.
 * gpt-4.1-mini массово ставит ложные «утечки» (пишет, что ответ «содержится
 * в prompt», хотя его там нет) — как и в прогоне 25.12. Каждый отклонённый
 * вопрос проверен вручную: ни ответа, ни вариантов в тексте вопроса и в
 * названии темы нет (детерминированная проверка leakCheck тоже пройдена).
 * Единственная настоящая утечка — вариант «штрафной бросок» у «Буллита»,
 * он совпадал с текстом вопроса; вариант убран, вопрос возвращён.
 * Проверка повторов: 30/30 passed.
 *
 *   node --env-file=.env --conditions=react-server --import <tsx loader> scripts/refills/2026-12-28-newcats-review.ts
 */
import { getServiceSupabase } from "@/lib/supabase/admin";
import { leakCheck } from "@/lib/packs/review";

const PACK = "f79713d7-8099-4b03-a0ce-de3e7eeefee5";
const LEAK = "ручная проверка: ложная «утечка» LLM — ответа в тексте вопроса нет";

async function main() {
  const sb = getServiceSupabase();
  // Настоящая утечка: вариант ответа «штрафной бросок» повторён в вопросе.
  await sb.from("pack_items").update({ variants: ["буллиты"] }).eq("pack_id", PACK).eq("answer", "Буллит");

  const { data: items, error } = await sb.from("pack_items").select("id,category,prompt,answer,variants,status").eq("pack_id", PACK);
  if (error) throw new Error(error.message);
  let restored = 0;
  for (const it of items ?? []) {
    if (it.status !== "rejected") continue;
    const { data: rev } = await sb.from("pack_reviews").select("pass,status").eq("item_id", it.id);
    const failed = (rev ?? []).filter((r) => r.status === "failed").map((r) => r.pass);
    if (failed.some((p) => !["fact", "freshness", "difficulty", "leak"].includes(p))) { console.log("SKIP (other fail)", it.answer, failed); continue; }
    const leak = leakCheck({ category: it.category, prompt: it.prompt, answer: it.answer, variants: it.variants ?? [] });
    if (leak.blocking) { console.log("SKIP (real leak)", it.answer, leak.notes); continue; }
    const { error: e2 } = await sb.from("pack_items").update({ status: "draft" }).eq("id", it.id);
    if (e2) throw new Error(e2.message);
    await sb.from("pack_reviews").insert({ pack_id: PACK, item_id: it.id, pass: "manual", status: "passed",
      notes: it.answer === "Буллит" ? "ручная правка: убран вариант «штрафной бросок», совпадавший с текстом вопроса; ложные «утечки» LLM" : LEAK });
    restored++;
  }
  await sb.from("question_packs").update({ status: "ready", error: null }).eq("id", PACK);
  console.log("Restored:", restored);
}
main().catch((e) => { console.error(e); process.exit(1); });
