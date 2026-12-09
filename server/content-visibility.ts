export type PublicTrackState = {
  visibility?: string | null;
  moderationStatus?: string | null;
  releaseDate?: Date | string | null;
  artistDeletedAt?: Date | string | null;
};

export type PublicEventState = {
  canceledAt?: Date | string | null;
  artistDeletedAt?: Date | string | null;
};

function isBeforeNow(value?: Date | string | null, now = new Date()) {
  if (!value) return true;
  const date = value instanceof Date ? value : new Date(value);
  return !Number.isNaN(date.getTime()) && date.getTime() <= now.getTime();
}

export function isPublicTrackState(track: PublicTrackState, now = new Date()) {
  return track.visibility === "public"
    && track.moderationStatus === "published"
    && !track.artistDeletedAt
    && isBeforeNow(track.releaseDate, now);
}

export function isPublicEventState(event: PublicEventState) {
  return !event.canceledAt && !event.artistDeletedAt;
}

export function isCENAStoragePath(path: string) {
  return path.startsWith("cena/");
}
