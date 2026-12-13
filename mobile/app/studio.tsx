import { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import * as DocumentPicker from "expo-document-picker";
import { router } from "expo-router";
import { Screen } from "@/components/Screen";
import { theme } from "@/components/theme";
import { clearMobileUploadDraft, getMobileBandUser, mutateTrpc, queryTrpc, readMobileUploadDraft, saveMobileUploadDraft, uploadMobileFile, type MobileUser } from "@/lib/cena-api";

type ProfileType = "solo" | "band" | "mc" | "producer" | "dj" | "collective" | "label" | "venue";
type SourceType = "upload" | "spotify" | "youtube" | "bandcamp" | "soundcloud";
type ReleaseType = "single" | "ep" | "album" | "demo" | "live" | "split" | "compilation";
type EventType = "show" | "battle" | "cypher" | "cultural_round" | "diy_festival" | "occupation" | "zine_fair" | "workshop" | "listening_party" | "release";
type ArtistProfile = { id?: number; name?: string; handle?: string; city?: string; contactEmail?: string; members?: string; distributionConsentAccepted?: boolean; authorshipDeclared?: boolean; distributionConsentAt?: string | null; authorshipDeclarationAt?: string | null; profileType?: ProfileType; genre?: string; bio?: string; manifesto?: string; avatarUrl?: string | null; coverUrl?: string | null; instagramUrl?: string | null; bandcampUrl?: string | null; supportUrl?: string | null; pixUrl?: string | null; merchUrl?: string | null };
type Readiness = { complete: boolean; missing: string[] };
type Catalog = {
  tracks: Array<{ id: number; title: string; album?: string | null; genre?: string | null; description?: string | null; creditsNote?: string | null; credits?: Array<{ name: string; role: string }>; releaseType?: ReleaseType; visibility?: string; moderationStatus?: string; removedAt?: string | null; playable?: boolean }>;
  events: Array<{ id: number; title?: string; name?: string; place?: string; city?: string; eventDate?: string | Date; description?: string | null; ticketUrl?: string | null; eventType?: EventType; admissionType?: "free" | "ticket" | "contribution"; program?: string | null; accessibility?: string | null; safeSpace?: boolean; ageRating?: string | null; canceledAt?: string | Date | null }>;
};
type Stats = { plays: number; followers: number };

const profileTypes: Array<{ value: ProfileType; label: string }> = [{ value: "band", label: "Banda" }, { value: "solo", label: "Solo" }, { value: "mc", label: "MC" }, { value: "producer", label: "Produtor" }, { value: "dj", label: "DJ" }, { value: "collective", label: "Coletivo" }, { value: "label", label: "Selo" }, { value: "venue", label: "Espaço" }];
const sources: Array<{ value: SourceType; label: string }> = [{ value: "upload", label: "Enviar áudio" }, { value: "spotify", label: "Spotify" }, { value: "youtube", label: "YouTube" }, { value: "bandcamp", label: "Bandcamp" }, { value: "soundcloud", label: "SoundCloud" }];
const eventTypes: Array<{ value: EventType; label: string }> = [{ value: "show", label: "Show" }, { value: "battle", label: "Batalha" }, { value: "cypher", label: "Cypher" }, { value: "cultural_round", label: "Roda cultural" }, { value: "diy_festival", label: "Festival DIY" }, { value: "occupation", label: "Ocupação" }, { value: "zine_fair", label: "Feira de zines" }, { value: "workshop", label: "Oficina" }, { value: "listening_party", label: "Audição" }, { value: "release", label: "Lançamento" }];
const releaseTypes: Array<{ value: ReleaseType; label: string }> = [{ value: "single", label: "Single" }, { value: "ep", label: "EP" }, { value: "album", label: "Álbum" }, { value: "demo", label: "Demo" }, { value: "live", label: "Ao vivo" }, { value: "split", label: "Split" }, { value: "compilation", label: "Compilação" }];
const newUploadKey = () => `${Date.now()}-${Math.random().toString(36).slice(2, 14)}`;

function localDateTimeAfterOneDay() {
  const date = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T20:00`;
}

function localDateTimeValue(value?: string | Date) {
  if (!value) return localDateTimeAfterOneDay();
  const date = new Date(value);
  const pad = (part: number) => String(part).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function Field({ label, value, onChangeText, placeholder, multiline, keyboardType = "default", autoCapitalize = "sentences" }: { label: string; value: string; onChangeText: (value: string) => void; placeholder?: string; multiline?: boolean; keyboardType?: "default" | "url" | "email-address"; autoCapitalize?: "none" | "sentences" }) {
  return <View style={styles.field}><Text style={styles.label}>{label}</Text><TextInput value={value} onChangeText={onChangeText} placeholder={placeholder} placeholderTextColor={theme.muted} multiline={multiline} keyboardType={keyboardType} autoCapitalize={autoCapitalize} autoCorrect={false} style={[styles.input, multiline && styles.multiline]} /></View>;
}

function ChoiceRow<T extends string>({ values, selected, onSelect }: { values: Array<{ value: T; label: string }>; selected: T; onSelect: (value: T) => void }) {
  return <View style={styles.choices}>{values.map(item => <Pressable key={item.value} onPress={() => onSelect(item.value)} style={[styles.choice, selected === item.value && styles.choiceActive]}><Text style={[styles.choiceText, selected === item.value && styles.choiceTextActive]}>{item.label}</Text></Pressable>)}</View>;
}

export default function StudioScreen() {
  const [user, setUser] = useState<MobileUser | null>(null);
  const [profile, setProfile] = useState<ArtistProfile>({ profileType: "band" });
  const [removeAvatarRequested, setRemoveAvatarRequested] = useState(false);
  const [removeCoverRequested, setRemoveCoverRequested] = useState(false);
  const [readiness, setReadiness] = useState<Readiness>({ complete: false, missing: ["ficha artística"] });
  const [catalog, setCatalog] = useState<Catalog>({ tracks: [], events: [] });
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [editingTrackId, setEditingTrackId] = useState<number | null>(null);
  const [editingTrackDraft, setEditingTrackDraft] = useState({ title: "", album: "", genre: "", description: "", creditsNote: "", visibility: "public" as "public" | "private", releaseType: "single" as ReleaseType });
  const [editingCreditsText, setEditingCreditsText] = useState("");
  const [editingEventId, setEditingEventId] = useState<number | null>(null);
  const [eventName, setEventName] = useState("");
  const [eventVenue, setEventVenue] = useState("");
  const [eventCity, setEventCity] = useState("");
  const [eventDate, setEventDate] = useState(localDateTimeAfterOneDay());
  const [eventDescription, setEventDescription] = useState("");
  const [eventProgram, setEventProgram] = useState("");
  const [eventAccessibility, setEventAccessibility] = useState("");
  const [eventSafeSpace, setEventSafeSpace] = useState(false);
  const [eventAgeRating, setEventAgeRating] = useState("");
  const [eventType, setEventType] = useState<EventType>("show");
  const [admissionType, setAdmissionType] = useState<"free" | "ticket" | "contribution">("free");
  const [eventTicket, setEventTicket] = useState("");
  const [trackTitle, setTrackTitle] = useState("");
  const [trackAlbum, setTrackAlbum] = useState("");
  const [trackDescription, setTrackDescription] = useState("");
  const [trackReleaseType, setTrackReleaseType] = useState<ReleaseType>("single");
  const [trackReleaseDate, setTrackReleaseDate] = useState("");
  const [trackCredits, setTrackCredits] = useState("");
  const [trackVisibility, setTrackVisibility] = useState<"public" | "private">("public");
  const [trackUrl, setTrackUrl] = useState("");
  const [sourceType, setSourceType] = useState<SourceType>("upload");
  const [audioAsset, setAudioAsset] = useState<DocumentPicker.DocumentPickerAsset | null>(null);
  const [coverAsset, setCoverAsset] = useState<DocumentPicker.DocumentPickerAsset | null>(null);
  const [audioUploadKey, setAudioUploadKey] = useState(newUploadKey);
  const [coverUploadKey, setCoverUploadKey] = useState(newUploadKey);
  const [draftRestored, setDraftRestored] = useState(false);
  const [transferProgress, setTransferProgress] = useState<{ label: string; percent: number } | null>(null);
  const [resumeAvailable, setResumeAvailable] = useState(false);
  const [rightsDeclared, setRightsDeclared] = useState(false);
  const [aiPolicyAccepted, setAiPolicyAccepted] = useState(false);

  useEffect(() => {
    let active = true;
    void readMobileUploadDraft().then(draft => {
      if (!active || !draft) return;
      setTrackTitle(draft.title || ""); setTrackAlbum(draft.album || ""); setTrackDescription(draft.description || "");
      setTrackReleaseType((draft.releaseType as ReleaseType) || "single"); setTrackReleaseDate(draft.releaseDate || "");
      setTrackCredits(draft.credits || ""); setTrackVisibility(draft.visibility || "public"); setTrackUrl(draft.trackUrl || "");
      setSourceType((draft.sourceType as SourceType) || "upload"); setRightsDeclared(Boolean(draft.rightsDeclared)); setAiPolicyAccepted(Boolean(draft.aiPolicyAccepted));
      setAudioAsset(draft.audioAsset || null); setCoverAsset(draft.coverAsset || null);
      setAudioUploadKey(draft.audioUploadKey || newUploadKey()); setCoverUploadKey(draft.coverUploadKey || newUploadKey());
      setResumeAvailable(Boolean(draft.audioAsset || draft.coverAsset));
      if (draft.audioAsset || draft.coverAsset) setNotice("Rascunho de upload recuperado neste aparelho. Se o arquivo temporário tiver expirado, selecione-o novamente.");
    }).catch(() => undefined).finally(() => { if (active) setDraftRestored(true); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!draftRestored) return;
    const draft = { title: trackTitle, album: trackAlbum, description: trackDescription, releaseType: trackReleaseType, releaseDate: trackReleaseDate, credits: trackCredits, visibility: trackVisibility, trackUrl, sourceType, rightsDeclared, aiPolicyAccepted, audioAsset, coverAsset, audioUploadKey, coverUploadKey };
    if (!trackTitle && !trackAlbum && !trackDescription && !trackCredits && !trackUrl && !audioAsset && !coverAsset) { void clearMobileUploadDraft(); return; }
    void saveMobileUploadDraft(draft).catch(() => setError("Não foi possível salvar o rascunho deste upload no aparelho."));
  }, [draftRestored, trackTitle, trackAlbum, trackDescription, trackReleaseType, trackReleaseDate, trackCredits, trackVisibility, trackUrl, sourceType, rightsDeclared, aiPolicyAccepted, audioAsset, coverAsset, audioUploadKey, coverUploadKey]);

  const profileMissingLocal = useMemo(() => {
    const missing: string[] = [];
    if (!profile.name?.trim() || profile.name.trim().length < 2) missing.push("nome artístico");
    if (!profile.contactEmail?.trim() || !/^\S+@\S+\.\S+$/.test(profile.contactEmail.trim())) missing.push("e-mail de contato");
    if (!profile.members?.trim()) missing.push("integrantes");
    if (!profile.city?.trim() || !profile.city.includes(",")) missing.push("município válido com UF");
    if (!profile.distributionConsentAccepted && !profile.distributionConsentAt) missing.push("autorização de divulgação e distribuição");
    if (!profile.authorshipDeclared && !profile.authorshipDeclarationAt) missing.push("declaração de autoria");
    return missing;
  }, [profile]);

  const refresh = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const currentUser = await getMobileBandUser();
      if (!currentUser) { router.replace("/(tabs)/account"); return; }
      setUser(currentUser);
      const [artist, state, myCatalog, artistStats] = await Promise.all([
        queryTrpc<ArtistProfile | null>("scene.myArtistProfile", {}, true),
        queryTrpc<Readiness>("scene.myArtistProfileReadiness", {}, true),
        queryTrpc<Catalog>("scene.artistCatalog", {}, true),
        queryTrpc<Stats | null>("scene.artistStats", {}, true),
      ]);
      if (artist) setProfile({ ...artist, handle: artist.handle?.replace(/^@/, "") });
      setReadiness(state);
      setCatalog(myCatalog || { tracks: [], events: [] });
      setStats(artistStats);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Não foi possível carregar o estúdio."); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);

  async function saveArtistProfile() {
    setError(""); setNotice(""); setBusy(true);
    try {
      if (user?.accountType !== "artist") await mutateTrpc("scene.setAccountType", { accountType: "artist" }, true);
      const input = {
        name: profile.name?.trim() || "",
        handle: profile.handle?.trim().replace(/^@/, "") || profile.name?.trim().toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 70) || "projeto",
        city: profile.city?.trim() || "",
        contactEmail: profile.contactEmail?.trim() || "",
        members: profile.members?.trim() || "",
        distributionConsentAccepted: true as const,
        authorshipDeclared: true as const,
        profileType: profile.profileType || "band",
        genre: profile.genre?.trim() || "",
        bio: profile.bio?.trim() || "",
        manifesto: profile.manifesto?.trim() || "",
        instagramUrl: profile.instagramUrl?.trim() || undefined,
        bandcampUrl: profile.bandcampUrl?.trim() || undefined,
        supportUrl: profile.supportUrl?.trim() || undefined,
        pixUrl: profile.pixUrl?.trim() || undefined,
        merchUrl: profile.merchUrl?.trim() || undefined,
        ...(profile.id ? { avatarUrl: removeAvatarRequested ? null : profile.avatarUrl?.trim() || undefined, coverUrl: removeCoverRequested ? null : profile.coverUrl?.trim() || undefined } : { avatarUrl: profile.avatarUrl?.trim() || undefined, coverUrl: profile.coverUrl?.trim() || undefined }),
      };
      await mutateTrpc(profile.id ? "scene.updateArtistProfile" : "scene.createArtistProfile", input, true);
      setRemoveAvatarRequested(false); setRemoveCoverRequested(false);
      setNotice("Ficha salva. Ela só será considerada completa quando todos os campos obrigatórios e o município forem validados pelo servidor.");
      await refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Não foi possível salvar o perfil artístico."); }
    finally { setBusy(false); }
  }

  async function createEvent() {
    setError(""); setNotice(""); setBusy(true);
    try {
      const date = new Date(eventDate);
      if (!Number.isFinite(date.getTime())) throw new Error("Informe data e hora no formato AAAA-MM-DDTHH:mm.");
      await mutateTrpc("scene.createEvent", {
        name: eventName.trim(), venue: eventVenue.trim(), city: eventCity.trim() || profile.city?.trim() || "", eventDate: date.toISOString(), eventType,
        admissionType, description: eventDescription.trim() || undefined, program: eventProgram.trim() || undefined, accessibility: eventAccessibility.trim() || undefined,
        safeSpace: eventSafeSpace, ageRating: eventAgeRating.trim() || undefined, ticketUrl: eventTicket.trim() || undefined,
      }, true);
      setEventName(""); setEventVenue(""); setEventCity(""); setEventDescription(""); setEventProgram(""); setEventAccessibility(""); setEventSafeSpace(false); setEventAgeRating(""); setEventTicket("");
      setNotice("Evento enviado para a agenda do projeto.");
      await refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Não foi possível criar o evento."); }
    finally { setBusy(false); }
  }

  async function pickAsset(kind: "audio" | "image") {
    setError("");
    try {
      const result = await DocumentPicker.getDocumentAsync({ type: kind === "audio" ? ["audio/*"] : ["image/*"], copyToCacheDirectory: true, multiple: false });
      if (result.canceled || !result.assets?.[0]) return;
      const asset = result.assets[0];
      const maxBytes = kind === "audio" ? 50 * 1024 * 1024 : 10 * 1024 * 1024;
      if (!asset.size || asset.size > maxBytes) throw new Error(kind === "audio" ? "Escolha um áudio válido de até 50 MB." : "Escolha uma imagem válida de até 10 MB.");
      if (kind === "audio") { setAudioAsset(asset); setAudioUploadKey(newUploadKey()); }
      else { setCoverAsset(asset); setCoverUploadKey(newUploadKey()); }
      setResumeAvailable(false);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Não foi possível selecionar o arquivo."); }
  }

  async function createTrack() {
    setError(""); setNotice(""); setBusy(true); setTransferProgress(null);
    try {
      if (!rightsDeclared) throw new Error("Confirme que você tem os direitos ou autorização para publicar esta faixa.");
      if (profileMissingLocal.length || !readiness.complete) throw new Error("Complete e salve o perfil artístico antes de publicar.");
      let releaseDate: string | undefined;
      if (trackReleaseDate.trim()) {
        const parsedReleaseDate = new Date(trackReleaseDate.trim());
        if (!Number.isFinite(parsedReleaseDate.getTime())) throw new Error("Informe a data de lançamento no formato AAAA-MM-DDTHH:mm.");
        releaseDate = parsedReleaseDate.toISOString();
      }
      let audioUrl: string | undefined;
      let durationSeconds: number | undefined;
      let externalUrl: string | undefined;
      let coverUrl: string | undefined;
      if (sourceType === "upload") {
        if (!audioAsset) throw new Error("Selecione um arquivo de áudio primeiro.");
        const uploaded = await uploadMobileFile(audioAsset, "audio", { uploadKey: audioUploadKey, onProgress: value => setTransferProgress({ label: `Enviando áudio — ${value.percent}%`, percent: value.percent }) });
        audioUrl = uploaded.stableUrl;
        durationSeconds = uploaded.durationSeconds;
      } else {
        if (!trackUrl.trim()) throw new Error("Cole o endereço público da faixa no provedor escolhido.");
        externalUrl = trackUrl.trim();
      }
      if (coverAsset) coverUrl = (await uploadMobileFile(coverAsset, "image", { uploadKey: coverUploadKey, onProgress: value => setTransferProgress({ label: `Enviando capa — ${value.percent}%`, percent: value.percent }) })).stableUrl;
      const idempotencyKey = `${Date.now()}-${Math.random().toString(36).slice(2, 24)}`;
      await mutateTrpc("scene.createTrack", {
        title: trackTitle.trim(), album: trackAlbum.trim() || undefined, genre: profile.genre?.trim() || undefined, city: profile.city?.trim() || "",
        description: trackDescription.trim() || undefined, creditsNote: trackCredits.trim() || undefined, releaseType: trackReleaseType, releaseDate, visibility: trackVisibility, sourceType,
        externalUrl, audioUrl, durationSeconds, coverUrl, idempotencyKey, rightsDeclared: true as const, aiPolicyAccepted: true as const,
      }, true);
      setTrackTitle(""); setTrackAlbum(""); setTrackDescription(""); setTrackReleaseType("single"); setTrackReleaseDate(""); setTrackCredits(""); setTrackVisibility("public"); setTrackUrl(""); setAudioAsset(null); setCoverAsset(null); setRightsDeclared(false); setAiPolicyAccepted(false);
      setAudioUploadKey(newUploadKey()); setCoverUploadKey(newUploadKey()); setResumeAvailable(false); setTransferProgress(null); await clearMobileUploadDraft();
      setNotice("Faixa enviada. A disponibilidade pública depende das validações e do estado de moderação do CENA.");
      await refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Não foi possível publicar a faixa."); setResumeAvailable(Boolean(audioAsset || coverAsset)); setTransferProgress(null); }
    finally { setBusy(false); }
  }

  function startEditingTrack(track: Catalog["tracks"][number]) {
    setEditingTrackId(track.id);
    setEditingTrackDraft({ title: track.title, album: track.album || "", genre: track.genre || "", description: track.description || "", creditsNote: track.creditsNote || "", visibility: track.visibility === "private" ? "private" : "public", releaseType: track.releaseType || "single" });
    setEditingCreditsText((track.credits || []).map(credit => `${credit.name} — ${credit.role}`).join("\n"));
  }

  async function saveTrackEdit(trackId: number) {
    if (!editingTrackDraft.title.trim()) { setError("Informe o título da faixa."); return; }
    const credits = editingCreditsText.split("\n").map(line => line.trim()).filter(Boolean).map(line => {
      const separator = line.includes("—") ? "—" : "|";
      const parts = line.split(separator).map(part => part.trim());
      if (parts.length < 2 || !parts[0] || !parts.slice(1).join(" ")) throw new Error("Use um crédito por linha no formato Nome — função.");
      return { name: parts[0], role: parts.slice(1).join(" ") };
    });
    setBusy(true); setError(""); setNotice("");
    try {
      await mutateTrpc("scene.updateTrack", { id: trackId, title: editingTrackDraft.title.trim(), album: editingTrackDraft.album, genre: editingTrackDraft.genre, description: editingTrackDraft.description, creditsNote: editingTrackDraft.creditsNote, visibility: editingTrackDraft.visibility, releaseType: editingTrackDraft.releaseType }, true);
      await mutateTrpc("scene.updateTrackCredits", { trackId, credits }, true);
      setEditingTrackId(null); setNotice("Metadados e créditos atualizados."); await refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Não foi possível editar a faixa."); }
    finally { setBusy(false); }
  }

  function confirmDeleteTrack(trackId: number, title: string) {
    Alert.alert("Excluir faixa do catálogo?", `“${title}” será removida do catálogo. O arquivo de áudio pode permanecer no storage.`, [
      { text: "Cancelar", style: "cancel" },
      { text: "Excluir", style: "destructive", onPress: () => { void (async () => { setBusy(true); setError(""); try { await mutateTrpc("scene.deleteTrack", { trackId, confirmation: "EXCLUIR" }, true); setNotice("Registro removido do catálogo. Os bytes no storage podem permanecer."); await refresh(); } catch (cause) { setError(cause instanceof Error ? cause.message : "Não foi possível excluir a faixa."); } finally { setBusy(false); } })(); } },
    ]);
  }

  async function withdrawTrack(trackId: number) {
    setError(""); setNotice(""); setBusy(true);
    try { await mutateTrpc("scene.takedownTrack", { trackId }, true); setNotice("A faixa foi retirada da publicação. Isso não confirma exclusão física do arquivo no storage."); await refresh(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Não foi possível retirar a faixa."); }
    finally { setBusy(false); }
  }

  async function cancelEvent(eventId: number) {
    setError(""); setNotice(""); setBusy(true);
    try { await mutateTrpc("scene.cancelEvent", { id: eventId, reason: "Cancelado pelo projeto" }, true); setNotice("Evento marcado como cancelado."); await refresh(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Não foi possível cancelar o evento."); }
    finally { setBusy(false); }
  }

  function startEditingEvent(event: Catalog["events"][number]) {
    setEditingEventId(event.id); setEventName(event.name || event.title || ""); setEventVenue(event.place || ""); setEventCity(event.city || profile.city || "");
    setEventDate(localDateTimeValue(event.eventDate)); setEventDescription(event.description || ""); setEventProgram(event.program || "");
    setEventAccessibility(event.accessibility || ""); setEventSafeSpace(Boolean(event.safeSpace)); setEventAgeRating(event.ageRating || "");
    setEventTicket(event.ticketUrl || ""); setEventType(event.eventType || "show"); setAdmissionType(event.admissionType || "free");
  }

  async function saveEventEdit() {
    if (!editingEventId) return;
    setError(""); setNotice(""); setBusy(true);
    try {
      const date = new Date(eventDate);
      if (!Number.isFinite(date.getTime())) throw new Error("Informe data e hora no formato AAAA-MM-DDTHH:mm.");
      await mutateTrpc("scene.updateEvent", { id: editingEventId, name: eventName.trim(), venue: eventVenue.trim(), city: eventCity.trim(), eventDate: date.toISOString(), eventType, admissionType, description: eventDescription.trim(), program: eventProgram.trim(), accessibility: eventAccessibility.trim(), safeSpace: eventSafeSpace, ageRating: eventAgeRating.trim(), ticketUrl: eventTicket.trim() || undefined }, true);
      setEditingEventId(null); setNotice("Evento atualizado sem apagar seu histórico."); await refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Não foi possível atualizar o evento."); }
    finally { setBusy(false); }
  }

  function confirmDeleteEvent(eventId: number, name: string) {
    Alert.alert("Excluir registro do evento?", `“${name}” será removido da agenda. Use “Cancelar” quando quiser manter o histórico do evento.`, [
      { text: "Voltar", style: "cancel" },
      { text: "Excluir registro", style: "destructive", onPress: () => { void (async () => { setBusy(true); setError(""); try { await mutateTrpc("scene.deleteEvent", { id: eventId }, true); setNotice("Registro do evento excluído."); await refresh(); } catch (cause) { setError(cause instanceof Error ? cause.message : "Não foi possível excluir o evento."); } finally { setBusy(false); } })(); } },
    ]);
  }

  return (
    <Screen>
      <View style={styles.header}><Pressable onPress={() => router.canGoBack() ? router.back() : router.replace("/(tabs)/account")} accessibilityRole="button"><Text style={styles.back}>‹ Conta</Text></Pressable><Text style={styles.eyebrow}>ESPAÇO DO PROJETO</Text><Text style={styles.title}>Estúdio do artista</Text><Text style={styles.subtitle}>Atualize a ficha do projeto e cuide de faixas e agenda. A conta e a senha continuam compartilhadas pelo projeto.</Text></View>
      {loading ? <View style={styles.loading}><ActivityIndicator color={theme.coral} /><Text style={styles.body}>Carregando seu espaço…</Text></View> : <>
        {!user ? <View style={styles.card}><Text style={styles.body}>Entre com a conta do projeto para continuar.</Text><Pressable style={styles.primaryButton} onPress={() => router.replace("/(tabs)/account")}><Text style={styles.buttonText}>Ir para acesso</Text></Pressable></View> : null}
        {stats ? <View style={styles.statRow}><View style={styles.stat}><Text style={styles.statNumber}>{stats.plays}</Text><Text style={styles.body}>reproduções registradas</Text></View><View style={styles.stat}><Text style={styles.statNumber}>{stats.followers}</Text><Text style={styles.body}>seguidores</Text></View></View> : null}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Ficha artística</Text>
          <Text style={styles.body}>Preencha nome da banda, integrantes, e-mail de contato, cidade/UF e as duas confirmações de direitos. Estilo, bio, redes e links são opcionais.</Text>
          <Field label="Nome da banda" value={profile.name || ""} onChangeText={value => setProfile(item => ({ ...item, name: value }))} placeholder="Nome do projeto" />
          <Field label="Integrantes" value={profile.members || ""} onChangeText={value => setProfile(item => ({ ...item, members: value }))} placeholder="Nomes e funções na banda" multiline />
          <Field label="E-mail de contato" value={profile.contactEmail || ""} onChangeText={value => setProfile(item => ({ ...item, contactEmail: value }))} placeholder="contato@suabanda.com" keyboardType="email-address" autoCapitalize="none" />
          <Field label="Cidade e estado" value={profile.city || ""} onChangeText={value => setProfile(item => ({ ...item, city: value }))} placeholder="Ex.: Campinas, SP" />
          <Field label="@ do projeto (opcional)" value={profile.handle || ""} onChangeText={value => setProfile(item => ({ ...item, handle: value.replace(/^@/, "") }))} placeholder="gerado automaticamente se vazio" autoCapitalize="none" />
          <Field label="Estilo musical (opcional)" value={profile.genre || ""} onChangeText={value => setProfile(item => ({ ...item, genre: value }))} placeholder="Ex.: punk, hardcore" />
          <Field label="Bio e público (opcional)" value={profile.bio || ""} onChangeText={value => setProfile(item => ({ ...item, bio: value }))} placeholder="Apresente o projeto e quem quer alcançar" multiline />
          <Field label="URL do avatar (opcional)" value={profile.avatarUrl || ""} onChangeText={value => { setRemoveAvatarRequested(false); setProfile(item => ({ ...item, avatarUrl: value })); }} placeholder="https://..." keyboardType="url" autoCapitalize="none" />
          {profile.avatarUrl ? <Pressable style={styles.smallButton} onPress={() => setRemoveAvatarRequested(value => !value)}><Text style={styles.smallButtonText}>{removeAvatarRequested ? "Remoção do avatar marcada" : "Solicitar remoção do avatar"}</Text></Pressable> : null}
          <Field label="URL da capa (opcional)" value={profile.coverUrl || ""} onChangeText={value => { setRemoveCoverRequested(false); setProfile(item => ({ ...item, coverUrl: value })); }} placeholder="https://..." keyboardType="url" autoCapitalize="none" />
          {profile.coverUrl ? <Pressable style={styles.smallButton} onPress={() => setRemoveCoverRequested(value => !value)}><Text style={styles.smallButtonText}>{removeCoverRequested ? "Remoção da capa marcada" : "Solicitar remoção da capa"}</Text></Pressable> : null}
          <Field label="Instagram (opcional)" value={profile.instagramUrl || ""} onChangeText={value => setProfile(item => ({ ...item, instagramUrl: value }))} placeholder="https://instagram.com/..." keyboardType="url" autoCapitalize="none" />
          <Field label="Bandcamp (opcional)" value={profile.bandcampUrl || ""} onChangeText={value => setProfile(item => ({ ...item, bandcampUrl: value }))} placeholder="https://...bandcamp.com" keyboardType="url" autoCapitalize="none" />
          <Pressable onPress={() => setProfile(item => ({ ...item, distributionConsentAccepted: !item.distributionConsentAccepted }))} style={styles.rememberRow}><View style={[styles.checkbox, profile.distributionConsentAccepted && styles.checkboxChecked]}><Text style={styles.check}>{profile.distributionConsentAccepted ? "✓" : ""}</Text></View><Text style={styles.body}>Autorizo a CENA a divulgar e distribuir os conteúdos que eu disponibilizar no app.</Text></Pressable>
          <Pressable onPress={() => setProfile(item => ({ ...item, authorshipDeclared: !item.authorshipDeclared }))} style={styles.rememberRow}><View style={[styles.checkbox, profile.authorshipDeclared && styles.checkboxChecked]}><Text style={styles.check}>{profile.authorshipDeclared ? "✓" : ""}</Text></View><Text style={styles.body}>Declaro que só publicarei músicas de autoria da banda ou devidamente autorizadas.</Text></Pressable>
          <Text style={styles.body}>Para manter o apoio financeiro inativo até informar destinos reais, os campos de Pix/apoio não são habilitados nesta tela.</Text>
          <Pressable style={styles.primaryButton} onPress={() => void saveArtistProfile()} disabled={busy || !user}><Text style={styles.buttonText}>{busy ? "Salvando…" : profile.id ? "Salvar alterações da ficha" : "Criar ficha artística"}</Text></Pressable>
          <View style={[styles.readiness, readiness.complete && styles.readinessComplete]}><Text style={styles.readinessTitle}>{readiness.complete ? "Perfil completo" : "Faltam campos obrigatórios"}</Text><Text style={styles.body}>{(readiness.complete ? ["Tudo pronto para usar os recursos de publicação."] : (profileMissingLocal.length ? profileMissingLocal : readiness.missing)).join(" · ")}</Text></View>
        </View>
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>{editingEventId ? "Editar evento" : "Nova data na agenda"}</Text><Text style={styles.body}>A publicação depende de uma ficha artística completa; cancelar preserva o histórico e sinaliza a agenda.</Text>
          <Field label="Nome do evento" value={eventName} onChangeText={setEventName} placeholder="Nome do show" />
          <Field label="Local / casa" value={eventVenue} onChangeText={setEventVenue} placeholder="Nome do local" />
          <Field label="Município e UF" value={eventCity} onChangeText={setEventCity} placeholder={profile.city || "Ex.: Campinas, SP"} />
          <Text style={styles.label}>Data e hora local (AAAA-MM-DDTHH:mm)</Text><Field label="" value={eventDate} onChangeText={setEventDate} placeholder="2026-12-05T20:00" autoCapitalize="none" />
          <Field label="Descrição (opcional)" value={eventDescription} onChangeText={setEventDescription} placeholder="Informações para o público" multiline />
          <Field label="Programação (opcional)" value={eventProgram} onChangeText={setEventProgram} placeholder="Atrações e horários" multiline />
          <Field label="Acessibilidade (opcional)" value={eventAccessibility} onChangeText={setEventAccessibility} placeholder="Informações de acesso" multiline />
          <Field label="Classificação etária (opcional)" value={eventAgeRating} onChangeText={setEventAgeRating} placeholder="Ex.: livre, 18+" />
          <Field label="Link de ingresso (opcional)" value={eventTicket} onChangeText={setEventTicket} placeholder="https://..." keyboardType="url" autoCapitalize="none" />
          <Text style={styles.label}>Tipo de evento</Text><ChoiceRow values={eventTypes} selected={eventType} onSelect={setEventType} />
          <Text style={styles.label}>Entrada</Text><ChoiceRow values={[{ value: "free", label: "Gratuito" }, { value: "ticket", label: "Ingresso" }, { value: "contribution", label: "Contribuição" }]} selected={admissionType} onSelect={setAdmissionType} />
          <Pressable style={styles.secondaryButton} onPress={() => setEventSafeSpace(value => !value)}><Text style={styles.buttonText}>{eventSafeSpace ? "✓ Espaço seguro indicado" : "Marcar como espaço seguro"}</Text></Pressable>
          <Pressable style={styles.primaryButton} onPress={() => void (editingEventId ? saveEventEdit() : createEvent())} disabled={busy || !user}><Text style={styles.buttonText}>{busy ? "Salvando…" : editingEventId ? "Salvar alterações do evento" : "Adicionar evento"}</Text></Pressable>
          {editingEventId ? <Pressable style={styles.secondaryButton} onPress={() => { setEditingEventId(null); setEventName(""); setEventVenue(""); setEventCity(""); }}><Text style={styles.buttonText}>Cancelar edição</Text></Pressable> : null}
        </View>
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Nova faixa</Text><Text style={styles.body}>Áudios enviados são validados pelo CENA, têm limite de 50 MB e ficam em storage privado; só a rota de reprodução pública autorizada os disponibiliza.</Text>
          <Field label="Título da faixa" value={trackTitle} onChangeText={setTrackTitle} placeholder="Título" />
          <Field label="Álbum ou projeto (opcional)" value={trackAlbum} onChangeText={setTrackAlbum} placeholder="Nome do projeto" />
          <Field label="Descrição (opcional)" value={trackDescription} onChangeText={setTrackDescription} placeholder="Contexto da faixa" multiline />
          <Field label="Créditos (opcional)" value={trackCredits} onChangeText={setTrackCredits} placeholder="Composição, produção, mixagem…" multiline />
          <Text style={styles.label}>Data de lançamento (opcional)</Text><Field label="" value={trackReleaseDate} onChangeText={setTrackReleaseDate} placeholder="2026-12-20T20:00" autoCapitalize="none" />
          <Text style={styles.label}>Formato do lançamento</Text><ChoiceRow values={releaseTypes} selected={trackReleaseType} onSelect={setTrackReleaseType} />
          <Text style={styles.label}>Visibilidade</Text><ChoiceRow values={[{ value: "public" as const, label: "Pública" }, { value: "private" as const, label: "Privada" }]} selected={trackVisibility} onSelect={setTrackVisibility} />
          <Text style={styles.label}>Origem</Text><ChoiceRow values={sources} selected={sourceType} onSelect={value => { setSourceType(value); setAudioAsset(null); }} />
          {sourceType === "upload" ? <Pressable style={styles.secondaryButton} onPress={() => void pickAsset("audio")}><Text style={styles.buttonText}>{audioAsset ? `${audioAsset.name} • ${Math.round((audioAsset.size || 0) / 1024 / 1024)} MB` : "Selecionar áudio (máx. 50 MB)"}</Text></Pressable> : <Field label="Link da faixa no provedor" value={trackUrl} onChangeText={setTrackUrl} placeholder="https://..." keyboardType="url" autoCapitalize="none" />}
          <Pressable style={styles.secondaryButton} onPress={() => void pickAsset("image")}><Text style={styles.buttonText}>{coverAsset ? `Capa: ${coverAsset.name}` : "Selecionar capa (opcional, máx. 10 MB)"}</Text></Pressable>
          <View style={styles.policyCard}><Text style={styles.sectionTitle}>Política de autoria do CENA</Text><Text style={styles.body}>Não aceitamos obras, vozes, capas ou identidades totalmente geradas por IA apresentadas como criação humana. Edição, mixagem, masterização, restauração e redução de ruído são permitidas com autoria e créditos reais. Detectores automáticos não são prova definitiva.</Text></View><Pressable onPress={() => setAiPolicyAccepted(value => !value)} style={styles.rememberRow}><View style={[styles.checkbox, aiPolicyAccepted && styles.checkboxChecked]}><Text style={styles.check}>{aiPolicyAccepted ? "✓" : ""}</Text></View><Text style={styles.body}>Li e aceito a política de autoria e IA.</Text></Pressable><Pressable onPress={() => setRightsDeclared(value => !value)} style={styles.rememberRow}><View style={[styles.checkbox, rightsDeclared && styles.checkboxChecked]}><Text style={styles.check}>{rightsDeclared ? "✓" : ""}</Text></View><Text style={styles.body}>Declaro que tenho os direitos ou autorização para disponibilizar esta faixa.</Text></Pressable>
          {transferProgress ? <View style={styles.transferBox} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: transferProgress.percent }}><Text style={styles.footnote}>{transferProgress.label}</Text><View style={styles.transferTrack}><View style={[styles.transferFill, { width: `${transferProgress.percent}%` }]} /></View></View> : null}
          {resumeAvailable && !busy ? <Text style={styles.footnote}>O rascunho e os arquivos selecionados foram mantidos. Toque em Publicar faixa para tentar novamente; os identificadores de upload serão reutilizados.</Text> : null}
          <Pressable style={styles.primaryButton} onPress={() => void createTrack()} disabled={busy || !user || !readiness.complete || !rightsDeclared || !aiPolicyAccepted}><Text style={styles.buttonText}>{busy ? "Validando e enviando…" : resumeAvailable ? "Tentar novamente" : "Publicar faixa"}</Text></Pressable>
        </View>
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Seu catálogo e eventos</Text>
          {catalog.tracks.length ? catalog.tracks.map(track => <View key={`track-${track.id}`} style={styles.listItem}>
            <View style={styles.listText}>
              {editingTrackId === track.id ? <>
                <Field label="Título" value={editingTrackDraft.title} onChangeText={value => setEditingTrackDraft(draft => ({ ...draft, title: value }))} />
                <Field label="Álbum / projeto" value={editingTrackDraft.album} onChangeText={value => setEditingTrackDraft(draft => ({ ...draft, album: value }))} />
                <Field label="Estilo" value={editingTrackDraft.genre} onChangeText={value => setEditingTrackDraft(draft => ({ ...draft, genre: value }))} />
                <Field label="Descrição" value={editingTrackDraft.description} onChangeText={value => setEditingTrackDraft(draft => ({ ...draft, description: value }))} multiline />
                <Field label="Créditos (legado, opcional)" value={editingTrackDraft.creditsNote} onChangeText={value => setEditingTrackDraft(draft => ({ ...draft, creditsNote: value }))} multiline />
                <Field label="Créditos estruturados — um por linha: Nome — função" value={editingCreditsText} onChangeText={setEditingCreditsText} placeholder="Pessoa — composição" multiline />
                <Text style={styles.label}>Visibilidade</Text><ChoiceRow values={[{ value: "public" as const, label: "Pública" }, { value: "private" as const, label: "Privada" }]} selected={editingTrackDraft.visibility} onSelect={value => setEditingTrackDraft(draft => ({ ...draft, visibility: value }))} />
                <Text style={styles.label}>Tipo de lançamento</Text><ChoiceRow values={releaseTypes} selected={editingTrackDraft.releaseType} onSelect={value => setEditingTrackDraft(draft => ({ ...draft, releaseType: value }))} />
                <View style={styles.actionsRow}><Pressable style={styles.smallButton} disabled={busy} onPress={() => void saveTrackEdit(track.id)}><Text style={styles.smallButtonText}>Salvar alterações</Text></Pressable><Pressable style={styles.smallButton} disabled={busy} onPress={() => setEditingTrackId(null)}><Text style={styles.smallButtonText}>Cancelar</Text></Pressable></View>
              </> : <>
                <Text style={styles.listTitle}>{track.title}</Text><Text style={styles.body}>{track.visibility || "—"} · {track.moderationStatus || "estado indisponível"}{track.removedAt ? " · retirada" : ""}</Text>
                <View style={styles.actionsRow}><Pressable style={styles.smallButton} disabled={busy} onPress={() => startEditingTrack(track)}><Text style={styles.smallButtonText}>Editar</Text></Pressable>{track.moderationStatus === "published" && !track.removedAt ? <Pressable style={styles.smallButton} disabled={busy} onPress={() => void withdrawTrack(track.id)}><Text style={styles.smallButtonText}>Retirar</Text></Pressable> : null}<Pressable style={styles.smallButton} disabled={busy} onPress={() => confirmDeleteTrack(track.id, track.title)}><Text style={styles.smallButtonText}>Excluir</Text></Pressable></View>
              </>}
            </View>
          </View>) : <Text style={styles.body}>Nenhuma faixa no catálogo deste projeto.</Text>}
          {catalog.events.length ? catalog.events.map(event => <View key={`event-${event.id}`} style={styles.listItem}><View style={styles.listText}><Text style={styles.listTitle}>{event.title || event.name || "Evento"}</Text><Text style={styles.body}>{event.eventDate ? new Date(event.eventDate).toLocaleString("pt-BR") : "Data não informada"}{event.canceledAt ? " · cancelado — histórico preservado" : ""}</Text></View><View style={styles.actionsRow}><Pressable style={styles.smallButton} disabled={busy} onPress={() => startEditingEvent(event)}><Text style={styles.smallButtonText}>Editar</Text></Pressable>{!event.canceledAt ? <Pressable style={styles.smallButton} disabled={busy} onPress={() => void cancelEvent(event.id)}><Text style={styles.smallButtonText}>Cancelar evento</Text></Pressable> : null}<Pressable style={styles.smallButton} disabled={busy} onPress={() => confirmDeleteEvent(event.id, event.title || event.name || "Evento")}><Text style={styles.smallButtonText}>Excluir</Text></Pressable></View></View>) : <Text style={styles.body}>Nenhum evento cadastrado por este projeto.</Text>}
          <Text style={styles.footnote}>A retirada de uma faixa da publicação não confirma exclusão física do objeto no storage. Exclusão do registro não garante remoção física da mídia do storage.</Text>
        </View>
      </>}
      {notice ? <View style={styles.successBox}><Text style={styles.body}>{notice}</Text></View> : null}
      {error ? <View style={styles.errorBox}><Text style={styles.errorText}>{error}</Text><Pressable onPress={() => void refresh()}><Text style={styles.link}>Tentar novamente</Text></Pressable></View> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { gap: 7 }, back: { color: theme.coral, fontSize: 12, fontWeight: "900" }, eyebrow: { color: theme.coral, fontSize: 9, fontWeight: "900", letterSpacing: 1.2 }, title: { color: theme.text, fontSize: 28, fontWeight: "900", letterSpacing: -0.6 }, subtitle: { color: theme.muted, fontSize: 12, lineHeight: 18 },
  policyCard: { gap: 7, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: theme.coral, backgroundColor: "#2a171b" }, card: { gap: 12, padding: 15, borderRadius: 15, borderWidth: 1, borderColor: theme.line, backgroundColor: theme.surface }, sectionTitle: { color: theme.text, fontSize: 16, fontWeight: "900" }, body: { color: theme.muted, fontSize: 11, lineHeight: 17 }, label: { color: theme.lavender, fontSize: 10, fontWeight: "800" }, field: { gap: 5 }, input: { minHeight: 44, borderWidth: 1, borderColor: theme.line, borderRadius: 10, backgroundColor: theme.background, color: theme.text, paddingHorizontal: 12, paddingVertical: 10, fontSize: 13 }, multiline: { minHeight: 82, textAlignVertical: "top" },
  choices: { flexDirection: "row", flexWrap: "wrap", gap: 7 }, choice: { paddingHorizontal: 10, paddingVertical: 8, borderRadius: 18, borderWidth: 1, borderColor: theme.line, backgroundColor: theme.background }, choiceActive: { backgroundColor: theme.coral, borderColor: theme.coral }, choiceText: { color: theme.muted, fontSize: 10, fontWeight: "800" }, choiceTextActive: { color: theme.text },
  transferBox: { gap: 6, padding: 10, borderRadius: 10, backgroundColor: theme.surface }, transferTrack: { height: 7, borderRadius: 4, overflow: "hidden", backgroundColor: theme.line }, transferFill: { height: "100%", borderRadius: 4, backgroundColor: theme.coral },
  primaryButton: { minHeight: 44, paddingHorizontal: 14, justifyContent: "center", alignItems: "center", borderRadius: 11, backgroundColor: theme.coral }, secondaryButton: { minHeight: 42, paddingHorizontal: 12, justifyContent: "center", alignItems: "center", borderRadius: 10, backgroundColor: theme.surfaceRaised, borderWidth: 1, borderColor: "rgba(242,56,90,0.35)" }, buttonText: { color: theme.text, fontSize: 12, fontWeight: "900", textAlign: "center" },
  readiness: { padding: 11, gap: 5, borderRadius: 10, backgroundColor: "rgba(255,111,134,0.10)" }, readinessComplete: { backgroundColor: "rgba(242,56,90,0.14)" }, readinessTitle: { color: theme.peach, fontSize: 11, fontWeight: "900" }, statRow: { flexDirection: "row", gap: 10 }, stat: { flex: 1, padding: 13, borderRadius: 12, backgroundColor: theme.surface, gap: 4 }, statNumber: { color: theme.text, fontSize: 20, fontWeight: "900" }, loading: { flexDirection: "row", gap: 10, alignItems: "center", padding: 12 },
  rememberRow: { flexDirection: "row", alignItems: "center", gap: 9 }, checkbox: { width: 21, height: 21, borderRadius: 6, borderWidth: 1, borderColor: theme.muted, alignItems: "center", justifyContent: "center" }, checkboxChecked: { backgroundColor: theme.coral, borderColor: theme.coral }, check: { color: theme.text, fontWeight: "900", fontSize: 13 }, actionsRow: { flexDirection: "row", flexWrap: "wrap", gap: 6 }, listItem: { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 8, borderTopWidth: 1, borderTopColor: theme.line }, listText: { flex: 1, gap: 3 }, listTitle: { color: theme.text, fontSize: 12, fontWeight: "800" }, smallButton: { paddingHorizontal: 9, paddingVertical: 7, borderRadius: 8, backgroundColor: theme.surfaceRaised }, smallButtonText: { color: theme.peach, fontSize: 10, fontWeight: "900" }, footnote: { color: theme.muted, fontSize: 9, lineHeight: 14 }, successBox: { padding: 13, borderRadius: 12, backgroundColor: "rgba(242,56,90,0.12)" }, errorBox: { gap: 9, padding: 13, borderRadius: 12, borderWidth: 1, borderColor: theme.coral }, errorText: { color: theme.peach, fontSize: 12, lineHeight: 18 }, link: { color: theme.coral, fontSize: 11, fontWeight: "800" },
});
