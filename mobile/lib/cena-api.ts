import * as SecureStore from "expo-secure-store";
import AsyncStorage from "@react-native-async-storage/async-storage";
import type { DocumentPickerAsset } from "expo-document-picker";
import { Platform } from "react-native";
import * as WebBrowser from "expo-web-browser";
import type { ArtistDetail, DiscoveryResult, SceneEvent, Track } from "./types";

const configuredBaseUrl = process.env.EXPO_PUBLIC_CENA_API_BASE_URL?.trim();
export const CENA_API_BASE_URL = configuredBaseUrl?.replace(/\/+$/, "") || "";

const REQUEST_TIMEOUT_MS = 15_000;

type TrpcEnvelope<T> = {
  result?: { data?: { json?: T } | T };
  error?: { json?: { message?: string }; message?: string };
};

function requireApiBaseUrl() {
  if (!CENA_API_BASE_URL) {
    throw new Error("A origem pública da API do CENA não está configurada. Defina EXPO_PUBLIC_CENA_API_BASE_URL com o domínio HTTPS confirmado do site.");
  }
  let parsed: URL;
  try {
    parsed = new URL(CENA_API_BASE_URL);
  } catch {
    throw new Error("A origem pública da API do CENA é inválida. Informe apenas o domínio HTTPS, sem caminho, query ou credenciais.");
  }
  if (parsed.protocol !== "https:" || parsed.username || parsed.password || parsed.pathname !== "/" || parsed.search || parsed.hash) {
    throw new Error("A origem pública da API do CENA deve ser HTTPS e conter somente o domínio, sem caminho, query ou credenciais.");
  }
  return parsed.origin;
}

export function getCENAWebOrigin() {
  return requireApiBaseUrl();
}

const BAND_SESSION_KEY = "cena.band.session";
const LISTENER_SESSION_KEY = "cena.listener.session";
const REMEMBERED_EMAIL_KEY = "cena.band.rememberedEmail";
const MOBILE_UPLOAD_DRAFT_KEY = "cena.upload.draft.v1";

export type MobileUploadDraft = {
  title: string; album: string; description: string; releaseType: string; releaseDate: string; credits: string;
  visibility: "public" | "private"; trackUrl: string; sourceType: string; rightsDeclared: boolean; aiPolicyAccepted: boolean;
  audioAsset: DocumentPickerAsset | null; coverAsset: DocumentPickerAsset | null; audioUploadKey: string; coverUploadKey: string;
};
export async function readMobileUploadDraft() {
  const raw = await AsyncStorage.getItem(MOBILE_UPLOAD_DRAFT_KEY);
  if (!raw) return null;
  try { return JSON.parse(raw) as MobileUploadDraft; }
  catch { await AsyncStorage.removeItem(MOBILE_UPLOAD_DRAFT_KEY); return null; }
}
export async function saveMobileUploadDraft(draft: MobileUploadDraft) { await AsyncStorage.setItem(MOBILE_UPLOAD_DRAFT_KEY, JSON.stringify(draft)); }
export async function clearMobileUploadDraft() { await AsyncStorage.removeItem(MOBILE_UPLOAD_DRAFT_KEY); }

function requireNativeSecureStore() {
  if (Platform.OS === "web") throw new Error("O login seguro está disponível no app Android/iOS; o Preview Web não guarda tokens de sessão.");
}

export async function setMobileBandSession(token: string) { requireNativeSecureStore(); await SecureStore.setItemAsync(BAND_SESSION_KEY, token); }
export async function clearMobileBandSession() { if (Platform.OS !== "web") await SecureStore.deleteItemAsync(BAND_SESSION_KEY); }
export async function getRememberedBandEmail() { return AsyncStorage.getItem(REMEMBERED_EMAIL_KEY); }
export async function clearMobileListenerSession() { if (Platform.OS !== "web") await SecureStore.deleteItemAsync(LISTENER_SESSION_KEY); }
export async function loginNativeListener() {
  requireNativeSecureStore();
  const redirectUri = "cena://oauth/callback";
  const result = await WebBrowser.openAuthSessionAsync(`${requireApiBaseUrl()}/api/oauth/native/start`, redirectUri);
  if (result.type !== "success" || !result.url) throw new Error("Login de ouvinte cancelado ou não concluído.");
  const callback = new URL(result.url);
  const ticket = callback.searchParams.get("ticket");
  if (callback.protocol !== "cena:" || callback.hostname !== "oauth" || !ticket) throw new Error("Retorno de autenticação inválido.");
  const redeemed = await mutateTrpc<{ sessionToken: string; user: MobileUser }>("nativeAuth.redeemTicket", { ticket });
  await SecureStore.setItemAsync(LISTENER_SESSION_KEY, redeemed.sessionToken);
  return redeemed.user;
}
export async function getNativeListenerUser() {
  requireNativeSecureStore();
  const token = await SecureStore.getItemAsync(LISTENER_SESSION_KEY);
  if (!token) return null;
  try { return await queryTrpc<MobileUser | null>("auth.me", {}, token); }
  catch { await clearMobileListenerSession(); return null; }
}
export async function getNativeListenerSessionToken() {
  requireNativeSecureStore();
  return SecureStore.getItemAsync(LISTENER_SESSION_KEY);
}
export async function getMobileSessionToken() {
  requireNativeSecureStore();
  return (await SecureStore.getItemAsync(LISTENER_SESSION_KEY)) || (await SecureStore.getItemAsync(BAND_SESSION_KEY));
}
export async function logoutNativeListener() { await clearMobileListenerSession(); }

