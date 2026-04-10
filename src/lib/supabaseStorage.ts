import { isSupabaseConfigured, resolveSupabaseAuthUserId, supabase } from './supabase';

type UploadResult =
  | { ok: true; publicUrl: string }
  | { ok: false; message: string };

function isRemoteHttpUrl(uri: string): boolean {
  return /^https?:\/\//i.test(uri.trim());
}

function guessContentTypeFromUri(uri: string): string {
  const value = uri.trim().toLowerCase();
  if (value.startsWith('data:')) {
    const match = value.match(/^data:([^;,]+)/);
    if (match?.[1]) return match[1];
  }
  if (value.endsWith('.png')) return 'image/png';
  if (value.endsWith('.webp')) return 'image/webp';
  if (value.endsWith('.heic')) return 'image/heic';
  if (value.endsWith('.gif')) return 'image/gif';
  return 'image/jpeg';
}

function extensionFromContentType(contentType: string): string {
  const normalized = contentType.trim().toLowerCase();
  if (normalized.includes('png')) return 'png';
  if (normalized.includes('webp')) return 'webp';
  if (normalized.includes('heic')) return 'heic';
  if (normalized.includes('gif')) return 'gif';
  return 'jpg';
}

function base64ToUint8Array(base64: string): Uint8Array {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/=';
  const clean = base64.trim().replace(/\s+/g, '');
  if (!clean) return new Uint8Array();

  let bufferLength = clean.length * 0.75;
  if (clean.endsWith('==')) bufferLength -= 2;
  else if (clean.endsWith('=')) bufferLength -= 1;

  const bytes = new Uint8Array(bufferLength);
  let byteIndex = 0;

  for (let i = 0; i < clean.length; i += 4) {
    const encoded1 = chars.indexOf(clean.charAt(i));
    const encoded2 = chars.indexOf(clean.charAt(i + 1));
    const encoded3 = chars.indexOf(clean.charAt(i + 2));
    const encoded4 = chars.indexOf(clean.charAt(i + 3));

    if (encoded1 < 0 || encoded2 < 0 || encoded3 < 0 || encoded4 < 0) {
      continue;
    }

    const chr1 = (encoded1 << 2) | (encoded2 >> 4);
    const chr2 = ((encoded2 & 15) << 4) | (encoded3 >> 2);
    const chr3 = ((encoded3 & 3) << 6) | encoded4;

    bytes[byteIndex] = chr1;
    byteIndex += 1;

    if (encoded3 !== 64 && byteIndex < bytes.length) {
      bytes[byteIndex] = chr2;
      byteIndex += 1;
    }

    if (encoded4 !== 64 && byteIndex < bytes.length) {
      bytes[byteIndex] = chr3;
      byteIndex += 1;
    }
  }

  return byteIndex === bytes.length ? bytes : bytes.slice(0, byteIndex);
}

function blobFromDataUri(dataUri: string): { blob: Blob; contentType: string } {
  const trimmed = dataUri.trim();
  const match = trimmed.match(/^data:([^;,]+)?(;base64)?,(.*)$/i);
  if (!match) {
    return { blob: new Blob(), contentType: 'application/octet-stream' };
  }

  const contentType = match[1]?.trim() || 'application/octet-stream';
  const isBase64 = Boolean(match[2]);
  const data = match[3] ?? '';
  if (!data) {
    return { blob: new Blob(), contentType };
  }

  if (isBase64) {
    const bytes = base64ToUint8Array(data);
    const arrayBuffer = bytes.buffer.slice(
      bytes.byteOffset,
      bytes.byteOffset + bytes.byteLength,
    ) as ArrayBuffer;
    return {
      blob: new Blob([arrayBuffer], { type: contentType }),
      contentType,
    };
  }

  // Percent-encoded UTF-8.
  const decoded = decodeURIComponent(data);
  return { blob: new Blob([decoded], { type: contentType }), contentType };
}

