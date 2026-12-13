import { createHash, randomBytes, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { and, eq, gt, isNull } from "drizzle-orm";
import { bandAccounts, bandAuthSessions, users, type User } from "../drizzle/schema";
import { getDb } from "./db";

const scrypt = promisify(scryptCallback);
const SESSION_TTL_MS = { temporary: 12 * 60 * 60 * 1000, remembered: 30 * 24 * 60 * 60 * 1000 };
const MAX_FAILURES = 8;
const LOCK_MS = 15 * 60 * 1000;
const SESSION_COOKIE = "cena_band_session";

function digest(value: string) { return createHash("sha256").update(value).digest("hex"); }
async function hashPassword(password: string) {
  const salt = randomBytes(16);
  const key = await scrypt(password, salt, 64) as Buffer;
  return `scrypt$${salt.toString("hex")}$${key.toString("hex")}`;
}
async function verifyPassword(password: string, encoded: string) {
  const [scheme, saltHex, keyHex] = encoded.split("$");
  if (scheme !== "scrypt" || !saltHex || !keyHex) return false;
  const expected = Buffer.from(keyHex, "hex");
  const actual = await scrypt(password, Buffer.from(saltHex, "hex"), expected.length) as Buffer;
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}
function safeDigestEqual(actualHex: string | null, supplied: string) {
  if (!actualHex) return false;
  const actual = Buffer.from(actualHex, "hex");
  const expected = Buffer.from(digest(supplied), "hex");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}
export function bandSessionCookieName() { return SESSION_COOKIE; }
export function bandCookieOptions() { return { httpOnly: true, secure: true, sameSite: "none" as const, path: "/" }; }

export async function registerBandAccount(input: { email: string; password: string }, rememberMe = false) {
  const db = await getDb();
  if (!db) throw new Error("Banco indisponível");
  const email = input.email.trim().toLowerCase();
  const existing = await db.select({ id: bandAccounts.id }).from(bandAccounts).where(eq(bandAccounts.loginEmail, email)).limit(1);
  if (existing.length) throw new Error("Não foi possível criar a conta com esses dados.");
  const openId = `band_${randomBytes(24).toString("hex")}`;
  const passwordHash = await hashPassword(input.password);
  const recoveryKey = randomBytes(32).toString("base64url");
  const rawToken = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + (rememberMe ? SESSION_TTL_MS.remembered : SESSION_TTL_MS.temporary));
  return db.transaction(async tx => {
    const result = await tx.insert(users).values({ openId, name: "Banda", email, loginMethod: "cena_band_password", accountType: "artist" });
    const userId = Number(result[0].insertId);
    const accountResult = await tx.insert(bandAccounts).values({ userId, loginEmail: email, passwordHash, recoveryKeyHash: digest(recoveryKey), recoveryKeyIssuedAt: new Date() });
    await tx.insert(bandAuthSessions).values({ bandAccountId: Number(accountResult[0].insertId), tokenHash: digest(rawToken), expiresAt });
    await tx.update(users).set({ lastSignedIn: new Date() }).where(eq(users.id, userId));
    return { userId, bandAccountId: Number(accountResult[0].insertId), email, recoveryKey, token: rawToken, expiresAt, user: { id: userId, email, name: "Banda", accountType: "artist" as const } };
  });
}

