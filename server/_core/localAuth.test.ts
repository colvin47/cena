import { describe, expect, it } from "vitest";
import { createOpaqueToken, hashLocalPassword, hashOpaqueToken, normalizeEmail, validateLocalEmail, validateLocalPassword, verifyLocalPassword } from "./localAuth";

describe("local auth preparation", () => {
  it("normaliza e valida e-mails sem alterar a conta OAuth", () => {
    expect(normalizeEmail("  Pessoa@Exemplo.COM ")).toBe("pessoa@exemplo.com");
    expect(validateLocalEmail("pessoa@exemplo.com")).toBe("pessoa@exemplo.com");
    expect(validateLocalEmail("sem-arroba")).toBeNull();
  });

  it("exige senha longa", () => {
    expect(validateLocalPassword("curta")).toBe(false);
    expect(validateLocalPassword("uma senha local segura")).toBe(true);
  });

  it("usa Argon2id e não aceita senha errada", async () => {
    const hash = await hashLocalPassword("uma senha local segura");
    expect(hash.startsWith("$argon2id$")).toBe(true);
    expect(await verifyLocalPassword("uma senha local segura", hash)).toBe(true);
    expect(await verifyLocalPassword("outra senha local segura", hash)).toBe(false);
  });

  it("gera tokens que só são persistidos como hash", () => {
    const { token, tokenHash } = createOpaqueToken();
    expect(token).not.toBe(tokenHash);
    expect(hashOpaqueToken(token)).toBe(tokenHash);
  });
});
