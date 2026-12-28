/**
 * «Ведущий-злодей»: условия, смена правил, реплики и лимиты.
 * Проверки формата и очки здесь совпадают с SQL в миграции villain_host.
 * Игра не ждёт LLM: сначала пишется запасная фраза, модель только уточняет.
 */

export const VILLAIN_CURSES = [
  "letter",
  "one_word",
  "reverse",
  "caps",
  "half_timer",
  "half_points",
  "double_points",
] as const;

export type VillainCurse = (typeof VILLAIN_CURSES)[number];

export const VILLAIN_TARGETS = ["all", "leader", "outsider", "player"] as const;

export type VillainTarget = (typeof VILLAIN_TARGETS)[number];

export const VILLAIN_RULES = ["double_next", "last_correct"] as const;

export type VillainRule = (typeof VILLAIN_RULES)[number];

export const VILLAIN_EVENTS = [
  "round_start",
  "wrong",
  "streak",
  "lead",
  "comeback",
  "curse",
  "curse_break",
  "rule",
  "finale",
] as const;

export type VillainEvent = (typeof VILLAIN_EVENTS)[number];

/** Не чаще одного условия на 3 сыгранных вопроса. */
export const CURSE_GAP = 3;
/** Максимум смен правил за партию. */
export const MAX_RULE_EVENTS = 2;
/** Потолок вызовов LLM за партию. */
export const MAX_LLM_CALLS = 12;
/** Модель не должна задерживать партию. */
export const LLM_TIMEOUT_MS = 2500;
export const LLM_MAX_TOKENS = 80;

export const CURSE_LETTERS = ["А", "К", "М", "П", "С", "Т", "Б"] as const;

export type VillainPlayer = {
  id: string;
  nickname: string;
  score: number;
};

export type VillainCurseState = {
  kind: VillainCurse;
  letter: string | null;
  target: VillainTarget;
  playerId: string | null;
  playerName: string | null;
  questionId: string | null;
  label: string;
};

export type VillainRuleState = {
  kind: VillainRule;
  questionId: string | null;
  pending: boolean;
  label: string;
  lastCorrectId: string | null;
};

export type VillainPublicState = {
  line: string | null;
  lineSeq: number;
  event: VillainEvent | null;
  curse: VillainCurseState | null;
  rule: VillainRuleState | null;
  llmCalls: number;
};

export function isVillainCurse(value: unknown): value is VillainCurse {
  return (
    typeof value === "string" &&
    (VILLAIN_CURSES as readonly string[]).includes(value)
  );
}

export function isVillainRule(value: unknown): value is VillainRule {
  return (
    typeof value === "string" &&
    (VILLAIN_RULES as readonly string[]).includes(value)
  );
}

export function isVillainTarget(value: unknown): value is VillainTarget {
  return (
    typeof value === "string" &&
    (VILLAIN_TARGETS as readonly string[]).includes(value)
  );
}

export function curseAppliesTo(
  curse: Pick<VillainCurseState, "target" | "playerId"> | null | undefined,
  playerId: string | null | undefined,
): boolean {
  if (!curse) return false;
  if (curse.target === "all") return true;
  return Boolean(playerId && curse.playerId === playerId);
}

function foldLetter(value: string): string {
  return value.toLocaleUpperCase("ru-RU").replace(/Ё/g, "Е");
}

function firstLetter(text: string): string | null {
  const match = text.trim().match(/\p{L}/u);
  return match ? foldLetter(match[0]) : null;
}

export function reverseAnswer(text: string): string {
  return Array.from(text.trim()).reverse().join("");
}

