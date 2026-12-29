import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { planPrivateBoard } from "@/lib/private-packs/board";
import { findLivePack } from "@/lib/private-packs/store";
import type { PrivatePackItemRow } from "@/lib/private-packs/types";

export async function roomPrivatePackId(
  supabase: SupabaseClient,
  roomId: string,
): Promise<string | null> {
  const { data, error } = await supabase
    .from("room_secrets")
    .select("private_pack_id")
    .eq("room_id", roomId)
    .maybeSingle();
  if (error || !data?.private_pack_id) return null;
  return String(data.private_pack_id);
}

export async function loadPrivatePackItems(
  supabase: SupabaseClient,
  packId: string,
): Promise<PrivatePackItemRow[]> {
  const { data, error } = await supabase
    .from("private_pack_items")
    .select("id, category, prompt, answer, variants, value, kind, image_path")
    .eq("pack_id", packId)
    .order("sort_order", { ascending: true });
  if (error || !data) return [];
  return data as PrivatePackItemRow[];
}

export async function attachPrivatePackToRoom(
  supabase: SupabaseClient,
  roomId: string,
  packRef: string,
): Promise<
  { ok: true; slug: string; title: string } | { ok: false; error: string }
> {
  const pack = await findLivePack(supabase, packRef);
  if (!pack) return { ok: false, error: "private_pack_unavailable" };
  const items = await loadPrivatePackItems(supabase, pack.id);
  const board = planPrivateBoard(items);
  if (!board.ok) return { ok: false, error: board.error };

  const { error } = await supabase
    .from("room_secrets")
    .update({ private_pack_id: pack.id, board_categories: null })
    .eq("room_id", roomId);
  if (error) return { ok: false, error: "private_pack_unavailable" };
  return { ok: true, slug: pack.slug, title: pack.title };
}

export async function roomPrivatePackPublic(
  supabase: SupabaseClient,
  roomId: string,
): Promise<{ slug: string; title: string } | null> {
  const packId = await roomPrivatePackId(supabase, roomId);
  if (!packId) return null;
  const { data } = await supabase
    .from("private_packs")
    .select("slug, title, deleted_at, expires_at")
    .eq("id", packId)
    .maybeSingle();
  if (!data || data.deleted_at) return null;
  if (data.expires_at && Date.parse(String(data.expires_at)) <= Date.now()) {
    return null;
  }
  return { slug: String(data.slug), title: String(data.title) };
}
