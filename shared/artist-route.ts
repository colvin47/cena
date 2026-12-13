export function getPublicArtistHandle(path: string): string | null {
  const pathname = path.split(/[?#]/, 1)[0] ?? "";
  const match = /^\/artistas\/([^/]+)\/?$/.exec(pathname);
  if (!match) return null;

  let decodedHandle: string;
  try {
    decodedHandle = decodeURIComponent(match[1]);
  } catch {
    return null;
  }

  return normalizeArtistHandle(decodedHandle);
}

export function normalizeArtistHandle(value: string | null | undefined): string | null {
  if (!value) return null;
  const handle = value.replace(/^@/, "").trim().toLowerCase();
  return /^[a-z0-9_]{2,80}$/.test(handle) ? handle : null;
}

export function findArtistByHandle<T extends { handle: string }>(
  artists: readonly T[] | null | undefined,
  handle: string | null | undefined,
): T | null {
  const normalizedHandle = normalizeArtistHandle(handle);
  if (!normalizedHandle || !artists) return null;

  return artists.find(
    artist => artist.handle.replace(/^@/, "").trim().toLowerCase() === normalizedHandle,
  ) ?? null;
}
