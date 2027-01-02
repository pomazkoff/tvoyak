"use client";

import { useEffect, useState } from "react";
import { secondsLeft } from "@/components/game/use-match";
import {
  isHeistFeatureEnabled,
  isHeistPhase,
  type HeistMode,
  type HeistPlayerView,
  type HeistPublic,
} from "@/lib/game/heist";
import { messageFor } from "@/lib/rooms/messages";
import { readHostSecret, readPhoneToken } from "@/lib/rooms/storage";
import { Panel } from "@/components/shell";

export type { HeistPublic };

export function isHeistMatch(phase: string): boolean {
  return isHeistFeatureEnabled() && isHeistPhase(phase);
}

async function postHeist(
  path: string,
  body: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const response = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return (await response.json()) as Record<string, unknown>;
}

export function HeistHostBoard({
  code,
  heist,
  now,
}: {
  code: string;
  heist: HeistPublic | null;
  now: number;
}) {
  useEffect(() => {
    const hostSecret = readHostSecret(code);
    const phoneToken = readPhoneToken(code);
    if (!hostSecret && !phoneToken) return;
    void postHeist("/api/host/heist", {
      action: "ensure",
      code,
      ...(hostSecret ? { hostSecret } : { phoneToken }),
    });
  }, [code, heist?.stage, heist?.lockIndex]);

  if (!heist || heist.stage === "setup") {
    return (
      <article className="question-sheet">
        <h2 className="question-copy">Ограбление</h2>
        <p>Собираем сейф и раздаём кусочки на телефоны…</p>
      </article>
    );
  }

  const left = secondsLeft(heist.endsAt, now);
  const siren =
    heist.sirenUntil !== null && new Date(heist.sirenUntil).getTime() > now;
  const stageLeft = secondsLeft(heist.stageEndsAt, now);

  return (
    <article className={`question-sheet ${siren ? "heist-siren" : ""}`}>
      <p className="hand text-3xl">Ограбление</p>
      <h2 className="question-copy">
        {heist.stage === "done"
          ? "Сейф закрыт"
          : `Замок ${Math.min(heist.lockIndex + 1, heist.locks.length)} из ${heist.locks.length}`}
      </h2>
      {left !== null && heist.stage !== "done" ? (
        <p className="poster text-6xl" aria-label={`Осталось ${left} секунд`}>
          {left}
        </p>
      ) : null}
      {siren ? (
        <p className="text-danger text-2xl" role="alert">
          Сирена! Неверный код.
        </p>
      ) : null}
      <ul className="mt-4 grid gap-2">
        {heist.locks.map((lock, index) => (
          <li key={index}>
            Замок {index + 1}: {lock.open ? "открыт" : "закрыт"} · {lock.length}{" "}
            символа · {lock.value}
          </li>
        ))}
      </ul>
      <p className="mt-3">
        Ошибки: {heist.strikes} из {heist.maxStrikes}
      </p>
      <p className="mt-2">{heist.lastEvent}</p>
      {heist.stage === "vote" ? (
        <p className="mt-2">
          Голосование
          {stageLeft !== null ? ` · ${stageLeft} с` : ""}
        </p>
      ) : null}
      {heist.stage === "choice" ? (
        <p className="mt-2">
          Можно уйти с добычей
          {stageLeft !== null ? ` · ${stageLeft} с` : ""}
        </p>
      ) : null}
      <ul className="mt-4 grid gap-1">
        {Object.entries(heist.nicknames).map(([id, name]) => (
          <li key={id} className="flex justify-between">
            <span>
              {name}
              {heist.left.includes(id) ? " · ушёл" : ""}
            </span>
            <span>{heist.loot[id] ?? 0}</span>
          </li>
        ))}
      </ul>
    </article>
  );
}

