"use client";

import { useEffect, useRef, useState } from "react";
import {
  speakVillain,
  stopVillainVoice,
  villainHasRussianVoice,
} from "@/lib/villain/voice";
import type { VillainPublicState } from "@/lib/game/villain";

export function VillainBanner({
  villain,
  voiceOn,
  showVoiceToggle,
  onVoice,
}: {
  villain: VillainPublicState | null;
  voiceOn: boolean;
  showVoiceToggle?: boolean;
  onVoice?: (on: boolean) => void;
}) {
  const spoken = useRef(0);
  const [canSpeak, setCanSpeak] = useState(false);

  useEffect(() => {
    const sync = () => setCanSpeak(villainHasRussianVoice());
    sync();
    if (typeof window === "undefined" || !window.speechSynthesis) return;
    window.speechSynthesis.addEventListener("voiceschanged", sync);
    return () => {
      window.speechSynthesis.removeEventListener("voiceschanged", sync);
      stopVillainVoice();
    };
  }, []);

  useEffect(() => {
    if (!villain?.line || villain.lineSeq === spoken.current) return;
    spoken.current = villain.lineSeq;
    if (voiceOn && canSpeak) speakVillain(villain.line);
  }, [villain?.line, villain?.lineSeq, voiceOn, canSpeak]);

  if (!villain) return null;
  const curse = villain.curse;
  const rule = villain.rule;

  return (
    <aside className="villain-banner" role="status">
      <p className="hand villain-kicker">Ведущий-злодей</p>
      {villain.line ? <p className="villain-line">{villain.line}</p> : null}
      {curse ? <p className="villain-curse">{curse.label}</p> : null}
      {rule && !rule.pending ? (
        <p className="villain-curse">{rule.label}</p>
      ) : rule?.pending ? (
        <p className="villain-curse">{rule.label}</p>
      ) : null}
      {showVoiceToggle ? (
        <label className="villain-voice">
          <input
            type="checkbox"
            checked={voiceOn}
            onChange={(event) => onVoice?.(event.target.checked)}
          />
          {voiceOn ? "Выключить голос" : "Включить голос"}
        </label>
      ) : null}
    </aside>
  );
}

export function curseHint(
  villain: VillainPublicState | null,
  playerId: string | null,
): string | null {
  const curse = villain?.curse;
  if (!curse) return null;
  if (curse.target !== "all" && curse.playerId && curse.playerId !== playerId) {
    return `Условие для ${curse.playerName ?? "другого игрока"}: ${curse.label}`;
  }
  return curse.label;
}
