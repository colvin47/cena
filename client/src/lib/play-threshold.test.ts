import { describe, expect, it } from "vitest";
import { hasReachedPlayThreshold } from "./play-threshold";

describe("hasReachedPlayThreshold", () => {
  it("counts after 30 seconds", () => {
    expect(hasReachedPlayThreshold(30, 240)).toBe(true);
    expect(hasReachedPlayThreshold(29.9, 240)).toBe(false);
  });

  it("counts after half of a short track", () => {
    expect(hasReachedPlayThreshold(15, 30)).toBe(true);
    expect(hasReachedPlayThreshold(14.9, 30)).toBe(false);
  });

  it("does not count invalid or zero-duration progress", () => {
    expect(hasReachedPlayThreshold(-1, 240)).toBe(false);
    expect(hasReachedPlayThreshold(Number.NaN, 240)).toBe(false);
    expect(hasReachedPlayThreshold(20, 0)).toBe(false);
  });
});
