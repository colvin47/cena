import { describe, expect, it } from "vitest";
import { isTrackRecordable, type TrackPlayCandidate } from "./_core/track-play";

const base: TrackPlayCandidate = { visibility: "public", moderationStatus: "published", audioUrl: "/manus-storage/cena/7/audio/faixa.mp3", releaseDate: null };
const now = new Date("2026-11-28T12:00:00.000Z");

describe("isTrackRecordable", () => {
  it("allows only public, published tracks with playable audio already released", () => {
    expect(isTrackRecordable(base, now)).toBe(true);
    expect(isTrackRecordable({ ...base, releaseDate: "2026-11-28T11:59:59.000Z" }, now)).toBe(true);
  });

  it.each([
    { ...base, visibility: "private" },
    { ...base, moderationStatus: "pending_review" },
    { ...base, moderationStatus: "takedown" },
    { ...base, audioUrl: null },
    { ...base, audioUrl: "   " },
    { ...base, releaseDate: "2026-11-29T00:00:00.000Z" },
    { ...base, releaseDate: "not-a-date" },
  ])("rejects a track that should not count toward public plays", candidate => {
    expect(isTrackRecordable(candidate, now)).toBe(false);
  });
});
