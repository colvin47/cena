import { createHash, randomBytes, randomUUID } from "node:crypto";
import { COOKIE_NAME, OAUTH_STATE_COOKIE, decodeOAuthState, encodeOAuthState } from "@shared/const";
import { parse as parseCookieHeader } from "cookie";
import type { Express, Request, Response } from "express";
import * as db from "../db";
import { getSessionCookieOptions } from "./cookies";
import { sdk } from "./sdk";

function getQueryParam(req: Request, key: string): string | undefined {
  const value = req.query[key];
  return typeof value === "string" ? value : undefined;
}

const NATIVE_WEB_CALLBACK = "https://cenaweb-yk7wg6ps.manus.space/api/oauth/native/callback";
const NATIVE_APP_CALLBACK = "cena://oauth/callback";
const WEB_SESSION_MS = 30 * 24 * 60 * 60 * 1000;
const knownOAuthCallbacks = new Set([
  NATIVE_WEB_CALLBACK,
  "https://cenaweb-yk7wg6ps.manus.space/api/oauth/callback",
  "https://8328-iqspd6pf0dxb8ub6agsar-68a926cf.us3.manus.computer/api/oauth/callback",
]);

function isAllowedOAuthCallback(value: string | undefined): value is string {
  if (!value) return false;
  const configured = (process.env.CENA_OAUTH_ALLOWED_CALLBACKS ?? "")
    .split(",")
    .map(item => item.trim())
    .filter(Boolean);
  return knownOAuthCallbacks.has(value) || configured.includes(value);
}

