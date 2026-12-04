/**
 * Пополнение 04.12.2026: выкладка картиночных заданий из пачек
 * (scripts/refills/2026-12-04-manual-pictures.ts) в банк ВЫКЛЮЧЕННЫМИ (enabled=false).
 * Эквивалент scripts/refills/2026-12-04-pictures.sql через PostgREST (service role):
 * SUPABASE_ACCESS_TOKEN на боксе нет. Включает Илья вручную на /admin/pictures.
 *
 *   npx tsx --conditions=react-server scripts/refills/2026-12-04-publish-pictures.ts
 */
import { getServiceSupabase } from "@/lib/supabase/admin";

export const PICTURE_PACKS = [
  "db0ae0d9-6c69-4935-9c5e-f05e561d1dae", // rebus (9)
  "6205d0fa-90f0-4dc0-a07d-c53a36737315", // emoji (4)
  "c0b818a8-4972-4e26-a14f-331e66ea9179", // emoji (Дюна, Кунг-фу Панда — повтор с исправленными variants)
  "5ec60dbd-8e79-40ff-8b25-ca4e0a58e5b4", // hidden (5)
  "f77eb7e0-7f11-4300-a5cb-63be6ea9df83", // fragment (5)
  "b16e34cf-faeb-4800-93fa-0c4f1e3f879c", // blur (5)
  "e83f3111-392b-4250-b93e-d59c011aca20", // logo (5; первая пачка c20e0c27 отбракована целиком — вордмарки)
];

const COLUMNS =
  "category, prompt, answer, variants, kind, youtube_id, vk_url, image_url, start_seconds, end_seconds, curtain, audio_url, pack_id, value, picture, picture_spec, reveal_seconds, image_credit, image_license, image_page";

async function main() {
  const supabase = getServiceSupabase();
  const { data: items, error } = await supabase
    .from("pack_items")
    .select(COLUMNS)
    .eq("status", "draft")
    .in("pack_id", PICTURE_PACKS);
  if (error || !items) throw new Error(error?.message ?? "items");
  const rows = items.map((item) => ({ ...item, curtain: item.curtain ?? false, enabled: false }));
  const { error: insertError } = await supabase
    .from("question_bank")
    .upsert(rows, { onConflict: "category,prompt", ignoreDuplicates: true });
  if (insertError) throw new Error(insertError.message);
  await supabase.from("pack_items").update({ status: "approved" }).eq("status", "draft").in("pack_id", PICTURE_PACKS);
  await supabase.from("question_packs").update({ status: "approved" }).in("id", PICTURE_PACKS);
  const count: Record<string, number> = {};
  for (const row of rows) count[row.category as string] = (count[row.category as string] ?? 0) + 1;
  console.log("в банк выключенными:", rows.length, count);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
