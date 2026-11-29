import type { BoardCell } from "@/components/game/board";

/**
 * На экране вопрос со своим звуком (ролик YouTube/VK/Rutube или превью
 * трека) — фоновую музыку на это время ставим на паузу. Держим паузу и на
 * вскрытии ответа: ролик остаётся на экране до возврата на поле.
 * Текстовые и картиночные вопросы сюда не входят: там фон играет тише
 * (см. isQuestionMusicPhase).
 */
export function mediaPlaysSound(
  cell: Pick<
    BoardCell,
    "kind" | "youtube_id" | "vk_url" | "rutube_url" | "audio_url"
  >,
  phase: string,
): boolean {
  if (["lobby", "board", "cat_pick", "finished"].includes(phase)) return false;
  if (cell.kind !== "video" && cell.kind !== "music") return false;
  return Boolean(
    cell.youtube_id || cell.vk_url || cell.rutube_url || cell.audio_url,
  );
}

/**
 * Фазы, когда на экране вопрос (обычный режим и «Вместе», включая финальные
 * ставки). На поле, в лобби, на сюрпризе и после окончания партии фон идёт
 * обычной громкостью; здесь — приглушённо, если только вопрос без своего звука.
 */
export const QUESTION_MUSIC_PHASES = [
  "question",
  "buzzing",
  "answering",
  "judging",
  "reveal",
  "wager",
] as const;

export function isQuestionMusicPhase(phase: string): boolean {
  return (QUESTION_MUSIC_PHASES as readonly string[]).includes(phase);
}
