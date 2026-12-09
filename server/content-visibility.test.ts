import { describe, expect, it } from "vitest";
import { isCENAStoragePath, isPublicEventState, isPublicTrackState } from "./content-visibility";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const now = new Date("2026-11-24T12:00:00.000Z");
const publicTrack = { visibility: "public", moderationStatus: "published", releaseDate: new Date("2026-11-24T11:59:00.000Z") };

describe("content visibility", () => {
  it("accepts a public published track already released", () => expect(isPublicTrackState(publicTrack, now)).toBe(true));
  it("rejects private, pending, future and deleted-artist tracks", () => {
    expect(isPublicTrackState({ ...publicTrack, visibility: "private" }, now)).toBe(false);
    expect(isPublicTrackState({ ...publicTrack, moderationStatus: "pending_review" }, now)).toBe(false);
    expect(isPublicTrackState({ ...publicTrack, releaseDate: new Date("2026-11-24T12:01:00.000Z") }, now)).toBe(false);
    expect(isPublicTrackState({ ...publicTrack, artistDeletedAt: new Date() }, now)).toBe(false);
  });
  it("accepts active events and rejects canceled or deleted-artist events", () => {
    expect(isPublicEventState({})).toBe(true);
    expect(isPublicEventState({ canceledAt: new Date() })).toBe(false);
    expect(isPublicEventState({ artistDeletedAt: new Date() })).toBe(false);
  });
  it("recognizes only bare CENA storage keys", () => {
    expect(isCENAStoragePath("cena/12/audio/file.mp3")).toBe(true);
    expect(isCENAStoragePath("generated/cover.png")).toBe(false);
    expect(isCENAStoragePath("/cena/12/audio/file.mp3")).toBe(false);
  });
  it("keeps the local migration and snapshot aligned with the requested cycle", () => {
    const migration = readFileSync(resolve("drizzle/0018_confused_christian_walker.sql"), "utf8");
    const snapshot = JSON.parse(readFileSync(resolve("drizzle/meta/0018_snapshot.json"), "utf8")) as { dialect: string; tables: { artists: { columns: { deletedAt?: unknown } } } };
    const journal = readFileSync(resolve("drizzle/meta/_journal.json"), "utf8");
    expect(migration).toContain("releaseType");
    expect(migration).toContain("deletedAt");
    expect(snapshot.dialect).toBe("mysql");
    expect(snapshot.tables.artists.columns.deletedAt).toBeDefined();
    expect(journal).toContain("0018_confused_christian_walker");
  });
});
