/**
 * Пополнение 14.12.2026: выкладка картиночных заданий из пачек
 * (scripts/refills/2026-12-14-manual-pictures.ts) в банк ВЫКЛЮЧЕННЫМИ (enabled=false).
 * Эквивалент scripts/refills/2026-12-14-pictures.sql через PostgREST (service role):
 * SUPABASE_ACCESS_TOKEN на боксе нет. Включает Илья вручную на /admin/pictures.
 *
 *   npx tsx --conditions=react-server scripts/refills/2026-12-14-publish-pictures.ts
 */
import { getServiceSupabase } from "@/lib/supabase/admin";

export const PICTURE_PACKS = [
  "014092a4-9fa9-4a5a-b697-2d213417bda0", // rebus (6)
  "9c880147-6f4c-48bc-8d66-6723a47b152e", // emoji (6)
  "482fa924-8813-426c-bbd7-9e54c7978311", // hidden (6)
  "508d3695-17d6-4e80-b5ba-505c0e35c2e6", // fragment (4)
  "2fc6a13b-4c87-4a00-9b59-09f3cad17f5b", // blur (5)
  "e8b0f4c3-d984-4765-a578-57aebbc6563f", // logo (2: Google Play, Красный Крест; Messenger и Threads отклонены — бренды Meta)
  "06fded61-fdbf-463d-a373-47dd37321d7b", // logo (1: Brave; первый запуск 86b37185… отклонён — «браузер» в вариантах)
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
