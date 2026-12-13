import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { and, eq, gt, isNull } from "drizzle-orm";
import nodemailer from "nodemailer";
import { bandAccounts, bandEmailVerifications } from "../drizzle/schema";
import { getDb } from "./db";

const TOKEN_TTL_MS = 30 * 60 * 1000;
const MAX_REQUESTS_PER_HOUR = 5;

function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

function safeEqualHex(left: string, right: string) {
  const a = Buffer.from(left, "hex");
  const b = Buffer.from(right, "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}

const smtpHost = process.env.SMTP_HOST?.trim() || "smtp-relay.brevo.com";
const smtpPort = Number(process.env.SMTP_PORT || 587);
const smtpSecure = process.env.SMTP_SECURE === "true" || smtpPort === 465;
const smtpUser = process.env.SMTP_USER?.trim();
const smtpPassword = process.env.SMTP_PASSWORD?.trim();
const smtpFrom = process.env.SMTP_FROM?.trim();
const publicUrl = (process.env.CENA_PUBLIC_URL || process.env.PUBLIC_URL || "https://cenaweb-yk7wg6ps.manus.space").replace(/\/$/, "");

let transporter: ReturnType<typeof nodemailer.createTransport> | null = null;

function getTransporter() {
  if (!smtpUser || !smtpPassword || !smtpFrom) {
    throw new Error("SMTP não configurado: defina SMTP_USER, SMTP_PASSWORD e SMTP_FROM.");
  }
  transporter ??= nodemailer.createTransport({
    host: smtpHost,
    port: smtpPort,
    secure: smtpSecure,
    auth: { user: smtpUser, pass: smtpPassword },
  });
  return transporter;
}

export async function verifyEmailTransport() {
  await getTransporter().verify();
  return { configured: true as const };
}

export async function issueBandEmailVerification(bandAccountId: number, now = new Date()) {
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");
  const since = new Date(now.getTime() - 60 * 60 * 1000);
  const recent = await db.select({ id: bandEmailVerifications.id }).from(bandEmailVerifications)
    .where(and(eq(bandEmailVerifications.bandAccountId, bandAccountId), gt(bandEmailVerifications.requestedAt, since))).limit(MAX_REQUESTS_PER_HOUR + 1);
  if (recent.length >= MAX_REQUESTS_PER_HOUR) throw new Error("Limite temporário de solicitações atingido.");
  const token = randomBytes(32).toString("base64url");
  await db.insert(bandEmailVerifications).values({ bandAccountId, tokenHash: hashToken(token), expiresAt: new Date(now.getTime() + TOKEN_TTL_MS) });
  return { token, expiresAt: new Date(now.getTime() + TOKEN_TTL_MS) };
}

export async function sendBandEmailVerification(bandAccountId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");
  const [account] = await db.select({ email: bandAccounts.loginEmail }).from(bandAccounts).where(eq(bandAccounts.id, bandAccountId)).limit(1);
  if (!account?.email) throw new Error("Conta de banda sem e-mail.");
  const { token, expiresAt } = await issueBandEmailVerification(bandAccountId);
  const verificationUrl = `${publicUrl}/verificar-email?token=${encodeURIComponent(token)}`;
  await getTransporter().sendMail({
    from: smtpFrom,
    to: account.email,
    subject: "Confirme seu e-mail no CENA",
    text: `Confirme seu e-mail no CENA acessando: ${verificationUrl}\n\nEste link expira em 30 minutos.`,
    html: `<p>Confirme seu e-mail no CENA.</p><p><a href="${verificationUrl}">Confirmar e-mail</a></p><p>Este link expira em 30 minutos.</p>`,
  });
  return { sent: true as const, expiresAt };
}

export async function confirmBandEmailVerification(token: string, now = new Date()) {
  const db = await getDb();
  if (!db) return { verified: false as const, reason: "DATABASE_UNAVAILABLE" as const };
  const tokenHash = hashToken(token);
  const rows = await db.select({ id: bandEmailVerifications.id, bandAccountId: bandEmailVerifications.bandAccountId, tokenHash: bandEmailVerifications.tokenHash })
    .from(bandEmailVerifications)
    .where(and(eq(bandEmailVerifications.tokenHash, tokenHash), isNull(bandEmailVerifications.usedAt), gt(bandEmailVerifications.expiresAt, now))).limit(1);
  const row = rows[0];
  if (!row || !safeEqualHex(row.tokenHash, tokenHash)) return { verified: false as const, reason: "INVALID_OR_EXPIRED" as const };
  const claimed = await db.update(bandEmailVerifications).set({ usedAt: now }).where(and(eq(bandEmailVerifications.id, row.id), isNull(bandEmailVerifications.usedAt), gt(bandEmailVerifications.expiresAt, now)));
  if (Number(claimed[0]?.affectedRows ?? 0) !== 1) return { verified: false as const, reason: "ALREADY_USED" as const };
  await db.update(bandAccounts).set({ emailVerifiedAt: now }).where(eq(bandAccounts.id, row.bandAccountId));
  return { verified: true as const, bandAccountId: row.bandAccountId };
}
