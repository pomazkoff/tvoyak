/**
 * Пополнение 18.12.2026: выкладка картиночных заданий из пачек
 * (scripts/refills/2026-12-18-manual-pictures.ts) в банк ВЫКЛЮЧЕННЫМИ (enabled=false).
 * Включает Илья вручную на /admin/pictures.
 *
 *   npx tsx --conditions=react-server scripts/refills/2026-12-18-publish-pictures.ts
 */
import { getServiceSupabase } from "@/lib/supabase/admin";

export const PICTURE_PACKS = [
  "01804e8e-b099-4c69-ad2c-56e9e10b02c8", // rebus (4)
  "2bb2c716-8263-413c-936e-5c3af52b91ea", // emoji (4)
  "75082184-77e6-4642-917a-accbf4ddbee4", // hidden (3)
  "d66bf84c-81b4-4e1d-9385-e441bff68ba5", // fragment (4)
  "84d5247e-dbf8-4fc0-a1df-03a7c6fa0f91", // blur (5)
  "101165e2-d124-4d16-ae9c-530603340176", // logo (5)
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