export type MobileUser = { id: number; email?: string | null; name?: string | null; accountType?: "listener" | "artist" | null; role?: string | null };
export type BandAuthResult = { success: true; user: MobileUser; sessionToken: string; recoveryKey?: string };

export async function registerBandMobile(input: { email: string; password: string; rememberMe: boolean }) {
  requireNativeSecureStore();
  const result = await mutateTrpc<BandAuthResult>("auth.registerBandMobile", input);
  await setMobileBandSession(result.sessionToken);
  await persistRememberedEmail(input.email, input.rememberMe);
  return result;
}

export async function loginBandMobile(input: { email: string; password: string; rememberMe: boolean }) {
  requireNativeSecureStore();
  const result = await mutateTrpc<BandAuthResult>("auth.loginBandMobile", input);
  await setMobileBandSession(result.sessionToken);
  await persistRememberedEmail(input.email, input.rememberMe);
  return result;
}

async function persistRememberedEmail(email: string, rememberMe: boolean) {
  if (rememberMe) await AsyncStorage.setItem(REMEMBERED_EMAIL_KEY, email.trim().toLowerCase());
  else await AsyncStorage.removeItem(REMEMBERED_EMAIL_KEY);
}

export async function logoutBandMobile() {
  try { await mutateTrpc<{ success: true }>("auth.logoutBandMobile", {}, true); }
  finally { await clearMobileBandSession(); }
}

export async function resetBandPasswordMobile(input: { email: string; recoveryKey: string; newPassword: string }) {
  return mutateTrpc<{ success: true }>("auth.resetBandPassword", input);
}

export async function getMobileBandUser() {
  requireNativeSecureStore();
  const user = await queryTrpc<MobileUser | null>("auth.me", {}, true);
  if (!user) await clearMobileBandSession();
  return user;
}

export async function uploadMobileFile(
  asset: DocumentPickerAsset,
  kind: "audio" | "image",
  options: { uploadKey: string; onProgress?: (progress: { loaded: number; total: number; percent: number }) => void },
) {
  requireNativeSecureStore();
  const baseUrl = requireApiBaseUrl();
  const token = await SecureStore.getItemAsync(BAND_SESSION_KEY);
  if (!token) throw new Error("Entre na conta artística antes de enviar arquivos.");
  if (typeof asset.size !== "number" || asset.size <= 0) throw new Error("Não foi possível determinar o tamanho do arquivo selecionado.");
  const maxBytes = kind === "audio" ? 50 * 1024 * 1024 : 10 * 1024 * 1024;
  if (asset.size > maxBytes) throw new Error(kind === "audio" ? "O áudio deve ter até 50 MB." : "A imagem deve ter até 10 MB.");

  const localFile = await fetch(asset.uri);
  if (!localFile.ok) throw new Error("Não foi possível ler o arquivo salvo neste aparelho. Selecione-o novamente para retomar.");
  const body = await localFile.blob();
  let lastError: Error | null = null;
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const result = await new Promise<{ stableUrl?: string; durationSeconds?: number; error?: string }>((resolve, reject) => {
        const request = new XMLHttpRequest();
        request.open("POST", `${baseUrl}/api/upload`);
        request.timeout = 300_000;
        request.setRequestHeader("Authorization", `Bearer ${token}`);
        request.setRequestHeader("Content-Type", asset.mimeType || (kind === "audio" ? "audio/mpeg" : "image/jpeg"));
        request.setRequestHeader("X-CENA-Kind", kind);
        request.setRequestHeader("X-CENA-File-Name", encodeURIComponent(asset.name));
        request.setRequestHeader("X-CENA-Upload-Key", options.uploadKey);
        request.upload.onprogress = event => {
          const total = event.lengthComputable ? event.total : asset.size || 0;
          options.onProgress?.({ loaded: event.loaded, total, percent: total ? Math.min(100, Math.round(event.loaded / total * 100)) : 0 });
        };
        request.onload = () => {
          try { resolve(JSON.parse(request.responseText) as { stableUrl?: string; durationSeconds?: number; error?: string }); }
          catch { reject(new Error("O servidor respondeu em formato inválido ao enviar o arquivo.")); }
        };
        request.onerror = () => reject(new Error("Falha de conexão durante o envio."));
        request.ontimeout = () => reject(new Error("O envio demorou demais. Verifique a conexão e tente novamente."));
        request.onabort = () => reject(new Error("O envio foi interrompido. Você pode tentar novamente sem selecionar o arquivo outra vez."));
        request.send(body);
      });
      if (!result.stableUrl) throw new Error(result.error || "O servidor não confirmou o armazenamento do arquivo.");
      return { stableUrl: result.stableUrl, durationSeconds: result.durationSeconds ?? 0 };
    } catch (error) {
      lastError = error instanceof Error ? error : new Error("Falha de rede durante o envio.");
      if (/HTTP 4\d\d|sessão|inválido|limite|selecione-o novamente/i.test(lastError.message)) break;
      if (attempt < 3) await new Promise(resolve => setTimeout(resolve, attempt * 900));
    }
  }
  throw lastError ?? new Error("Não foi possível enviar o arquivo.");
}

