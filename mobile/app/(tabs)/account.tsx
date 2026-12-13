import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { router } from "expo-router";
import { Screen } from "@/components/Screen";
import { theme } from "@/components/theme";
import { CENA_API_BASE_URL, getMobileBandUser, getRememberedBandEmail, getNativeListenerUser, getNativeListenerSessionToken, loginNativeListener, logoutNativeListener, loginBandMobile, logoutBandMobile, mutateTrpc, queryTrpc, registerBandMobile, resetBandPasswordMobile, type MobileUser } from "@/lib/cena-api";

type Mode = "login" | "register" | "recover";
type ListenerProfile = { email?: string | null; fullName?: string | null; phone?: string | null; city?: string | null; sexGender?: string | null; interests?: string[] | null };

function Field({ label, value, onChangeText, placeholder, secureTextEntry, keyboardType, multiline, editable = true, autoCapitalize = "sentences" }: { label: string; value: string; onChangeText: (value: string) => void; placeholder?: string; secureTextEntry?: boolean; keyboardType?: "default" | "email-address" | "phone-pad"; multiline?: boolean; editable?: boolean; autoCapitalize?: "none" | "sentences" | "words" }) {
  return <View style={styles.field}><Text style={styles.label}>{label}</Text><TextInput value={value} onChangeText={onChangeText} placeholder={placeholder} placeholderTextColor={theme.muted} secureTextEntry={secureTextEntry} keyboardType={keyboardType} multiline={multiline} editable={editable} autoCapitalize={autoCapitalize} autoCorrect={false} style={[styles.input, !editable && styles.readOnlyInput, multiline && styles.multiline]} /></View>;
}

