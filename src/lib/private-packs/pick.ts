import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { isHeistQuestion, type HeistQuestion } from "@/lib/game/heist";
import { pickPrivateThenBank } from "@/lib/private-packs/board";
import {
  loadPrivatePackItems,
  roomPrivatePackId,
} from "@/lib/private-packs/room";
import type { PrivatePackItemRow } from "@/lib/private-packs/types";

export async function loadRoomPrivateItems(
  supabase: SupabaseClient,
  roomId: string,
): Promise<PrivatePackItemRow[]> {
  const packId = await roomPrivatePackId(supabase, roomId);
  if (!packId) return [];
  return loadPrivatePackItems(supabase, packId);
}

export function unusedPrivateQuestions(
  items: PrivatePackItemRow[],
  takenPrompts: ReadonlySet<string>,
): PrivatePackItemRow[] {
  return items.filter(
    (item) => item.kind !== "image" && !takenPrompts.has(item.prompt),
  );
}

export async function pickCatBagQuestion(
  supabase: SupabaseClient,
  roomId: string,
  takenPrompts: ReadonlySet<string>,
  random: () => number,
): Promise<{
  prompt: string;
  answer: string;
  variants: string[];
  category: string;
} | null> {
  const privateItems = unusedPrivateQuestions(
    await loadRoomPrivateItems(supabase, roomId),
    takenPrompts,
  );
  if (privateItems.length) {
    const row = privateItems[Math.floor(random() * privateItems.length)];
    if (!row) return null;
    return {
      prompt: row.prompt,
      answer: row.answer,
      variants: Array.isArray(row.variants) ? row.variants : [],
      category: row.category,
    };
  }

  const { data } = await supabase
    .from("question_bank")
    .select("prompt, answer, variants, category, kind")
    .eq("kind", "text")
    .limit(80);
  const pool = (data ?? []).filter(
    (row: { prompt: string }) => !takenPrompts.has(row.prompt),
  );
  const row = pool[Math.floor(random() * pool.length)] as
    | {
        prompt: string;
        answer: string;
        variants: string[] | null;
        category: string;
      }
    | undefined;
  if (!row) return null;
  return {
    prompt: row.prompt,
    answer: row.answer,
    variants: Array.isArray(row.variants) ? row.variants : [],
    category: row.category,
  };
}

function asHeistQuestion(row: {
  id: string;
  prompt: string;
  answer: string;
  category: string;
}): HeistQuestion {
  return {
    id: row.id,
    prompt: row.prompt,
    answer: row.answer,
    category: row.category,
  };
}

export async function loadHeistBankForRoom(
  supabase: SupabaseClient,
  roomId: string,
  publicBank: HeistQuestion[],
): Promise<HeistQuestion[]> {
  const items = await loadRoomPrivateItems(supabase, roomId);
  if (!items.length) return publicBank;
  const privateRows = items.flatMap((item) => {
    const row = {
      prompt: item.prompt,
      answer: item.answer,
      kind: item.kind,
      picture: null,
      enabled: true,
      audio_url: null,
      youtube_id: null,
    };
    if (!isHeistQuestion(row)) return [];
    return [
      asHeistQuestion({
        id: item.id,
        prompt: item.prompt,
        answer: item.answer,
        category: item.category,
      }),
    ];
  });
  return pickPrivateThenBank(privateRows, publicBank, 18);
}
