export type ReleaseTrack = {
  id: number;
  title: string;
  album?: string | null;
  releaseType?: string | null;
  coverUrl?: string | null;
  createdAt?: Date | string | null;
};

export type DerivedRelease = {
  key: string;
  title: string;
  releaseType: string;
  coverUrl: string | null;
  createdAt: Date | string | null;
  tracks: ReleaseTrack[];
};

export function groupDerivedReleases(tracks: ReleaseTrack[]): DerivedRelease[] {
  const groups = new Map<string, DerivedRelease>();
  for (const track of [...tracks].sort((a, b) => new Date(a.createdAt ?? 0).getTime() - new Date(b.createdAt ?? 0).getTime())) {
    const releaseType = track.releaseType || "single";
    const title = track.album?.trim() || track.title;
    const key = releaseType === "single" && !track.album
      ? `${releaseType}:track:${track.id}`
      : `${releaseType}:${title.toLocaleLowerCase("pt-BR")}`;
    const existing = groups.get(key);
    if (existing) {
      existing.tracks.push(track);
      if (!existing.coverUrl && track.coverUrl) existing.coverUrl = track.coverUrl;
    } else {
      groups.set(key, { key, title, releaseType, coverUrl: track.coverUrl || null, createdAt: track.createdAt ?? null, tracks: [track] });
    }
  }
  return [...groups.values()].sort((a, b) => new Date(a.createdAt ?? 0).getTime() - new Date(b.createdAt ?? 0).getTime());
}
