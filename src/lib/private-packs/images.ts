import { PRIVATE_PACK_IMAGE_PREFIX } from "@/lib/private-packs/types";

const SAFE_PATH = /^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(jpg|jpeg|png|webp|gif)$/i;

export function isPrivatePackImage(
  raw: string | null | undefined,
): raw is string {
  return typeof raw === "string" && raw.startsWith(PRIVATE_PACK_IMAGE_PREFIX);
}

export function privatePackStoragePath(
  raw: string | null | undefined,
): string | null {
  if (!isPrivatePackImage(raw)) return null;
  const path = raw.slice(PRIVATE_PACK_IMAGE_PREFIX.length);
  return SAFE_PATH.test(path) ? path : null;
}

export function privatePackImageUrl(storagePath: string): string {
  return `${PRIVATE_PACK_IMAGE_PREFIX}${storagePath}`;
}

export function mimeFromPath(path: string): string {
  if (path.endsWith(".png")) return "image/png";
  if (path.endsWith(".webp")) return "image/webp";
  if (path.endsWith(".gif")) return "image/gif";
  return "image/jpeg";
}

export function extensionForMime(mime: string | null | undefined): string {
  if (mime === "image/png") return "png";
  if (mime === "image/webp") return "webp";
  if (mime === "image/gif") return "gif";
  return "jpg";
}
