"use client";

import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type PointerEvent,
} from "react";
import { requestMatchReload, secondsLeft } from "@/components/game/use-match";
import {
  CAT_BAG_META,
  isCatBagKind,
  type CatBagPublic,
  type CatBagStroke,
} from "@/lib/game/cat-bag";
import type { PlayerRow } from "@/lib/supabase/types";
import { messageFor } from "@/lib/rooms/messages";

export function isCatBagPhase(phase: string): boolean {
  return phase === "cat_bag";
}

async function postCat(
  body: Record<string, unknown>,
): Promise<{ ok?: boolean; error?: string; word?: string | null }> {
  const response = await fetch("/api/play/cat-bag", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return (await response.json()) as {
    ok?: boolean;
    error?: string;
    word?: string | null;
  };
}

function nameOf(players: PlayerRow[], id: string | null): string {
  return players.find((player) => player.id === id)?.nickname ?? "игрок";
}

export function CatBagStage({
  state,
  players,
  strokes,
  deadline,
  now,
  variant,
}: {
  state: CatBagPublic | null;
  players: PlayerRow[];
  strokes: CatBagStroke[];
  deadline: string | null;
  now: number;
  variant: "tv" | "phone";
}) {
  if (!state || !isCatBagKind(state.kind)) {
    return (
      <article className="question-sheet cat-bag-sheet">
        <p className="tape tape-red poster">Кот в мешке!</p>
      </article>
    );
  }
  const left = secondsLeft(deadline, now);
  const hideClock = state.kind === "bomb" && state.step === "pass";
  return (
    <article
      className={`question-sheet cat-bag-sheet ${state.step === "announce" ? "is-flash" : ""}`}
      data-cat-bag={state.kind}
    >
      <p className="tape tape-red poster">Кот в мешке!</p>
      <h2 className="question-copy mt-4">{state.title}</h2>
      <p className="mt-2 text-lg">{state.blurb}</p>
      {state.category ? (
        <p className="hand mt-3 text-3xl">Тема: {state.category}</p>
      ) : null}
      {state.prompt && state.step !== "announce" ? (
        <p className="mt-3 text-xl">{state.prompt}</p>
      ) : null}
      {state.kind === "duel" && state.step !== "announce" ? (
        <p className="hand mt-3 text-3xl">
          {nameOf(players, state.left_id)} против {nameOf(players, state.right_id)}
        </p>
      ) : null}
      {state.kind === "bomb" && state.holder_id ? (
        <p className="hand mt-3 text-3xl">
          Коробка у {nameOf(players, state.holder_id)}
        </p>
      ) : null}
      {state.kind === "draw" && state.step !== "result" ? (
        <DrawReplay strokes={strokes} tall={variant === "tv"} />
      ) : null}
      {state.note ? <p className="mt-3">{state.note}</p> : null}
      {state.step === "result" ? (
        <ul className="mt-4 grid gap-1">
          {state.changes.length ? (
            state.changes.map((change) => (
              <li key={change.player_id}>
                {change.nickname}: {change.delta > 0 ? "+" : ""}
                {change.delta} → {change.score}
              </li>
            ))
          ) : (
            <li>Очки на месте.</li>
          )}
        </ul>
      ) : null}
      {left !== null && !hideClock && state.step !== "result" ? (
        <p className="poster mt-4 text-4xl">{left}</p>
      ) : null}
      {variant === "tv" && state.step !== "announce" && state.step !== "result" ? (
        <p className="mt-2 text-sm text-muted">Играют с телефонов.</p>
      ) : null}
    </article>
  );
}

export function CatBagPhone({
  code,
  token,
  playerId,
  state,
  players,
  strokes,
}: {
  code: string;
  token: string;
  playerId: string;
  state: CatBagPublic | null;
  players: PlayerRow[];
  strokes: CatBagStroke[];
}) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [bid, setBid] = useState("0");
  const [word, setWord] = useState<string | null>(null);
  const me = players.find((player) => player.id === playerId);
  const artistTurn =
    state?.kind === "draw" && state.artist_id === playerId ? state.id : null;

  useEffect(() => {
    if (!artistTurn) return;
    let cancelled = false;
    void postCat({ code, token, action: "mine" }).then((result) => {
      if (!cancelled) setWord(result.word ?? null);
    });
    return () => {
      cancelled = true;
    };
  }, [artistTurn, code, token]);

  async function send(extra: Record<string, unknown>) {
    setPending(true);
    setError(null);
    try {
      const result = await postCat({ code, token, ...extra });
      if (result.ok === false) setError(messageFor(result.error));
      else setText("");
    } catch {
      setError(messageFor("network"));
    } finally {
      setPending(false);
      requestMatchReload();
    }
  }

  if (!state) return null;
  const others = players.filter(
    (player) => player.role === "player" && player.id !== playerId,
  );

  return (
    <div className="cat-bag-phone grid gap-3">
      {error ? (
        <p className="text-danger" role="alert">
          {error}
        </p>
      ) : null}
      {state.step === "announce" ? (
        <p className="hand text-3xl">Смотрите на экран.</p>
      ) : null}

      {state.step === "bet" &&
      playerId !== state.left_id &&
      playerId !== state.right_id ? (
        <div className="grid gap-2">
          <p>Кто победит?</p>
          {[state.left_id, state.right_id].map((id) =>
            id ? (
              <button
                key={id}
                type="button"
                className="action"
                disabled={pending || state.acted.includes(playerId)}
                onClick={() => void send({ action: "bet", targetId: id })}
              >
                {nameOf(players, id)}
              </button>
            ) : null,
          )}
        </div>
      ) : null}

      {state.step === "bid" ? (
        <form
          className="grid gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            void send({ action: "bid", amount: Number(bid) });
          }}
        >
          <label className="text-sm text-muted" htmlFor="cat-bid">
            Ставка от 0 до {Math.max(0, me?.score ?? 0)}
          </label>
          <input
            id="cat-bid"
            className="h-12 border border-ink px-3"
            inputMode="numeric"
            value={bid}
            onChange={(event) => setBid(event.target.value)}
          />
          <button className="action" disabled={pending || state.acted.includes(playerId)}>
            Поставить
          </button>
        </form>
      ) : null}

      {state.step === "answer" && canAnswer(state, playerId) ? (
        <AnswerForm
          text={text}
          pending={pending}
          onText={setText}
          onSubmit={() => void send({ action: "answer", text })}
        />
      ) : null}

      {state.step === "pass" && state.holder_id === playerId ? (
        <div className="grid gap-2">
          <p className="hand text-2xl">Передай коробку</p>
          {others
            .filter((player) => player.id !== state.from_id)
            .map((player) => (
              <button
                key={player.id}
                type="button"
                className="action"
                disabled={pending}
                onClick={() => void send({ action: "pass", targetId: player.id })}
              >
                {player.nickname}
              </button>
            ))}
        </div>
      ) : null}

      {state.step === "steal" && state.thief_id === playerId ? (
        <div className="grid gap-2">
          <p className="hand text-2xl">У кого снять очки?</p>
          {others.map((player) => (
            <button
              key={player.id}
              type="button"
              className="action"
              disabled={pending}
              onClick={() => void send({ action: "steal", targetId: player.id })}
            >
              {player.nickname}
            </button>
          ))}
        </div>
      ) : null}

      {state.step === "draw" && state.artist_id === playerId ? (
        <div className="grid gap-2">
          <p className="hand text-3xl">
            Рисуй: {artistTurn ? (word ?? "…") : "…"}
          </p>
          <DrawReplay strokes={strokes} tall={false} />
          <DrawPad
            disabled={pending}
            onStroke={(points) => void send({ action: "stroke", points })}
          />
        </div>
      ) : null}

      {state.step === "draw" && state.artist_id !== playerId ? (
        <div className="grid gap-2">
          <DrawReplay strokes={strokes} tall={false} />
          <AnswerForm
            text={text}
            pending={pending}
            label="Что нарисовано?"
            onText={setText}
            onSubmit={() => void send({ action: "guess", text })}
          />
        </div>
      ) : null}

      {state.step === "doors" ? (
        <div className="grid grid-cols-3 gap-2">
          {[0, 1, 2].map((door) => (
            <button
              key={door}
              type="button"
              className="action"
              disabled={pending || state.acted.includes(playerId)}
              onClick={() => void send({ action: "door", door })}
            >
              {door + 1}
            </button>
          ))}
        </div>
      ) : null}

      {state.step === "result" ? (
        <p className="hand text-2xl">Смотрите итог на экране.</p>
      ) : null}
    </div>
  );
}

