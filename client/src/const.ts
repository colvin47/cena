export { COOKIE_NAME, ONE_YEAR_MS } from "@shared/const";

const CENA_PUBLIC_SITE_URL = "https://cenaweb-yk7wg6ps.manus.space";

// Start the Manus OAuth login. Call this from an event handler or effect at the
// moment you want to navigate, e.g. `onClick={() => startLogin()}`.
//
// It has SIDE EFFECTS — it mints a one-time nonce, writes the __Host- state
// cookie, and navigates immediately — so the cookie nonce always matches the
// `state` it sends. Do NOT call it during render (no `href={startLogin()}` /
// `loginUrl={...}`): each call overwrites the cookie, so a stray render-phase
// call would desync it from an in-flight login and the callback would reject it
// with "invalid oauth state". It returns void by design, so there is no URL to
// stash across renders.
export const startLogin = () => {
  // Origins efêmeras do Preview não fazem parte da allowlist OAuth do projeto.
  // Em vez de exibir o JSON cru da API no celular, continua o fluxo no endereço
  // oficial, que usa o callback HTTPS autorizado e preserva a rota atual.
  if (/\.manus\.computer$/i.test(window.location.hostname) || /^(localhost|127\.0\.0\.1)$/i.test(window.location.hostname)) {
    const target = new URL(`${window.location.pathname}${window.location.search}${window.location.hash}`, CENA_PUBLIC_SITE_URL);
    window.location.assign(target.toString());
    return;
  }
  const redirectUri = `${window.location.origin}/api/oauth/callback`;
  // Let the server set the nonce cookie. This works in Android Chrome/Custom
  // Tabs and WebViews where document.cookie may not survive the Google hop.
  window.location.href = `/api/oauth/start?redirectUri=${encodeURIComponent(redirectUri)}`;
};
