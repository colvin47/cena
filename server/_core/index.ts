import "dotenv/config";
import express from "express";
import { createServer } from "http";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { registerOAuthRoutes } from "./oauth";
import { publicPlatformScript } from "./publicConfig";
import { appRouter } from "../routers";
import { createContext } from "./context";
import { serveStatic, setupVite } from "./vite";
import { storagePresignPut, storageGetSignedUrl } from "../storage";
import { getPublishedTrackAudioKey, getPublicCatalogHealth } from "../db";
import { sdk } from "./sdk";
import { HttpError } from "@shared/_core/errors";
import { validateUploadContent } from "@shared/upload-validation";
import { probeUploadedMedia } from "../media-probe";
import { consumeUploadQuota, finalizeUploadQuota } from "../db";

const uploadWindows = new Map<number, number[]>();
const UPLOAD_WINDOW_MS = 60 * 60 * 1000;
const MAX_UPLOADS_PER_WINDOW = 120;

function checkLocalUploadLimit(userId: number, now = Date.now()): { allowed: boolean; retryAfterSeconds: number } {
  const cutoff = now - UPLOAD_WINDOW_MS;
  const recent = (uploadWindows.get(userId) ?? []).filter(timestamp => timestamp > cutoff);
  if (recent.length >= MAX_UPLOADS_PER_WINDOW) {
    uploadWindows.set(userId, recent);
    return { allowed: false, retryAfterSeconds: Math.max(1, Math.ceil((recent[0] + UPLOAD_WINDOW_MS - now) / 1000)) };
  }
  recent.push(now);
  uploadWindows.set(userId, recent);
  if (uploadWindows.size > 10_000) {
    for (const [id, timestamps] of uploadWindows) {
      if (!timestamps.some(timestamp => timestamp > cutoff)) uploadWindows.delete(id);
    }
  }
  return { allowed: true, retryAfterSeconds: 0 };
}

