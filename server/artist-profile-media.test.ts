import { describe, expect, it } from "vitest";
import { resolveArtistProfileMedia } from "./_core/artist-profile-media";

describe("artist profile media patch semantics", () => {
  const existing = { avatarUrl: "https://cdn.example/avatar.webp", coverUrl: "https://cdn.example/cover.webp" };

  it("preserves both images when the edit omits them", () => {
    expect(resolveArtistProfileMedia(existing, {})).toEqual(existing);
  });

  it("replaces only the image explicitly supplied", () => {
    expect(resolveArtistProfileMedia(existing, { avatarUrl: "https://cdn.example/new-avatar.webp" })).toEqual({
      avatarUrl: "https://cdn.example/new-avatar.webp",
      coverUrl: existing.coverUrl,
    });
  });

  it("removes only the image explicitly set to null", () => {
    expect(resolveArtistProfileMedia(existing, { coverUrl: null })).toEqual({
      avatarUrl: existing.avatarUrl,
      coverUrl: null,
    });
  });
});