export function registerOAuthRoutes(app: Express) {
  app.get("/api/oauth/start", (req: Request, res: Response) => {
    const redirectUri = getQueryParam(req, "redirectUri");
    const portalUrl = process.env.MANUS_OAUTH_PORTAL_URL;
    const appId = process.env.MANUS_PROJECT_ID;
    if (!isAllowedOAuthCallback(redirectUri) || !portalUrl || !appId) {
      res.status(400).json({ error: "OAuth is not configured for this origin" });
      return;
    }

    const nonce = randomUUID();
    res.cookie(OAUTH_STATE_COOKIE, nonce, { httpOnly: true, path: "/", maxAge: 10 * 60 * 1000, sameSite: "lax", secure: true });
    const state = encodeOAuthState({ redirectUri, nonce });
    const loginUrl = new URL(`${portalUrl}/app-auth`);
    loginUrl.searchParams.set("appId", appId);
    loginUrl.searchParams.set("redirectUri", redirectUri);
    loginUrl.searchParams.set("state", state);
    loginUrl.searchParams.set("responseType", "code");
    res.redirect(302, loginUrl.toString());
  });

  app.get("/api/oauth/native/start", (req: Request, res: Response) => {
    const portalUrl = process.env.MANUS_OAUTH_PORTAL_URL;
    const appId = process.env.MANUS_PROJECT_ID;
    if (!portalUrl || !appId) { res.status(503).json({ error: "OAuth indisponível" }); return; }
    const nonce = randomUUID();
    res.cookie(OAUTH_STATE_COOKIE, nonce, { httpOnly: true, path: "/", maxAge: 10 * 60 * 1000, sameSite: "lax", secure: true });
    const state = encodeOAuthState({ redirectUri: NATIVE_WEB_CALLBACK, nonce });
    const loginUrl = new URL(`${portalUrl}/app-auth`);
    loginUrl.searchParams.set("appId", appId); loginUrl.searchParams.set("redirectUri", NATIVE_WEB_CALLBACK);
    loginUrl.searchParams.set("state", state); loginUrl.searchParams.set("responseType", "code");
    res.redirect(302, loginUrl.toString());
  });

  app.get("/api/oauth/native/callback", async (req: Request, res: Response) => {
    const code = getQueryParam(req, "code"); const state = getQueryParam(req, "state");
    if (!code || !state) { res.status(400).send("Autenticação incompleta."); return; }
    let nonce: string | undefined;
    let redirectUri: string | undefined;
    try {
      ({ nonce, redirectUri } = decodeOAuthState(state));
    } catch {
      res.status(403).send("Validação de segurança falhou.");
      return;
    }
    const expectedNonce = parseCookieHeader(req.headers.cookie ?? "")[OAUTH_STATE_COOKIE];
    if (redirectUri !== NATIVE_WEB_CALLBACK || !nonce || nonce !== expectedNonce) { res.status(403).send("Validação de segurança falhou."); return; }
    res.clearCookie(OAUTH_STATE_COOKIE, { path: "/", secure: true, sameSite: "lax" });
    try {
      const oauth = await sdk.exchangeCodeForToken(code, state);
      const identity = await sdk.getUserInfo(oauth.accessToken);
      if (!identity.openId) throw new Error("Identidade OAuth inválida");
      await db.upsertUser({ openId: identity.openId, name: identity.name || null, email: identity.email ?? null, loginMethod: identity.loginMethod ?? identity.platform ?? null, lastSignedIn: new Date() });
      const user = await db.getUserByOpenId(identity.openId);
      if (!user) throw new Error("Não foi possível resolver a conta do ouvinte");
      const ticket = randomBytes(32).toString("base64url");
      const tokenHash = createHash("sha256").update(ticket).digest("hex");
      await db.createNativeAuthTicket(user.id, tokenHash, new Date(Date.now() + 2 * 60 * 1000));
      res.redirect(302, `${NATIVE_APP_CALLBACK}?ticket=${encodeURIComponent(ticket)}`);
    } catch (error) {
      console.error("[OAuth native] callback failed", error instanceof Error ? error.message : "unknown");
      res.status(500).send("Não foi possível concluir o login. Volte ao CENA e tente novamente.");
    }
  });

  app.get("/api/oauth/callback", async (req: Request, res: Response) => {
    const code = getQueryParam(req, "code");
    const state = getQueryParam(req, "state");

    if (!code || !state) {
      res.status(400).json({ error: "code and state are required" });
      return;
    }

    // CSRF guard: the nonce in `state` must match the one-time cookie that
    // startLogin set in the browser that began this login. An attacker can
    // forge `state`, but cannot plant this cookie in the victim's browser.
    const { nonce, redirectUri } = decodeOAuthState(state);
    if (!isAllowedOAuthCallback(redirectUri)) {
      res.redirect(302, "/?authError=callback");
      return;
    }
    const expectedNonce = parseCookieHeader(req.headers.cookie ?? "")[OAUTH_STATE_COOKIE];
    if (!nonce || nonce !== expectedNonce) {
      res.redirect(302, "/?authError=state");
      return;
    }
    res.clearCookie(OAUTH_STATE_COOKIE, { path: "/", secure: true, sameSite: "lax" });

    let callbackStage = "token_exchange";
    try {
      const tokenResponse = await sdk.exchangeCodeForToken(code, state);
      callbackStage = "user_info_lookup";
      const userInfo = await sdk.getUserInfo(tokenResponse.accessToken);

      if (!userInfo.openId) {
        res.status(400).json({ error: "openId missing from user info" });
        return;
      }

      callbackStage = "user_upsert";
      await db.upsertUser({
        openId: userInfo.openId,
        name: userInfo.name || null,
        email: userInfo.email ?? null,
        loginMethod: userInfo.loginMethod ?? userInfo.platform ?? null,
        lastSignedIn: new Date(),
      });

      callbackStage = "session_creation";
      const sessionToken = await sdk.createSessionToken(userInfo.openId, {
        name: userInfo.name || "",
        expiresInMs: WEB_SESSION_MS,
      });

      const cookieOptions = getSessionCookieOptions(req);
      res.cookie(COOKIE_NAME, sessionToken, { ...cookieOptions, maxAge: WEB_SESSION_MS });

      res.redirect(302, "/");
    } catch (error) {
      console.error("[OAuth] Callback failed", {
        stage: callbackStage,
        message: error instanceof Error ? error.message : "unknown error",
      });
      res.status(500).type("html").send(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Não foi possível entrar · CENA</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#090909;color:#f7f7f7;font:16px system-ui,sans-serif}.card{width:min(420px,calc(100% - 40px));padding:28px;border:1px solid #332023;border-radius:16px;background:#151112}h1{font-size:24px;margin:0 0 12px}p{color:#b9b2b3;line-height:1.5}.button{display:inline-block;margin-top:12px;padding:12px 16px;border-radius:10px;background:#e53946;color:#090909;text-decoration:none;font-weight:700}</style></head><body><main class="card"><h1>Não foi possível concluir seu acesso</h1><p>O CENA não conseguiu finalizar a autenticação. Tente novamente. Se o problema continuar, avise a equipe do CENA.</p><a class="button" href="/">Voltar ao CENA</a></main></body></html>`);
    }
  });
}
