import { describe, expect, it } from "vitest";
import { isAdultDate } from "./db";

describe("compliance", () => {
  it("aceita uma data de nascimento de pessoa adulta", () => {
    expect(isAdultDate("2000-01-01")).toBe(true);
  });

  it("rejeita menor de 18 anos", () => {
    const today = new Date();
    const year = today.getUTCFullYear() - 17;
    expect(isAdultDate(`${year}-01-01`)).toBe(false);
  });

  it("rejeita data inválida ou futura", () => {
    expect(isAdultDate("not-a-date")).toBe(false);
    expect(isAdultDate("2099-01-01")).toBe(false);
    expect(isAdultDate("2024-02-30")).toBe(false);
  });
});
