import { Algorithm, hash, verify } from "@node-rs/argon2";
import { createHash, randomBytes } from "node:crypto";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD_LENGTH = 12;

export function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

export function validateLocalEmail(email: string) {
  const normalized = normalizeEmail(email);
  return normalized.length <= 320 && EMAIL_PATTERN.test(normalized) ? normalized : null;
}

export function validateLocalPassword(password: string) {
  return password.length >= MIN_PASSWORD_LENGTH && password.length <= 128 && /\S/.test(password);
}

export async function hashLocalPassword(password: string) {
  if (!validateLocalPassword(password)) throw new Error("A senha deve ter entre 12 e 128 caracteres.");
  return hash(password, {
    memoryCost: 19_456,
    timeCost: 2,
    parallelism: 1,
    outputLen: 32,
    algorithm: Algorithm.Argon2id,
  });
}

export async function verifyLocalPassword(password: string, passwordHash: string) {
  if (!validateLocalPassword(password) || !passwordHash.startsWith("$argon2id$")) return false;
  try {
    return await verify(passwordHash, password);
  } catch {
    return false;
  }
}

export function createOpaqueToken() {
  const token = randomBytes(32).toString("base64url");
  return { token, tokenHash: hashOpaqueToken(token) };
}

export function hashOpaqueToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}
