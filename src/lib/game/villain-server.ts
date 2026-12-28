import "server-only";
import { after } from "next/server";
import {
  curseFromUnknown,
  llmBudgetLeft,
  parseVillainState,
  textForJudge,
  type VillainCurseState,
  type VillainEvent,
} from "@/lib/game/villain";
import { generateVillainLine, villainLlmConfigured } from "@/lib/villain/llm";
import { getServiceSupabase } from "@/lib/supabase/admin";

export function curseForAnswer(
  begun: Record<string, unknown>,
  playerId: unknown,
): VillainCurseState | null {
  const curse = curseFromUnknown(begun.villain_curse);
  if (!curse) return null;
  if (curse.target !== "all" && curse.playerId && curse.playerId !== playerId) {
    return null;
  }
  return curse;
}

export function judgedAnswerText(
  raw: string,
  curse: VillainCurseState | null,
): string {
  return textForJudge(curse, raw, Boolean(curse));
}

/** Не ждём модель: фолбэк уже в room_villain, LLM только уточняет реплику. */
export function scheduleVillainPolish(code: string): void {
  after(async () => {
    try {
      await polishVillainLine(code);
    } catch {
      console.error("villain_polish");
    }
  });
}

export async function polishVillainLine(code: string): Promise<void> {
  if (!villainLlmConfigured()) return;
  const supabase = getServiceSupabase();
  const normalized = code.trim().toUpperCase();
  const { data: room } = await supabase
    .from("rooms")
    .select("id, villain")
    .eq("code", normalized)
    .maybeSingle();
  if (!room?.id || room.villain !== true) return;

  const { data: row } = await supabase
    .from("room_villain")
    .select("line, line_seq, event, curse, rule, llm_calls")
    .eq("room_id", room.id)
    .maybeSingle();
  const state = parseVillainState(row);
  if (!state?.line || !state.event || !llmBudgetLeft(state.llmCalls)) return;

  const { data: claimed } = await supabase
    .from("room_villain")
    .update({ llm_calls: state.llmCalls + 1 })
    .eq("room_id", room.id)
    .eq("line_seq", state.lineSeq)
    .eq("llm_calls", state.llmCalls)
    .select("line_seq")
    .maybeSingle();
  if (!claimed) return;

  const line = await generateVillainLine({
    event: state.event as VillainEvent,
    name: state.curse?.playerName,
    rule: state.curse?.label ?? state.rule?.label,
  });
  if (!line) return;

  await supabase
    .from("room_villain")
    .update({ line, updated_at: new Date().toISOString() })
    .eq("room_id", room.id)
    .eq("line_seq", state.lineSeq);
}