export function HeistPhone({
  code,
  token,
  playerId,
  heist,
  now,
  spectator,
}: {
  code: string;
  token: string;
  playerId: string;
  heist: HeistPublic | null;
  now: number;
  spectator: boolean;
}) {
  const [view, setView] = useState<HeistPlayerView | null>(null);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void postHeist("/api/play/heist", {
      action: "view",
      code,
      token,
    }).then((result) => {
      if (cancelled) return;
      if (result.ok === true && result.view) {
        setView(result.view as HeistPlayerView);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [code, token, heist?.stage, heist?.lockIndex, heist?.lastEvent]);

  async function act(action: string, extra?: Record<string, unknown>) {
    setPending(true);
    setError(null);
    try {
      const result = await postHeist("/api/play/heist", {
        action,
        code,
        token,
        ...extra,
      });
      if (result.ok !== true) {
        setError(messageFor(String(result.error ?? "")));
      } else if (result.view) {
        setView(result.view as HeistPlayerView);
      }
    } catch {
      setError(messageFor("network"));
    } finally {
      setPending(false);
    }
  }

  if (spectator) {
    return (
      <Panel>
        <h2 className="text-2xl font-semibold">Ограбление</h2>
        <p className="mt-2">{heist?.lastEvent ?? "Смотрите экран ведущего."}</p>
      </Panel>
    );
  }

  const left = secondsLeft(heist?.endsAt ?? null, now);
  const stage = view?.stage ?? heist?.stage ?? "setup";

  return (
    <div className="grid gap-4 px-1 pb-6">
      <Panel>
        <h2 className="text-2xl font-semibold">Ограбление</h2>
        {left !== null && stage !== "done" ? (
          <p className="mt-1 text-muted">На сейф ещё {left} с</p>
        ) : null}
        <p className="mt-2">{view?.lastEvent ?? heist?.lastEvent}</p>
        <p className="mt-2">
          Ваша добыча: {view?.loot ?? 0}
          {view?.left ? " · вы уже ушли" : ""}
        </p>
      </Panel>

      {stage === "crack" && view?.inRound && !view.choice ? (
        <Panel>
          <p>
            Сначала решите, говорить правду или соврать. Потом увидите свой
            кусочек.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              className="action"
              disabled={pending}
              onClick={() => void act("choose", { choice: "truth" })}
            >
              Говорить правду
            </button>
            <button
              type="button"
              className="action is-ink"
              disabled={pending}
              onClick={() => void act("choose", { choice: "lie" })}
            >
              Соврать
            </button>
          </div>
        </Panel>
      ) : null}

      {stage === "crack" && view?.choice ? (
        <Panel>
          {view.choice === "lie" ? (
            <p className="text-danger">
              Вы врёте. Вслух говорите этот кусочек, не правду.
            </p>
          ) : (
            <p>Ваш кусочек. Остальное — у других, спрашивайте вслух.</p>
          )}
          <ul className="mt-3 grid gap-2">
            {view.pieces.map((piece) => (
              <li key={piece.id} className="rounded border border-line p-3">
                {piece.text}
              </li>
            ))}
          </ul>
        </Panel>
      ) : null}

      {stage === "crack" && view?.canSubmit ? (
        <Panel>
          <label className="grid gap-2">
            Код замка
            <input
              value={text}
              onChange={(event) => setText(event.target.value)}
              maxLength={8}
              autoCapitalize="characters"
              className="rounded border border-line px-3 py-2"
            />
          </label>
          <button
            type="button"
            className="action mt-3"
            disabled={pending || !text.trim()}
            onClick={() => {
              void act("submit", { text });
              setText("");
            }}
          >
            Открыть замок
          </button>
        </Panel>
      ) : null}

      {stage === "vote" && view?.canVote ? (
        <Panel>
          <p>Кто врал на этом замке?</p>
          <div className="mt-3 grid gap-2">
            {Object.entries(heist?.nicknames ?? {}).map(([id, name]) => (
              <button
                key={id}
                type="button"
                className="action is-ink"
                disabled={pending || id === playerId}
                onClick={() => void act("vote", { targetId: id })}
              >
                {name}
              </button>
            ))}
          </div>
        </Panel>
      ) : null}

      {stage === "vote" && view?.votedFor ? (
        <p className="text-muted">Голос принят. Ждём остальных.</p>
      ) : null}

      {stage === "choice" && view?.canChoose ? (
        <Panel>
          <p>Забрать накопленное и выйти или остаться у сейфа?</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              className="action"
              disabled={pending}
              onClick={() => void act("stay")}
            >
              Остаться
            </button>
            <button
              type="button"
              className="action is-ink"
              disabled={pending}
              onClick={() => void act("leave")}
            >
              Свалить с добычей
            </button>
          </div>
        </Panel>
      ) : null}

      {error ? <p className="text-danger">{error}</p> : null}
    </div>
  );
}

export function HeistModePicker({
  value,
  disabled,
  onChange,
}: {
  value: HeistMode;
  disabled: boolean;
  onChange: (mode: HeistMode) => void;
}) {
  return (
    <fieldset className="mt-6 grid gap-2">
      <legend className="hand text-2xl">Ограбление</legend>
      {(
        [
          ["off", "Без ограбления"],
          ["final", "Вместо финала"],
          ["extra", "После финала"],
          ["only", "Только ограбление"],
        ] as const
      ).map(([mode, label]) => (
        <label key={mode} className="flex items-center gap-2">
          <input
            type="radio"
            name="heist_mode"
            checked={value === mode}
            disabled={disabled}
            onChange={() => onChange(mode)}
          />
          {label}
        </label>
      ))}
      <p className="text-sm text-muted">
        Нужно от трёх игроков. Все играют каждый за себя, сейф общий.
      </p>
    </fieldset>
  );
}
