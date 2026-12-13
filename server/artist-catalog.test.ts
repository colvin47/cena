import { describe, expect, it } from "vitest";
import { isArtistCatalogTrackPlayable } from "./_core/artist-catalog";

const publicTrack = { visibility: "public" as const, moderationStatus: "published" as const, removedAt: null, releaseDate: null };

describe("artist catalog playback eligibility", () => {
  const now = new Date("2026-12-01T00:00:00.000Z");
  it("allows a published, public, released track", () => expect(isArtistCatalogTrackPlayable(publicTrack, now)).toBe(true));
  it("does not make private drafts playable", () => expect(isArtistCatalogTrackPlayable({ ...publicTrack, visibility: "private" }, now)).toBe(false));
  it("does not make pending, removed, or takedown tracks playable", () => {
    expect(isArtistCatalogTrackPlayable({ ...publicTrack, moderationStatus: "pending_review" }, now)).toBe(false);
    expect(isArtistCatalogTrackPlayable({ ...publicTrack, moderationStatus: "takedown" }, now)).toBe(false);
    expect(isArtistCatalogTrackPlayable({ ...publicTrack, removedAt: now }, now)).toBe(false);
  });
  it("does not make future or invalid release dates playable", () => {
    expect(isArtistCatalogTrackPlayable({ ...publicTrack, releaseDate: "2027-01-01T00:00:00.000Z" }, now)).toBe(false);
    expect(isArtistCatalogTrackPlayable({ ...publicTrack, releaseDate: "not-a-date" }, now)).toBe(false);
  });
});
