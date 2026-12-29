import { requireHostOrPhone } from "@/lib/game/host-auth";
import {
  attachPrivatePackToRoom,
  roomPrivatePackPublic,
} from "@/lib/private-packs/room";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code") ?? "";
  const hostSecret = url.searchParams.get("hostSecret") ?? undefined;
  const phoneToken = url.searchParams.get("phoneToken") ?? undefined;
  const auth = await requireHostOrPhone(code, { hostSecret, phoneToken });
  if (!auth.ok) {
    return Response.json({ ok: false, error: auth.error }, { status: 400 });
  }
  const pack = await roomPrivatePackPublic(auth.supabase, auth.room.id);
  return Response.json({ ok: true, pack });
}

export async function POST(request: Request) {
  let body: {
    code?: unknown;
    hostSecret?: unknown;
    phoneToken?: unknown;
    pack?: unknown;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return Response.json({ error: "invalid_json" }, { status: 400 });
  }
  if (
    typeof body.code !== "string" ||
    (typeof body.hostSecret !== "string" && typeof body.phoneToken !== "string")
  ) {
    return Response.json({ error: "invalid_body" }, { status: 400 });
  }
  const auth = await requireHostOrPhone(body.code, {
    hostSecret:
      typeof body.hostSecret === "string" ? body.hostSecret : undefined,
    phoneToken:
      typeof body.phoneToken === "string" ? body.phoneToken : undefined,
  });
  if (!auth.ok) {
    return Response.json({ ok: false, error: auth.error }, { status: 400 });
  }
  if (auth.room.status !== "lobby") {
    return Response.json(
      { ok: false, error: "already_started" },
      { status: 400 },
    );
  }
  if (typeof body.pack !== "string" || !body.pack.trim()) {
    return Response.json(
      { ok: false, error: "bad_private_pack" },
      { status: 400 },
    );
  }
  const attached = await attachPrivatePackToRoom(
    auth.supabase,
    auth.room.id,
    body.pack,
  );
  return Response.json(attached, { status: attached.ok ? 200 : 400 });
}
