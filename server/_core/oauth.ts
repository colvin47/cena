import { COOKIE_NAME, ONE_YEAR_MS, OAUTH_STATE_COOKIE, decodeOAuthState, encodeOAuthState } from "@shared/const";
import { parse as parseCookieHeader } from "cookie";
import type { Express, Request, Response } from "express";
import { createHash, randomBytes } from "node:crypto";
import * as db from "../db";
import { ENV } from "./env";
import { getSessionCookieOptions } from "./cookies";
import { sdk } from "./sdk";

function getQueryParam(req: Request, key: string): string | undefined {
  const value = req.query[key];
  return typeof value === "string" ? value : undefined;
}

function hash(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

function publicBaseUrl(req: Request) {
  return (ENV.publicBaseUrl || `${req.protocol}://${req.get("host")}`).replace(/\/+$/, "");
}

function allowedMobileRedirect(uri: string) {
  return ENV.mobileCallbackUris.split(",").map(value => value.trim()).filter(Boolean).includes(uri);
}

function safeMobileRedirect(uri: string, params: Record<string, string>) {
  const url = new URL(uri);
  Object.entries(params).forEach(([key, value]) => url.searchParams.set(key, value));
  return url.toString();
}

export function registerOAuthRoutes(app: Express) {
  app.get("/api/oauth/mobile/start", async (req: Request, res: Response) => {
    const appState = getQueryParam(req, "state");
    const redirectUri = getQueryParam(req, "redirectUri");
    if (!appState || appState.length < 16 || appState.length > 256 || !redirectUri || !allowedMobileRedirect(redirectUri)) {
      res.status(400).json({ error: "invalid mobile oauth request" });
      return;
    }

    const stateId = randomBytes(24).toString("hex");
    const callbackUri = `${publicBaseUrl(req)}/api/oauth/mobile/callback`;
    await db.createMobileOAuthTransaction({ stateId, appState, appStateHash: hash(appState), redirectUri, expiresAt: new Date(Date.now() + 10 * 60 * 1000) });

    const oauthPortalUrl = process.env.MANUS_OAUTH_PORTAL_URL;
    if (!oauthPortalUrl || !ENV.appId) {
      res.status(503).json({ error: "Manus login is not configured" });
      return;
    }
    const providerState = encodeOAuthState({ redirectUri: callbackUri, nonce: stateId });
    const url = new URL(`${oauthPortalUrl}/app-auth`);
    url.searchParams.set("appId", ENV.appId);
    url.searchParams.set("redirectUri", callbackUri);
    url.searchParams.set("state", providerState);
    url.searchParams.set("responseType", "code");
    res.redirect(302, url.toString());
  });

  app.get("/api/oauth/mobile/callback", async (req: Request, res: Response) => {
    const code = getQueryParam(req, "code");
    const state = getQueryParam(req, "state");
    if (!code || !state) {
      res.status(400).send("code and state are required");
      return;
    }

    const decoded = decodeOAuthState(state);
    const stateId = decoded.nonce;
    const callbackUri = `${publicBaseUrl(req)}/api/oauth/mobile/callback`;
    if (!stateId || decoded.redirectUri !== callbackUri) {
      res.status(403).send("invalid oauth state");
      return;
    }

    try {
      const tokenResponse = await sdk.exchangeCodeForToken(code, state);
      const userInfo = await sdk.getUserInfo(tokenResponse.accessToken);
      if (!userInfo.openId) {
        res.status(400).send("openId missing from user info");
        return;
      }
      await db.upsertUser({ openId: userInfo.openId, name: userInfo.name || null, email: userInfo.email ?? null, loginMethod: userInfo.loginMethod ?? userInfo.platform ?? null, lastSignedIn: new Date() });
      const ticket = randomBytes(32).toString("base64url");
      const transaction = await db.completeMobileOAuthTransaction({ stateId, ticketHash: hash(ticket), openId: userInfo.openId });
      if (!transaction) {
        res.status(410).send("mobile oauth transaction expired");
        return;
      }
      res.redirect(302, safeMobileRedirect(transaction.redirectUri, { ticket, state: transaction.appState }));
    } catch (error) {
      console.error("[OAuth] Mobile callback failed", error instanceof Error ? error.message : "unknown error");
      res.status(500).send("OAuth callback failed");
    }
  });

  app.post("/api/oauth/mobile/exchange", async (req: Request, res: Response) => {
    const ticket = typeof req.body?.ticket === "string" ? req.body.ticket : "";
    const appState = typeof req.body?.state === "string" ? req.body.state : "";
    if (!ticket || !appState) {
      res.status(400).json({ error: "ticket and state are required" });
      return;
    }
    try {
      const consumed = await db.consumeMobileOAuthTicket({ ticketHash: hash(ticket), appStateHash: hash(appState) });
      if (!consumed?.openId) {
        res.status(401).json({ error: "invalid or expired mobile ticket" });
        return;
      }
      const user = await db.getUserByOpenId(consumed.openId);
      const accessToken = await sdk.createSessionToken(consumed.openId, { expiresInMs: ONE_YEAR_MS, name: user?.name || "" });
      res.json({ accessToken, tokenType: "Bearer", expiresIn: ONE_YEAR_MS / 1000, user: user ? { id: user.id, name: user.name, email: user.email, accountType: user.accountType } : null });
    } catch (error) {
      console.error("[OAuth] Mobile exchange failed", error instanceof Error ? error.message : "unknown error");
      res.status(503).json({ error: "mobile authentication is unavailable" });
    }
  });

  app.get("/api/oauth/callback", async (req: Request, res: Response) => {
    const code = getQueryParam(req, "code");
    const state = getQueryParam(req, "state");
    if (!code || !state) {
      res.status(400).json({ error: "code and state are required" });
      return;
    }
    const { nonce } = decodeOAuthState(state);
    const expectedNonce = parseCookieHeader(req.headers.cookie ?? "")[OAUTH_STATE_COOKIE];
    if (!nonce || nonce !== expectedNonce) {
      res.status(403).json({ error: "invalid oauth state" });
      return;
    }
    res.clearCookie(OAUTH_STATE_COOKIE, { path: "/", secure: true, sameSite: "none" });
    try {
      const tokenResponse = await sdk.exchangeCodeForToken(code, state);
      const userInfo = await sdk.getUserInfo(tokenResponse.accessToken);
      if (!userInfo.openId) {
        res.status(400).json({ error: "openId missing from user info" });
        return;
      }
      await db.upsertUser({ openId: userInfo.openId, name: userInfo.name || null, email: userInfo.email ?? null, loginMethod: userInfo.loginMethod ?? userInfo.platform ?? null, lastSignedIn: new Date() });
      const sessionToken = await sdk.createSessionToken(userInfo.openId, { name: userInfo.name || "", expiresInMs: ONE_YEAR_MS });
      const cookieOptions = getSessionCookieOptions(req);
      res.cookie(COOKIE_NAME, sessionToken, { ...cookieOptions, maxAge: ONE_YEAR_MS });
      res.redirect(302, "/");
    } catch (error) {
      console.error("[OAuth] Callback failed", error instanceof Error ? error.message : "unknown error");
      res.status(500).json({ error: "OAuth callback failed" });
    }
  });
}
