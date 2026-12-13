import { describe, expect, it } from "vitest";
import { findArtistByHandle, getPublicArtistHandle, normalizeArtistHandle } from "../shared/artist-route";

describe("public artist routes", () => {
  it.each([
    ["/artistas/beco_13", "beco_13"],
    ["/artistas/%40Beco_13", "beco_13"],
    ["/artistas/Beco_13?ref=share", "beco_13"],
    ["/artistas/Beco_13/", "beco_13"],
  ])("normalizes %s", (path, expected) => {
    expect(getPublicArtistHandle(path)).toBe(expected);
  });

  it.each([
    "/",
    "/artistas",
    "/artistas/",
    "/artistas/name/extra",
    "/artistas/name%2Fother",
    "/artistas/a",
    "/artistas/name%ZZ",
    "/perfil",
  ])("rejects invalid public artist route %s", path => {
    expect(getPublicArtistHandle(path)).toBeNull();
  });

  it("finds a matching handle independent of case and leading @", () => {
    const artists = [{ id: 1, handle: "@Beco_13" }, { id: 2, handle: "linha_frente" }];
    expect(findArtistByHandle(artists, "beco_13")).toEqual(artists[0]);
    expect(findArtistByHandle(artists, "@LINHA_FRENTE")).toEqual(artists[1]);
  });

  it("returns no artist when the handle is not present", () => {
    expect(findArtistByHandle([{ handle: "@known" }], "missing")).toBeNull();
    expect(findArtistByHandle(undefined, "known")).toBeNull();
  });

  it.each([
    ["@Beco_13", "beco_13"],
    ["  Linha_Frente  ", "linha_frente"],
    ["a", null],
    ["invalid/name", null],
    ["%40encoded", null],
    ["", null],
  ])("normalizes public API handle %s", (value, expected) => {
    expect(normalizeArtistHandle(value)).toBe(expected);
  });
});