async function startServer() {
  const app = express();
  const server = createServer(app);
  // Configure body parser with larger size limit for file uploads
  app.use(express.json({ limit: "2mb" }));
  app.use(express.urlencoded({ limit: "50mb", extended: true }));
  app.get("/api/health", async (_req, res) => {
    const catalog = await getPublicCatalogHealth();
    res.json({ status: "ok", catalog });
  });
  app.get("/api/ready", async (_req, res) => {
    const catalog = await getPublicCatalogHealth();
    if (catalog.status !== "ready") { res.status(503).json({ status: "not_ready", catalog }); return; }
    res.json({ status: "ready", catalog });
  });
  app.get("/api/platform/config.js", (_req, res) => {
    res.set("Cache-Control", "no-store").type("application/javascript").send(publicPlatformScript());
  });
  registerOAuthRoutes(app);
  app.post("/api/upload", async (req, res, next) => {
    try {
      const user = await sdk.authenticateRequest(req);
      if (!user) { res.status(401).json({ error: "Sua sessão expirou. Entre novamente antes de enviar o arquivo." }); return; }
      if (user.accountType !== "artist" && user.role !== "admin") { res.status(403).json({ error: "Apenas artistas podem enviar arquivos." }); return; }
      const kind = req.header("x-cena-kind");
      const length = Number(req.header("content-length") || 0);
      const limit = kind === "audio" ? 50 * 1024 * 1024 : kind === "image" ? 10 * 1024 * 1024 : 0;
      if (!limit) { res.status(400).json({ error: "Arquivo inválido. Confira formato, tipo e tamanho." }); return; }
      if (!Number.isSafeInteger(length) || length <= 0 || length > limit) { res.status(413).json({ error: "O arquivo excede o limite permitido para este tipo." }); return; }
      const quota = await consumeUploadQuota(user.id, length);
      if (!quota.allowed) { res.set("Retry-After", String(quota.retryAfterSeconds)); res.status(429).json({ error: "Limite de tentativas por hora ou quota diária de bytes aceitos atingidos. Tentativas contam mesmo quando inválidas; a quota de bytes conta apenas arquivos aceitos." }); return; }
      res.locals.uploadQuotaAttemptId = quota.attemptId;
      // Fallback for client disconnects or body-parser errors before the upload handler runs.
      res.once("close", () => { if (!res.writableFinished) void finalizeUploadQuota(quota.attemptId!, false).catch(() => undefined); });
      res.once("finish", () => { void finalizeUploadQuota(quota.attemptId!, false).catch(() => undefined); });
      res.locals.uploadUser = user;
      next();
    } catch (error) {
      if (error instanceof HttpError && (error.statusCode === 401 || error.statusCode === 403)) {
        res.status(401).json({ error: "Sua sessão expirou. Entre novamente antes de enviar o arquivo." });
        return;
      }
      console.error("[Upload preflight] failed", error instanceof Error ? error.name : "UnknownError");
      res.status(503).json({ error: "Não foi possível verificar autorização e quota. Tente novamente." });
    }
  }, express.raw({ limit: "50mb", type: () => true }), async (req, res) => {
    try {
      const user = res.locals.uploadUser as NonNullable<Awaited<ReturnType<typeof sdk.authenticateRequest>>>;
      const kind = req.header("x-cena-kind") as "audio" | "image";
      const contentType = (req.header("content-type") || "").toLowerCase().split(";", 1)[0];
      let fileName: string;
      try { fileName = decodeURIComponent(req.header("x-cena-file-name") || "upload.bin"); }
      catch { res.status(400).json({ error: "Nome de arquivo inválido." }); return; }
      const body = Buffer.isBuffer(req.body) ? req.body : Buffer.from(req.body || "");
      const maxSize = kind === "audio" ? 50 * 1024 * 1024 : 10 * 1024 * 1024;
      const validation = validateUploadContent({ kind, fileName, contentType, body, maxSize });
      if (!validation.valid) { await finalizeUploadQuota(res.locals.uploadQuotaAttemptId, false); res.status(400).json({ error: "Arquivo inválido. Confira formato, tipo e tamanho. Esta tentativa conta para o limite horário; bytes só são contabilizados após armazenamento aceito." }); return; }
      const probe = await probeUploadedMedia(kind, fileName, body);
      if (!probe.valid) { await finalizeUploadQuota(res.locals.uploadQuotaAttemptId, false); res.status(400).json({ error: "O arquivo está corrompido, usa codec não suportado ou excede a duração permitida. Esta tentativa conta para o limite horário; bytes só são contabilizados após armazenamento aceito." }); return; }
      const safeName = fileName.replace(/[^a-zA-Z0-9._-]/g, "-").slice(-140);
      const requestedKey = req.header("x-cena-upload-key") || `${Date.now()}-${safeName}`;
      const safeUploadKey = requestedKey.replace(/[^a-zA-Z0-9_-]/g, "-").slice(0, 120) || `${Date.now()}`;
      const space = kind === "audio" ? "private" : "public";
      const upload = await storagePresignPut(`${space}/cena/${user.id}/${kind}/${safeUploadKey}-${safeName}`, validation.mimeType, { unique: false });
      const stored = await fetch(upload.url, { method: "PUT", headers: { "Content-Type": validation.mimeType }, body });
      if (!stored.ok) { await finalizeUploadQuota(res.locals.uploadQuotaAttemptId, false); res.status(502).json({ error: "Não foi possível gravar o arquivo no storage. A tentativa conta para o limite horário; bytes só são contabilizados após armazenamento aceito." }); return; }
      await finalizeUploadQuota(res.locals.uploadQuotaAttemptId, true);
      res.json({ stableUrl: kind === "audio" ? upload.key : upload.stableUrl, durationSeconds: probe.durationSeconds });
    } catch (error) {
      if (res.locals.uploadQuotaAttemptId) await finalizeUploadQuota(res.locals.uploadQuotaAttemptId, false).catch(() => undefined);
      if (error instanceof HttpError && error.statusCode === 403) { res.status(401).json({ error: "Sua sessão expirou. Entre novamente antes de enviar o arquivo." }); return; }
      console.error("[Upload] failed", error instanceof Error ? error.name : "UnknownError");
      res.status(502).json({ error: "Não foi possível concluir o envio. Tente novamente." });
    }
  });
  app.get("/api/scene/tracks/:id/audio", async (req, res) => {
    res.set("Cache-Control", "no-store");
    const trackId = /^\d+$/.test(req.params.id) ? Number(req.params.id) : NaN;
    if (!Number.isSafeInteger(trackId) || trackId <= 0) { res.sendStatus(404); return; }
    try {
      const key = await getPublishedTrackAudioKey(trackId);
      if (!key || !/^private\/cena\/\d+\/audio\/[A-Za-z0-9._-]+$/.test(key)) { res.sendStatus(404); return; }
      res.redirect(302, await storageGetSignedUrl(key, 300));
    } catch {
      res.sendStatus(502);
    }
  });
  // tRPC API
  app.use(
    "/api/trpc",
    createExpressMiddleware({
      router: appRouter,
      createContext,
    })
  );
  // development mode uses Vite, production mode uses static files
  if (process.env.NODE_ENV === "development") {
    await setupVite(app, server);
  } else {
    serveStatic(app);
  }

  const port = Number(process.env.PORT || "3000");
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("Invalid PORT");
  server.on("error", error => { console.error("Server failed:", error.message); process.exit(1); });
  server.listen(port, "0.0.0.0", () => console.log(`Server listening on port ${port}`));
}

startServer().catch(error => { console.error(error); process.exit(1); });
