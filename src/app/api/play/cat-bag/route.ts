import {
  actCatBag,
  catBagPrivate,
  tickCatBag,
} from "@/lib/game/cat-bag-server";

export async function POST(request: Request) {
  let body: {
    code?: unknown;
    token?: unknown;
    action?: unknown;
    targetId?: unknown;
    amount?: unknown;
    text?: unknown;
    door?: unknown;
    points?: unknown;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return Response.json({ error: "invalid_json" }, { status: 400 });
  }
  if (typeof body.code !== "string" || !/^[A-Za-z]{4}$/.test(body.code)) {
    return Response.json({ error: "invalid_body" }, { status: 400 });
  }
  const code = body.code.toUpperCase();

  try {
    if (body.action === "tick") {
      const result = await tickCatBag(code);
      return Response.json(result);
    }
    if (typeof body.token !== "string") {
      return Response.json({ error: "invalid_body" }, { status: 400 });
    }
    if (body.action === "mine") {
      const result = await catBagPrivate(code, body.token);
      return Response.json(result, { status: result.ok === false ? 400 : 200 });
    }
    if (typeof body.action !== "string") {
      return Response.json({ error: "invalid_body" }, { status: 400 });
    }
    const points = Array.isArray(body.points)
      ? body.points.flatMap((item) => {
          if (!item || typeof item !== "object") return [];
          const row = item as { x?: unknown; y?: unknown };
          if (typeof row.x !== "number" || typeof row.y !== "number") return [];
          return [{ x: row.x, y: row.y }];
        })
      : undefined;
    const result = await actCatBag({
      code,
      token: body.token,
      action: body.action,
      targetId: typeof body.targetId === "string" ? body.targetId : undefined,
      amount: typeof body.amount === "number" ? body.amount : undefined,
      text: typeof body.text === "string" ? body.text : undefined,
      door: typeof body.door === "number" ? body.door : undefined,
      points,
    });
    return Response.json(result, { status: result.ok === false ? 400 : 200 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message.includes("SUPABASE_URL")) {
      return Response.json({ error: "not_configured" }, { status: 500 });
    }
    console.error("play_cat_bag");
    return Response.json({ error: "rpc_failed" }, { status: 502 });
  }
}
