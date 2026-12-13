import { afterEach, describe, expect, it, vi } from "vitest";
import { appRouter } from "./routers";
import * as database from "./db";
import type { TrpcContext } from "./_core/context";

function callerFor(accountType: "artist" | "listener", id = 71) {
  const ctx: TrpcContext = {
    user: { id, openId: `profile-${id}`, email: "artist@example.com", name: "Projeto", city: null, municipalityCode: null, favoriteGenres: null, publicBio: null, loginMethod: "test", role: "user", adminRole: "moderator", accountType, createdAt: new Date(), updatedAt: new Date(), lastSignedIn: new Date() },
    req: { protocol: "https", headers: {} } as TrpcContext["req"],
    res: {} as TrpcContext["res"],
  };
  return appRouter.createCaller(ctx);
}

afterEach(() => vi.restoreAllMocks());

describe("artist profile and credit mutations", () => {
  it("accepts explicit null for removing an image and forwards it to the owner profile update", async () => {
    const update = vi.spyOn(database, "updateArtistProfile").mockResolvedValue({ id: 1, avatarUrl: null, coverUrl: null } as any);
    await callerFor("artist").scene.updateArtistProfile({ name: "Projeto", handle: "projeto", city: "Campinas", coverUrl: null });
    expect(update).toHaveBeenCalledWith(71, expect.objectContaining({ handle: "@projeto", coverUrl: null }));
    expect(update.mock.calls[0]?.[1]).not.toHaveProperty("avatarUrl");
  });

  it("accepts an omitted image without injecting a removal value", async () => {
    const update = vi.spyOn(database, "updateArtistProfile").mockResolvedValue({ id: 1 } as any);
    await callerFor("artist").scene.updateArtistProfile({ name: "Projeto", handle: "projeto", city: "Campinas" });
    expect(update.mock.calls[0]?.[1]).not.toHaveProperty("coverUrl");
    expect(update.mock.calls[0]?.[1]).not.toHaveProperty("avatarUrl");
  });

  it("allows at most 30 structured credits and calls the owner-scoped update", async () => {
    const update = vi.spyOn(database, "updateTrackCredits").mockResolvedValue(true);
    await expect(callerFor("artist").scene.updateTrackCredits({ trackId: 5, credits: [{ name: "Nega Jô", role: "voz" }] })).resolves.toMatchObject({ persisted: true, count: 1 });
    expect(update).toHaveBeenCalledWith(71, 5, [{ name: "Nega Jô", role: "voz" }]);
    const tooMany = Array.from({ length: 31 }, (_, index) => ({ name: `Pessoa ${index}`, role: "produção" }));
    await expect(callerFor("artist").scene.updateTrackCredits({ trackId: 5, credits: tooMany })).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });

  it("does not allow listener accounts to write credits", async () => {
    const update = vi.spyOn(database, "updateTrackCredits").mockResolvedValue(true);
    await expect(callerFor("listener").scene.updateTrackCredits({ trackId: 5, credits: [] })).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(update).not.toHaveBeenCalled();
  });

  it("blocks event edits when the artist profile is incomplete", async () => {
    vi.spyOn(database, "getArtistByOwnerId").mockResolvedValue({ name: "Projeto", handle: "@projeto", profileType: "band", city: "Campinas, SP", genre: "punk", bio: "Banda independente", manifesto: null } as any);
    const update = vi.spyOn(database, "updateArtistEvent").mockResolvedValue({ id: 9 } as any);
    await expect(callerFor("artist").scene.updateEvent({ id: 9, name: "Show", venue: "Casa", city: "Campinas, SP", eventDate: "2026-12-07T20:00:00.000Z" })).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
    expect(update).not.toHaveBeenCalled();
  });

  it("allows event edits when the artist profile is complete", async () => {
    vi.spyOn(database, "getArtistByOwnerId").mockResolvedValue({ name: "Projeto", handle: "@projeto", profileType: "band", city: "Campinas, SP", contactEmail: "artist@example.com", members: "Pessoa 1, Pessoa 2", distributionConsentAt: new Date(), authorshipDeclarationAt: new Date(), genre: "punk", bio: "Banda independente de punk", manifesto: null } as any);
    const update = vi.spyOn(database, "updateArtistEvent").mockResolvedValue({ id: 9 } as any);
    await expect(callerFor("artist").scene.updateEvent({ id: 9, name: "Show", venue: "Casa", city: "Campinas, SP", eventDate: "2026-12-07T20:00:00.000Z" })).resolves.toMatchObject({ persisted: true, event: { id: 9 } });
    expect(update).toHaveBeenCalledOnce();
  });
});
