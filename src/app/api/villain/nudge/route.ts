import { polishVillainLine } from "@/lib/game/villain-server";
import { requireHostOrPhone, requirePlayer } from "@/lib/game/host-auth";

export async function POST(request: Request) {
  let body: {
    code?: unknown;
    hostSecret?: unknown;
    phoneToken?: unknown;
    playerToken?: unknown;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return Response.json({ error: "invalid_json" }, { status: 400 });
  }
  if (typeof body.code !== "string") {
    return Response.json({ error: "invalid_body" }, { status: 400 });
  }

  try {
    if (
      typeof body.hostSecret === "string" ||
      typeof body.phoneToken === "string"
    ) {
      const auth = await requireHostOrPhone(body.code, {
        hostSecret:
          typeof body.hostSecret === "string" ? body.hostSecret : undefined,
        phoneToken:
          typeof body.phoneToken === "string" ? body.phoneToken : undefined,
      });
      if (!auth.ok) {
        return Response.json({ ok: false, error: auth.error }, { status: 400 });
      }
    } else if (typeof body.playerToken === "string") {
      const player = await requirePlayer(body.code, body.playerToken);
      if (!player.ok) {
        return Response.json(
          { ok: false, error: player.error },
          { status: 400 },
        );
      }
    } else {
      return Response.json({ error: "invalid_body" }, { status: 400 });
    }

    await polishVillainLine(body.code);
    return Response.json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message.includes("SUPABASE_URL")) {
      return Response.json({ error: "not_configured" }, { status: 500 });
    }
    console.error("villain_nudge");
    return Response.json({ error: "rpc_failed" }, { status: 502 });
  }
}
