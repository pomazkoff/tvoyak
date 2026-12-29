"use client";

import { useEffect, useState } from "react";
import { messageFor } from "@/lib/rooms/messages";

export function PrivatePackLobby({
  code,
  hostSecret,
  phoneToken,
  disabled,
}: {
  code: string;
  hostSecret?: string | null;
  phoneToken?: string | null;
  disabled?: boolean;
}) {
  const [pack, setPack] = useState("");
  const [title, setTitle] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams({ code });
    if (hostSecret) params.set("hostSecret", hostSecret);
    if (phoneToken) params.set("phoneToken", phoneToken);
    void fetch(`/api/host/private-pack?${params.toString()}`)
      .then((response) => response.json())
      .then((payload: { pack?: { title?: string; slug?: string } | null }) => {
        if (payload.pack?.title) {
          setTitle(payload.pack.title);
          if (payload.pack.slug) setPack(payload.pack.slug);
        }
      })
      .catch(() => undefined);
  }, [code, hostSecret, phoneToken]);

  async function attach() {
    if (!pack.trim()) return;
    setPending(true);
    setError(null);
    try {
      const response = await fetch("/api/host/private-pack", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code,
          hostSecret: hostSecret ?? undefined,
          phoneToken: phoneToken ?? undefined,
          pack: pack.trim(),
        }),
      });
      const payload = (await response.json()) as {
        ok?: boolean;
        title?: string;
        error?: string;
      };
      if (!response.ok || !payload.ok) {
        setError(messageFor(payload.error));
        return;
      }
      setTitle(payload.title ?? pack.trim());
    } catch {
      setError(messageFor("network"));
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="mt-4">
      <label className="block text-sm text-muted" htmlFor={`pack-${code}`}>
        Приватный пак
      </label>
      <div className="mt-2 flex gap-2">
        <input
          id={`pack-${code}`}
          className="min-w-0 flex-1"
          value={pack}
          disabled={disabled || pending}
          onChange={(event) => setPack(event.target.value)}
          placeholder="slug пака"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
        />
        <button
          type="button"
          className="action is-ink"
          disabled={disabled || pending || !pack.trim()}
          onClick={() => void attach()}
        >
          Привязать
        </button>
      </div>
      {title ? (
        <p className="mt-2 text-sm">Поле будет из пака «{title}».</p>
      ) : (
        <p className="mt-2 text-sm text-muted">
          До старта можно подставить вопросы одной компании. В общий банк они не
          попадут.
        </p>
      )}
      {error ? (
        <p className="mt-2 text-sm text-danger" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