export default function AccountScreen() {
  const [mode, setMode] = useState<Mode>("login");
  const [user, setUser] = useState<MobileUser | null>(null);
  const [listenerAccount, setListenerAccount] = useState<MobileUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [recoveryKey, setRecoveryKey] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(false);
  const [recoveryEmail, setRecoveryEmail] = useState("");
  const [recoveryCode, setRecoveryCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [listener, setListener] = useState<ListenerProfile>({ interests: [] });
  const [profileBusy, setProfileBusy] = useState(false);

  const loadSession = useCallback(async () => {
    setLoading(true);
    try {
      const [currentUser, remembered, listenerUser] = await Promise.all([getMobileBandUser(), getRememberedBandEmail(), getNativeListenerUser()]);
      setUser(currentUser);
      setListenerAccount(listenerUser);
      if (remembered) { setEmail(remembered); setRememberMe(true); }
      if (listenerUser) {
        const listenerToken = await getNativeListenerSessionToken();
        const privateProfile = listenerToken ? await queryTrpc<ListenerProfile | null>("scene.listenerProfile", {}, listenerToken) : null;
        if (privateProfile) setListener(privateProfile);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível verificar a sessão.");
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { void loadSession(); }, [loadSession]);

  async function connectListenerAccount() {
    setError(""); setMessage(""); setBusy(true);
    try { const listenerUser = await loginNativeListener(); setListenerAccount(listenerUser); setMessage("Conta pessoal de ouvinte conectada. A sessão do projeto artístico permanece separada."); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Não foi possível conectar a conta de ouvinte."); }
    finally { setBusy(false); }
  }

  async function disconnectListenerAccount() {
    await logoutNativeListener(); setListenerAccount(null); setMessage("Sessão pessoal de ouvinte encerrada; a sessão da banda não foi alterada.");
  }

  async function submitAccess() {
    setError(""); setMessage(""); setBusy(true);
    try {
      if (mode === "register") {
        const result = await registerBandMobile({ email, password, rememberMe });
        setUser(result.user);
        setRecoveryKey(result.recoveryKey || "");
        setMessage("Conta criada. Guarde agora a chave de recuperação: ela será exibida somente nesta tela e não funciona como senha de login.");
        setPassword("");
      } else {
        const result = await loginBandMobile({ email, password, rememberMe });
        setUser(result.user);
        setPassword("");
        setMessage("Acesso confirmado.");
        if (result.user.accountType === "artist") {
          const [artist, readiness] = await Promise.all([
            queryTrpc<unknown>("scene.myArtistProfile", {}, true),
            queryTrpc<{ complete: boolean }>("scene.myArtistProfileReadiness", {}, true),
          ]);
          if (!artist || !readiness.complete) router.push("/studio");
        }
      }
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Não foi possível acessar a conta."); }
    finally { setBusy(false); }
  }

  async function submitRecovery() {
    setError(""); setMessage(""); setBusy(true);
    try {
      await resetBandPasswordMobile({ email: recoveryEmail, recoveryKey: recoveryCode.trim(), newPassword });
      setMessage("Senha redefinida. A chave foi consumida e as sessões anteriores foram encerradas; entre com a nova senha.");
      setMode("login"); setEmail(recoveryEmail); setRecoveryCode(""); setNewPassword("");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Não foi possível redefinir a senha."); }
    finally { setBusy(false); }
  }

  async function signOut() {
    setBusy(true); setError("");
    try { await logoutBandMobile(); setUser(null); setListener({ interests: [] }); setRecoveryKey(""); setMessage("Sessão encerrada."); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "A sessão foi removida do aparelho, mas o servidor não confirmou o encerramento."); setUser(null); }
    finally { setBusy(false); }
  }

  async function saveListenerProfile() {
    setError(""); setMessage(""); setProfileBusy(true);
    try {
      const listenerToken = await getNativeListenerSessionToken();
      if (!listenerToken) throw new Error("Conecte primeiro a conta pessoal de ouvinte para salvar estes dados.");
      await mutateTrpc("scene.updateListenerProfile", {
        fullName: listener.fullName?.trim() || "",
        phone: listener.phone?.trim() || "",
        city: listener.city?.trim() || "",
        interests: (listener.interests || []).slice(0, 20),
        sexGender: listener.sexGender?.trim() || undefined,
      }, listenerToken);
      setMessage("Dados privados de ouvinte salvos na sua conta. Eles não compõem um perfil público.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Não foi possível salvar o perfil privado."); }
    finally { setProfileBusy(false); }
  }

  async function openArtistStudio() {
    setError(""); setBusy(true);
    try {
      if (user?.accountType !== "artist") {
        await mutateTrpc("scene.setAccountType", { accountType: "artist" }, true);
        setUser(current => current ? { ...current, accountType: "artist" } : current);
        setMessage("Perfil de artista ativado. Complete a ficha pública para publicar faixas e eventos.");
      }
      router.push("/studio");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Não foi possível abrir o estúdio."); }
    finally { setBusy(false); }
  }

  return (
    <Screen>
      <View style={styles.header}><Text style={styles.eyebrow}>CENA • CONTA</Text><Text style={styles.title}>Acesso e privacidade</Text><Text style={styles.subtitle}>Use o catálogo sem preencher perfil pessoal. Se quiser, guarde seus dados de ouvinte de forma privada.</Text></View>
      {!CENA_API_BASE_URL ? <View style={styles.notice}><Text style={styles.noticeTitle}>API ainda não configurada</Text><Text style={styles.body}>Defina EXPO_PUBLIC_CENA_API_BASE_URL com a origem HTTPS confirmada do CENA para habilitar cadastro e login. Nenhuma senha será salva no aparelho.</Text></View> : null}
      {CENA_API_BASE_URL ? <View style={styles.card}><Text style={styles.sectionTitle}>Conta pessoal de ouvinte</Text><Text style={styles.body}>Esta sessão OAuth é armazenada separadamente e não substitui o acesso compartilhado do artista/banda.</Text>{listenerAccount ? <><Text style={styles.emailValue}>{listenerAccount.email || listenerAccount.name || "Ouvinte conectado"}</Text><Pressable style={styles.secondaryButton} onPress={() => void disconnectListenerAccount()}><Text style={styles.buttonText}>Desconectar sessão de ouvinte</Text></Pressable></> : <Pressable style={styles.primaryButton} disabled={busy} onPress={() => void connectListenerAccount()}><Text style={styles.buttonText}>{busy ? "Conectando…" : "Conectar com OAuth"}</Text></Pressable>}</View> : null}
      {loading ? <View style={styles.loading}><ActivityIndicator color={theme.coral} /><Text style={styles.body}>Verificando sessão segura…</Text></View> : user ? (
        <>
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Conta conectada</Text>
            <Text style={styles.body}>Sessão de {user.accountType === "artist" ? "artista/projeto" : "ouvinte"}. Você pode ouvir o catálogo nesta mesma conta.</Text>
            <Text style={styles.emailValue}>{user.email || "E-mail não informado"}</Text>
            <Pressable style={styles.secondaryButton} onPress={() => void openArtistStudio()} disabled={busy}><Text style={styles.buttonText}>{user.accountType === "artist" ? "Abrir estúdio artístico" : "Começar ficha artística"}</Text></Pressable>
            <Pressable style={styles.textButton} onPress={() => void signOut()} disabled={busy}><Text style={styles.textButtonLabel}>{busy ? "Aguarde…" : "Sair desta conta"}</Text></Pressable>
          </View>
          {recoveryKey ? <View style={styles.recoveryCard}><Text style={styles.sectionTitle}>Guarde sua chave de recuperação</Text><Text style={styles.body}>Ela é mostrada uma única vez. Não é um meio de login; serve apenas para redefinir a senha. Guarde-a fora do aparelho e não a compartilhe.</Text><Text selectable style={styles.recoveryValue}>{recoveryKey}</Text><Pressable onPress={() => setRecoveryKey("")} style={styles.secondaryButton}><Text style={styles.buttonText}>Já guardei a chave</Text></Pressable></View> : null}
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Perfil privado de ouvinte</Text>
            <Text style={styles.body}>Essas informações não aparecem no perfil artístico ou em páginas públicas. A cidade ajuda a contextualizar a descoberta; interesses e sexo/gênero são opcionais.</Text>
            <Field label="E-mail da conta" value={listener.email || user.email || ""} onChangeText={() => undefined} editable={false} autoCapitalize="none" keyboardType="email-address" />
            <Field label="Nome completo" value={listener.fullName || ""} onChangeText={value => setListener(current => ({ ...current, fullName: value }))} placeholder="Seu nome" />
            <Field label="Telefone" value={listener.phone || ""} onChangeText={value => setListener(current => ({ ...current, phone: value }))} placeholder="(00) 00000-0000" keyboardType="phone-pad" />
            <Field label="Cidade e UF" value={listener.city || ""} onChangeText={value => setListener(current => ({ ...current, city: value }))} placeholder="Ex.: Campinas, SP" />
            <Field label="Interesses (separados por vírgula)" value={(listener.interests || []).join(", ")} onChangeText={value => setListener(current => ({ ...current, interests: value.split(",").map(item => item.trim()).filter(Boolean).slice(0, 20) }))} placeholder="punk, rap, shows pequenos" />
            <Field label="Sexo/gênero (opcional)" value={listener.sexGender || ""} onChangeText={value => setListener(current => ({ ...current, sexGender: value }))} placeholder="Opcional" />
            <Pressable style={styles.primaryButton} onPress={() => void saveListenerProfile()} disabled={profileBusy}><Text style={styles.buttonText}>{profileBusy ? "Salvando…" : "Salvar dados privados"}</Text></Pressable>
          </View>
        </>
      ) : (
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>{mode === "register" ? "Criar conta compartilhada do projeto" : mode === "recover" ? "Redefinir senha" : "Entrar na conta de artista/banda"}</Text>
          <Text style={styles.body}>{mode === "register" ? "A banda/projeto usa um único e-mail e senha compartilhados. Não crie contas vinculadas para integrantes. A escuta pública continua disponível sem login." : mode === "recover" ? "A chave redefine a senha, não serve para entrar. Ela é de uso único e, após o reset, todas as sessões existentes serão encerradas." : "Entre com a conta do projeto. O app guarda a sessão no armazenamento seguro do sistema, nunca a senha."}</Text>
          {mode === "recover" ? <>
            <Field label="E-mail da conta" value={recoveryEmail} onChangeText={setRecoveryEmail} keyboardType="email-address" autoCapitalize="none" />
            <Field label="Chave de recuperação" value={recoveryCode} onChangeText={setRecoveryCode} autoCapitalize="none" />
            <Field label="Nova senha (mínimo 12 caracteres)" value={newPassword} onChangeText={setNewPassword} secureTextEntry autoCapitalize="none" />
            <Pressable style={styles.primaryButton} onPress={() => void submitRecovery()} disabled={busy || !CENA_API_BASE_URL}><Text style={styles.buttonText}>{busy ? "Redefinindo…" : "Redefinir senha"}</Text></Pressable>
          </> : <>
            <Field label="E-mail" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" />
            <Field label={mode === "register" ? "Senha (mínimo 12 caracteres)" : "Senha"} value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" />
            <Pressable onPress={() => setRememberMe(value => !value)} style={styles.rememberRow}><View style={[styles.checkbox, rememberMe && styles.checkboxChecked]}><Text style={styles.check}>{rememberMe ? "✓" : ""}</Text></View><Text style={styles.body}>Lembrar e-mail neste aparelho; manter sessão por até 30 dias. A senha nunca é guardada.</Text></Pressable>
            <Pressable style={styles.primaryButton} onPress={() => void submitAccess()} disabled={busy || !CENA_API_BASE_URL}><Text style={styles.buttonText}>{busy ? "Conectando…" : mode === "register" ? "Criar conta" : "Entrar"}</Text></Pressable>
            <View style={styles.modeRow}><Pressable onPress={() => { setMode(mode === "register" ? "login" : "register"); setError(""); }}><Text style={styles.link}>{mode === "register" ? "Já tenho conta" : "Criar conta de artista/banda"}</Text></Pressable><Pressable onPress={() => { setMode("recover"); setRecoveryEmail(email); setError(""); }}><Text style={styles.link}>Esqueci a senha</Text></Pressable></View>
          </>}
        </View>
      )}
      {message ? <View style={styles.successBox}><Text style={styles.body}>{message}</Text>{recoveryKey ? <Pressable onPress={() => void openArtistStudio()} style={styles.secondaryButton}><Text style={styles.buttonText}>Continuar para completar o perfil artístico</Text></Pressable> : null}</View> : null}
      {error ? <View style={styles.errorBox}><Text style={styles.errorText}>{error}</Text><Pressable onPress={() => { setError(""); void loadSession(); }}><Text style={styles.link}>Tentar novamente</Text></Pressable></View> : null}
      <Text style={styles.footer}>O cadastro nativo usa a API CENA; a implantação dessas rotas no site/API depende de publicação autorizada. Apoio financeiro permanece indisponível até existirem destinos reais.</Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { gap: 7 }, eyebrow: { color: theme.coral, fontSize: 9, fontWeight: "900", letterSpacing: 1.2 }, title: { color: theme.text, fontSize: 28, fontWeight: "900", letterSpacing: -0.6 }, subtitle: { color: theme.muted, fontSize: 12, lineHeight: 18 },
  card: { gap: 12, padding: 15, borderRadius: 15, borderWidth: 1, borderColor: theme.line, backgroundColor: theme.surface }, sectionTitle: { color: theme.text, fontSize: 16, fontWeight: "900" }, body: { color: theme.muted, fontSize: 11, lineHeight: 17 }, field: { gap: 5 }, label: { color: theme.lavender, fontSize: 10, fontWeight: "800" }, input: { minHeight: 44, borderWidth: 1, borderColor: theme.line, borderRadius: 10, backgroundColor: theme.background, color: theme.text, paddingHorizontal: 12, paddingVertical: 10, fontSize: 13 }, multiline: { minHeight: 88, textAlignVertical: "top" },
  primaryButton: { minHeight: 45, paddingHorizontal: 14, justifyContent: "center", alignItems: "center", borderRadius: 11, backgroundColor: theme.coral }, secondaryButton: { minHeight: 42, paddingHorizontal: 12, justifyContent: "center", alignItems: "center", borderRadius: 10, backgroundColor: theme.surfaceRaised, borderWidth: 1, borderColor: "rgba(242,56,90,0.35)" }, buttonText: { color: theme.text, fontSize: 12, fontWeight: "900", textAlign: "center" },
  rememberRow: { flexDirection: "row", alignItems: "center", gap: 9 }, checkbox: { width: 21, height: 21, borderRadius: 6, borderWidth: 1, borderColor: theme.muted, alignItems: "center", justifyContent: "center" }, checkboxChecked: { backgroundColor: theme.coral, borderColor: theme.coral }, check: { color: theme.text, fontWeight: "900", fontSize: 13 }, modeRow: { flexDirection: "row", justifyContent: "space-between", flexWrap: "wrap", gap: 12 }, link: { color: theme.coral, fontSize: 11, fontWeight: "800" }, textButton: { alignItems: "center", padding: 8 }, textButtonLabel: { color: theme.muted, fontSize: 11, fontWeight: "800" },
  emailValue: { color: theme.text, fontSize: 13, fontWeight: "700" }, readOnlyInput: { color: theme.muted }, recoveryCard: { gap: 10, padding: 15, borderRadius: 14, borderWidth: 1, borderColor: theme.coral, backgroundColor: "rgba(242,56,90,0.10)" }, recoveryValue: { color: theme.text, fontSize: 12, fontWeight: "900", letterSpacing: 0.5, padding: 11, borderRadius: 9, backgroundColor: theme.background }, notice: { gap: 6, padding: 13, borderRadius: 12, backgroundColor: theme.surfaceRaised }, noticeTitle: { color: theme.peach, fontSize: 12, fontWeight: "900" }, loading: { flexDirection: "row", gap: 10, alignItems: "center", padding: 12 }, successBox: { gap: 9, padding: 13, borderRadius: 12, backgroundColor: "rgba(242,56,90,0.12)" }, errorBox: { gap: 9, padding: 13, borderRadius: 12, borderWidth: 1, borderColor: theme.coral }, errorText: { color: theme.peach, fontSize: 12, lineHeight: 18 }, footer: { color: theme.muted, fontSize: 9, lineHeight: 15, textAlign: "center" },
});
