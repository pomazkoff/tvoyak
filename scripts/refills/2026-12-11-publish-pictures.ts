/**
 * Пополнение 11.12.2026: выкладка картиночных заданий из пачек
 * (scripts/refills/2026-12-11-manual-pictures.ts) в банк ВЫКЛЮЧЕННЫМИ (enabled=false).
 * Эквивалент scripts/refills/2026-12-11-pictures.sql через PostgREST (service role):
 * SUPABASE_ACCESS_TOKEN на боксе нет. Включает Илья вручную на /admin/pictures.
 *
 *   npx tsx --conditions=react-server scripts/refills/2026-12-11-publish-pictures.ts
 */
import { getServiceSupabase } from "@/lib/supabase/admin";

export const PICTURE_PACKS = [
  "17435a74-53b1-4979-ad72-18c7017c2542", // rebus (6)
  "95fa99f3-7de2-4a17-8e90-0bda1bb4bbb4", // emoji (6)
  "fdcdc126-d59f-4002-b91c-2dfb4f77e75d", // hidden (6)
  "1993749c-c299-485f-b3ee-5748ccea591b", // fragment (5)
  "7d4fb745-8d91-4dba-8f8a-efe9ec3b9797", // blur (5)
  "6a211a22-a540-4c22-9406-2784df93aaa4", // logo (1: Discord; Pinterest, Gmail, Mastodon отклонены — буква названия на знаке)
  "c9507fcd-da8b-46c1-b2db-b84ba0d0af83", // logo (1: Nintendo Switch)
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
