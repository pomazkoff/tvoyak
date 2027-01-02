import { isHeistFeatureEnabled, parseHeistMode } from "@/lib/game/heist";
import {
  heistHostAction,
  setHeistMode,
  silenceDisabledHeist,
  startHeistIfNeeded,
} from "@/lib/game/heist-server";

export async function POST(request: Request) {
  let body: {
    action?: unknown;
    code?: unknown;
    hostSecret?: unknown;
    phoneToken?: unknown;
    mode?: unknown;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return Response.json({ error: "invalid_json" }, { status: 400 });
  }
  if (
    typeof body.action !== "string" ||
    typeof body.code !== "string" ||
    (typeof body.hostSecret !== "string" && typeof body.phoneToken !== "string")
  ) {
    return Response.json({ error: "invalid_body" }, { status: 400 });
  }

  const credentials = {
    hostSecret:
      typeof body.hostSecret === "string" ? body.hostSecret : undefined,
    phoneToken:
      typeof body.phoneToken === "string" ? body.phoneToken : undefined,
  };

  try {
    if (body.action === "mode") {
      const mode = parseHeistMode(body.mode);
      if (!mode) {
        return Response.json(
          { ok: false, error: "bad_heist_mode" },
          { status: 400 },
        );
      }
      if (!isHeistFeatureEnabled() && mode !== "off") {
        return Response.json(
          { ok: false, error: "bad_heist_mode" },
          { status: 400 },
        );
      }
      const result = await setHeistMode(body.code, credentials, mode);
      return Response.json(result, { status: result.ok === false ? 400 : 200 });
    }
    if (!isHeistFeatureEnabled()) {
      await silenceDisabledHeist(body.code);
      return Response.json({ ok: true, skipped: true });
    }
    if (body.action === "ensure") {
      const started = await startHeistIfNeeded(body.code);
      return Response.json(started, {
        status: started.ok === false ? 400 : 200,
      });
    }
    const result = await heistHostAction({
      action: body.action,
      code: body.code,
      ...credentials,
    });
    return Response.json(result, { status: result.ok === false ? 400 : 200 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message.includes("SUPABASE_URL")) {
      return Response.json({ error: "not_configured" }, { status: 500 });
    }
    console.error("host_heist");
    return Response.json({ error: "rpc_failed" }, { status: 502 });
  }
}
