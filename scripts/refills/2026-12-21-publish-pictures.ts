/**
 * Пополнение 21.12.2026: выкладка картиночных заданий из пачек
 * (scripts/refills/2026-12-21-manual-pictures.ts) в банк ВЫКЛЮЧЕННЫМИ (enabled=false).
 * Включает Илья вручную на /admin/pictures.
 *
 *   npx tsx --conditions=react-server scripts/refills/2026-12-21-publish-pictures.ts
 */
import { getServiceSupabase } from "@/lib/supabase/admin";

export const PICTURE_PACKS = [
  "422e9504-f0ec-4e03-b05b-190ec9da4d77", // rebus (3)
  "786c74d6-7447-4a9b-93b3-196fbdb982bd", // emoji (1)
  "bfcab72f-b843-4630-9452-d19089d0f00d", // hidden (2)
  "dde6754d-f292-4cfa-b745-0560b46fbd91", // fragment (4)
  "289feb69-a49b-478f-856c-ddeaa280fc0c", // blur (4)
  "3de69577-b666-47af-8f8c-a969e0f63c94", // logo (4)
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
