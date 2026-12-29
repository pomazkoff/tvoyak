import "server-only";

import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import type { SupabaseClient } from "@supabase/supabase-js";
import { planPrivateBoard } from "@/lib/private-packs/board";
import { extensionForMime, mimeFromPath } from "@/lib/private-packs/images";
import { parsePrivatePack } from "@/lib/private-packs/parse";
import {
  PRIVATE_PACK_BUCKET,
  type PrivatePackItemRow,
} from "@/lib/private-packs/types";

export type StorePackResult =
  | {
      ok: true;
      id: string;
      slug: string;
      title: string;
      questions: number;
      categories: number;
    }
  | { ok: false; error: string; detail?: string };

type ImageLoader = (question: {
  image?: string | null;
  imageBase64?: string | null;
  imageMime?: string | null;
}) => Promise<{ bytes: Buffer; mime: string } | null>;

function decodeBase64(raw: string): Buffer | null {
  const comma = raw.indexOf(",");
  const payload =
    raw.startsWith("data:") && comma >= 0 ? raw.slice(comma + 1) : raw;
  try {
    return Buffer.from(payload, "base64");
  } catch {
    return null;
  }
}

export function fileImageLoader(baseDir: string): ImageLoader {
  return async (question) => {
    if (question.imageBase64) {
      const bytes = decodeBase64(question.imageBase64);
      if (!bytes?.length) return null;
      return { bytes, mime: question.imageMime ?? "image/jpeg" };
    }
    if (!question.image) return null;
    if (/^https?:\/\//i.test(question.image)) return null;
    const path = resolve(baseDir, question.image);
    if (!path.startsWith(resolve(baseDir))) return null;
    try {
      const bytes = readFileSync(path);
      return { bytes, mime: mimeFromPath(path) };
    } catch {
      return null;
    }
  };
}

export async function uploadPrivatePack(
  supabase: SupabaseClient,
  raw: unknown,
  loadImage: ImageLoader,
): Promise<StorePackResult> {
  const parsed = parsePrivatePack(raw);
  if (!parsed.ok) return parsed;

  const items: PrivatePackItemRow[] = parsed.pack.questions.map(
    (question, index) => ({
      id: String(index),
      category: question.category,
      prompt: question.prompt,
      answer: question.answer,
      variants: question.variants,
      value: question.value,
      kind: question.kind,
      image_path: question.kind === "image" ? "pending" : null,
    }),
  );
  const board = planPrivateBoard(items);
  if (!board.ok) return { ok: false, error: board.error };

  const { data: existing } = await supabase
    .from("private_packs")
    .select("id")
    .eq("slug", parsed.pack.slug)
    .is("deleted_at", null)
    .maybeSingle();
  if (existing?.id) {
    return { ok: false, error: "slug_taken", detail: parsed.pack.slug };
  }

  const { data: pack, error: packError } = await supabase
    .from("private_packs")
    .insert({
      slug: parsed.pack.slug,
      title: parsed.pack.title,
      expires_at: parsed.pack.expiresAt,
    })
    .select("id, slug, title")
    .single();
  if (packError || !pack) {
    return { ok: false, error: "db_error" };
  }

  const packId = pack.id as string;
  try {
    for (const question of parsed.pack.questions) {
      let imagePath: string | null = null;
      if (question.kind === "image") {
        const loaded = await loadImage(question);
        if (!loaded) {
          throw new Error("bad_image");
        }
        const itemId = crypto.randomUUID();
        const ext = extensionForMime(loaded.mime);
        imagePath = `${packId}/${itemId}.${ext}`;
        const { error: uploadError } = await supabase.storage
          .from(PRIVATE_PACK_BUCKET)
          .upload(imagePath, loaded.bytes, {
            contentType: loaded.mime,
            upsert: false,
          });
        if (uploadError) throw new Error("upload_failed");
        const { error: itemError } = await supabase
          .from("private_pack_items")
          .insert({
            id: itemId,
            pack_id: packId,
            category: question.category,
            prompt: question.prompt,
            answer: question.answer,
            variants: question.variants,
            value: question.value,
            kind: "image",
            image_path: imagePath,
            sort_order: question.sortOrder,
          });
        if (itemError) throw new Error("db_error");
        continue;
      }

      const { error: itemError } = await supabase
        .from("private_pack_items")
        .insert({
          pack_id: packId,
          category: question.category,
          prompt: question.prompt,
          answer: question.answer,
          variants: question.variants,
          value: question.value,
          kind: "text",
          sort_order: question.sortOrder,
        });
      if (itemError) throw new Error("db_error");
    }
  } catch (error) {
    await deletePrivatePack(supabase, packId);
    const message = error instanceof Error ? error.message : "db_error";
    return { ok: false, error: message };
  }

  return {
    ok: true,
    id: packId,
    slug: pack.slug as string,
    title: pack.title as string,
    questions: parsed.pack.questions.length,
    categories: new Set(parsed.pack.questions.map((item) => item.category))
      .size,
  };
}

export async function deletePrivatePack(
  supabase: SupabaseClient,
  packRef: string,
): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const trimmed = packRef.trim();
  if (!trimmed) return { ok: false, error: "bad_pack" };

  const byId = /^[0-9a-f-]{36}$/i.test(trimmed);
  const query = supabase.from("private_packs").select("id, slug");
  const { data: pack } = byId
    ? await query.eq("id", trimmed).maybeSingle()
    : await query
        .eq("slug", trimmed.toLowerCase())
        .is("deleted_at", null)
        .maybeSingle();
  if (!pack?.id) return { ok: false, error: "pack_not_found" };

  const packId = pack.id as string;
  const { data: files } = await supabase.storage
    .from(PRIVATE_PACK_BUCKET)
    .list(packId, { limit: 1000 });
  const paths = (files ?? [])
    .map((file) => file.name)
    .filter(Boolean)
    .map((name) => `${packId}/${name}`);
  if (paths.length) {
    await supabase.storage.from(PRIVATE_PACK_BUCKET).remove(paths);
  }

  await supabase
    .from("room_secrets")
    .update({ private_pack_id: null })
    .eq("private_pack_id", packId);

  const { error } = await supabase
    .from("private_packs")
    .delete()
    .eq("id", packId);
  if (error) return { ok: false, error: "db_error" };
  return { ok: true, id: packId };
}

export async function findLivePack(
  supabase: SupabaseClient,
  packRef: string,
): Promise<{ id: string; slug: string; title: string } | null> {
  const trimmed = packRef.trim();
  if (!trimmed) return null;
  const byId = /^[0-9a-f-]{36}$/i.test(trimmed);
  const query = supabase
    .from("private_packs")
    .select("id, slug, title, expires_at, deleted_at");
  const { data } = byId
    ? await query.eq("id", trimmed).maybeSingle()
    : await query.eq("slug", trimmed.toLowerCase()).maybeSingle();
  if (!data || data.deleted_at) return null;
  if (data.expires_at && Date.parse(String(data.expires_at)) <= Date.now()) {
    return null;
  }
  return {
    id: data.id as string,
    slug: data.slug as string,
    title: data.title as string,
  };
}

export function packFileDir(filePath: string): string {
  return dirname(resolve(filePath));
}
