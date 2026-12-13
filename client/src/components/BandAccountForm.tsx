import { useState } from "react";
import { trpc } from "@/lib/trpc";

type Mode = "login" | "register" | "recover";

export function BandAccountForm() {
  const [mode, setMode] = useState<Mode>("login");
  const [email, setEmail] = useState(() => { try { return window.localStorage.getItem("cena-band-login-email") ?? ""; } catch { return ""; } });
  const [rememberMe, setRememberMe] = useState(() => { try { return Boolean(window.localStorage.getItem("cena-band-login-email")); } catch { return false; } });
  const [password, setPassword] = useState("");
  const [recoveryKey, setRecoveryKey] = useState("");
  const [issuedKey, setIssuedKey] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [busy, setBusy] = useState(false);
  const register = trpc.auth.registerBand.useMutation();
  const login = trpc.auth.loginBand.useMutation();
  const reset = trpc.auth.resetBandPassword.useMutation();

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(""); setSuccess(""); setBusy(true);
    try {
      if (mode === "register") {
        const result = await register.mutateAsync({ email, password, rememberMe });
        setIssuedKey(result.recoveryKey);
      } else if (mode === "recover") {
        await reset.mutateAsync({ email, recoveryKey: recoveryKey.trim(), newPassword: password });
        setSuccess("Senha redefinida. Entre usando a nova senha; a chave anterior já foi invalidada.");
        setPassword(""); setRecoveryKey(""); setMode("login");
      } else {
        await login.mutateAsync({ email, password, rememberMe });
        window.location.assign("/?bandLogin=success&view=profile");
      }
      if (mode !== "recover") {
        try {
          if (rememberMe) window.localStorage.setItem("cena-band-login-email", email.trim().toLowerCase());
          else window.localStorage.removeItem("cena-band-login-email");
        } catch { /* o navegador pode bloquear storage; a sessão ainda funciona */ }
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível concluir. Confira os dados e tente novamente.");
    } finally { setBusy(false); }
  }

  if (issuedKey) return <section className="band-auth-box" aria-labelledby="band-key-title">
    <span className="eyebrow brand-accent">guarde esta chave agora</span>
    <h3 id="band-key-title">Chave de recuperação da banda</h3>
    <p>Ela é exibida uma única vez. Guarde-a em local seguro e compartilhe somente com quem deve recuperar o acesso. A chave permite trocar a senha e é invalidada após o uso.</p>
    <code className="band-recovery-key">{issuedKey}</code>
    <button className="secondary-button" type="button" onClick={() => void navigator.clipboard?.writeText(issuedKey)}>Copiar chave</button>
    <button className="primary-button full-button" type="button" onClick={() => window.location.assign("/?bandLogin=success&view=profile")}>Continuar para completar perfil da banda</button>
  </section>;

  return <section className="band-auth-box" aria-labelledby="band-auth-title">
    <span className="eyebrow brand-accent">conta compartilhada da banda</span>
    <h3 id="band-auth-title">{mode === "register" ? "Criar acesso da banda" : mode === "recover" ? "Recuperar acesso" : "Entrar como banda"}</h3>
    <p>Um único login e senha para os integrantes. A atividade fica identificada como sendo da banda, sem contas pessoais vinculadas.</p>
    <form onSubmit={submit}>
      <label>E-mail de acesso<input type="email" autoComplete="username" required maxLength={320} value={email} onChange={event => setEmail(event.target.value)} /></label>
      {mode === "recover" && <label>Chave de recuperação<input type="text" autoComplete="off" required minLength={30} maxLength={80} value={recoveryKey} onChange={event => setRecoveryKey(event.target.value)} /></label>}
      <label>{mode === "recover" ? "Nova senha" : "Senha"}<input type="password" autoComplete={mode === "login" ? "current-password" : "new-password"} required minLength={mode === "login" ? 1 : 12} maxLength={128} value={password} onChange={event => setPassword(event.target.value)} /></label>
      {mode !== "recover" && <label className="band-remember-login"><input type="checkbox" checked={rememberMe} onChange={event => setRememberMe(event.target.checked)} /><span><strong>Lembrar login neste dispositivo</strong><small>Salva somente o e-mail e mantém a sessão por até 30 dias. A senha nunca é salva.</small></span></label>}
      {mode === "register" && <small>Use ao menos 12 caracteres. A chave de recuperação será exibida uma única vez após o cadastro.</small>}
      {error && <p role="alert" className="band-auth-error">{error}</p>}
      {success && <p role="status">{success}</p>}
      <button className="primary-button full-button" type="submit" disabled={busy}>{busy ? "Aguarde…" : mode === "register" ? "Criar conta compartilhada" : mode === "recover" ? "Redefinir senha com a chave" : "Entrar na conta da banda"}</button>
    </form>
    <div className="band-auth-links">
      <button className="ghost-button" type="button" onClick={() => { setError(""); setSuccess(""); setMode(mode === "login" ? "register" : "login"); }}>{mode === "register" ? "Já tem acesso? Entrar" : "Ainda não tem conta? Cadastrar banda"}</button>
      {mode === "login" && <button className="ghost-button" type="button" onClick={() => { setError(""); setMode("recover"); }}>Esqueci a senha — usar chave de recuperação</button>}
      {mode === "recover" && <button className="ghost-button" type="button" onClick={() => { setError(""); setMode("login"); }}>Voltar ao login</button>}
    </div>
  </section>;
}
