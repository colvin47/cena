import { describe, expect, it } from "vitest";
import { distanceBand, distanceKm, municipalities, resolveMunicipality, resolvePlaceScope } from "./municipality-index";

describe("IBGE municipality index", () => {
  it("contains every municipality returned by the current IBGE endpoints with a usable UF and point", () => {
    expect(municipalities.length).toBeGreaterThan(5500);
    expect(municipalities.every(item => /^\d{7}$/.test(item.code) && item.uf.length === 2 && Number.isFinite(item.latitude) && Number.isFinite(item.longitude))).toBe(true);
  });

  it("resolves an official municipality label case- and accent-insensitively", () => {
    expect(resolveMunicipality("campinas, sp")?.code).toBe("3509502");
    expect(resolveMunicipality("Boa Esperança do Norte, MT")?.code).toBe("5101837");
    expect(resolveMunicipality("Mogi-Guaçu, SP")?.name).toBe("Mogi Guaçu");
  });

  it("recognizes state and macroregion terms as geographic scopes", () => {
    const state = resolvePlaceScope("SP");
    expect(state?.kind).toBe("state");
    expect(state?.municipalityCodes.length).toBeGreaterThan(600);
    expect(resolvePlaceScope("Centro-Oeste")?.kind).toBe("region");
  });

  it("rejects ambiguous bare municipality names instead of guessing", () => {
    expect(resolveMunicipality("Bom Jesus")).toBeNull();
  });

  it("computes approximate distance and labels fallback bands", () => {
    const campinas = resolveMunicipality("Campinas, SP")!;
    const saoPaulo = resolveMunicipality("São Paulo, SP")!;
    const km = distanceKm(campinas, saoPaulo);
    expect(km).toBeGreaterThan(60);
    expect(km).toBeLessThan(120);
    expect(distanceBand(0)).toBe("na sua cidade");
    expect(distanceBand(42)).toBe("a 42 km");
    expect(distanceBand(75)).toBe("até 100 km");
    expect(distanceBand(null)).toContain("fora");
  });
});
