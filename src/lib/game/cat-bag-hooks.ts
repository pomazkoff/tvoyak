import type { CatBagKind } from "@/lib/game/cat-bag";

/**
 * Точка расширения для ведущего-злодея: сюда можно повесить реакцию на
 * анонс сюрприза. Раунд «Ограбление» этот модуль не трогает.
 */
export type CatBagAnnounce = {
  roomId: string;
  code: string;
  kind: CatBagKind;
  title: string;
};

type Listener = (event: CatBagAnnounce) => void;

const listeners = new Set<Listener>();

export function onCatBagAnnounce(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function emitCatBagAnnounce(event: CatBagAnnounce): void {
  for (const listener of listeners) {
    try {
      listener(event);
    } catch {
      // Слушатель не должен ронять партию.
    }
  }
}
