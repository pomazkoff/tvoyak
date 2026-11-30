/**
 * Пополнение 30.11.2026: выкладка картиночных заданий из пачек
 * (scripts/refills/2026-11-30-manual-pictures.ts) в банк ВЫКЛЮЧЕННЫМИ (enabled=false).
 * Эквивалент scripts/refills/2026-11-30-pictures.sql через PostgREST (service role):
 * SUPABASE_ACCESS_TOKEN на боксе нет. Включает Илья вручную на /admin/pictures.
 *
 *   npx tsx --conditions=react-server scripts/refills/2026-11-30-publish-pictures.ts
 */
import { getServiceSupabase } from "@/lib/supabase/admin";

export const PICTURE_PACKS = [
  "c308ca40-94e0-4395-a731-3db87bd5efcd", // rebus
  "268ed4d1-6151-4260-933e-709ab4cdb037", // emoji
  "f46f9c9d-d1df-445e-9a9b-7157e658ae09", // hidden
  "94b2ee10-c523-453f-b8c6-1cc65c7b0c5c", // fragment
  "5a145ffd-9d24-4abe-8c2a-079d74a214ca", // blur
  "6c5f941b-06a4-4e8f-a150-9f62a9b2f1c2", // blur (Броненосец)
  "3291a5fe-57c3-4f91-b93f-f8312cf70e00", // logo
  "0bf6a663-a65f-40d6-b05b-55f5aa026c5a", // logo (eBay)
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
