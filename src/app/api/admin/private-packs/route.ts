import { cookies } from "next/headers";
import { ADMIN_COOKIE, adminScope } from "@/lib/admin-auth";
import {
  fileImageLoader,
  deletePrivatePack,
  uploadPrivatePack,
} from "@/lib/private-packs/store";
import { getServiceSupabase } from "@/lib/supabase/admin";

function authorized(
  request: Request,
  cookieToken: string | undefined,
): boolean {
  if (adminScope(cookieToken) === "admin") return true;
  const header = request.headers.get("x-admin-token");
  const bearer = request.headers
    .get("authorization")
    ?.replace(/^Bearer\s+/i, "");
  return adminScope(header) === "admin" || adminScope(bearer) === "admin";
}

async function guard(request: Request): Promise<boolean> {
  const jar = await cookies();
  return authorized(request, jar.get(ADMIN_COOKIE)?.value);
}

export async function POST(request: Request) {
  if (!(await guard(request))) {
    return Response.json({ ok: false, error: "not_host" }, { status: 401 });
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ ok: false, error: "invalid_json" }, { status: 400 });
  }
  try {
    const result = await uploadPrivatePack(
      getServiceSupabase(),
      body,
      fileImageLoader(process.cwd()),
    );
    return Response.json(result, { status: result.ok ? 200 : 400 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message.includes("SUPABASE_URL")) {
      return Response.json(
        { ok: false, error: "not_configured" },
        { status: 500 },
      );
    }
    return Response.json({ ok: false, error: "db_error" }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  if (!(await guard(request))) {
    return Response.json({ ok: false, error: "not_host" }, { status: 401 });
  }
  const url = new URL(request.url);
  let pack = url.searchParams.get("pack") ?? "";
  if (!pack) {
    try {
      const body = (await request.json()) as { pack?: unknown; id?: unknown };
      pack =
        (typeof body.pack === "string" && body.pack) ||
        (typeof body.id === "string" && body.id) ||
        "";
    } catch {
      pack = "";
    }
  }
  if (!pack) {
    return Response.json({ ok: false, error: "bad_pack" }, { status: 400 });
  }
  const result = await deletePrivatePack(getServiceSupabase(), pack);
  return Response.json(result, { status: result.ok ? 200 : 400 });
}