export async function loginBandAccount(emailInput: string, password: string, rememberMe = false) {
  const db = await getDb();
  if (!db) throw new Error("Banco indisponível");
  const email = emailInput.trim().toLowerCase();
  const [account] = await db.select({ id: bandAccounts.id, userId: bandAccounts.userId, passwordHash: bandAccounts.passwordHash, failedAttempts: bandAccounts.failedAttempts, lockedUntil: bandAccounts.lockedUntil, user: users }).from(bandAccounts).innerJoin(users, eq(users.id, bandAccounts.userId)).where(eq(bandAccounts.loginEmail, email)).limit(1);
  if (!account || (account.lockedUntil && account.lockedUntil > new Date())) throw new Error("E-mail ou senha inválidos ou acesso temporariamente bloqueado.");
  if (!await verifyPassword(password, account.passwordHash)) {
    const failures = account.failedAttempts + 1;
    await db.update(bandAccounts).set({ failedAttempts: failures, lockedUntil: failures >= MAX_FAILURES ? new Date(Date.now() + LOCK_MS) : null }).where(eq(bandAccounts.id, account.id));
    throw new Error("E-mail ou senha inválidos ou acesso temporariamente bloqueado.");
  }
  const rawToken = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + (rememberMe ? SESSION_TTL_MS.remembered : SESSION_TTL_MS.temporary));
  await db.transaction(async tx => {
    await tx.update(bandAccounts).set({ failedAttempts: 0, lockedUntil: null }).where(eq(bandAccounts.id, account.id));
    await tx.insert(bandAuthSessions).values({ bandAccountId: account.id, tokenHash: digest(rawToken), expiresAt });
    await tx.update(users).set({ lastSignedIn: new Date() }).where(eq(users.id, account.userId));
  });
  return { token: rawToken, expiresAt, user: account.user as User };
}

export async function rotateBandRecoveryKey(userId: number) {
  const db = await getDb();
  if (!db) throw new Error("Banco indisponível");
  const key = randomBytes(32).toString("base64url");
  const result = await db.update(bandAccounts).set({ recoveryKeyHash: digest(key), recoveryKeyIssuedAt: new Date() }).where(eq(bandAccounts.userId, userId));
  if (!result[0].affectedRows) throw new Error("Esta sessão não pertence a uma conta de banda.");
  return key;
}

export async function resetBandPasswordWithKey(emailInput: string, recoveryKey: string, newPassword: string) {
  const db = await getDb();
  if (!db) throw new Error("Banco indisponível");
  const email = emailInput.trim().toLowerCase();
  const [account] = await db.select({ id: bandAccounts.id, passwordHash: bandAccounts.passwordHash, recoveryKeyHash: bandAccounts.recoveryKeyHash, failedAttempts: bandAccounts.failedAttempts, lockedUntil: bandAccounts.lockedUntil }).from(bandAccounts).where(eq(bandAccounts.loginEmail, email)).limit(1);
  if (!account || (account.lockedUntil && account.lockedUntil > new Date()) || !safeDigestEqual(account?.recoveryKeyHash ?? null, recoveryKey)) {
    if (account) {
      const failures = account.failedAttempts + 1;
      await db.update(bandAccounts).set({ failedAttempts: failures, lockedUntil: failures >= MAX_FAILURES ? new Date(Date.now() + LOCK_MS) : null }).where(eq(bandAccounts.id, account.id));
    }
    throw new Error("E-mail ou chave de recuperação inválidos ou acesso temporariamente bloqueado.");
  }
  const passwordHash = await hashPassword(newPassword);
  await db.transaction(async tx => {
    await tx.update(bandAccounts).set({ passwordHash, recoveryKeyHash: null, recoveryKeyIssuedAt: null, failedAttempts: 0, lockedUntil: null }).where(eq(bandAccounts.id, account.id));
    await tx.update(bandAuthSessions).set({ revokedAt: new Date() }).where(and(eq(bandAuthSessions.bandAccountId, account.id), isNull(bandAuthSessions.revokedAt)));
  });
  return { success: true as const };
}

export async function resolveBandSession(rawToken?: string | null): Promise<User | null> {
  if (!rawToken) return null;
  const db = await getDb();
  if (!db) return null;
  const [row] = await db.select({ user: users }).from(bandAuthSessions).innerJoin(bandAccounts, eq(bandAccounts.id, bandAuthSessions.bandAccountId)).innerJoin(users, eq(users.id, bandAccounts.userId)).where(and(eq(bandAuthSessions.tokenHash, digest(rawToken)), isNull(bandAuthSessions.revokedAt), gt(bandAuthSessions.expiresAt, new Date()))).limit(1);
  return row?.user ?? null;
}

export async function revokeBandSession(rawToken?: string | null) {
  if (!rawToken) return;
  const db = await getDb();
  if (!db) return;
  await db.update(bandAuthSessions).set({ revokedAt: new Date() }).where(and(eq(bandAuthSessions.tokenHash, digest(rawToken)), isNull(bandAuthSessions.revokedAt)));
}
