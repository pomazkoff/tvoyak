/**
 * Пополнение 25.12.2026: выкладка картиночных заданий из пачек
 * (scripts/refills/2026-12-25-manual-pictures.ts) в банк ВЫКЛЮЧЕННЫМИ (enabled=false).
 * Включает Илья вручную на /admin/pictures.
 *
 *   npx tsx --conditions=react-server scripts/refills/2026-12-25-publish-pictures.ts
 */
import { getServiceSupabase } from "@/lib/supabase/admin";

export const PICTURE_PACKS = [
  "754b19e9-828e-4cf7-935a-2e100b3ee445", // rebus
  "7737eed1-0e4c-4093-ad14-76cdb755f4f3", // emoji
  "222d6cb9-fcc4-46f2-8dbd-ac1b3b573335", // hidden
  "0ebb6d01-44c9-4de7-8b3e-7fe91a70352f", // fragment
  "f45a75c1-f52d-497f-88f8-b5ac27612440", // blur
  "7f5c1920-ece3-4284-809f-69575ec63031", // logo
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
