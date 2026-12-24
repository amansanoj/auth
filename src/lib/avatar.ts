export const MAX_AVATAR_BYTES = 1024 * 1024; // 1 MB

export interface ValidatedAvatarImage {
  bytes: Uint8Array;
  contentType: "image/png" | "image/jpeg" | "image/webp";
  ext: "png" | "jpg" | "webp";
}

/**
 * Validates raw image bytes strictly via magic-byte headers.
 * Rejects SVG, HTML, executables, and polyglots regardless of declared MIME type.
 */
export function validateAvatarBytes(bytes: Uint8Array): ValidatedAvatarImage | null {
  if (bytes.byteLength < 12 || bytes.byteLength > MAX_AVATAR_BYTES) {
    return null;
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return { bytes, contentType: "image/png", ext: "png" };
  }

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { bytes, contentType: "image/jpeg", ext: "jpg" };
  }

  // WebP: RIFF....WEBP
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return { bytes, contentType: "image/webp", ext: "webp" };
  }

  return null;
}

export function createAvatarObjectKey(userId: string, ext: ValidatedAvatarImage["ext"]): string {
  const safeUser = userId.replace(/[^a-zA-Z0-9_-]/g, "");
  return `avatars/${safeUser}/${crypto.randomUUID()}.${ext}`;
}

export function buildAvatarPublicUrl(baseURL: string, key: string): string {
  const origin = new URL(baseURL).origin;
  const relative = key.replace(/^avatars\//, "");
  return `${origin}/api/avatars/${relative}`;
}

export function extractOwnedAvatarKey(
  imageUrl: string | null | undefined,
  userId: string,
  baseURL: string,
): string | null {
  if (!imageUrl) return null;
  try {
    const origin = new URL(baseURL).origin;
    const parsed = new URL(imageUrl);
    if (parsed.origin !== origin) return null;
    const safeUser = userId.replace(/[^a-zA-Z0-9_-]/g, "");
    const prefix = `/api/avatars/${safeUser}/`;
    if (!parsed.pathname.startsWith(prefix)) return null;
    const filename = parsed.pathname.slice(prefix.length);
    if (!/^[a-f0-9-]+\.(png|jpg|webp)$/i.test(filename)) return null;
    return `avatars/${safeUser}/${filename}`;
  } catch {
    return null;
  }
}