async function callTrpc<T>(procedure: string, input: Record<string, unknown>, method: "GET" | "POST" = "GET", authenticated: boolean | string = false): Promise<T> {
  const baseUrl = requireApiBaseUrl();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const token = typeof authenticated === "string" ? authenticated : authenticated && Platform.OS !== "web" ? await SecureStore.getItemAsync(BAND_SESSION_KEY) : null;
    const encodedInput = encodeURIComponent(JSON.stringify({ json: input }));
    const url = method === "GET" ? `${baseUrl}/api/trpc/${procedure}?input=${encodedInput}` : `${baseUrl}/api/trpc/${procedure}`;
    const headers: Record<string, string> = { Accept: "application/json" };
    if (method === "POST") headers["Content-Type"] = "application/json";
    if (token) headers.Authorization = `Bearer ${token}`;
    const response = await fetch(url, { method, headers, ...(method === "POST" ? { body: JSON.stringify({ json: input }) } : {}), signal: controller.signal });
    let envelope: TrpcEnvelope<T>;
    try {
      envelope = await response.json() as TrpcEnvelope<T>;
    } catch {
      throw new Error("O CENA retornou uma resposta inválida.");
    }
    const errorMessage = envelope.error?.json?.message || envelope.error?.message;
    if (!response.ok || errorMessage) throw new Error(errorMessage || `A API do CENA respondeu com HTTP ${response.status}.`);
    const data = envelope.result?.data;
    if (data === undefined) throw new Error("A API do CENA não retornou os dados esperados.");
    return ((typeof data === "object" && data !== null && "json" in data) ? data.json : data) as T;
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") throw new Error("A conexão com o CENA demorou demais. Tente novamente.");
    if (error instanceof Error) throw error;
    throw new Error("Não foi possível conectar ao CENA.");
  } finally {
    clearTimeout(timeout);
  }
}

export function absoluteMediaUrl(value?: string | null) {
  if (!value) return undefined;
  if (/^https?:\/\//i.test(value)) return value;
  try {
    return `${requireApiBaseUrl()}/${value.replace(/^\/+/, "")}`;
  } catch {
    return undefined;
  }
}

export function queryTrpc<T>(procedure: string, input: Record<string, unknown>, authenticated: boolean | string = false) { return callTrpc<T>(procedure, input, "GET", authenticated); }
export function mutateTrpc<T>(procedure: string, input: Record<string, unknown>, authenticated: boolean | string = false) { return callTrpc<T>(procedure, input, "POST", authenticated); }

export function getDiscovery(input: { city: string; genre?: string; search?: string }) {
  return queryTrpc<DiscoveryResult>("scene.discovery", { city: input.city, genre: input.genre || "Tudo", search: input.search || "" }).then(result => ({
    ...result,
    tracks: result.tracks.map(track => ({ ...track, _demo: result.source === "seed", handle: track.handle || result.artists.find(artist => artist.id === track.artistId)?.handle })),
  }));
}

export async function getTrackDetail(id: number) {
  return queryTrpc<Track | null>("scene.trackDetail", { id });
}

export async function getArtistDetail(handle: string) {
  return queryTrpc<ArtistDetail | null>("scene.artistDetail", { handle });
}

export async function getEventDetail(id: number) {
  return queryTrpc<SceneEvent | null>("scene.eventDetail", { id });
}
