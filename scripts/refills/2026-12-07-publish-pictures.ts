/**
 * Пополнение 07.12.2026: выкладка картиночных заданий из пачек
 * (scripts/refills/2026-12-07-manual-pictures.ts) в банк ВЫКЛЮЧЕННЫМИ (enabled=false).
 * Эквивалент scripts/refills/2026-12-07-pictures.sql через PostgREST (service role):
 * SUPABASE_ACCESS_TOKEN на боксе нет. Включает Илья вручную на /admin/pictures.
 *
 *   npx tsx --conditions=react-server scripts/refills/2026-12-07-publish-pictures.ts
 */
import { getServiceSupabase } from "@/lib/supabase/admin";

export const PICTURE_PACKS = [
  "ee15c587-2149-411f-a2dd-59f38f054377", // rebus (6)
  "79830c25-7a6b-48d3-9748-f958e0606662", // emoji (6)
  "ec5c20a1-13dd-47c3-bb97-59f518b04c4e", // hidden (6)
  "193f06d2-8668-4907-a8a7-1a0d7aba8a77", // fragment (5)
  "b2b32536-7a57-4b70-be4c-2d3acc80cff0", // blur (5)
  "9d3f2eb2-276d-460f-9154-b9c831ac68d7", // logo (2; Threads и Messenger отклонены ревью — бренды Meta)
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
