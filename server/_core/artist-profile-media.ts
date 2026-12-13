export type ArtistProfileMedia = { avatarUrl: string | null; coverUrl: string | null };
export type ArtistProfileMediaPatch = { avatarUrl?: string | null; coverUrl?: string | null };

export function resolveArtistProfileMedia(existing: ArtistProfileMedia, patch: ArtistProfileMediaPatch): ArtistProfileMedia {
  return {
    avatarUrl: patch.avatarUrl === undefined ? existing.avatarUrl : patch.avatarUrl,
    coverUrl: patch.coverUrl === undefined ? existing.coverUrl : patch.coverUrl,
  };
}