export function wordCount(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

/** Детерминированная проверка условия. Таймер и очки формат не ломают. */
export function curseFormatOk(
  curse: Pick<VillainCurseState, "kind" | "letter">,
  raw: string,
): boolean {
  const text = raw ?? "";
  if (curse.kind === "letter") {
    const need = curse.letter ? foldLetter(curse.letter) : "";
    const got = firstLetter(text);
    return Boolean(need && got && got === need);
  }
  if (curse.kind === "one_word") {
    const trimmed = text.trim();
    return trimmed !== "" && !/\s/.test(trimmed);
  }
  if (curse.kind === "caps") {
    const trimmed = text.trim();
    return trimmed !== "" && trimmed === trimmed.toLocaleUpperCase("ru-RU");
  }
  if (curse.kind === "reverse") {
    return text.trim() !== "";
  }
  return true;
}

export function curseRuleText(
  curse: Pick<VillainCurseState, "kind" | "letter" | "target" | "playerName">,
): string {
  const who =
    curse.target === "all"
      ? "всем"
      : curse.playerName
        ? curse.playerName
        : curse.target === "leader"
          ? "лидеру"
          : curse.target === "outsider"
            ? "аутсайдеру"
            : "одному игроку";
  if (curse.kind === "letter") {
    return `Ответ только на букву «${curse.letter ?? "?"}» — ${who}.`;
  }
  if (curse.kind === "one_word") {
    return `Ответ строго из одного слова — ${who}.`;
  }
  if (curse.kind === "reverse") {
    return `Ответ задом наперёд — ${who}.`;
  }
  if (curse.kind === "caps") {
    return `Ответ только ЗАГЛАВНЫМИ — ${who}.`;
  }
  if (curse.kind === "half_timer") {
    return `Урезанный таймер — ${who}.`;
  }
  if (curse.kind === "half_points") {
    return `Очки за этот вопрос пополам — ${who}.`;
  }
  return `Этот вопрос стоит вдвое — ${who}.`;
}

export function ruleText(kind: VillainRule): string {
  if (kind === "double_next") return "Следующий вопрос стоит вдвое.";
  return "Очки за этот вопрос получает только последний правильный ответ.";
}

export function leaderOf(
  players: readonly VillainPlayer[],
): VillainPlayer | null {
  const seated = [...players];
  if (!seated.length) return null;
  seated.sort(
    (a, b) => b.score - a.score || a.nickname.localeCompare(b.nickname, "ru"),
  );
  return seated[0] ?? null;
}

export function outsiderOf(
  players: readonly VillainPlayer[],
): VillainPlayer | null {
  const seated = [...players];
  if (!seated.length) return null;
  seated.sort(
    (a, b) => a.score - b.score || a.nickname.localeCompare(b.nickname, "ru"),
  );
  return seated[0] ?? null;
}

export function pickTargetPlayer(
  players: readonly VillainPlayer[],
  target: VillainTarget,
  randomId?: string | null,
): VillainPlayer | null {
  if (target === "all" || !players.length) return null;
  if (target === "leader") return leaderOf(players);
  if (target === "outsider") return outsiderOf(players);
  if (randomId) {
    return (
      players.find((player) => player.id === randomId) ?? players[0] ?? null
    );
  }
  return players[0] ?? null;
}

export function pickCurseTarget(
  players: readonly VillainPlayer[],
  roll: number,
): VillainTarget {
  if (players.length < 2) return "all";
  const slot = Math.abs(Math.floor(roll)) % 4;
  return VILLAIN_TARGETS[slot] ?? "all";
}

export function pickCurseKind(roll: number): VillainCurse {
  const slot = Math.abs(Math.floor(roll)) % VILLAIN_CURSES.length;
  return VILLAIN_CURSES[slot] ?? "one_word";
}

export function pickCurseLetter(roll: number): string {
  const slot = Math.abs(Math.floor(roll)) % CURSE_LETTERS.length;
  return CURSE_LETTERS[slot] ?? "К";
}

export function shouldOfferCurse(input: {
  questionsPlayed: number;
  lastCurseAt: number;
  cursesOn: boolean;
  round: number;
}): boolean {
  if (!input.cursesOn || input.round >= 3) return false;
  if (input.questionsPlayed < CURSE_GAP) return false;
  return input.questionsPlayed - input.lastCurseAt >= CURSE_GAP;
}

export function shouldOfferRule(input: {
  questionsPlayed: number;
  ruleEvents: number;
  round: number;
}): boolean {
  if (input.round >= 3) return false;
  if (input.ruleEvents >= MAX_RULE_EVENTS) return false;
  if (input.ruleEvents === 0) return input.questionsPlayed >= 8;
  return input.questionsPlayed >= 18;
}

export function llmBudgetLeft(calls: number): boolean {
  return calls < MAX_LLM_CALLS;
}

/** Текст, который реально судим: при «задом наперёд» переворачиваем ввод. */
export function textForJudge(
  curse: Pick<VillainCurseState, "kind"> | null | undefined,
  raw: string,
  applies: boolean,
): string {
  if (applies && curse?.kind === "reverse") return reverseAnswer(raw);
  return raw;
}

export function villainScoreDelta(input: {
  value: number;
  correct: boolean;
  curse?: VillainCurse | null;
  curseApplies?: boolean;
  rule?: VillainRule | null;
}): number {
  let delta = input.correct ? input.value : -input.value;
  if (input.curseApplies && input.curse === "half_points") {
    delta = Math.trunc(delta / 2);
  } else if (input.curseApplies && input.curse === "double_points") {
    delta *= 2;
  }
  if (input.rule === "double_next") delta *= 2;
  return delta;
}

export type LastCorrectAnswer = {
  playerId: string;
  correct: boolean;
  order: number;
};

/** Кто получает очки при правиле «только последний правильный». */
export function lastCorrectWinner(
  answers: readonly LastCorrectAnswer[],
): string | null {
  const hits = answers
    .filter((row) => row.correct)
    .sort((a, b) => a.order - b.order);
  return hits.at(-1)?.playerId ?? null;
}

export function settleLastCorrect(input: {
  value: number;
  answers: readonly LastCorrectAnswer[];
  curse?: VillainCurse | null;
  curseTargetId?: string | null;
  curseTarget?: VillainTarget | null;
  rule?: VillainRule | null;
}): Record<string, number> {
  const deltas: Record<string, number> = {};
  const winner = lastCorrectWinner(input.answers);
  for (const row of input.answers) {
    const applies = curseAppliesTo(
      {
        target: input.curseTarget ?? "all",
        playerId: input.curseTargetId ?? null,
      },
      row.playerId,
    );
    if (!row.correct) {
      deltas[row.playerId] = villainScoreDelta({
        value: input.value,
        correct: false,
        curse: input.curse,
        curseApplies: applies,
        rule: input.rule === "double_next" ? "double_next" : null,
      });
      continue;
    }
    if (row.playerId === winner) {
      deltas[row.playerId] = villainScoreDelta({
        value: input.value,
        correct: true,
        curse: input.curse,
        curseApplies: applies,
        rule: input.rule === "double_next" ? "double_next" : null,
      });
    } else {
      deltas[row.playerId] = 0;
    }
  }
  return deltas;
}

const FALLBACKS: Record<VillainEvent, readonly string[]> = {
  round_start: [
    "Ну что, {name}, сегодня без поблажек. Посмотрим, кто тут самый смелый.",
    "Раунд открыт. Я уже приготовил пару неудобных вопросов.",
    "Садитесь ближе. Сейчас выясним, кто читал хоть что-нибудь кроме ленты.",
  ],
  wrong: [
    "{name}, это было смело. Неправильно, но смело.",
    "Мимо, {name}. Зато уверенно.",
    "{name}, я почти поверил. Почти.",
  ],
  streak: [
    "{name}, серия промахов уже похожа на стиль.",
    "Три мимо подряд, {name}. Может, моргнём и начнём сначала?",
    "{name} сегодня проверяет не знания, а моё терпение.",
  ],
  lead: [
    "{name} убежал вперёд. Остальные, вы ещё здесь?",
    "Отрыв у {name}. Не расслабляйтесь, я умею портить праздник.",
    "{name} лидирует. Пока что это выглядит слишком спокойно.",
  ],
  comeback: [
    "{name} подобрался ближе. Вот это уже интересно.",
    "Камбэк от {name}. Рано хоронить эту партию.",
    "{name} вернулся в игру. Кто-то сейчас занервничал.",
  ],
  curse: [
    "Новое условие: {rule}",
    "Стоп. Дальше играем так: {rule}",
    "Маленькая пакость от меня: {rule}",
  ],
  curse_break: [
    "{name}, условие было простое. Ответ не засчитан.",
    "Нет, {name}. Сначала правило, потом героизм.",
    "{name} условие проигнорировал — очки тоже проходят мимо.",
  ],
  rule: [
    "Правила чуть поменялись: {rule}",
    "Сюрприз посреди раунда: {rule}",
    "Я тут подумал и решил иначе. {rule}",
  ],
  finale: [
    "Финал. {name}, не делайте вид, что вам всё равно.",
    "Последний вопрос. Кто ошибётся — я запомню.",
    "Финиш близко. {name}, соберитесь, это уже не разминка.",
  ],
};

const BANNED =
  /(хуй|пизд|еба|ёба|бля|сука|мудак|иноагент|экстремист|нацист|хохол|москал)/i;

export function fallbackLine(
  event: VillainEvent,
  input: {
    name?: string | null;
    rule?: string | null;
    salt?: number;
  } = {},
): string {
  const list = FALLBACKS[event];
  const index = Math.abs(Math.floor(input.salt ?? 0)) % list.length;
  const template = list[index] ?? list[0] ?? "Играем дальше.";
  const name = (input.name ?? "друзья").trim() || "друзья";
  const rule = (input.rule ?? "").trim();
  return template.replaceAll("{name}", name).replaceAll("{rule}", rule);
}

export function sanitizeVillainLine(raw: string): string | null {
  const text = raw.replace(/["«»]/g, "").replace(/\s+/g, " ").trim();
  if (text.length < 8 || text.length > 180) return null;
  if (BANNED.test(text)) return null;
  const sentences = text.split(/(?<=[.!?…])\s+/).filter(Boolean);
  if (sentences.length > 2) return sentences.slice(0, 2).join(" ");
  return text;
}

export function villainPrompt(input: {
  event: VillainEvent;
  name?: string | null;
  rule?: string | null;
  scores?: string | null;
}): { system: string; user: string } {
  return {
    system:
      "Ты язвительный, но беззлобный ведущий вечеринки. Пиши по-русски, 1–2 коротких предложения, без мата, без шуток про внешность, пол, национальность, политику. Не используй слова иноагент и экстремист. Не называй телешоу. Обращайся к игроку по имени или ко всем сразу.",
    user: [
      `Событие: ${input.event}.`,
      input.name ? `Игрок: ${input.name}.` : "Игрок: все.",
      input.rule ? `Условие: ${input.rule}.` : "",
      input.scores ? `Счёт: ${input.scores}.` : "",
      "Ответь только репликой ведущего.",
    ]
      .filter(Boolean)
      .join(" "),
  };
}

export function parseVillainState(value: unknown): VillainPublicState | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  const curseRaw = row.curse;
  let curse: VillainCurseState | null = null;
  if (curseRaw && typeof curseRaw === "object") {
    const item = curseRaw as Record<string, unknown>;
    if (isVillainCurse(item.kind) && isVillainTarget(item.target)) {
      curse = {
        kind: item.kind,
        letter: typeof item.letter === "string" ? item.letter : null,
        target: item.target,
        playerId: typeof item.player_id === "string" ? item.player_id : null,
        playerName:
          typeof item.player_name === "string" ? item.player_name : null,
        questionId:
          typeof item.question_id === "string" ? item.question_id : null,
        label:
          typeof item.label === "string"
            ? item.label
            : curseRuleText({
                kind: item.kind,
                letter: typeof item.letter === "string" ? item.letter : null,
                target: item.target,
                playerName:
                  typeof item.player_name === "string"
                    ? item.player_name
                    : null,
              }),
      };
    }
  }
  const ruleRaw = row.rule;
  let rule: VillainRuleState | null = null;
  if (ruleRaw && typeof ruleRaw === "object") {
    const item = ruleRaw as Record<string, unknown>;
    if (isVillainRule(item.kind)) {
      rule = {
        kind: item.kind,
        questionId:
          typeof item.question_id === "string" ? item.question_id : null,
        pending: item.pending === true,
        label:
          typeof item.label === "string" ? item.label : ruleText(item.kind),
        lastCorrectId:
          typeof item.last_correct_id === "string"
            ? item.last_correct_id
            : null,
      };
    }
  }
  return {
    line: typeof row.line === "string" ? row.line : null,
    lineSeq: typeof row.line_seq === "number" ? row.line_seq : 0,
    event:
      typeof row.event === "string" &&
      (VILLAIN_EVENTS as readonly string[]).includes(row.event)
        ? (row.event as VillainEvent)
        : null,
    curse,
    rule,
    llmCalls: typeof row.llm_calls === "number" ? row.llm_calls : 0,
  };
}

export function curseFromUnknown(value: unknown): VillainCurseState | null {
  return parseVillainState({ curse: value })?.curse ?? null;
}