async function blobFromUri(uri: string): Promise<{ blob: Blob; contentType: string }> {
  const trimmed = uri.trim();
  if (!trimmed) {
    return { blob: new Blob(), contentType: 'application/octet-stream' };
  }

  if (trimmed.toLowerCase().startsWith('data:')) {
    return blobFromDataUri(trimmed);
  }

  const response = await fetch(trimmed);
  if (!response.ok) {
    throw new Error(`Could not read local media (${response.status}).`);
  }

  const headerContentType = response.headers.get('content-type')?.trim() ?? '';
  const contentType = headerContentType || guessContentTypeFromUri(trimmed);
  const blob = await response.blob();
  return { blob, contentType };
}

async function uploadBlobToPublicBucket({
  blob,
  bucket,
  path,
  contentType,
  upsert,
}: {
  blob: Blob;
  bucket: string;
  path: string;
  contentType: string;
  upsert: boolean;
}): Promise<UploadResult> {
  const { error } = await supabase.storage.from(bucket).upload(path, blob, {
    contentType,
    cacheControl: '3600',
    upsert,
  });

  if (error) {
    return {
      ok: false,
      message: error.message ?? 'Could not upload the image.',
    };
  }

  const { data } = supabase.storage.from(bucket).getPublicUrl(path);
  const publicUrl = data?.publicUrl ?? '';
  if (!publicUrl) {
    return {
      ok: false,
      message: 'Upload succeeded, but a public URL could not be created.',
    };
  }

  return { ok: true, publicUrl };
}

export async function uploadPostImageToSupabase(
  uri: string,
  authUserId?: string | null,
): Promise<UploadResult> {
  const trimmed = uri.trim();
  if (!trimmed || isRemoteHttpUrl(trimmed)) {
    return { ok: true, publicUrl: trimmed };
  }

  if (!isSupabaseConfigured) {
    return { ok: false, message: 'Supabase is not configured.' };
  }

  const userId = await resolveSupabaseAuthUserId(authUserId);
  if (!userId) {
    return { ok: false, message: 'You need to be signed in to upload images.' };
  }

  const { blob, contentType } = await blobFromUri(trimmed);
  const ext = extensionFromContentType(contentType);
  const nonce = Math.random().toString(16).slice(2);
  const path = `${userId}/posts/${Date.now()}-${nonce}.${ext}`;

  return uploadBlobToPublicBucket({
    blob,
    bucket: 'posts',
    path,
    contentType,
    upsert: false,
  });
}

export async function uploadAvatarImageToSupabase(
  uri: string,
  authUserId?: string | null,
): Promise<UploadResult> {
  const trimmed = uri.trim();
  if (!trimmed || isRemoteHttpUrl(trimmed)) {
    return { ok: true, publicUrl: trimmed };
  }

  if (!isSupabaseConfigured) {
    return { ok: false, message: 'Supabase is not configured.' };
  }

  const userId = await resolveSupabaseAuthUserId(authUserId);
  if (!userId) {
    return { ok: false, message: 'You need to be signed in to upload images.' };
  }

  const { blob, contentType } = await blobFromUri(trimmed);
  const ext = extensionFromContentType(contentType);
  const path = `${userId}/avatar.${ext}`;

  return uploadBlobToPublicBucket({
    blob,
    bucket: 'avatars',
    path,
    contentType,
    upsert: true,
  });
}

export async function uploadPetImageToSupabase(
  uri: string,
  petId: string,
  authUserId?: string | null,
): Promise<UploadResult> {
  const trimmed = uri.trim();
  if (!trimmed || isRemoteHttpUrl(trimmed)) {
    return { ok: true, publicUrl: trimmed };
  }

  if (!isSupabaseConfigured) {
    return { ok: false, message: 'Supabase is not configured.' };
  }

  const userId = await resolveSupabaseAuthUserId(authUserId);
  if (!userId) {
    return { ok: false, message: 'You need to be signed in to upload images.' };
  }

  const safePetId = petId.trim() || 'pet';
  const { blob, contentType } = await blobFromUri(trimmed);
  const ext = extensionFromContentType(contentType);
  const path = `${userId}/pets/${safePetId}.${ext}`;

  return uploadBlobToPublicBucket({
    blob,
    bucket: 'avatars',
    path,
    contentType,
    upsert: true,
  });
}
