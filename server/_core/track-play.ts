export type TrackPlayCandidate = {
  visibility: string;
  moderationStatus: string;
  audioUrl: string | null;
  releaseDate: Date | string | null;
};

export function isTrackRecordable(candidate: TrackPlayCandidate, now = new Date()): boolean {
  if (candidate.visibility !== "public" || candidate.moderationStatus !== "published" || !candidate.audioUrl?.trim()) return false;
  if (candidate.releaseDate === null) return true;
  const releaseTime = candidate.releaseDate instanceof Date ? candidate.releaseDate.getTime() : new Date(candidate.releaseDate).getTime();
  return Number.isFinite(releaseTime) && releaseTime <= now.getTime();
}