function canAnswer(state: CatBagPublic, playerId: string): boolean {
  if (state.kind === "duel") {
    return playerId === state.left_id || playerId === state.right_id;
  }
  if (state.kind === "auction") return playerId === state.thief_id;
  if (state.kind === "pickpocket") return true;
  return false;
}

function AnswerForm({
  text,
  pending,
  label = "Ответ",
  onText,
  onSubmit,
}: {
  text: string;
  pending: boolean;
  label?: string;
  onText: (value: string) => void;
  onSubmit: () => void;
}) {
  function submit(event: FormEvent) {
    event.preventDefault();
    onSubmit();
  }
  return (
    <form className="grid gap-2" onSubmit={submit}>
      <label className="text-sm text-muted" htmlFor="cat-answer">
        {label}
      </label>
      <input
        id="cat-answer"
        className="h-12 border border-ink px-3"
        value={text}
        maxLength={80}
        onChange={(event) => onText(event.target.value)}
      />
      <button className="action" disabled={pending || !text.trim()}>
        Ответить
      </button>
    </form>
  );
}

function DrawPad({
  disabled,
  onStroke,
}: {
  disabled: boolean;
  onStroke: (points: Array<{ x: number; y: number }>) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawing = useRef<Array<{ x: number; y: number }>>([]);

  function point(event: PointerEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const box = canvas.getBoundingClientRect();
    return {
      x: Math.min(1, Math.max(0, (event.clientX - box.left) / box.width)),
      y: Math.min(1, Math.max(0, (event.clientY - box.top) / box.height)),
    };
  }

  function paint() {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;
    context.strokeStyle = "#141414";
    context.lineWidth = 4;
    context.lineCap = "round";
    context.beginPath();
    drawing.current.forEach((item, index) => {
      const x = item.x * canvas.width;
      const y = item.y * canvas.height;
      if (index === 0) context.moveTo(x, y);
      else context.lineTo(x, y);
    });
    context.stroke();
  }

  return (
    <canvas
      ref={canvasRef}
      width={320}
      height={240}
      className="cat-bag-pad"
      onPointerDown={(event) => {
        if (disabled) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        drawing.current = [point(event)];
      }}
      onPointerMove={(event) => {
        if (!drawing.current.length) return;
        drawing.current.push(point(event));
        paint();
      }}
      onPointerUp={() => {
        const stroke = drawing.current;
        drawing.current = [];
        if (stroke.length >= 2) onStroke(stroke);
      }}
    />
  );
}

function DrawReplay({
  strokes,
  tall,
}: {
  strokes: CatBagStroke[];
  tall: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;
    context.fillStyle = "#f7f6f2";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.strokeStyle = "#141414";
    context.lineWidth = tall ? 6 : 4;
    context.lineCap = "round";
    for (const stroke of strokes) {
      context.beginPath();
      stroke.points.forEach((item, index) => {
        const x = item.x * canvas.width;
        const y = item.y * canvas.height;
        if (index === 0) context.moveTo(x, y);
        else context.lineTo(x, y);
      });
      context.stroke();
    }
  }, [strokes, tall]);
  return (
    <canvas
      ref={canvasRef}
      width={tall ? 640 : 320}
      height={tall ? 420 : 240}
      className="cat-bag-pad"
    />
  );
}

export function catBagTitle(state: CatBagPublic | null): string {
  if (!state || !isCatBagKind(state.kind)) return "Кот в мешке!";
  return CAT_BAG_META[state.kind].title;
}
