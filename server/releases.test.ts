import { describe, expect, it } from "vitest";
import { groupDerivedReleases } from "./releases";

describe("derived releases", () => {
  it("groups tracks by release type and album and uses the first available cover", () => {
    const releases = groupDerivedReleases([
      { id: 2, title: "Faixa dois", album: "Meu EP", releaseType: "ep", coverUrl: "/cover-2", createdAt: "2026-02-01" },
      { id: 1, title: "Faixa um", album: "Meu EP", releaseType: "ep", coverUrl: null, createdAt: "2026-01-01" },
      { id: 3, title: "Single solto", album: null, releaseType: "single", coverUrl: "/single", createdAt: "2026-03-01" },
    ]);
    expect(releases).toHaveLength(2);
    const ep = releases.find(release => release.title === "Meu EP");
    expect(ep?.releaseType).toBe("ep");
    expect(ep?.coverUrl).toBe("/cover-2");
    expect(ep?.tracks.map(track => track.id)).toEqual([1, 2]);
  });
});
