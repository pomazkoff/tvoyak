import { isHeistFeatureEnabled } from "@/lib/game/heist";
import {
  ensureHeistReady,
  heistPlayerAction,
  silenceDisabledHeist,
} from "@/lib/game/heist-server";

export async function POST(request: Request) {
  let body: {
    action?: unknown;
    code?: unknown;
    token?: unknown;
    choice?: unknown;
    text?: unknown;
    targetId?: unknown;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return Response.json({ error: "invalid_json" }, { status: 400 });
  }
  if (typeof body.code !== "string" || typeof body.action !== "string") {
    return Response.json({ error: "invalid_body" }, { status: 400 });
  }

  if (!isHeistFeatureEnabled()) {
    try {
      await silenceDisabledHeist(body.code);
      return Response.json({ ok: true, skipped: true });
    } catch (error) {
      const message = error instanceof Error ? error.message : "";
      if (message.includes("SUPABASE_URL")) {
        return Response.json({ error: "not_configured" }, { status: 500 });
      }
      console.error("play_heist");
      return Response.json({ error: "rpc_failed" }, { status: 502 });
    }
  }

  try {
    if (body.action === "tick" || body.action === "ensure") {
      const result = await ensureHeistReady(body.code);
      if (result.ok && typeof body.token === "string") {
        const view = await heistPlayerAction({
          code: body.code,
          token: body.token,
          action: "view",
        });
        return Response.json(view, { status: view.ok === false ? 400 : 200 });
      }
      return Response.json(result, { status: result.ok === false ? 400 : 200 });
    }
    if (typeof body.token !== "string") {
      return Response.json({ error: "invalid_body" }, { status: 400 });
    }
    const result = await heistPlayerAction({
      code: body.code,
      token: body.token,
      action: body.action,
      choice: body.choice,
      codeText: body.text,
      targetId: body.targetId,
    });
    return Response.json(result, { status: result.ok === false ? 400 : 200 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message.includes("SUPABASE_URL")) {
      return Response.json({ error: "not_configured" }, { status: 500 });
    }
    console.error("play_heist");
    return Response.json({ error: "rpc_failed" }, { status: 502 });
  }
}
