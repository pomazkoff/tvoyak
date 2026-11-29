// Выбор источника для экрана вопроса и что делать, если он не заиграл.
// VK с хешем — основной (YouTube в России часто не открывается), затем
// YouTube и Rutube. Свой audio_url у вопросов «только звук» важнее всех.

import { parseVkVideo } from "@/lib/media/vk";

export type MediaProvider = "youtube" | "vk" | "rutube" | "none";

export type MediaSourceCell = {
  kind?: string | null;
  curtain?: boolean | null;
  audio_url?: string | null;
  youtube_id?: string | null;
  vk_url?: string | null;
  rutube_url?: string | null;
};

/** VK с хешем — основной источник; без хеша встраивание не откроется. */
export function hasVk(cell: MediaSourceCell): boolean {
  return Boolean(cell.vk_url && parseVkVideo(cell.vk_url)?.hash);
}

function hasProvider(cell: MediaSourceCell, provider: MediaProvider): boolean {
  if (provider === "vk") return hasVk(cell);
  if (provider === "youtube") return Boolean(cell.youtube_id);
  if (provider === "rutube") return Boolean(cell.rutube_url);
  return false;
}

export function firstProvider(cell: MediaSourceCell): MediaProvider {
  // Вопрос только на слух со своим звуком (/media/…) — играем его сразу:
  // YouTube в России без VPN не открывается, а свой файл грузится всегда.
  if (cell.audio_url && (cell.kind === "music" || cell.curtain)) return "none";
  if (hasVk(cell)) return "vk";
  if (cell.youtube_id) return "youtube";
  return cell.rutube_url ? "rutube" : "none";
}

/** Куда уходить, если источник не открылся: VK → YouTube → Rutube. */
export function nextProvider(
  cell: MediaSourceCell,
  failed: MediaProvider,
): MediaProvider {
  const order: MediaProvider[] = ["vk", "youtube", "rutube"];
  const from = order.indexOf(failed);
  for (const provider of order.slice(from + 1))
    if (hasProvider(cell, provider)) return provider;
  return "none";
}

/**
 * Автозапуск после голоса ведущего часто блокируется (жест «открыть вопрос»
 * уже несколько секунд назад). Если запасного источника нет, не прячем плеер
 * за «Ролик не открылся», а просим нажать кнопку: на ТВ клик по iframe
 * не доходит.
 */
export function shouldAskTapInsteadOfGivingUp(
  cell: MediaSourceCell,
  failed: MediaProvider,
): boolean {
  return nextProvider(cell, failed) === "none";
}
