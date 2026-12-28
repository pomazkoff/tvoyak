/**
 * Озвучка реплик злодея. MVP — Web Speech API.
 * Позже сюда можно подставить другой TTS, не трогая экраны.
 */

export type VillainVoiceProvider = {
  speak(text: string): boolean;
  stop(): void;
  hasRussianVoice(): boolean;
};

function russianVoice(): SpeechSynthesisVoice | null {
  if (typeof window === "undefined" || !window.speechSynthesis) return null;
  const voices = window.speechSynthesis.getVoices();
  return (
    voices.find((voice) => voice.lang.toLowerCase().startsWith("ru")) ?? null
  );
}

export function browserVillainVoice(): VillainVoiceProvider {
  return {
    hasRussianVoice() {
      return russianVoice() !== null;
    },
    speak(text: string) {
      if (typeof window === "undefined" || !window.speechSynthesis)
        return false;
      const voice = russianVoice();
      if (!voice) return false;
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.voice = voice;
      utter.lang = voice.lang || "ru-RU";
      utter.rate = 1.02;
      window.speechSynthesis.speak(utter);
      return true;
    },
    stop() {
      if (typeof window === "undefined" || !window.speechSynthesis) return;
      window.speechSynthesis.cancel();
    },
  };
}

let provider: VillainVoiceProvider = browserVillainVoice();

export function setVillainVoiceProvider(next: VillainVoiceProvider): void {
  provider = next;
}

export function speakVillain(text: string): boolean {
  return provider.speak(text);
}

export function stopVillainVoice(): void {
  provider.stop();
}

export function villainHasRussianVoice(): boolean {
  return provider.hasRussianVoice();
}
