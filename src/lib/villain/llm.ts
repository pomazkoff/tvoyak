import "server-only";
import {
  LLM_MAX_TOKENS,
  LLM_TIMEOUT_MS,
  sanitizeVillainLine,
  villainPrompt,
  type VillainEvent,
} from "@/lib/game/villain";

const DEFAULT_MODEL = "google/gemini-2.5-flash";

function apiKeys(): string[] {
  return [
    process.env.OPENROUTER_API_KEY,
    process.env.OPENROUTER_API_KEY_FALLBACK,
  ].filter((key, index, all): key is string =>
    Boolean(key && all.indexOf(key) === index),
  );
}

export function villainLlmConfigured(): boolean {
  return apiKeys().length > 0;
}

/**
 * Короткая реплика злодея. Таймаут жёсткий: партия уже показала фолбэк.
 */
export async function generateVillainLine(input: {
  event: VillainEvent;
  name?: string | null;
  rule?: string | null;
  scores?: string | null;
}): Promise<string | null> {
  const keys = apiKeys();
  if (!keys.length) return null;
  const model = process.env.OPENROUTER_MODEL || DEFAULT_MODEL;
  const prompt = villainPrompt(input);

  for (const key of keys) {
    try {
      const response = await fetch(
        "https://openrouter.ai/api/v1/chat/completions",
        {
          method: "POST",
          signal: AbortSignal.timeout(LLM_TIMEOUT_MS),
          headers: {
            Authorization: `Bearer ${key}`,
            "Content-Type": "application/json",
            "X-Title": "Tvoyak villain host",
          },
          body: JSON.stringify({
            model,
            temperature: 0.8,
            max_tokens: LLM_MAX_TOKENS,
            reasoning: { effort: "low", exclude: true },
            messages: [
              { role: "system", content: prompt.system },
              { role: "user", content: prompt.user },
            ],
          }),
        },
      );
      if (!response.ok) {
        if (response.status === 401 || response.status === 403) continue;
        return null;
      }
      const payload = (await response.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      return sanitizeVillainLine(payload.choices?.[0]?.message?.content ?? "");
    } catch {
      return null;
    }
  }
  return null;
}
