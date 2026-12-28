import { maybeStartCatBag } from "@/lib/game/cat-bag-server";
import { getServiceSupabase } from "@/lib/supabase/admin";

export async function POST(request: Request) {
  let body: { code?: unknown; token?: unknown; questionId?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return Response.json({ error: "invalid_json" }, { status: 400 });
  }
  if (
    typeof body.code !== "string" ||
    typeof body.token !== "string" ||
    typeof body.questionId !== "string"
  ) {
    return Response.json({ error: "invalid_body" }, { status: 400 });
  }

  try {
    const surprise = await maybeStartCatBag({
      code: body.code,
      questionId: body.questionId,
      playerToken: body.token,
    });
    if (surprise.started) {
      return Response.json({ ok: true, catBag: true });
    }
    if (surprise.error && surprise.error !== "not_chooser") {
      // not_chooser и bad_cell пусть подтвердит обычный pick_cell.
    }
    const supabase = getServiceSupabase();
    const { data, error } = await supabase.rpc("pick_cell", {
      p_code: body.code,
      p_player_token: body.token,
      p_question_id: body.questionId,
    });
    if (error) {
      return Response.json({ ok: false, error: "rpc_failed" }, { status: 502 });
    }
    const result = (data ?? { ok: false, error: "rpc_failed" }) as {
      ok?: boolean;
      error?: string;
    };
    return Response.json(result, { status: result.ok === false ? 400 : 200 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message.includes("SUPABASE_URL")) {
      return Response.json({ error: "not_configured" }, { status: 500 });
    }
    console.error("play_pick");
    return Response.json({ error: "rpc_failed" }, { status: 502 });
  }
}
