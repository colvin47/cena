export type ArtistCatalogTrackState = {
  visibility: "public" | "private";
  moderationStatus: "published" | "pending_review" | "takedown";
  removedAt: Date | string | null;
  releaseDate: Date | string | null;
};

export function isArtistCatalogTrackPlayable(track: ArtistCatalogTrackState, now = new Date()) {
  const releaseAt = track.releaseDate ? new Date(track.releaseDate).getTime() : null;
  return track.visibility === "public"
    && track.moderationStatus === "published"
    && !track.removedAt
    && (releaseAt === null || (!Number.isNaN(releaseAt) && releaseAt <= now.getTime()));
}
