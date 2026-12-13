import { startLogin } from "@/const";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import { BandAccountForm } from "@/components/BandAccountForm";
import {
  ArrowUpRight,
  BadgeCheck,
  Bell,
  Bookmark,
  CalendarDays,
  Check,
  ChevronRight,
  CirclePlay,
  Clock3,
  Disc3,
  Flag,
  Headphones,
  Heart,
  Home as HomeIcon,
  Link2,
  ListMusic,
  LogIn,
  LogOut,
  MapPin,
  Menu,
  MoreHorizontal,
  Pause,
  Play,
  Plus,
  Radio,
  Search,
  Share2,
  SlidersHorizontal,
  Send,
  ShieldCheck,
  SkipBack,
  SkipForward,
  Sparkles,
  Ticket,
  Trash2,
  UploadCloud,
  UserRound,
  Users,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { toast } from "sonner";
import { mimeTypeForUploadName } from "@shared/upload-validation";
import { useLocation } from "wouter";
import { COOKIE_NAME } from "@shared/const";
import { findArtistByHandle, getPublicArtistHandle } from "@shared/artist-route";
import { sceneActivity, sceneArtists, sceneEvents, sceneGenres, scenePlaylists, sceneTracks, type SceneArtist, type SceneEvent, type SceneTrack, type SceneTrackCredit } from "@shared/scene-seed";
import { parseExternalTrackUrl, type TrackSourceType } from "@shared/track-source";
import { AccountProfileView } from "../components/AccountProfileView";
import { AccountDeletionDialog } from "../components/AccountDeletionDialog";

type View = "home" | "search" | "events" | "library" | "profile" | "upload";
// Preencha somente com destinos públicos oficiais; botões sem destino permanecem inativos.
const CENA_CREATOR_SUPPORT = { pixKey: "", pixHolder: "", campaignUrl: "" } as const;

function readSessionAuthHeaders(): Record<string, string> {
  try {
    const raw = sessionStorage.getItem("manus-cookie");
    if (!raw) return {};
    const prefix = `${COOKIE_NAME}=`;
    const pair = raw.split(";").find(value => value.trim().startsWith(prefix));
    const token = pair?.trim().slice(prefix.length);
    return token ? { Authorization: `Bearer ${token}` } : {};
  } catch {
    return {};
  }
}

type UploadDraft = {
  title: string;
  sourceType: TrackSourceType;
  externalUrl: string;
  album: string;
  genre: string;
  city: string;
  description: string;
  releaseType: NonNullable<SceneTrack["releaseType"]>;
  releaseDate: string;
  visibility: "public" | "private";
  creditsNote: string;
  rights: boolean;
  aiPolicyAccepted: boolean;
  audio: File | null;
  cover: File | null;
  bookletPages: File[];
  collectiveId: number | null;
};

type TrackSuggestion = { description: string; genre: string; album: string; creditsNote: string; artistBio: string; tags: string[] };

type ArtistDraft = {
  name: string;
  handle: string;
  city: string;
  contactEmail: string;
  members: string;
  distributionConsentAccepted: boolean;
  authorshipDeclared: boolean;
  genre: string;
  profileType: NonNullable<SceneArtist["profileType"]>;
  bio: string;
  manifesto: string;
  avatarUrl?: string;
  coverUrl?: string;
  instagramUrl?: string;
  bandcampUrl?: string;
  supportUrl?: string;
  pixUrl?: string;
  merchUrl?: string;
};

type ListenerDraft = { fullName: string; phone: string; city: string; interests: string; sexGender: string };
function hasSavedArtistIdentity(profile: { name?: string | null; handle?: string | null; city?: string | null } | null | undefined) { return Boolean(profile?.name?.trim() && profile?.handle?.replace(/^@/, "").trim() && profile?.city?.trim()); }
function readPendingArtistDraft(): ArtistDraft | null {
  try {
    const raw = window.localStorage.getItem("cena-pending-artist-draft");
    if (!raw) return null;
    const value = JSON.parse(raw) as Partial<ArtistDraft>;
    if (typeof value.name !== "string" || typeof value.handle !== "string" || typeof value.city !== "string") return null;
    return { name: value.name, handle: value.handle, city: value.city, contactEmail: value.contactEmail ?? "", members: value.members ?? "", distributionConsentAccepted: Boolean(value.distributionConsentAccepted), authorshipDeclared: Boolean(value.authorshipDeclared), profileType: value.profileType ?? "band", genre: value.genre ?? "", bio: value.bio ?? "", manifesto: value.manifesto ?? "", instagramUrl: value.instagramUrl ?? "", bandcampUrl: value.bandcampUrl ?? "", supportUrl: value.supportUrl ?? "", pixUrl: value.pixUrl ?? "", merchUrl: value.merchUrl ?? "" };
  } catch { return null; }
}

type LibrarySnapshot = {
  savedTrackIds?: number[];
  recentTrackIds?: number[];
  playlists?: Array<{ id: number; name: string; collaborative: boolean; trackIds: number[] }>;
} | null;
type ModerationReportItem = {
  id: number;
  targetType: "track" | "artist" | "event" | "collective";
  targetId: number;
  reason: string;
  details: string | null;
  status: "open" | "reviewed" | "resolved" | "rejected";
  createdAt: Date;
  resolvedAt: Date | null;
  reporterName: string | null;
};
type AuditLogItem = { id: number; action: string; targetType: string; targetId: number | null; metadata: string | null; createdAt: Date; actorName: string | null };

const fallbackContent = {
  tracks: sceneTracks,
  artists: sceneArtists,
  events: sceneEvents,
  genres: sceneGenres,
  playlists: scenePlaylists,
  activity: sceneActivity,
  source: "seed" as "seed" | "database" | "empty" | "unavailable",
};

type BrazilCity = { nome: string; microrregiao?: { mesorregiao?: { UF?: { sigla?: string } } } };
let brazilCitiesCache: string[] | null = null;

function cityUf(city: string) {
  const parts = city.split(",").map(part => part.trim()).filter(Boolean);
  if (parts.length > 1) return parts.at(-1) ?? "BR";
  return city.trim() === "Campinas" ? "SP" : "BR";
}
function displayCity(city: string) {
  const normalized = city.trim();
  if (!normalized) return "Brasil";
  return normalized.includes(",") ? normalized : `${normalized}, ${cityUf(normalized)}`;
}

function parseBookletPages(value: unknown): string[] {
  if (Array.isArray(value)) return value.filter((page): page is string => typeof page === "string" && page.length > 0).slice(0, 12);
  if (typeof value !== "string" || !value.trim()) return [];
  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed) ? parsed.filter((page): page is string => typeof page === "string" && page.length > 0).slice(0, 12) : [];
  } catch {
    return [];
  }
}

function readSavedUploadDraft(): Partial<UploadDraft> {
  if (typeof window === "undefined") return {};
  try {
    const saved = JSON.parse(window.localStorage.getItem("cena-upload-draft-v2") || "null") as Partial<UploadDraft> | null;
    if (!saved || typeof saved !== "object") return {};
    return { title: typeof saved.title === "string" ? saved.title : undefined, sourceType: saved.sourceType, externalUrl: typeof saved.externalUrl === "string" ? saved.externalUrl : undefined, album: typeof saved.album === "string" ? saved.album : undefined, genre: typeof saved.genre === "string" ? saved.genre : undefined, city: typeof saved.city === "string" ? saved.city : undefined, description: typeof saved.description === "string" ? saved.description : undefined, releaseType: saved.releaseType, releaseDate: typeof saved.releaseDate === "string" ? saved.releaseDate : undefined, visibility: saved.visibility === "private" ? "private" : "public", creditsNote: typeof saved.creditsNote === "string" ? saved.creditsNote : undefined, rights: Boolean(saved.rights), collectiveId: typeof saved.collectiveId === "number" ? saved.collectiveId : null };
  } catch { return {}; }
}

function InlineSuggestInput({ options, value, onChange, placeholder, ariaLabel, className = "", openOnEmpty = false }: { options: string[]; value: string; onChange: (value: string) => void; placeholder: string; ariaLabel: string; className?: string; openOnEmpty?: boolean }) {
  const [focused, setFocused] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const fold = (item: string) => item.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const query = fold(value.trim());
  const suggestions = options.filter(option => !query || fold(option).includes(query)).slice(0, 8);

  useEffect(() => {
    const close = (event: PointerEvent) => { if (!rootRef.current?.contains(event.target as Node)) setFocused(false); };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, []);

  return <div ref={rootRef} className={`inline-suggest ${className}`}>
    <input value={value} onFocus={() => setFocused(true)} onChange={event => { onChange(event.target.value); setFocused(true); }} onKeyDown={event => { if (event.key === "Escape") { setFocused(false); event.currentTarget.blur(); } }} placeholder={placeholder} aria-label={ariaLabel} autoComplete="off" />
    {focused && (openOnEmpty || query) && suggestions.length > 0 && <div className="inline-suggest-menu" role="listbox" aria-label="Sugestões">
      {suggestions.map(option => <button key={option} type="button" role="option" className="inline-suggest-option" onMouseDown={event => event.preventDefault()} onClick={() => { onChange(option); setFocused(false); }}>{option}</button>)}
    </div>}
  </div>;
}

function BrazilCityPicker({ value, onChange, compact = false }: { value: string; onChange: (value: string) => void; compact?: boolean }) {
  const [cities, setCities] = useState<string[]>(brazilCitiesCache ?? []);
  useEffect(() => {
    if (brazilCitiesCache) return;
    const normalize = (items: Array<{ name?: string; uf?: string } | BrazilCity>) => items.map(item => "nome" in item ? `${item.nome}, ${item.microrregiao?.mesorregiao?.UF?.sigla ?? "BR"}` : `${item.name ?? ""}, ${item.uf ?? "BR"}`).sort((a, b) => a.localeCompare(b, "pt-BR"));
    fetch("/brazil-cities.json")
      .then(response => response.ok ? response.json() as Promise<Array<{ name: string; uf: string }>> : Promise.reject(new Error("catálogo local indisponível")))
      .catch(() => fetch("https://servicodados.ibge.gov.br/api/v1/localidades/municipios").then(response => response.ok ? response.json() as Promise<BrazilCity[]> : Promise.reject(new Error("IBGE indisponível"))))
      .then(items => {
        const names = normalize(items);
        brazilCitiesCache = names;
        setCities(names);
      })
      .catch(() => undefined);
  }, []);
  return <InlineSuggestInput options={cities} value={value} onChange={onChange} placeholder="Escolha sua cidade" ariaLabel="Escolher cidade brasileira" className={compact ? "city-picker-input-wrap" : ""} openOnEmpty />;
}

function rankSceneTracks(tracks: SceneTrack[], preferences: { city?: string | null; favoriteGenres?: string | null; followedArtistIds?: number[]; savedTrackIds?: number[]; recentTrackIds?: number[]; eventArtistIds?: number[] }) {
  const fold = (value: unknown) => String(value ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const city = fold(preferences.city).split(",")[0]?.trim();
  const genres = String(preferences.favoriteGenres ?? "").split(/[,;|]/).map(fold).filter(Boolean);
  const followed = new Set(preferences.followedArtistIds ?? []);
  const saved = new Set(preferences.savedTrackIds ?? []);
  const recent = new Set(preferences.recentTrackIds ?? []);
  return tracks.map((track, index) => {
    const trackCity = fold(track.city).split(",")[0]?.trim();
    const genre = fold(track.genre);
    let score = Math.max(0, 20 - index);
    if (city && trackCity === city) score += 34;
    if (genres.some(item => genre.includes(item) || item.includes(genre))) score += 28;
    if (followed.has(track.artistId)) score += 24;
    if (saved.has(track.id)) score += 10;
    if ((preferences.eventArtistIds ?? []).includes(track.artistId)) score += 12;
    if (recent.has(track.id)) score -= 16;
    return { track, score, reason: followed.has(track.artistId) ? "artista que você segue" : genres.some(item => genre.includes(item) || item.includes(genre)) ? "gênero que combina com você" : city && trackCity === city ? "da sua cidade" : "curadoria da cena" };
  }).sort((a, b) => b.score - a.score).map(item => item.track);
}

function formatTime(seconds: number) {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60).toString().padStart(2, "0");
  return `${mins}:${secs}`;
}

function initials(name: string) {
  return name.split(" ").map(word => word[0]).join("").slice(0, 2).toUpperCase();
}

const releaseLabels: Record<NonNullable<SceneTrack["releaseType"]>, string> = { single: "single", ep: "EP", album: "álbum", demo: "demo", live: "ao vivo", split: "split", compilation: "compilação" };
const profileLabels: Record<NonNullable<SceneArtist["profileType"]>, string> = { solo: "artista", band: "banda", mc: "MC", producer: "produtor", dj: "DJ", collective: "coletivo", label: "selo", venue: "espaço" };
const eventTypeLabels: Record<NonNullable<SceneEvent["eventType"]>, string> = { show: "show", battle: "batalha", cypher: "cypher", cultural_round: "roda cultural", diy_festival: "festival DIY", occupation: "ocupação", zine_fair: "feira de zines", workshop: "oficina", listening_party: "escuta coletiva", release: "lançamento" };
function formatLocalDateTime(value: Date | string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (part: number) => String(part).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function isDetailPath(path: string) {
  return path.startsWith("/eventos/") || path.startsWith("/playlists/") || path.startsWith("/artistas/") || path.startsWith("/faixas/");
}

function viewFromPath(path: string): View {
  if (path === "/buscar") return "search";
  if (path === "/eventos") return "events";
  if (path.startsWith("/eventos/")) return "events";
  if (path === "/biblioteca") return "library";
  if (path.startsWith("/playlists/")) return "library";
  if (path === "/perfil" || path.startsWith("/artistas/")) return "profile";
  if (path.startsWith("/faixas/")) return "search";
  if (path === "/enviar") return "upload";
  return "home";
}

function pathFromView(view: View) {
  return view === "home" ? "/" : `/${view === "search" ? "buscar" : view === "events" ? "eventos" : view === "library" ? "biblioteca" : view === "profile" ? "perfil" : "enviar"}`;
}

function SectionTitle({ eyebrow, title, action, onAction }: { eyebrow?: string; title: string; action?: string; onAction?: () => void }) {
  return (
    <div className="section-title">
      <div>
        {eyebrow && <span className="eyebrow">{eyebrow}</span>}
        <h2>{title}</h2>
      </div>
      {action && <button className="text-button" onClick={onAction}>{action}<ChevronRight size={15} /></button>}
    </div>
  );
}

function EmptyState({ title, message, action, onAction }: { title: string; message: string; action?: string; onAction?: () => void }) {
  return <div className="empty-card"><Search size={22} /><div><strong>{title}</strong><span>{message}</span>{action && onAction && <button className="text-button empty-action" type="button" onClick={onAction}>{action}<ChevronRight size={14} /></button>}</div></div>;
}
function AlertPreferences() {
  const [preferences, setPreferences] = useState({ releases: false, events: false, changes: false, digest: false });
  useEffect(() => {
    try {
      const saved = localStorage.getItem("cena-alert-preferences-v2");
      if (saved) setPreferences(previous => ({ ...previous, ...(JSON.parse(saved) as Partial<typeof previous>) }));
    } catch { /* preferências locais inválidas não impedem o uso do app */ }
  }, []);
  const update = (key: keyof typeof preferences) => setPreferences(previous => {
    const next = { ...previous, [key]: !previous[key] };
    localStorage.setItem("cena-alert-preferences-v2", JSON.stringify(next));
    return next;
  });
  return <section className="composer-card alert-preferences" aria-labelledby="alert-preferences-title"><div className="composer-heading"><div><span className="eyebrow brand-accent">alertas locais</span><h2 id="alert-preferences-title">Seu radar, do seu jeito.</h2><p>Escolha quais avisos da cena você quer receber. Você pode mudar tudo depois.</p></div><Bell size={20} className="admin-notification-icon" /></div><div className="alert-preference-list">{([['releases', 'Novos lançamentos', 'Quando um artista seguido publicar uma faixa.'], ['events', 'Shows na sua cidade', 'Quando surgir um evento na cidade escolhida.'], ['changes', 'Mudanças e cancelamentos', 'Quando uma produção atualizar ou cancelar um evento.'], ['digest', 'Resumo semanal', 'Um digest curto, em vez de avisos a cada atividade.']] as const).map(([key, title, description]) => <label className="alert-preference" key={key}><input type="checkbox" checked={preferences[key]} onChange={() => update(key)} /><span><strong>{title}</strong><small>{description}</small></span></label>)}</div><small className="preference-note">Estas opções começam desativadas e ficam salvas neste dispositivo. A entrega por categoria ainda não está conectada; ativá-las aqui não envia notificações.</small></section>;
}
function AdminNotificationComposer({ onSubmit, isSending }: { onSubmit: (input: { title: string; body: string; href?: string }) => void; isSending: boolean }) {
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [href, setHref] = useState("");
  return <form className="composer-card admin-notification-card" onSubmit={event => { event.preventDefault(); onSubmit({ title, body, href: href || undefined }); setTitle(""); setBody(""); setHref(""); }}>
    <div className="composer-heading"><div><span className="eyebrow brand-accent">administração</span><h2>Avisar a comunidade.</h2><p>Envie um aviso personalizado para todas as contas cadastradas no CENA.</p></div><Send size={20} className="admin-notification-icon" /></div>
    <div className="form-grid"><label>Título<input required minLength={3} maxLength={220} value={title} onChange={event => setTitle(event.target.value)} placeholder="Ex.: Escuta coletiva no sábado" /></label><label>Link opcional<input value={href} onChange={event => setHref(event.target.value)} placeholder="/eventos/123 ou https://..." /></label></div>
    <label>Mensagem<textarea required minLength={3} maxLength={1000} value={body} onChange={event => setBody(event.target.value)} placeholder="Escreva um aviso curto e direto para a cena." /></label>
    <button className="primary-button" type="submit" disabled={isSending}><Send size={15} /> {isSending ? "Enviando..." : "Enviar notificação"}</button>
  </form>;
}

function ModerationQueue({ reports, isLoading, onResolve, onHide, isUpdating }: { reports: ModerationReportItem[]; isLoading: boolean; onResolve: (id: number, status: "reviewed" | "resolved" | "rejected") => void; onHide: (id: number) => void; isUpdating: boolean }) {
  return <section className="composer-card moderation-queue" aria-labelledby="moderation-queue-title">
    <div className="composer-heading"><div><span className="eyebrow brand-accent">segurança da cena</span><h2 id="moderation-queue-title">Fila de moderação.</h2><p>Revise denúncias, registre uma decisão e preserve o contexto para a equipe.</p></div><ShieldCheck size={20} className="admin-notification-icon" /></div>
    {isLoading ? <p className="notification-empty">Carregando denúncias...</p> : reports.length ? <div className="moderation-report-list">{reports.map(report => <article className="moderation-report" key={report.id}><div><strong>{report.targetType} #{report.targetId}</strong><span>{report.reason} · por {report.reporterName || "pessoa da comunidade"}</span>{report.details && <small>{report.details}</small>}<small>Status: {report.status}</small></div><div className="moderation-actions"><button className="ghost-button" type="button" disabled={isUpdating} onClick={() => onResolve(report.id, "reviewed")}>Em revisão</button><button className="primary-button" type="button" disabled={isUpdating} onClick={() => onResolve(report.id, "resolved")}>Resolver</button>{(report.targetType === "track" || report.targetType === "event") && <button className="ghost-button" type="button" disabled={isUpdating} onClick={() => onHide(report.id)}>Ocultar conteúdo</button>}<button className="text-button" type="button" disabled={isUpdating} onClick={() => onResolve(report.id, "rejected")}>Rejeitar</button></div></article>)}</div> : <p className="notification-empty">Nenhuma denúncia aberta no momento.</p>}
  </section>;
}
function InviteConfirmation({ preview, isSaving, onAccept, onClose }: { preview: { collectiveName: string; collectiveHandle: string; inviterName: string | null; permission: string; expiresAt: Date | string }; isSaving: boolean; onAccept: () => void; onClose: () => void }) {
  return <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="invite-confirm-title"><div className="small-modal invite-confirm-modal"><span className="eyebrow lavender">convite para coletivo</span><h2 id="invite-confirm-title">Você foi chamado para a cena.</h2><p><strong>{preview.collectiveName}</strong> <span>@{preview.collectiveHandle}</span> convidou você{preview.inviterName ? ` por ${preview.inviterName}` : ""}.</p><div className="invite-confirm-details"><span>Permissão concedida</span><strong>{preview.permission}</strong><span>Válido até</span><strong>{new Date(preview.expiresAt).toLocaleDateString("pt-BR")}</strong></div><p>Ao aceitar, seu perfil artístico ficará vinculado ao coletivo com essa permissão. Você poderá sair ou ter o acesso alterado depois.</p><div className="modal-actions"><button className="ghost-button" type="button" disabled={isSaving} onClick={onClose}>Agora não</button><button className="primary-button" type="button" disabled={isSaving} onClick={onAccept}>{isSaving ? "Aceitando..." : "Aceitar convite"}</button></div></div></div>;
}
function PendingCollectiveInvites({ invites, isLoading, onAccept, onDecline, isSaving }: { invites: Array<{ id: number; collectiveName: string; collectiveHandle: string; inviterName: string | null; permission: string; expiresAt: Date | string }>; isLoading: boolean; onAccept: (id: number) => void; onDecline: (id: number) => void; isSaving: boolean }) {
  if (isLoading || !invites.length) return null;
  return <section className="composer-card pending-invites-card"><div className="composer-heading"><div><span className="eyebrow lavender">convites pendentes</span><h2>Você foi chamado para a cena.</h2><p>Confira o coletivo e a permissão antes de entrar.</p></div><Users size={20} /></div><div className="pending-invite-list">{invites.map(invite => <div className="pending-invite" key={invite.id}><div><strong>{invite.collectiveName}</strong><span>@{invite.collectiveHandle} · por {invite.inviterName || "um projeto da cena"}</span><small>Permissão: {invite.permission} · expira em {new Date(invite.expiresAt).toLocaleDateString("pt-BR")}</small></div><div><button className="primary-button" type="button" disabled={isSaving} onClick={() => onAccept(invite.id)}>Aceitar</button><button className="text-button" type="button" disabled={isSaving} onClick={() => onDecline(invite.id)}>Recusar</button></div></div>)}</div></section>;
}
function CollectiveStudio({ collectives, selectedId, onSelect, members, isLoading, onUpdate, onRemove, onInvite, inviteLink, isSaving }: { collectives: Array<{ id: number; name: string; permission: string | null }>; selectedId: number | null; onSelect: (id: number) => void; members: Array<{ artistId: number; name: string; handle: string; permission: string; memberRole: string | null }>; isLoading: boolean; onUpdate: (artistId: number, permission: "editor" | "agenda" | "member") => void; onRemove: (artistId: number) => void; onInvite: (permission: "editor" | "agenda" | "member", email?: string) => void; inviteLink: string; isSaving: boolean }) {
  if (!collectives.length) return null;
  return <section className="composer-card collective-studio-card"><div className="composer-heading"><div><span className="eyebrow brand-accent">gestão compartilhada</span><h2>Seu coletivo.</h2><p>Organize quem publica, agenda e representa o projeto.</p></div><Users size={20} className="admin-notification-icon" /></div><label>Projeto<select value={selectedId ?? ""} onChange={event => onSelect(Number(event.target.value))}>{collectives.map(collective => <option key={collective.id} value={collective.id}>{collective.name} · {collective.permission}</option>)}</select></label><div className="collective-invite-row"><input id="collective-invite-email" type="email" placeholder="E-mail (opcional)" /><select id="collective-invite-permission" defaultValue="member"><option value="editor">Convidar como editor</option><option value="agenda">Convidar para agenda</option><option value="member">Convidar como membro</option></select><button className="ghost-button" type="button" disabled={isSaving || !selectedId} onClick={() => { const select = document.getElementById("collective-invite-permission") as HTMLSelectElement | null; onInvite((select?.value || "member") as "editor" | "agenda" | "member", (document.getElementById("collective-invite-email") as HTMLInputElement | null)?.value || undefined); }}>Gerar convite</button></div>{inviteLink && <div className="collective-invite-link"><input readOnly value={inviteLink} onFocus={event => event.currentTarget.select()} /><button className="text-button" type="button" onClick={() => { void navigator.clipboard?.writeText(inviteLink); toast.success("Convite copiado."); }}>Copiar</button><small>Válido por 7 dias e para um único aceite.</small></div>}{isLoading ? <p className="notification-empty">Carregando integrantes...</p> : members.length ? <div className="collective-member-list">{members.map(member => <div className="collective-member" key={member.artistId}><div><strong>{member.name}</strong><span>{member.handle}{member.memberRole ? ` · ${member.memberRole}` : ""}</span></div><select value={member.permission} disabled={isSaving} onChange={event => onUpdate(member.artistId, event.target.value as "editor" | "agenda" | "member")}><option value="editor">Editor</option><option value="agenda">Agenda</option><option value="member">Membro</option></select><button className="text-button" type="button" disabled={isSaving} onClick={() => onRemove(member.artistId)}>Remover</button></div>)}</div> : <p className="notification-empty">Nenhum artista vinculado ainda.</p>}</section>;
}
function AuditHistory({ logs, isLoading }: { logs: AuditLogItem[]; isLoading: boolean }) {
  return <section className="composer-card audit-history" aria-labelledby="audit-history-title"><div className="composer-heading"><div><span className="eyebrow brand-accent">prestação de contas</span><h2 id="audit-history-title">Histórico da equipe.</h2><p>Registro recente de publicações e decisões administrativas.</p></div><ShieldCheck size={20} className="admin-notification-icon" /></div>{isLoading ? <p className="notification-empty">Carregando histórico...</p> : logs.length ? <div className="audit-list">{logs.map(log => <div className="audit-item" key={log.id}><strong>{log.action}</strong><span>{log.targetType}{log.targetId ? ` #${log.targetId}` : ""} · {log.actorName || "conta administrativa"}</span><small>{new Date(log.createdAt).toLocaleString("pt-BR")}</small></div>)}</div> : <p className="notification-empty">Nenhuma atividade registrada ainda.</p>}</section>;
}
function TrackRow({ track, active, playing, onPlay, onShare, saved, onSave, onAdd, onQueue }: { track: SceneTrack; active: boolean; playing: boolean; onPlay: () => void; onShare: () => void; saved?: boolean; onSave?: () => void; onAdd?: () => void; onQueue?: () => void }) {
  const [showActionMenu, setShowActionMenu] = useState(false);
  const actionToggleRef = useRef<HTMLButtonElement>(null);
  const sourceLabel = track.sourceType && track.sourceType !== "upload" ? { spotify: "Spotify", youtube: "YouTube", bandcamp: "Bandcamp", soundcloud: "SoundCloud" }[track.sourceType] : null;
  return (
    <article className={`track-row ${active ? "is-active" : ""}`}>
      <button className="track-art" style={{ "--accent": track.accent } as CSSProperties} onClick={onPlay} aria-label={`Tocar ${track.title}`}>
        <img src={track.cover} alt={`Capa de ${track.title}, ${track.artist}`} onError={event => { event.currentTarget.onerror = null; event.currentTarget.src = "/assets/cover-abstract.jpg"; }} />
        <span className="track-art-overlay">{active && playing ? <Pause size={16} /> : <Play size={16} fill="currentColor" />}</span>
      </button>
      <button className="track-copy" type="button" onClick={onPlay}>
        <strong>{track.title}</strong>
        <span>{track.artist} · {track.genre}</span>
        {track.releaseType && <small className="track-format">{sourceLabel ? `via ${sourceLabel} · ` : ""}{releaseLabels[track.releaseType]}{track.creditsNote ? ` · ${track.creditsNote.split(" · ")[0]}` : ""}</small>}
      </button>
      <span className="track-city"><MapPin size={12} />{track.city}</span>
      <span className="track-duration">{formatTime(track.duration)}</span>
      <div className="track-actions">
        {onQueue && <button type="button" className="icon-button quiet track-desktop-action" onClick={onQueue} aria-label={`Adicionar ${track.title} à fila`}><ListMusic size={16} /></button>}
        {onAdd && <button type="button" className="icon-button quiet track-desktop-action" onClick={onAdd} aria-label={`Adicionar ${track.title} a uma playlist`}><Plus size={16} /></button>}
        {onSave && <button type="button" className={`icon-button quiet track-desktop-action ${saved ? "is-saved" : ""}`} onClick={onSave} aria-label={saved ? `Remover ${track.title} das faixas salvas` : `Salvar ${track.title}`} aria-pressed={saved}><Bookmark size={16} fill={saved ? "currentColor" : "none"} /></button>}
        <button type="button" className="icon-button quiet track-desktop-action" onClick={onShare} aria-label={`Compartilhar ${track.title}`}><Share2 size={16} /></button>
        <button type="button" className="icon-button quiet track-actions-toggle" onClick={() => setShowActionMenu(value => !value)} aria-label={`Mais ações para ${track.title}`} aria-expanded={showActionMenu} aria-controls={`track-actions-${track.id}`} ref={actionToggleRef}><MoreHorizontal size={18} /></button>
      </div>
      {showActionMenu && <div className="track-action-menu" id={`track-actions-${track.id}`} role="group" aria-label={`Ações para ${track.title}`} onKeyDown={event => { if (event.key === "Escape") { setShowActionMenu(false); actionToggleRef.current?.focus(); } }}>
        {onQueue && <button type="button" onClick={() => { onQueue(); setShowActionMenu(false); }}><ListMusic size={16} /> Adicionar à fila</button>}
        {onAdd && <button type="button" onClick={() => { onAdd(); setShowActionMenu(false); }}><Plus size={16} /> Adicionar à playlist</button>}
        {onSave && <button type="button" onClick={() => { onSave(); setShowActionMenu(false); }} aria-pressed={saved}>{saved ? <Bookmark size={16} fill="currentColor" /> : <Bookmark size={16} />} {saved ? "Remover das salvas" : "Salvar faixa"}</button>}
        <button type="button" onClick={() => { onShare(); setShowActionMenu(false); }}><Share2 size={16} /> Compartilhar</button>
      </div>}
    </article>
  );
}

function ArtistCard({ artist, onOpen, followed, onFollow }: { artist: SceneArtist; onOpen: () => void; followed: boolean; onFollow: () => void }) {
  return (
    <article className="artist-card" style={{ "--accent": artist.accent } as CSSProperties}>
      <button className="artist-image" onClick={onOpen} aria-label={`Abrir perfil de ${artist.name}`}><img src={artist.image} alt={`Imagem de ${artist.name}`} onError={event => { event.currentTarget.onerror = null; event.currentTarget.src = "/assets/cover-abstract.jpg"; }} /><span>{initials(artist.name)}</span></button>
      <div className="artist-card-body">
        <div><span className="card-kicker">{artist.genre}</span><h3>{artist.name}</h3><p>{artist.city}</p></div>
        <button className={`follow-button ${followed ? "is-followed" : ""}`} onClick={onFollow}>{followed ? <Check size={14} /> : <Plus size={14} />} {followed ? "Seguindo" : "Seguir"}</button>
      </div>
    </article>
  );
}

function addEventToCalendar(event: SceneEvent) {
  const start = event.isoDate ? new Date(event.isoDate) : new Date();
  const end = new Date(start.getTime() + 90 * 60 * 1000);
  const format = (value: Date) => value.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
  const ics = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//CENA//Agenda local//PT-BR", "BEGIN:VEVENT", `UID:cena-event-${event.id}@cena`, `DTSTAMP:${format(new Date())}`, `DTSTART:${format(start)}`, `DTEND:${format(end)}`, `SUMMARY:${event.title.replace(/[,;\n]/g, " ")}`, `LOCATION:${event.place}, ${event.city}`, `DESCRIPTION:${event.description.replace(/[,;\n]/g, " ")}`, "END:VEVENT", "END:VCALENDAR"].join("\r\n");
  const url = URL.createObjectURL(new Blob([ics], { type: "text/calendar;charset=utf-8" }));
  const link = document.createElement("a"); link.href = url; link.download = `cena-${event.id}.ics`; link.click(); URL.revokeObjectURL(url);
}

function EventCard({ event, interested, onInterest, onShare, onOpenArtist }: { event: SceneEvent; interested: boolean; onInterest: () => void; onShare: (path?: string) => void; onOpenArtist: () => void }) {
  return (
    <article className={`event-card event-${event.color}`}>
      <div className="event-date"><strong>{event.day}</strong><span>{event.month}</span></div>
      <div className="event-main">
        <div className="event-meta"><span><Clock3 size={13} /> {event.time}</span><span><MapPin size={13} /> {event.city}</span>{event.eventType && <span className="event-type-badge">{eventTypeLabels[event.eventType]}</span>}{event.admissionType && <span>{event.admissionType === "free" ? "gratuito" : event.admissionType === "contribution" ? "contribuição" : "ingresso"}</span>}</div>
        <h3>{event.title}</h3>
        <span className="event-place">{event.place}</span>
        <p>{event.description}</p>{(event.safeSpace || event.accessibility || event.ageRating) && <div className="event-context">{event.safeSpace && <span><ShieldCheck size={13} /> espaço seguro</span>}{event.accessibility && <span>{event.accessibility}</span>}{event.ageRating && <span>{event.ageRating}</span>}</div>}
        {event.ticketUrl && <a className="event-place" href={event.ticketUrl} target="_blank" rel="noreferrer">Ingressos <Ticket size={12} /></a>}
        <div className="event-actions"><button className={`interest-button ${interested ? "is-interested" : ""}`} onClick={onInterest}>{interested ? <Check size={15} /> : <Heart size={15} />} {interested ? "Você vai" : "Tenho interesse"}</button><button className="icon-button quiet" onClick={() => addEventToCalendar(event)} aria-label="Adicionar evento ao calendário"><CalendarDays size={16} /></button><button className="icon-button quiet" onClick={() => onShare()} aria-label="Compartilhar evento"><Share2 size={16} /></button></div>
      </div>
      <Ticket size={18} className="event-ticket" />
    </article>
  );
}

function RecentListeningSection({ tracks, onPlay }: { tracks: SceneTrack[]; onPlay: (track: SceneTrack) => void }) {
  if (!tracks.length) return null;
  return (
    <section className="content-section recent-listening-section" aria-label="Ouvidos recentemente">
      <SectionTitle eyebrow="da sua biblioteca" title="Ouvidos recentemente" />
      <div className="recent-listening-grid">
        {tracks.slice(0, 4).map(track => (
          <button className="recent-listening-card" type="button" key={track.id} onClick={() => onPlay(track)} aria-label={`Tocar ${track.title} de ${track.artist}`}>
            <span className="recent-listening-cover"><img src={track.cover} alt="" loading="lazy" /><span className="recent-listening-play"><Play size={16} fill="currentColor" /></span></span>
            <span className="recent-listening-copy">
              <strong>{track.title}</strong>
              <small>{track.artist}</small>
              {track.album?.trim() && <em>Álbum · {track.album}</em>}
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}

function HomeView({ content, discoveryMeta, recentTracks, searchTerm, setSearchTerm, activeGenre, setActiveGenre, activeCity, setActiveCity, onPlay, onOpenArtist, followed, onFollow, interested, onInterest, onShare, savedTracks, onSaveTrack, onAddToPlaylist, onQueueTrack, setView, personalization }: { content: typeof fallbackContent; discoveryMeta?: { scopeLabel?: string; fallbackKind?: string }; recentTracks: SceneTrack[]; searchTerm: string; setSearchTerm: (term: string) => void; activeGenre: string; setActiveGenre: (genre: string) => void; activeCity: string; setActiveCity: (city: string) => void; onPlay: (track: SceneTrack) => void; onOpenArtist: (artist: SceneArtist) => void; followed: number[]; onFollow: (id: number) => void; interested: number[]; onInterest: (id: number) => void; onShare: (label: string, path?: string) => void; savedTracks: number[]; onSaveTrack: (id: number) => void; onAddToPlaylist: (id: number) => void; onQueueTrack: (id: number) => void; setView: (view: View) => void; personalization: { city?: string | null; favoriteGenres?: string | null; recentTrackIds: number[]; interestedEventIds: number[]; eventArtistIds: number[]; isAuthenticated: boolean } }) {
  const interestedArtistIds = content.events.filter(event => personalization.interestedEventIds.includes(event.id)).map(event => event.artistId);
  const recommendedTracks = rankSceneTracks(content.tracks, { ...personalization, followedArtistIds: followed, savedTrackIds: savedTracks, eventArtistIds: interestedArtistIds });
  const playableTrack = recommendedTracks.find(track => Boolean(track.audioUrl));
  const recommendationLabel = personalization.isAuthenticated && (personalization.favoriteGenres || followed.length || savedTracks.length || personalization.recentTrackIds.length) ? "ordenação automática + seu radar" : "seleção do catálogo local";
  const heroSuggestions = Array.from(new Set([...content.artists.map(artist => artist.name), ...content.tracks.map(track => track.title), ...content.events.map(event => event.title), ...content.events.map(event => event.city), ...content.genres])).filter(Boolean).slice(0, 24);
  return (
    <div className="page home-page">
      <section className="hero-block">
        <div className="hero-copy"><span className="eyebrow brand-accent"><Radio size={13} /> {activeCity ? `AO VIVO EM ${activeCity.toUpperCase()}` : "ESCOLHA SUA CIDADE"}</span><h1>A cidade tem<br /><em>som novo.</em></h1><p>Descubra faixas, artistas e shows feitos por quem vive a cena local.</p><form className="hero-search" role="search" onSubmit={event => { event.preventDefault(); setView("search"); }}><Search size={19} aria-hidden="true" /><InlineSuggestInput options={heroSuggestions} value={searchTerm} onChange={setSearchTerm} placeholder="Faixa, artista, evento ou cidade" ariaLabel="Buscar faixa, artista, evento ou cidade" className="hero-search-input" /><button className="primary-button" type="submit">Buscar</button></form><div className="hero-actions">{playableTrack && <button className="primary-button" onClick={() => onPlay(playableTrack)}><Play size={16} fill="currentColor" /> Ouvir agora</button>}<button className="ghost-button" onClick={() => setView("events")}>Ver agenda <ChevronRight size={16} /></button></div><div className="hero-stats" aria-label="Resumo da cena"><span><strong>{content.tracks.length}</strong> faixas</span><span><strong>{content.artists.length}</strong> projetos</span><span><strong>{content.events.length}</strong> encontros</span></div></div>
        <div className="hero-art"><img src="/assets/live-crowd.jpg" alt="Público reunido em um show da cena local" /><div className="hero-art-wash" /><div className="hero-orb orb-one" /><div className="hero-orb orb-two" /><div className="hero-stamp"><span>escute<br />perto</span><Disc3 size={26} /></div><div className="hero-ticker"><span>• CENA LOCAL</span><span>• {activeCity ? activeCity.toUpperCase() : "BRASIL"}</span><span>• SEM ANÚNCIOS</span></div></div>
      </section>

      <section id="creator-support-card" className="creator-support-card" aria-labelledby="creator-support-title">
        <div className="creator-support-copy">
          <span className="eyebrow brand-accent"><Heart size={13} /> apoio independente</span>
          <h2 id="creator-support-title">Ajude a manter o CENA vivo.</h2>
          <p>O CENA é independente. O apoio voluntário ajuda a manter a plataforma; para apoiar artistas, acesse os canais de contribuição nos perfis públicos.</p>
          <button className="text-button creator-support-artists-link" type="button" onClick={() => setView("search")}>Descobrir artistas e apoiar seus projetos <ChevronRight size={14} /></button>
        </div>
        <div className="creator-support-actions" aria-label="Formas de apoiar o CENA">
          {CENA_CREATOR_SUPPORT.pixKey ? <button className="primary-button" type="button" onClick={() => { void navigator.clipboard?.writeText(CENA_CREATOR_SUPPORT.pixKey); toast.success(`Chave Pix de ${CENA_CREATOR_SUPPORT.pixHolder || "apoio ao CENA"} copiada.`); }}>Apoiar via Pix <ArrowUpRight size={14} /></button> : <button className="primary-button" type="button" disabled title="A chave Pix será ativada quando o destino oficial estiver definido.">Pix · em preparação</button>}
          {CENA_CREATOR_SUPPORT.campaignUrl ? <a className="ghost-button" href={CENA_CREATOR_SUPPORT.campaignUrl} target="_blank" rel="noreferrer">Apoia.se / vaquinha <ArrowUpRight size={14} /></a> : <button className="ghost-button" type="button" disabled title="O link da campanha será ativado quando estiver disponível.">Apoia.se / vaquinha · em preparação</button>}
        </div>
      </section>

      <RecentListeningSection tracks={recentTracks} onPlay={onPlay} />

      <section className="content-section">
        <SectionTitle eyebrow="descoberta regional" title={activeCity ? `Em alta em ${displayCity(activeCity)}` : "Descubra a cena"} action="Ver tudo" onAction={() => setView("search")} />
        <div className="filter-row"><label className="city-chip"><MapPin size={14} /><BrazilCityPicker value={activeCity} onChange={setActiveCity} compact /><ChevronRight size={14} /></label><div className="genre-filters">{content.genres.map(genre => <button key={genre} className={activeGenre === genre ? "active" : ""} onClick={() => setActiveGenre(genre)}>{genre}</button>)}</div></div>
        {discoveryMeta?.scopeLabel && content.source !== "unavailable" && <p className="discovery-scope-note" aria-live="polite">{discoveryMeta.fallbackKind === "nearby" ? "Ampliamos a descoberta por proximidade: " : discoveryMeta.fallbackKind === "most_heard" || discoveryMeta.fallbackKind === "new_releases" ? "Complemento nacional com catálogo real: " : "Escopo: "}{discoveryMeta.scopeLabel}</p>}
        {content.source !== "seed" && !content.tracks.length && !content.artists.length && !content.events.length && <div className="empty-card city-empty-card"><MapPin size={22} /><strong>{content.source === "unavailable" ? "Não conseguimos carregar essa cena agora." : activeCity ? `Ainda não há catálogo em ${activeCity}.` : "Escolha por onde começar."}</strong><span>{content.source === "unavailable" ? "O serviço de descoberta está temporariamente indisponível. Tente novamente antes de concluir que a cidade está vazia." : activeCity ? `Ainda não há conteúdo publicado em ${activeCity}. Você pode explorar outra cidade ou voltar depois.` : "Busque por uma cidade ou selecione uma no filtro. Não mostramos uma cidade por padrão."}</span>{content.source === "unavailable" ? <button className="text-button empty-action" type="button" onClick={() => window.location.reload()}>Tentar novamente <ChevronRight size={14} /></button> : <button className="text-button empty-action" type="button" onClick={() => setView("search")}>{activeCity ? "Explorar outra cidade" : "Escolher cidade"} <ChevronRight size={14} /></button>}</div>}
        {content.source !== "unavailable" && content.tracks.length > 0 && <div className="track-list">{recommendedTracks.slice(0, 4).map((track, index) => <TrackRow key={track.id} track={track} active={index === 0} playing={false} onPlay={() => onPlay(track)} onShare={() => onShare(`Faixa ${track.title}`, `/faixas/${track.id}`)} saved={savedTracks.includes(track.id)} onSave={() => onSaveTrack(track.id)} onAdd={() => onAddToPlaylist(track.id)} onQueue={() => onQueueTrack(track.id)} />)}</div>}{content.source !== "unavailable" && content.tracks.length === 0 && (content.artists.length > 0 || content.events.length > 0) && <EmptyState title={activeCity ? `Sem faixas em ${activeCity} por enquanto.` : "Nenhuma faixa encontrada."} message="Ainda há outros caminhos na cena: confira artistas e eventos, ou ajuste sua busca." action="Buscar na cena" onAction={() => setView("search")} />}
      </section>

{content.tracks.length > 1 && <section className="content-section recommendation-section"><SectionTitle eyebrow={recommendationLabel} title="Descoberta com contexto" /><p className="section-lede">{personalization.isAuthenticated ? "A ordem combina sua cidade, gêneros, artistas seguidos, faixas salvas e histórico — sem esconder o restante da cena." : activeCity ? `Estas faixas fazem parte do catálogo de ${activeCity}. Entre para ativar uma ordenação baseada no seu radar.` : "Estas faixas fazem parte do catálogo local. Escolha uma cidade para filtrar a descoberta."}</p><div className="recommendation-grid">{recommendedTracks.slice(1, 4).map(track => <article className="recommendation-card" key={track.id}><img src={track.cover} alt={`Capa de ${track.title}, ${track.artist}`} onError={event => { event.currentTarget.onerror = null; event.currentTarget.src = "/assets/cover-abstract.jpg"; }} /><div><span className="card-kicker">{track.releaseType ? releaseLabels[track.releaseType] : "novo"} · {track.city}</span><h3>{track.title}</h3><p>{track.artist} · {track.genre}</p><button className="ghost-button" onClick={() => onPlay(track)}>Ouvir faixa local <Play size={14} /></button></div></article>)}</div></section>}
      <section className="collective-banner"><div className="collective-banner-copy"><span className="eyebrow brand-accent"><Users size={14} /> cena em movimento</span><h2>Não é só ouvir.<br /><em>É fazer circular.</em></h2><p>Compilações, selos, palcos, zines e pessoas que dividem equipamento para a cena continuar de pé.</p></div><div className="collective-pills"><span><strong>01</strong> coletivos e selos</span><span><strong>02</strong> créditos visíveis</span><span><strong>03</strong> apoio direto</span><span><strong>04</strong> espaço seguro</span></div></section>

      {content.artists.length > 0 && <section className="content-section split-section"><div className="split-main"><SectionTitle eyebrow="gente que faz" title="Artistas da cena" action="Conhecer artistas" onAction={() => setView("search")} /><div className="artist-strip">{content.artists.map(artist => <ArtistCard key={artist.id} artist={artist} onOpen={() => onOpenArtist(artist)} followed={followed.includes(artist.id)} onFollow={() => onFollow(artist.id)} />)}</div></div><div className="quote-card"><Sparkles size={18} /><p>Descubra quem faz som perto de você — começando pela cidade que você escolher.</p></div></section>}

<section className="content-section"><SectionTitle eyebrow="chegue antes do refrão" title={activeCity ? `Agenda em ${displayCity(activeCity)}` : "Próximos encontros"} action="Abrir agenda" onAction={() => setView("events")} />{content.source === "unavailable" ? <EmptyState title="A agenda está temporariamente indisponível." message="Não foi possível consultar os eventos agora; isso não significa que sua cidade esteja sem encontros." action="Tentar novamente" onAction={() => window.location.reload()} /> : content.events.length ? <div className="event-list">{content.events.slice(0, 3).map(event => <EventCard key={event.id} event={event} interested={interested.includes(event.id)} onInterest={() => onInterest(event.id)} onShare={() => onShare(`Evento ${event.title}`, `/eventos/${event.id}`)} onOpenArtist={() => setView("events")} />)}</div> : <EmptyState title={activeCity ? `Ainda não há eventos em ${activeCity}.` : "Escolha uma cidade para ver a agenda."} message={activeCity ? "Não encontramos encontros publicados para essa cidade agora." : "A agenda é organizada por região. Você pode escolher uma cidade no filtro ou pesquisá-la."} action={activeCity ? "Abrir agenda" : "Escolher cidade"} onAction={() => setView(activeCity ? "events" : "search")} />}</section>
    </div>
  );
}

function SearchView({ content, activeCity, setActiveCity, searchTerm, setSearchTerm, activeGenre, setActiveGenre, onPlay, onOpenArtist, followed, onFollow, interested, onInterest, onShare, savedTracks, onSaveTrack, onAddToPlaylist, onQueueTrack }: { content: typeof fallbackContent; activeCity: string; setActiveCity: (city: string) => void; searchTerm: string; setSearchTerm: (term: string) => void; activeGenre: string; setActiveGenre: (genre: string) => void; onPlay: (track: SceneTrack) => void; onOpenArtist: (artist: SceneArtist) => void; followed: number[]; onFollow: (id: number) => void; interested: number[]; onInterest: (id: number) => void; onShare: (label: string, path?: string) => void; savedTracks: number[]; onSaveTrack: (id: number) => void; onAddToPlaylist: (id: number) => void; onQueueTrack: (id: number) => void }) {
  const foldText = (value: unknown) => String(value ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const term = foldText(searchTerm.trim());
  const allTracks = content.tracks.filter(track => (activeGenre === "Tudo" || track.genre === activeGenre) && (!term || [track.title, track.artist, track.genre, track.city, track.releaseType, track.creditsNote].filter(Boolean).some(value => foldText(value).includes(term))));
  const allArtists = content.artists.filter(artist => !term || [artist.name, artist.handle, artist.genre, artist.city, artist.profileType, artist.bio, artist.manifesto].filter(Boolean).some(value => foldText(value).includes(term)));
  const allEvents = content.events.filter(event => !term || [event.title, event.place, event.city, event.description, event.eventType].filter(Boolean).some(value => foldText(value).includes(term)));
  const tracks = allTracks.slice(0, 50);
  const artists = allArtists.slice(0, 50);
  const events = allEvents.slice(0, 50);
  const resultLimitMessage = allTracks.length > 50 || allArtists.length > 50 || allEvents.length > 50 ? "Mostrando até 50 resultados por tipo. Refine sua busca para ver resultados mais específicos." : null;
  const searchSuggestions = Array.from(new Set([...content.artists.map(artist => artist.name), ...content.tracks.map(track => track.title), ...content.tracks.map(track => track.artist), ...content.genres, ...content.events.map(event => event.city)])).filter(Boolean).slice(0, 24);
  if (content.source === "unavailable") return <div className="page"><div className="page-intro"><span className="eyebrow">serviço temporariamente indisponível</span><h1>A busca volta já.</h1><p>Não foi possível consultar o catálogo{activeCity ? ` de ${activeCity}` : ""} agora. Seus filtros continuam disponíveis quando o serviço retornar.</p></div><div className="empty-card city-empty-card"><MapPin size={22} /><strong>Não confunda isso com uma cidade vazia.</strong><span>O catálogo e a agenda estão temporariamente indisponíveis.</span><button className="text-button empty-action" type="button" onClick={() => window.location.reload()}>Tentar novamente <ChevronRight size={14} /></button></div></div>;
  return <div className="page"><div className="page-intro"><span className="eyebrow">explorar</span>{resultLimitMessage && <small>{resultLimitMessage}</small>}<h1>Buscar na cena.</h1><p>Artistas, faixas, gêneros, coletivos, eventos e cidades. {activeCity ? `A cidade ativa é ${activeCity}.` : "Escolha uma cidade ou pesquise pelo Brasil."}</p></div><div className="search-box"><Search size={20} /><InlineSuggestInput options={searchSuggestions} value={searchTerm} onChange={setSearchTerm} placeholder="Busque por artista, faixa, selo, gênero, venue ou cidade" ariaLabel="Buscar na cena por artista, faixa, selo, gênero, venue ou cidade" className="search-suggest-input" />{searchTerm && <button className="icon-button quiet" type="button" aria-label="Limpar busca" onClick={() => setSearchTerm("")}><X size={16} /></button>}</div><div className="filter-row search-filters"><label className="city-chip"><MapPin size={14} /><BrazilCityPicker value={activeCity} onChange={setActiveCity} compact /></label><div className="genre-filters">{content.genres.map(genre => <button key={genre} className={activeGenre === genre ? "active" : ""} onClick={() => setActiveGenre(genre)}>{genre}</button>)}</div></div><section className="content-section"><SectionTitle title={`Faixas ${searchTerm ? `para “${searchTerm}”` : "em destaque"}`} />{tracks.length ? <div className="track-list">{tracks.map(track => <TrackRow key={track.id} track={track} active={false} playing={false} onPlay={() => onPlay(track)} onShare={() => onShare(`Faixa ${track.title}`, `/faixas/${track.id}`)} saved={savedTracks.includes(track.id)} onSave={() => onSaveTrack(track.id)} onAdd={() => onAddToPlaylist(track.id)} onQueue={() => onQueueTrack(track.id)} />)}</div> : <EmptyState title="Nenhuma faixa encontrada." message={`Tente outro termo ou escolha outra cidade. A busca está filtrada em ${activeCity}.`} action="Limpar filtros" onAction={() => { setSearchTerm(""); setActiveGenre("Tudo"); }} />}</section><section className="content-section"><SectionTitle title="Artistas, bandas e coletivos" />{artists.length ? <div className="artist-strip">{artists.map(artist => <ArtistCard key={artist.id} artist={artist} onOpen={() => onOpenArtist(artist)} followed={followed.includes(artist.id)} onFollow={() => onFollow(artist.id)} />)}</div> : <EmptyState title="Nenhum projeto encontrado." message="Ainda não há esse projeto no radar da sua cidade." />}</section><section className="content-section"><SectionTitle eyebrow="agenda da cidade" title={searchTerm ? `Eventos para “${searchTerm}”` : "Próximos encontros"} />{events.length ? <div className="event-list event-page-list">{events.map(event => <EventCard key={event.id} event={event} interested={interested.includes(event.id)} onInterest={() => onInterest(event.id)} onShare={() => onShare(`Evento ${event.title}`, `/eventos/${event.id}`)} onOpenArtist={() => undefined} />)}</div> : <EmptyState title="Nenhum evento encontrado." message={`A agenda de ${activeCity} ainda não tem esse resultado. Tente outro termo ou abra a agenda completa.`} />}</section></div>;
}

function EventsView({ content, activeCity, interested, onInterest, onShare, onCreateEvent, isArtist, managedEvents, onCancelEvent, onUpdateEvent, collectives }: { content: typeof fallbackContent; activeCity: string; interested: number[]; onInterest: (id: number) => void; onShare: (label: string, path?: string) => void; onCreateEvent: (draft: { name: string; venue: string; city: string; eventDate: string; collectiveId?: number | null; eventType: NonNullable<SceneEvent["eventType"]>; admissionType: NonNullable<SceneEvent["admissionType"]>; description: string; program: string; accessibility: string; safeSpace: boolean; ageRating: string; ticketUrl?: string }) => Promise<boolean>; isArtist: boolean; managedEvents?: Array<{ id: number; name: string; venue: string; city: string; eventDate: Date; description: string | null; ticketUrl: string | null; eventType?: NonNullable<SceneEvent["eventType"]>; admissionType?: NonNullable<SceneEvent["admissionType"]>; program?: string | null; accessibility?: string | null; safeSpace?: boolean; ageRating?: string | null }>; onCancelEvent: (id: number) => void; onUpdateEvent: (draft: { id: number; name: string; venue: string; city: string; eventDate: string; eventType: NonNullable<SceneEvent["eventType"]>; admissionType: NonNullable<SceneEvent["admissionType"]>; description: string; program: string; accessibility: string; safeSpace: boolean; ageRating: string; ticketUrl?: string }) => Promise<boolean>; collectives: Array<{ id: number; name: string; permission: string | null }> }) {
  const [showComposer, setShowComposer] = useState(false);
  const [dateFilter, setDateFilter] = useState("all");
  const [cityFilter, setCityFilter] = useState(activeCity || "Todas");
  const [draft, setDraft] = useState({ name: "", venue: "", city: "", eventDate: "", collectiveId: null as number | null, eventType: "show" as NonNullable<SceneEvent["eventType"]>, admissionType: "ticket" as NonNullable<SceneEvent["admissionType"]>, description: "", program: "", accessibility: "", safeSpace: false, ageRating: "", ticketUrl: "" });
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editDraft, setEditDraft] = useState({ name: "", venue: "", city: "", eventDate: "", eventType: "show" as NonNullable<SceneEvent["eventType"]>, admissionType: "ticket" as NonNullable<SceneEvent["admissionType"]>, description: "", program: "", accessibility: "", safeSpace: false, ageRating: "", ticketUrl: "" });
  const cities = ["Todas", ...Array.from(new Set([activeCity, ...content.events.map(event => event.city)].filter(Boolean)))];
  const filteredEvents = content.events.filter(event => {
    if (cityFilter !== "Todas" && event.city !== cityFilter) return false;
    if (dateFilter === "all" || !event.isoDate) return true;
    const days = (new Date(event.isoDate).getTime() - Date.now()) / 86_400_000;
    return days >= -1 && days <= Number(dateFilter);
  });
  if (content.source === "unavailable") return <div className="page"><div className="page-intro"><span className="eyebrow">agenda local</span><h1>A agenda volta já.</h1><p>Não foi possível consultar os eventos de sua região agora.</p></div><div className="empty-card city-empty-card"><MapPin size={22} /><strong>O serviço está temporariamente indisponível.</strong><span>Isso não significa que sua cidade está sem encontros publicados.</span><button className="text-button empty-action" type="button" onClick={() => window.location.reload()}>Tentar novamente <ChevronRight size={14} /></button></div></div>;
  return <div className="page"><div className="page-intro page-intro-row"><div><span className="eyebrow">agenda local</span><h1>Onde a cena se encontra.</h1><p>Shows, feiras e noites que merecem sair de casa.</p></div>{isArtist && <button className="primary-button" onClick={() => setShowComposer(value => !value)}><Plus size={16} /> Criar evento</button>}</div>{showComposer && <form className="composer-card" onSubmit={async event => { event.preventDefault(); if (await onCreateEvent(draft)) setShowComposer(false); }}><div className="composer-heading"><div><span className="eyebrow">artista</span><h2>Coloque seu show na agenda.</h2></div><button type="button" className="icon-button" onClick={() => setShowComposer(false)}><X size={18} /></button></div><div className="form-grid"><label>Nome do evento<input required value={draft.name} onChange={event => setDraft({ ...draft, name: event.target.value })} placeholder="Festival, show, sessão..." /></label><label>Local<input required value={draft.venue} onChange={event => setDraft({ ...draft, venue: event.target.value })} placeholder="Nome da casa" /></label><label>Cidade<BrazilCityPicker value={draft.city} onChange={city => setDraft({ ...draft, city })} /></label>{collectives.length > 0 && <label>Agenda do coletivo<select value={draft.collectiveId ?? ""} onChange={event => setDraft({ ...draft, collectiveId: event.target.value ? Number(event.target.value) : null })}><option value="">Meu projeto artístico</option>{collectives.filter(collective => collective.permission === "owner" || collective.permission === "editor" || collective.permission === "agenda").map(collective => <option key={collective.id} value={collective.id}>{collective.name}</option>)}</select></label>}<label>Data e hora<input required type="datetime-local" value={draft.eventDate} onChange={event => setDraft({ ...draft, eventDate: event.target.value })} /></label><label>Tipo<select value={draft.eventType} onChange={event => setDraft({ ...draft, eventType: event.target.value as NonNullable<SceneEvent["eventType"]> })}>{Object.entries(eventTypeLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label><label>Entrada<select value={draft.admissionType} onChange={event => setDraft({ ...draft, admissionType: event.target.value as NonNullable<SceneEvent["admissionType"]> })}><option value="ticket">Ingresso</option><option value="free">Gratuito</option><option value="contribution">Contribuição</option></select></label></div><label>Descrição<textarea value={draft.description} onChange={event => setDraft({ ...draft, description: event.target.value })} placeholder="O que acontece nessa noite?" /></label><label>Programação<textarea value={draft.program} onChange={event => setDraft({ ...draft, program: event.target.value })} placeholder="Horários, participantes, discotecagem..." /></label><label>Acessibilidade<textarea value={draft.accessibility} onChange={event => setDraft({ ...draft, accessibility: event.target.value })} placeholder="Rampa, Libras, banheiro acessível..." /></label><label className="rights-check"><input type="checkbox" checked={draft.safeSpace} onChange={event => setDraft({ ...draft, safeSpace: event.target.checked })} /><span><strong>Espaço seguro</strong> A produção se compromete com acolhimento e combate a assédio, racismo e LGBTfobia.</span></label><label>Classificação<input value={draft.ageRating} onChange={event => setDraft({ ...draft, ageRating: event.target.value })} placeholder="Livre, 16 anos..." /></label><label>Link de ingresso<input type="url" value={draft.ticketUrl} onChange={event => setDraft({ ...draft, ticketUrl: event.target.value })} placeholder="https://... (opcional)" /></label><button className="primary-button" type="submit">Publicar na agenda <ArrowUpRight size={16} /></button></form>}<div className="event-filters"><span className="eyebrow">filtrar agenda</span><select value={cityFilter} onChange={event => setCityFilter(event.target.value)}>{cities.map(city => <option key={city}>{city}</option>)}</select><select value={dateFilter} onChange={event => setDateFilter(event.target.value)}><option value="all">Todas as datas</option><option value="7">Próximos 7 dias</option><option value="30">Próximos 30 dias</option></select></div><>{isArtist && managedEvents?.length ? <section className="content-section managed-events"><SectionTitle eyebrow="seu painel" title="Meus eventos" />{managedEvents.map(event => editingId === event.id ? <form className="managed-event-edit" key={event.id} onSubmit={async submit => { submit.preventDefault(); if (await onUpdateEvent({ id: event.id, ...editDraft, ticketUrl: editDraft.ticketUrl || undefined })) setEditingId(null); }}><input required value={editDraft.name} onChange={input => setEditDraft({ ...editDraft, name: input.target.value })} /><input required value={editDraft.venue} onChange={input => setEditDraft({ ...editDraft, venue: input.target.value })} /><input required value={editDraft.city} onChange={input => setEditDraft({ ...editDraft, city: input.target.value })} /><input required type="datetime-local" value={editDraft.eventDate} onChange={input => setEditDraft({ ...editDraft, eventDate: input.target.value })} /><select aria-label="Tipo de evento" value={editDraft.eventType} onChange={input => setEditDraft({ ...editDraft, eventType: input.target.value as NonNullable<SceneEvent["eventType"]> })}>{Object.entries(eventTypeLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select><select aria-label="Tipo de entrada" value={editDraft.admissionType} onChange={input => setEditDraft({ ...editDraft, admissionType: input.target.value as NonNullable<SceneEvent["admissionType"]> })}><option value="ticket">Ingresso</option><option value="free">Gratuito</option><option value="contribution">Contribuição</option></select><textarea aria-label="Descrição" value={editDraft.description} onChange={input => setEditDraft({ ...editDraft, description: input.target.value })} placeholder="Descrição" /><textarea aria-label="Programação" value={editDraft.program} onChange={input => setEditDraft({ ...editDraft, program: input.target.value })} placeholder="Programação" /><textarea aria-label="Acessibilidade" value={editDraft.accessibility} onChange={input => setEditDraft({ ...editDraft, accessibility: input.target.value })} placeholder="Acessibilidade" /><label className="rights-check"><input type="checkbox" checked={editDraft.safeSpace} onChange={input => setEditDraft({ ...editDraft, safeSpace: input.target.checked })} /><span>Espaço seguro</span></label><input aria-label="Classificação" value={editDraft.ageRating} onChange={input => setEditDraft({ ...editDraft, ageRating: input.target.value })} placeholder="Classificação etária" /><input aria-label="Link de ingresso" type="url" value={editDraft.ticketUrl} onChange={input => setEditDraft({ ...editDraft, ticketUrl: input.target.value })} placeholder="Link de ingresso" /><div><button className="primary-button" type="submit">Salvar</button><button className="ghost-button" type="button" onClick={() => setEditingId(null)}>Cancelar</button></div></form> : <div className="managed-event-row" key={event.id}><div><strong>{event.name}</strong><span>{event.eventDate.toLocaleDateString("pt-BR")} · {event.venue}, {event.city}</span></div><div className="managed-event-actions"><button className="ghost-button" onClick={() => { setEditingId(event.id); setEditDraft({ name: event.name, venue: event.venue, city: event.city, eventDate: formatLocalDateTime(event.eventDate), eventType: event.eventType ?? "show", admissionType: event.admissionType ?? "ticket", description: event.description ?? "", program: event.program ?? "", accessibility: event.accessibility ?? "", safeSpace: Boolean(event.safeSpace), ageRating: event.ageRating ?? "", ticketUrl: event.ticketUrl ?? "" }); }}>Editar</button><button className="ghost-button danger-button" onClick={() => onCancelEvent(event.id)}>Cancelar evento</button></div></div>)}</section> : null}</><div className="event-list event-page-list">{filteredEvents.length ? filteredEvents.map(event => <EventCard key={event.id} event={event} interested={interested.includes(event.id)} onInterest={() => onInterest(event.id)} onShare={() => onShare(`Evento ${event.title}`, `/eventos/${event.id}`)} onOpenArtist={() => undefined} />) : <EmptyState title="Nenhum encontro nesse filtro." message={`Não encontramos eventos em ${cityFilter === "Todas" ? "sua cidade" : cityFilter} para esse período.`} action="Mostrar todas as datas" onAction={() => { setDateFilter("all"); setCityFilter("Todas"); }} />}</div></div>;
}

function LibraryView({ content, followed, onPlay, onOpenArtist, onCreatePlaylist, isAuthenticated, library, recentTrackIds, savedTracks, onSaveTrack }: { content: typeof fallbackContent; followed: number[]; onPlay: (track: SceneTrack) => void; onOpenArtist: (artist: SceneArtist) => void; onCreatePlaylist: () => void; isAuthenticated: boolean; library: LibrarySnapshot | undefined; recentTrackIds: number[]; savedTracks: number[]; onSaveTrack: (id: number) => void }) {
  const followedArtists = content.artists.filter(artist => followed.includes(artist.id));
  const saved = content.tracks.filter(track => savedTracks.includes(track.id));
  const recentIds = library?.recentTrackIds ?? recentTrackIds;
  const recent = recentIds.map(id => content.tracks.find(track => track.id === id)).filter((track): track is SceneTrack => Boolean(track));
  const playlists = library?.playlists?.length ? library.playlists.map(playlist => ({ ...playlist, owner: "Você", description: playlist.collaborative ? "Aberta para a sua comunidade adicionar faixas." : "Sua rota pessoal pela cidade.", tracks: playlist.trackIds })) : content.playlists;
  return <div className="page"><div className="page-intro page-intro-row"><div><span className="eyebrow">seu canto</span><h1>Biblioteca.</h1><p>O que você guardou, seguiu e quer ouvir de novo.</p></div><button className="primary-button" onClick={onCreatePlaylist}><Plus size={16} /> Nova playlist</button></div><section className="content-section"><SectionTitle title="Atividade" /><div className="activity-list">{content.activity.map(item => <div className="activity-item" key={item.id}><span className="activity-icon" style={{ background: item.accent }} /> <div><strong>{item.title}</strong><span>{item.time}</span></div><ArrowUpRight size={15} /></div>)}</div></section><section className="content-section"><SectionTitle title="Continuar ouvindo" />{recent.length ? <div className="track-list">{recent.slice(0, 5).map(track => <TrackRow key={track.id} track={track} active={false} playing={false} onPlay={() => onPlay(track)} onShare={() => undefined} saved={savedTracks.includes(track.id)} onSave={() => onSaveTrack(track.id)} />)}</div> : <div className="empty-card"><CirclePlay size={22} /><strong>Seu histórico começa aqui.</strong><span>Toque uma faixa para encontrá-la de novo na Biblioteca.</span></div>}</section><section className="content-section"><SectionTitle title="Faixas salvas" />{saved.length ? <div className="track-list">{saved.map(track => <TrackRow key={track.id} track={track} active={false} playing={false} onPlay={() => onPlay(track)} onShare={() => undefined} saved onSave={() => onSaveTrack(track.id)} />)}</div> : <div className="empty-card"><Bookmark size={22} /><strong>Suas faixas favoritas ficam aqui.</strong><span>Salve uma música durante a descoberta para ouvi-la de novo.</span></div>}</section><section className="content-section"><SectionTitle title={library?.playlists?.length ? "Suas playlists" : "Playlists seed"} /><div className="playlist-strip">{playlists.map(playlist => <article className="playlist-card" key={playlist.id}><div className="playlist-collage"><span style={{ background: "#e53946" }} /><span style={{ background: "#f04452" }} /><span style={{ background: "#ff6270" }} /><ListMusic size={22} /></div><span className="card-kicker">{playlist.collaborative ? "colaborativa" : "playlist local"}</span><h3>{playlist.name}</h3><p>{playlist.description}</p><small>{playlist.owner} · {playlist.tracks.length} faixas</small></article>)}</div></section><section className="content-section"><SectionTitle title="Artistas seguidos" />{followedArtists.length ? <div className="artist-strip">{followedArtists.map(artist => <ArtistCard key={artist.id} artist={artist} onOpen={() => onOpenArtist(artist)} followed onFollow={() => undefined} />)}</div> : <div className="empty-card"><Heart size={22} /><strong>Você ainda não segue ninguém.</strong><span>Descubra artistas da sua cidade e monte seu próprio radar.</span></div>}</section>{!isAuthenticated && <div className="login-callout"><LogIn size={20} /><div><strong>Entre para guardar sua cena.</strong><span>Follows, playlists e interesses ficam com você em qualquer tela.</span></div></div>}</div>;
}

function BookletViewer({ pages }: { pages: string[] }) {
  const [page, setPage] = useState(0);
  if (!pages.length) return null;
  return <section className="booklet-viewer" aria-label="Encarte folheável"><div className="booklet-heading"><div><span className="eyebrow lavender">encarte</span><h2>Folheie o projeto.</h2></div><span>{page + 1} / {pages.length}</span></div><div className="booklet-page"><img src={pages[page]} alt={`Página ${page + 1} do encarte`} onError={event => { event.currentTarget.onerror = null; event.currentTarget.src = "/assets/cover-abstract.jpg"; }} /></div><div className="booklet-controls"><button className="ghost-button" type="button" onClick={() => setPage(value => Math.max(0, value - 1))} disabled={page === 0}>Página anterior</button><div className="booklet-dots">{pages.map((_, index) => <button key={index} type="button" aria-label={`Abrir página ${index + 1}`} className={index === page ? "active" : ""} onClick={() => setPage(index)} />)}</div><button className="ghost-button" type="button" onClick={() => setPage(value => Math.min(pages.length - 1, value + 1))} disabled={page === pages.length - 1}>Próxima página</button></div></section>;
}
function EntityView({ path, content, onPlay, onInterest, interested, onSaveTrack, savedTracks, onShare, onOpenArtist, onAddToPlaylist, onQueueTrack }: { path: string; content: typeof fallbackContent; onPlay: (track: SceneTrack) => void; onInterest: (id: number) => void; interested: number[]; onSaveTrack: (id: number) => void; savedTracks: number[]; onShare: (label: string, path?: string) => void; onOpenArtist: (artist: SceneArtist) => void; onAddToPlaylist: (id: number) => void; onQueueTrack: (id: number) => void }) {
  const parts = path.split("/");
  const id = Number(parts[2]);
  const eventDetailQuery = trpc.scene.eventDetail.useQuery({ id: Number.isInteger(id) && id > 0 ? id : 0 }, { enabled: path.startsWith("/eventos/") && Number.isInteger(id) && id > 0 });
  if (path.startsWith("/faixas/")) {
    const track = content.tracks.find(item => item.id === id);
    if (!track) return <div className="page"><EmptyState title="Faixa não encontrada." message="Esse som pode ter sido removido ou ainda não chegou à sua cidade." /></div>;
    return <div className="page detail-page"><span className="eyebrow brand-accent">faixa compartilhada</span><div className="detail-hero"><img src={track.cover} alt={`Capa de ${track.title}, ${track.artist}`} onError={event => { event.currentTarget.onerror = null; event.currentTarget.src = "/assets/cover-abstract.jpg"; }} /><div><h1>{track.title}</h1><p>{track.artist} · {track.genre} · {track.city}</p><div className="hero-actions"><button className="primary-button" onClick={() => onPlay(track)}><Play size={16} fill="currentColor" /> Ouvir agora</button><button className={`ghost-button ${savedTracks.includes(track.id) ? "is-saved" : ""}`} onClick={() => onSaveTrack(track.id)}><Bookmark size={16} /> {savedTracks.includes(track.id) ? "Salva" : "Salvar"}</button><button type="button" aria-label="Compartilhar" className="icon-button" onClick={() => onShare(`Faixa ${track.title}`, `/faixas/${track.id}`)}><Share2 size={16} /></button></div></div></div>{track.bookletPages && <BookletViewer pages={track.bookletPages} />}</div>;
  }
  if (path.startsWith("/eventos/")) {
    const event = content.events.find(item => item.id === id) ?? (eventDetailQuery.data ? {
      ...eventDetailQuery.data,
      day: new Date(eventDetailQuery.data.eventDate).toLocaleDateString("pt-BR", { day: "2-digit" }),
      month: new Date(eventDetailQuery.data.eventDate).toLocaleDateString("pt-BR", { month: "short" }).replace(".", "").toUpperCase(),
      time: new Date(eventDetailQuery.data.eventDate).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }),
      isoDate: new Date(eventDetailQuery.data.eventDate).toISOString(),
      color: "coral" as const,
      interest: 0,
    } : undefined);
    if (!event) return <div className="page"><EmptyState title={eventDetailQuery.isLoading ? "Carregando evento…" : "Evento não encontrado."} message={eventDetailQuery.isLoading ? "Buscando os detalhes deste encontro." : "Confira a agenda para descobrir os próximos encontros."} /></div>;
    const eventArtist = content.artists.find(artist => artist.id === event.artistId);

    return <div className="page detail-page"><span className="eyebrow coral">evento compartilhado</span><div className="detail-event-date"><strong>{event.day}</strong><span>{event.month}</span></div><h1>{event.title}</h1><p className="detail-meta">{event.place} · {event.city} · {event.time}</p>{eventArtist && <button className="ghost-button" type="button" onClick={() => onOpenArtist(eventArtist)}>Ver perfil de {eventArtist.name}</button>}<p className="detail-description">{event.description}</p>{"canceledAt" in event && event.canceledAt && <div className="empty-card"><strong>Este evento foi cancelado.</strong></div>}<div className="hero-actions"><button className="primary-button" onClick={() => onInterest(event.id)}>{interested.includes(event.id) ? "Você vai" : "Tenho interesse"}</button>{event.ticketUrl && <a className="ghost-button" href={event.ticketUrl} target="_blank" rel="noreferrer"><Ticket size={16} /> Ingressos</a>}<button type="button" aria-label="Compartilhar" className="icon-button" onClick={() => onShare(`Evento ${event.title}`, `/eventos/${event.id}`)}><Share2 size={16} /></button></div></div>;
  }
  const playlist = content.playlists.find(item => item.id === id);
  if (!playlist) return <div className="page"><EmptyState title="Playlist não encontrada." message="Crie uma nova rota pela cidade na sua Biblioteca." /></div>;
  const playlistTracks = content.tracks.filter(track => playlist.tracks.includes(track.id));
  return <div className="page detail-page"><span className="eyebrow lavender">playlist local</span><h1>{playlist.name}</h1><p>{playlist.description}</p><div className="track-list">{playlistTracks.length ? playlistTracks.map(track => <TrackRow key={track.id} track={track} active={false} playing={false} onPlay={() => onPlay(track)} onShare={() => onShare(`Faixa ${track.title}`, `/faixas/${track.id}`)} saved={savedTracks.includes(track.id)} onSave={() => onSaveTrack(track.id)} onAdd={() => onAddToPlaylist(track.id)} onQueue={() => onQueueTrack(track.id)} />) : <EmptyState title="Essa playlist ainda está vazia." message="Adicione faixas para construir sua rota pela cena." />}</div></div>;
}

function ArtistProfile({ artist, content, followed, interested, onFollow, onInterest, onPlay, onShare, onReport }: { artist: SceneArtist; content: typeof fallbackContent; followed: boolean; interested: number[]; onFollow: () => void; onInterest: (id: number) => void; onPlay: (track: SceneTrack) => void; onShare: (label: string, path?: string) => void; onReport: () => void }) {
  const artistTracks = content.tracks.filter(track => track.artistId === artist.id);
  const artistEvents = content.events.filter(event => event.artistId === artist.id);
  const profileLabel = artist.profileType ? profileLabels[artist.profileType] : "artista";
  return <div className="page artist-profile-page"><div className="artist-cover" style={{ "--accent": artist.accent } as CSSProperties}><img src={artist.coverUrl || artist.image} alt={`Capa do perfil de ${artist.name}`} onError={event => { event.currentTarget.onerror = null; event.currentTarget.src = "/assets/cover-abstract.jpg"; }} /><div className="artist-cover-shade" /><span className="artist-cover-label">{artist.city}</span></div><div className="artist-profile-head"><div><span className="eyebrow">{profileLabel} · {artist.handle} · {artist.genre}</span><h1>{artist.name}{artist.profileType === "collective" && <BadgeCheck size={20} className="verified-mark" />}</h1><p>{artist.bio}</p>{artist.manifesto && <blockquote className="artist-manifesto">“{artist.manifesto}”</blockquote>}</div><div className="profile-actions"><button className={`follow-button large ${followed ? "is-followed" : ""}`} onClick={onFollow}>{followed ? <Check size={15} /> : <Plus size={15} />} {followed ? "Seguindo" : "Seguir"}</button><button type="button" aria-label="Compartilhar" className="icon-button" onClick={() => onShare(`Perfil de ${artist.name}`, `/artistas/${encodeURIComponent(artist.handle.replace(/^@/, ""))}`)}><Share2 size={17} /></button></div></div><section className="support-strip"><div><span className="eyebrow brand-accent">apoie sem intermediário</span><strong>O dinheiro fica com quem faz.</strong></div><div className="support-actions">{artist.pixUrl && <button className="ghost-button" onClick={() => { void navigator.clipboard?.writeText(artist.pixUrl!); toast.success("Chave Pix copiada."); }}>Pix <ArrowUpRight size={13} /></button>}{artist.supportUrl && <a className="ghost-button" href={artist.supportUrl} target="_blank" rel="noreferrer">Apoiar <ArrowUpRight size={13} /></a>}{artist.merchUrl && <a className="ghost-button" href={artist.merchUrl} target="_blank" rel="noreferrer">Merch <ArrowUpRight size={13} /></a>}</div></section><section className="content-section"><SectionTitle eyebrow="faixas e créditos" title={`O som de ${artist.name}`} /><div className="track-list">{artistTracks.map(track => <TrackRow key={track.id} track={track} active={false} playing={false} onPlay={() => onPlay(track)} onShare={() => onShare(`Faixa ${track.title}`, `/faixas/${track.id}`)} />)}</div>{artistTracks.some(track => track.creditsNote || track.credits?.length) && <div className="credits-note"><Users size={15} /><span>Créditos visíveis: {artistTracks.filter(track => track.creditsNote || track.credits?.length).map(track => [track.credits?.map(credit => `${credit.name} (${credit.role})`).join(", "), track.creditsNote].filter(Boolean).join(" · ")).join(" · ")}</span></div>}</section>{artistEvents.length > 0 && <section className="content-section"><SectionTitle eyebrow="agenda" title="Próximos encontros" /><div className="event-list event-page-list">{artistEvents.map(event => <EventCard key={event.id} event={event} interested={interested.includes(event.id)} onInterest={() => onInterest(event.id)} onShare={() => onShare(`Evento ${event.title}`, `/eventos/${event.id}`)} onOpenArtist={() => undefined} />)}</div></section>}<section className="profile-links"><span><Users size={15} /> {artist.followers} ouvintes</span>{artist.instagramUrl && <a href={artist.instagramUrl} target="_blank" rel="noreferrer">Instagram <ArrowUpRight size={13} /></a>}{artist.bandcampUrl && <a href={artist.bandcampUrl} target="_blank" rel="noreferrer">Bandcamp <ArrowUpRight size={13} /></a>}<button className="text-button report-button" onClick={onReport}><Flag size={13} /> Reportar</button></section></div>;
}

function UploadView({ draft, setDraft, onSubmit, isArtist, uploadStatus, onOpenProfile, onRequestNotifications, onSuggest, isSuggesting, suggestion, onApplyArtistBio, collectives }: { draft: UploadDraft; setDraft: (draft: UploadDraft) => void; onSubmit: () => void; isArtist: boolean; uploadStatus: string; onOpenProfile: () => void; onRequestNotifications: () => void; onSuggest: () => void; isSuggesting: boolean; suggestion: TrackSuggestion | null; onApplyArtistBio: (bio: string) => void; collectives: Array<{ id: number; name: string; permission: string | null }> }) {
  const audioInputRef = useRef<HTMLInputElement>(null);
  const coverInputRef = useRef<HTMLInputElement>(null);
  const bookletInputRef = useRef<HTMLInputElement>(null);
  const canNotify = typeof window !== "undefined" && "Notification" in window;
  const notificationPermission = canNotify ? Notification.permission : "unsupported";
  const [audioMeta, setAudioMeta] = useState<{ duration: number; format: string } | null>(null);
  const handleAudioChange = (file: File | null) => {
    if (!file) return;
    const previewAudio = new Audio();
    const url = URL.createObjectURL(file);
    previewAudio.onloadedmetadata = () => { setAudioMeta({ duration: Math.round(previewAudio.duration || 0), format: file.type || file.name.split(".").pop()?.toUpperCase() || "áudio" }); URL.revokeObjectURL(url); };
    previewAudio.onerror = () => { setAudioMeta(null); URL.revokeObjectURL(url); };
    previewAudio.src = url;
    setDraft({ ...draft, audio: file, title: draft.title || file.name.replace(/\.[^/.]+$/, "").replace(/[_-]+/g, " ") });
  };
  return <div className="page"><div className="page-intro"><span className="eyebrow">selo aberto</span><h1>Seu som merece<br /><em>um lugar na cidade.</em></h1><p>Envie uma faixa, conte de onde ela vem e deixe a cena encontrar você.</p></div><div className="android-permission-card"><strong>Escolha seu áudio pelo Android</strong><span>Ao tocar em “Escolher áudio”, o Chrome abre o seletor de arquivos do aparelho. Não é necessário liberar acesso geral ao armazenamento: você escolhe apenas o arquivo que deseja enviar.</span>{canNotify && notificationPermission === "default" && <button className="ghost-button" type="button" onClick={onRequestNotifications}>Ativar avisos de lançamentos (opcional)</button>}{canNotify && notificationPermission === "denied" && <small>Os avisos estão bloqueados no Chrome. Abra as permissões do site para permitir notificações.</small>}</div><div className="source-choice"><span className="eyebrow brand-accent">primeiro, escolha a fonte</span><div className="source-choice-buttons"><button type="button" className={draft.sourceType !== "upload" ? "active" : ""} onClick={() => setDraft({ ...draft, sourceType: draft.sourceType === "upload" ? "spotify" : draft.sourceType })}>Link de plataforma</button><button type="button" className={draft.sourceType === "upload" ? "active" : ""} onClick={() => setDraft({ ...draft, sourceType: "upload" })}>Áudio próprio</button></div>{draft.sourceType !== "upload" && <div className="external-link-fields"><label>Plataforma<select value={draft.sourceType} onChange={event => setDraft({ ...draft, sourceType: event.target.value as TrackSourceType })}><option value="spotify">Spotify</option><option value="youtube">YouTube</option><option value="bandcamp">Bandcamp</option><option value="soundcloud">SoundCloud</option></select></label><label>Link público da faixa<input required type="url" value={draft.externalUrl} onChange={event => setDraft({ ...draft, externalUrl: event.target.value })} placeholder="https://open.spotify.com/track/..." /><small>{draft.externalUrl && parseExternalTrackUrl(draft.externalUrl)?.sourceType === draft.sourceType ? `Link reconhecido: ${parseExternalTrackUrl(draft.externalUrl)?.label}.` : "Aceitamos um link público da plataforma escolhida."}</small></label></div>}</div><form className="upload-form" onSubmit={event => { event.preventDefault(); onSubmit(); }}>{uploadStatus && <div className="upload-status" role="status"><strong>{uploadStatus}</strong><span>Não feche esta tela até a publicação terminar.</span></div>}{!isArtist && <div className="upload-lock" role="status"><strong>Seu acesso atual é de ouvinte.</strong><span>Para publicar uma faixa, crie primeiro um perfil de artista ou banda.</span><button className="ghost-button" type="button" onClick={onOpenProfile}>Criar perfil de artista</button></div>}{draft.sourceType === "upload" ? <div className="upload-drop"><UploadCloud size={26} /><strong>{draft.audio ? draft.audio.name : "Escolha o arquivo de áudio"}</strong><span>MP3, WAV, M4A ou OGG · até 50 MB · duração recomendada de até 90 min</span><button className="primary-button" type="button" onClick={() => audioInputRef.current?.click()}>Escolher áudio</button><input ref={audioInputRef} required type="file" accept="audio/*,.mp3,.wav,.m4a,.ogg" onChange={event => handleAudioChange(event.target.files?.[0] ?? null)} /></div> : <div className="external-source-note"><Link2 size={19} /><div><strong>O CENA exibe o player da plataforma.</strong><span>O link continua sendo a fonte original. Spotify, YouTube e SoundCloud têm player embutido; Bandcamp fica como cartão seguro para abrir na plataforma.</span></div></div>}{audioMeta && <div className="audio-meta-read"><span>Leitura técnica</span><strong>{audioMeta.format} · {formatTime(audioMeta.duration)}</strong><small>Duração detectada automaticamente antes do envio.</small></div>}<div className="ai-suggest-row"><div><strong>Quer uma primeira versão da descrição?</strong><span>A IA usa os dados preenchidos e o perfil da banda como rascunho editável.</span></div><button className="ghost-button" type="button" disabled={draft.sourceType !== "upload" || !draft.audio || isSuggesting} onClick={onSuggest}><Sparkles size={15} /> {isSuggesting ? "Lendo e sugerindo..." : "Gerar sugestão"}</button></div>{suggestion && <div className="ai-suggestion-card"><span className="eyebrow brand-accent">rascunho automático</span><p>{suggestion.description}</p>{suggestion.tags.length > 0 && <div className="suggestion-tags">{suggestion.tags.map(tag => <span key={tag}>#{tag}</span>)}</div>}{suggestion.artistBio && <div className="artist-bio-suggestion"><small>Sugestão para a bio da banda/artista</small><p>{suggestion.artistBio}</p><button className="ghost-button" type="button" onClick={() => onApplyArtistBio(suggestion.artistBio)}>Usar na bio do perfil</button></div>}<small>Revise tudo antes de publicar. A sugestão não confirma autoria, direitos ou créditos.</small></div>}<div className="form-grid"><label>Título da faixa<input required value={draft.title} onChange={event => setDraft({ ...draft, title: event.target.value })} placeholder="Como ela se chama?" /></label><label>Álbum ou projeto<input value={draft.album} onChange={event => setDraft({ ...draft, album: event.target.value })} placeholder="Opcional" /></label><label>Formato<select value={draft.releaseType} onChange={event => setDraft({ ...draft, releaseType: event.target.value as UploadDraft["releaseType"] })}>{Object.entries(releaseLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label><label>Data de lançamento<input type="date" value={draft.releaseDate} onChange={event => setDraft({ ...draft, releaseDate: event.target.value })} /><small>Deixe vazio para publicar imediatamente.</small></label><label>Visibilidade<select value={draft.visibility} onChange={event => setDraft({ ...draft, visibility: event.target.value as UploadDraft["visibility"] })}><option value="public">Público</option><option value="private">Rascunho privado</option></select></label><label>Gênero<select value={draft.genre} onChange={event => setDraft({ ...draft, genre: event.target.value })}>{sceneGenres.filter(genre => genre !== "Tudo").map(genre => <option key={genre}>{genre}</option>)}</select></label><label>Cidade<BrazilCityPicker value={draft.city} onChange={city => setDraft({ ...draft, city })} /></label>{collectives.length > 0 && <label>Publicar em nome de<select value={draft.collectiveId ?? ""} onChange={event => setDraft({ ...draft, collectiveId: event.target.value ? Number(event.target.value) : null })}><option value="">Meu projeto artístico</option>{collectives.filter(collective => collective.permission === "owner" || collective.permission === "editor").map(collective => <option key={collective.id} value={collective.id}>{collective.name}</option>)}</select><small>O coletivo ficará visível como contexto da publicação.</small></label>}</div><label>Descrição<textarea value={draft.description} onChange={event => setDraft({ ...draft, description: event.target.value })} placeholder="Uma frase sobre essa faixa" /></label><label>Créditos<textarea value={draft.creditsNote} onChange={event => setDraft({ ...draft, creditsNote: event.target.value })} placeholder="Voz · beat · produção · gravação · mix · arte" /></label><div className="cover-input"><span>Capa da faixa</span><button className="ghost-button" type="button" onClick={() => coverInputRef.current?.click()}>{draft.cover ? draft.cover.name : "Escolher imagem"}</button><input ref={coverInputRef} type="file" accept="image/*,.jpg,.jpeg,.png,.webp" onChange={event => setDraft({ ...draft, cover: event.target.files?.[0] ?? null })} /></div><div className="cover-input booklet-input"><span>Encarte folheável <small>opcional · até 12 páginas</small></span><button className="ghost-button" type="button" onClick={() => bookletInputRef.current?.click()}>{draft.bookletPages.length ? `${draft.bookletPages.length} página(s) selecionada(s)` : "Adicionar encarte"}</button><input ref={bookletInputRef} type="file" multiple accept="image/*,.jpg,.jpeg,.png,.webp" onChange={event => setDraft({ ...draft, bookletPages: Array.from(event.target.files ?? []).slice(0, 12) })} /></div><div className="upload-policy-card" role="note"><strong>Política de autoria do CENA</strong><span>Não aceitamos obras, vozes, capas ou identidades totalmente geradas por IA apresentadas como criação humana. Edição, mixagem, masterização, restauração e redução de ruído são permitidas quando autoria e créditos forem reais. Detectores automáticos não são prova definitiva; suspeitas passam por denúncia e revisão.</span></div><label className="rights-check"><input type="checkbox" checked={draft.aiPolicyAccepted} onChange={event => setDraft({ ...draft, aiPolicyAccepted: event.target.checked })} /><span><strong>Li e aceito a política de autoria e IA.</strong> Confirmo que não apresento conteúdo totalmente gerado por IA como criação humana.</span></label><label className="rights-check"><input type="checkbox" checked={draft.rights} onChange={event => setDraft({ ...draft, rights: event.target.checked })} /><span><strong>Declaro que tenho os direitos.</strong> Confirmo que sou o artista ou representante autorizado do áudio e da imagem enviados. A Cena pode hospedar e reproduzir este conteúdo conforme os termos de uso.</span></label><button className="primary-button" type="submit" disabled={!isArtist || !draft.rights || !draft.aiPolicyAccepted || Boolean(uploadStatus) || (draft.sourceType === "upload" ? !draft.audio : !draft.externalUrl)}><UploadCloud size={16} /> {isArtist ? (draft.sourceType === "upload" ? "Publicar áudio na Cena" : "Divulgar link na Cena") : "Crie um perfil de artista primeiro"}</button></form></div>;
}
function ArtistSetupView({ draft, setDraft, onSubmit, isSaving, beforeLogin = false }: { draft: ArtistDraft; setDraft: (draft: ArtistDraft) => void; onSubmit: () => void; isSaving: boolean; beforeLogin?: boolean }) {
  return <form id="artist-profile-setup" className="composer-card artist-setup-card" onSubmit={event => { event.preventDefault(); onSubmit(); }}><div className="composer-heading"><div><span className="eyebrow brand-accent">primeiro passo</span><h2>Apresente sua banda.</h2><p>Preencha só o essencial para entrar na CENA. Os demais detalhes podem ser adicionados depois.</p></div></div><div className="form-grid"><label>Nome da banda<input required minLength={2} value={draft.name} onChange={event => setDraft({ ...draft, name: event.target.value })} placeholder="Como a cidade conhece vocês?" /></label><label>E-mail de contato<input required type="email" value={draft.contactEmail} onChange={event => setDraft({ ...draft, contactEmail: event.target.value })} placeholder="contato@suabanda.com" /></label><label>Integrantes<textarea required minLength={2} value={draft.members} onChange={event => setDraft({ ...draft, members: event.target.value })} placeholder="Nomes e funções na banda" /></label><label>Cidade e estado<BrazilCityPicker value={draft.city} onChange={city => setDraft({ ...draft, city })} /></label></div><div className="form-grid"><label>@ do projeto <small className="field-hint">Opcional; se deixar em branco, geramos um identificador a partir do nome.</small><input pattern="@?[A-Za-z0-9_]+" value={draft.handle} onChange={event => setDraft({ ...draft, handle: event.target.value })} placeholder="suabanda" /></label><label>Estilo musical (opcional)<input value={draft.genre} onChange={event => setDraft({ ...draft, genre: event.target.value })} placeholder="Punk, rap, grime..." /></label></div><label>Bio e público que querem alcançar (opcional)<small className="field-hint">Conte a história, as referências e para quem a banda deseja tocar.</small><textarea value={draft.bio} onChange={event => setDraft({ ...draft, bio: event.target.value })} placeholder="Ex.: Somos uma banda formada em..." maxLength={1500} /></label><div className="form-grid"><label>Instagram ou outra rede (opcional)<input type="url" value={draft.instagramUrl ?? ""} onChange={event => setDraft({ ...draft, instagramUrl: event.target.value })} placeholder="https://instagram.com/suabanda" /></label><label>Bandcamp (opcional)<input type="url" value={draft.bandcampUrl ?? ""} onChange={event => setDraft({ ...draft, bandcampUrl: event.target.value })} placeholder="https://suabanda.bandcamp.com" /></label><label>Link de apoio (opcional)<input type="url" value={draft.supportUrl ?? ""} onChange={event => setDraft({ ...draft, supportUrl: event.target.value })} placeholder="https://..." /></label><label>Merch (opcional)<input type="url" value={draft.merchUrl ?? ""} onChange={event => setDraft({ ...draft, merchUrl: event.target.value })} placeholder="https://..." /></label></div><label className="rights-check"><input required type="checkbox" checked={draft.distributionConsentAccepted} onChange={event => setDraft({ ...draft, distributionConsentAccepted: event.target.checked })} /><span><strong>Autorizo a CENA a divulgar e distribuir</strong> os conteúdos que eu disponibilizar no app, conforme os termos de uso.</span></label><label className="rights-check"><input required type="checkbox" checked={draft.authorshipDeclared} onChange={event => setDraft({ ...draft, authorshipDeclared: event.target.checked })} /><span><strong>Declaro que só publicarei músicas de autoria da banda</strong> ou conteúdos para os quais temos autorização adequada.</span></label><button className="primary-button" type="submit" disabled={isSaving}>{beforeLogin ? "Continuar e conectar e-mail" : isSaving ? "Salvando perfil..." : "Salvar cadastro de artista"} <ArrowUpRight size={16} /></button></form>;
}
function ListenerProfileView({ draft, setDraft, onSubmit, isSaving, email }: { draft: ListenerDraft; setDraft: (draft: ListenerDraft) => void; onSubmit: () => void; isSaving: boolean; email?: string | null }) {
  return <form className="composer-card listener-profile-card" onSubmit={event => { event.preventDefault(); onSubmit(); }}><div className="composer-heading"><div><span className="eyebrow lavender">dados privados do ouvinte</span><h2>Seu perfil pessoal.</h2><p>Esses dados ficam privados e não aparecem em perfis públicos. Você pode ouvir mesmo sem preencher a ficha.</p></div></div><label>E-mail da conta<input type="email" value={email ?? ""} readOnly aria-readonly="true" /></label><div className="form-grid"><label>Nome completo<input required minLength={2} maxLength={160} value={draft.fullName} onChange={event => setDraft({ ...draft, fullName: event.target.value })} autoComplete="name" /></label><label>Telefone<input required type="tel" minLength={7} maxLength={40} value={draft.phone} onChange={event => setDraft({ ...draft, phone: event.target.value })} autoComplete="tel" /></label><label>Cidade onde mora<BrazilCityPicker value={draft.city} onChange={city => setDraft({ ...draft, city })} /></label><label>Interesses musicais<input value={draft.interests} onChange={event => setDraft({ ...draft, interests: event.target.value })} placeholder="Punk, rap, música eletrônica" /></label><label>Sexo/gênero (opcional)<select value={draft.sexGender} onChange={event => setDraft({ ...draft, sexGender: event.target.value })}><option value="">Prefiro não informar</option><option value="woman">Mulher</option><option value="man">Homem</option><option value="nonbinary">Pessoa não binária</option><option value="other">Outro</option></select></label></div><small>Sexo/gênero é opcional, privado e não será usado para publicidade; pode ser removido a qualquer momento.</small><button className="primary-button" type="submit" disabled={isSaving || !draft.fullName.trim() || !draft.phone.trim() || !draft.city.trim()}>{isSaving ? "Salvando perfil..." : "Salvar perfil privado"} <ArrowUpRight size={16} /></button></form>;
}

function ArtistStudioView({ profile, stats, draft, setDraft, onSave, onRemoveTrack, onUpload, onUploadAsset, isSaving }: { profile: NonNullable<Awaited<ReturnType<typeof Promise.resolve>>> & { name: string; handle: string; city: string; genre?: string | null; bio?: string | null }; stats: { plays: number; followers: number; events: Array<{ id: number; name: string; interest: number }>; topTracks: Array<{ id: number; title: string; plays: number }> } | null | undefined; draft: ArtistDraft; setDraft: (draft: ArtistDraft) => void; onSave: () => void; onRemoveTrack: (id: number) => void; onUpload: () => void; onUploadAsset: (file: File, field: "avatarUrl" | "coverUrl") => void; isSaving: boolean }) {
  return <div id="artist-profile-editor" className="artist-studio"><div className="section-title"><div><span className="eyebrow brand-accent">seu estúdio</span><h2>O pulso do seu projeto.</h2></div><div className="studio-actions"><span className="data-mode is-live">dados reais</span><button className="primary-button" type="button" onClick={onUpload}><UploadCloud size={15} /> Enviar nova faixa</button></div></div><div className="stats-grid"><div className="stat-card"><strong>{stats?.plays ?? 0}</strong><span>reproduções</span></div><div className="stat-card"><strong>{stats?.followers ?? 0}</strong><span>seguidores</span></div><div className="stat-card"><strong>{stats?.events?.reduce((sum, event) => sum + event.interest, 0) ?? 0}</strong><span>interesses em shows</span></div></div><div className="composer-card"><div className="composer-heading"><div><span className="eyebrow">editar presença</span><h2>Deixe seu perfil mais completo.</h2></div><button className="primary-button" type="button" onClick={onSave} disabled={isSaving}>{isSaving ? "Salvando..." : "Salvar perfil"}</button></div><div className="artist-media-grid"><label className="media-upload-card"><span className="eyebrow brand-accent">foto do projeto</span>{draft.avatarUrl && <img src={draft.avatarUrl} alt="Prévia da foto do projeto" /> }<input type="file" accept="image/jpeg,image/png,image/webp" onChange={event => { const file = event.target.files?.[0]; if (file) onUploadAsset(file, "avatarUrl"); event.currentTarget.value = ""; }} /><small>JPG, PNG ou WebP · até 10 MB</small></label><label className="media-upload-card"><span className="eyebrow brand-accent">capa do perfil</span>{draft.coverUrl && <img src={draft.coverUrl} alt="Prévia da capa do perfil" /> }<input type="file" accept="image/jpeg,image/png,image/webp" onChange={event => { const file = event.target.files?.[0]; if (file) onUploadAsset(file, "coverUrl"); event.currentTarget.value = ""; }} /><small>Uma imagem horizontal para apresentar a cena do projeto.</small></label></div><div className="form-grid"><label>Nome artístico<input value={draft.name} onChange={event => setDraft({ ...draft, name: event.target.value })} /></label><label>@ do projeto<input value={draft.handle} onChange={event => setDraft({ ...draft, handle: event.target.value })} /></label><label>Você é<select value={draft.profileType} onChange={event => setDraft({ ...draft, profileType: event.target.value as ArtistDraft["profileType"] })}>{Object.entries(profileLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label><label>Cidade<BrazilCityPicker value={draft.city} onChange={city => setDraft({ ...draft, city })} /></label><label>Gênero<input value={draft.genre} onChange={event => setDraft({ ...draft, genre: event.target.value })} /></label></div><label>Bio<textarea maxLength={1000} value={draft.bio} onChange={event => setDraft({ ...draft, bio: event.target.value })} /></label><label>Manifesto<textarea maxLength={1500} value={draft.manifesto} onChange={event => setDraft({ ...draft, manifesto: event.target.value })} placeholder="O que você quer fortalecer na cena?" /></label><div className="form-grid"><label>Instagram<input type="url" value={draft.instagramUrl ?? ""} onChange={event => setDraft({ ...draft, instagramUrl: event.target.value })} placeholder="https://instagram.com/..." /></label><label>Bandcamp<input type="url" value={draft.bandcampUrl ?? ""} onChange={event => setDraft({ ...draft, bandcampUrl: event.target.value })} placeholder="https://..." /></label><label>Link de apoio<input type="url" value={draft.supportUrl ?? ""} onChange={event => setDraft({ ...draft, supportUrl: event.target.value })} placeholder="https://apoia.se/..." /></label><label>Chave Pix<input value={draft.pixUrl ?? ""} onChange={event => setDraft({ ...draft, pixUrl: event.target.value })} placeholder="sua-chave" /></label><label>Merch<input type="url" value={draft.merchUrl ?? ""} onChange={event => setDraft({ ...draft, merchUrl: event.target.value })} placeholder="https://..." /></label></div></div><div className="content-section"><SectionTitle eyebrow="desempenho" title="Faixas mais ouvidas" />{stats?.topTracks?.length ? <div className="activity-list">{stats.topTracks.map(track => <div className="activity-item" key={track.id}><span className="activity-icon" style={{ background: "#e53946" }} /><div><strong>{track.title}</strong><span>{track.plays} reproduções</span></div><button className="icon-button quiet" type="button" aria-label={`Remover ${track.title}`} onClick={() => onRemoveTrack(track.id)}><X size={15} /></button></div>)}</div> : <EmptyState title="Ainda não há reproduções." message="Publique uma faixa e compartilhe seu perfil para começar a acompanhar a cena." />}</div></div>;
}

type AudioPreset = "flat" | "voz" | "grave" | "brilho" | "noite" | "palco";
type AudioSettings = { preset: AudioPreset; bass: number; mid: number; treble: number };
const audioPresets: Array<{ id: AudioPreset; label: string; description: string; bass: number; mid: number; treble: number }> = [
  { id: "flat", label: "Neutro", description: "Sem correção", bass: 0, mid: 0, treble: 0 },
  { id: "voz", label: "Voz", description: "Vocal e letra à frente", bass: -2, mid: 4, treble: 2 },
  { id: "grave", label: "Grave", description: "Peso para rap e beat", bass: 6, mid: 1, treble: -1 },
  { id: "brilho", label: "Brilho", description: "Detalhe para guitarras", bass: -1, mid: 2, treble: 5 },
  { id: "noite", label: "Noite", description: "Escuta mais suave", bass: -3, mid: 2, treble: -4 },
  { id: "palco", label: "Palco", description: "Impacto de show ao vivo", bass: 4, mid: 0, treble: 3 },
];
function readAudioSettings(): AudioSettings {
  const fallback: AudioSettings = { preset: "flat", bass: 0, mid: 0, treble: 0 };
  if (typeof window === "undefined") return fallback;
  try {
    const parsed = JSON.parse(window.localStorage.getItem("cena-audio-settings") || "null") as Partial<AudioSettings> | null;
    if (!parsed) return fallback;
    const validPreset = audioPresets.some(item => item.id === parsed.preset) ? parsed.preset as AudioPreset : "flat";
    return { preset: validPreset, bass: Number.isFinite(parsed.bass) ? Math.max(-8, Math.min(8, Number(parsed.bass))) : 0, mid: Number.isFinite(parsed.mid) ? Math.max(-8, Math.min(8, Number(parsed.mid))) : 0, treble: Number.isFinite(parsed.treble) ? Math.max(-8, Math.min(8, Number(parsed.treble))) : 0 };
  } catch { return fallback; }
}
function Player({ track, isPlaying, onToggle, onNext, onPrevious, progress, duration, onSeek, queueCount, onQueueOpen, audioSettings, onPreset, onBandChange, audioSupported, audioLoading, audioError, onRetry }: { track: SceneTrack; isPlaying: boolean; onToggle: () => void; onNext: () => void; onPrevious: () => void; progress: number; duration: number; onSeek: (value: number) => void; queueCount: number; onQueueOpen: () => void; audioSettings: AudioSettings; onPreset: (preset: AudioPreset) => void; onBandChange: (band: "bass" | "mid" | "treble", value: number) => void; audioSupported: boolean; audioLoading: boolean; audioError: string | null; onRetry: () => void }) {
  const [showAudio, setShowAudio] = useState(false);
  const bands: Array<{ id: "bass" | "mid" | "treble"; label: string; value: number }> = [{ id: "bass", label: "Grave", value: audioSettings.bass }, { id: "mid", label: "Médio", value: audioSettings.mid }, { id: "treble", label: "Agudo", value: audioSettings.treble }];
  const retryableError = Boolean(audioError && track.audioUrl);
  const sourceLabel = track.sourceType && track.sourceType !== "upload" ? { spotify: "Spotify", youtube: "YouTube", bandcamp: "Bandcamp", soundcloud: "SoundCloud" }[track.sourceType] : null;
  return <footer className={`scene-player ${isPlaying ? "is-playing" : ""}`} aria-live="polite"><div className="player-track"><img src={track.cover} alt={`Capa de ${track.title}, ${track.artist}`} onError={event => { event.currentTarget.onerror = null; event.currentTarget.src = "/assets/cover-abstract.jpg"; }} /><div><strong>{track.title}</strong><span>{track.artist}</span>{audioLoading && <small className="player-status">carregando áudio…</small>}{audioError && <small className="player-status is-error">{audioError}</small>}</div></div>{track.embedUrl ? <div className="external-player-embed"><iframe title={`Player de ${track.title} em ${sourceLabel || "plataforma externa"}`} src={track.embedUrl} loading="lazy" allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture" referrerPolicy="strict-origin-when-cross-origin" /></div> : track.externalUrl ? <a className="external-player-link" href={track.externalUrl} target="_blank" rel="noreferrer">Abrir no {sourceLabel || "serviço original"} <ArrowUpRight size={13} /></a> : null}<div className="player-controls"><button className="player-skip" onClick={onPrevious} aria-label="Faixa anterior"><SkipBack size={16} fill="currentColor" /></button><button className="player-play" onClick={retryableError ? onRetry : onToggle} aria-label={retryableError ? "Tentar tocar novamente" : audioError ? "Áudio ainda não disponível" : isPlaying ? "Pausar" : "Tocar"} disabled={audioLoading || Boolean(audioError && !retryableError)}>{audioError ? <CirclePlay size={18} fill="currentColor" /> : isPlaying ? <Pause size={18} fill="currentColor" /> : <Play size={18} fill="currentColor" />}</button><button className="player-skip" onClick={onNext} aria-label="Próxima faixa"><SkipForward size={16} fill="currentColor" /></button><button className={`player-audio-toggle ${showAudio ? "is-active" : ""}`} onClick={() => setShowAudio(value => !value)} aria-label="Abrir melhoria inteligente do som" aria-expanded={showAudio}><SlidersHorizontal size={16} /></button></div><div className="player-progress"><button className="queue-count" onClick={onQueueOpen} aria-label="Abrir fila de reprodução">fila {queueCount}</button><span>{formatTime(progress)}</span><input type="range" min="0" max={Math.max(duration, track.duration)} value={Math.min(progress, Math.max(duration, track.duration))} onChange={event => onSeek(Number(event.target.value))} aria-label="Posição da faixa" disabled={Boolean(audioError)} /><span>{formatTime(duration || track.duration)}</span></div>{showAudio && <div className="audio-panel" role="dialog" aria-label="Melhoria inteligente do som"><div className="audio-panel-head"><div><span className="eyebrow brand-accent">som inteligente</span><strong>Equalizador da CENA.</strong></div><small>{audioSupported ? "Processamento neste dispositivo" : "Equalizador indisponível neste navegador"}</small></div><div className="audio-presets">{audioPresets.map(preset => <button key={preset.id} className={audioSettings.preset === preset.id ? "active" : ""} onClick={() => onPreset(preset.id)} disabled={!audioSupported} title={preset.description}>{preset.label}</button>)}</div><div className="audio-bands">{bands.map(band => <label key={band.id}><span>{band.label}<strong>{band.value > 0 ? "+" : ""}{band.value} dB</strong></span><input type="range" min="-8" max="8" step="1" value={band.value} onChange={event => onBandChange(band.id, Number(event.target.value))} disabled={!audioSupported} aria-label={`Ajuste de ${band.label}`} /></label>)}</div><p className="audio-note">Os ajustes são locais, não alteram o arquivo original e ficam salvos neste dispositivo.</p></div>}</footer>;
}
type StoredPlayerState = { trackId: number; position: number; currentTrackIndex: number; queue: number[]; recentTrackIds: number[] };

function readStoredPlayerState(): StoredPlayerState {
  if (typeof window === "undefined") return { trackId: 0, position: 0, currentTrackIndex: 0, queue: [], recentTrackIds: [] };
  try {
    const raw = window.localStorage.getItem("cena-player-state");
    if (!raw) return { trackId: 0, position: 0, currentTrackIndex: 0, queue: [], recentTrackIds: [] };
    const parsed = JSON.parse(raw) as Partial<StoredPlayerState>;
    return {
      trackId: Number.isFinite(parsed.trackId) ? Number(parsed.trackId) : 0,
      position: Number.isFinite(parsed.position) ? Math.max(0, Number(parsed.position)) : 0,
      currentTrackIndex: Number.isFinite(parsed.currentTrackIndex) ? Math.max(0, Number(parsed.currentTrackIndex)) : 0,
      queue: Array.isArray(parsed.queue) ? parsed.queue.filter((id): id is number => Number.isInteger(id)) : [],
      recentTrackIds: Array.isArray(parsed.recentTrackIds) ? parsed.recentTrackIds.filter((id): id is number => Number.isInteger(id)).slice(0, 20) : [],
    };
  } catch {
    return { trackId: 0, position: 0, currentTrackIndex: 0, queue: [], recentTrackIds: [] };
  }
}

export default function Home() {
  const { user, isAuthenticated, logout } = useAuth();
  const [location, setLocation] = useLocation();
  const publicArtistHandle = getPublicArtistHandle(location);
  const isPublicArtistPath = location.split(/[?#]/, 1)[0]?.startsWith("/artistas/") ?? false;
  const handleLogout = () => {
    setShowMenu(false);
    setIsPlaying(false);
    void logout().then(() => { setSelectedArtist(null); goTo("home"); toast.success("Você saiu da Cena."); }).catch(() => toast.error("Não foi possível sair agora. Tente novamente."));
  };
  const [view, setView] = useState<View>(() => new URLSearchParams(window.location.search).get("bandLogin") === "success" ? "profile" : viewFromPath(location));
  const [activeGenre, setActiveGenre] = useState("Tudo");
  const [activeCity, setActiveCity] = useState(() => { try { const saved = window.localStorage.getItem("cena-city") || ""; return /^(campinas)(,\s*sp)?$/i.test(saved.trim()) ? "" : saved; } catch { return ""; } });
  const [searchTerm, setSearchTermState] = useState("");
  const setSearchTerm = (value: string) => setSearchTermState(value.slice(0, 120));
  const [currentTrackIndex, setCurrentTrackIndex] = useState(() => readStoredPlayerState().currentTrackIndex);
  const [playbackTrackOverride, setPlaybackTrackOverride] = useState<SceneTrack | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [audioLoading, setAudioLoading] = useState(false);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [progress, setProgress] = useState(() => readStoredPlayerState().position);
  const [duration, setDuration] = useState(0);
  const [followed, setFollowed] = useState<number[]>([]);
  const [interested, setInterested] = useState<number[]>([]);
  const [savedTracks, setSavedTracks] = useState<number[]>([]);
  const [selectedArtist, setSelectedArtist] = useState<SceneArtist | null>(null);
  const [showAuth, setShowAuth] = useState(false);
  const [showArtistSignupForm, setShowArtistSignupForm] = useState(false);
  const [authIntent, setAuthIntent] = useState<"login" | "create">("login");
  const [showMenu, setShowMenu] = useState(false);
  const [showDeleteAccountDialog, setShowDeleteAccountDialog] = useState(false);
  const [deleteConfirmationText, setDeleteConfirmationText] = useState("");
  const [role, setRole] = useState<"listener" | "artist">("listener");
  const [showPlaylist, setShowPlaylist] = useState(false);
  const [trackToAdd, setTrackToAdd] = useState<number | null>(null);
  const [queue, setQueue] = useState<number[]>(() => readStoredPlayerState().queue);
  const [recentTrackIds, setRecentTrackIds] = useState<number[]>(() => readStoredPlayerState().recentTrackIds);
  const [hasPlaybackIntent, setHasPlaybackIntent] = useState(false);
  const [showQueue, setShowQueue] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [installPrompt, setInstallPrompt] = useState<any>(null);
  const [playlistName, setPlaylistName] = useState("");
  const [collaborative, setCollaborative] = useState(true);
  const [uploadDraft, setUploadDraft] = useState<UploadDraft>(() => ({ title: "", sourceType: "spotify", externalUrl: "", album: "", genre: "Punk", city: "", description: "", releaseType: "single", releaseDate: "", visibility: "public", creditsNote: "", rights: false, aiPolicyAccepted: false, collectiveId: null, ...readSavedUploadDraft(), audio: null, cover: null, bookletPages: [] }));
  const [artistDraft, setArtistDraft] = useState<ArtistDraft>(() => readPendingArtistDraft() ?? { name: "", handle: "", city: "", contactEmail: "", members: "", distributionConsentAccepted: false, authorshipDeclared: false, profileType: "band", genre: "", bio: "", manifesto: "", instagramUrl: "", bandcampUrl: "", supportUrl: "", pixUrl: "", merchUrl: "" });
  const [listenerDraft, setListenerDraft] = useState<ListenerDraft>({ fullName: "", phone: "", city: "", interests: "", sexGender: "" });
  const [showArtistStudio, setShowArtistStudio] = useState(false);
  const [selectedCollectiveId, setSelectedCollectiveId] = useState<number | null>(null);
  const [inviteLink, setInviteLink] = useState("");
  const inviteAttemptRef = useRef<string | null>(null);
  const pendingRoleAttemptRef = useRef<"listener" | "artist" | null>(null);
  const [uploadStatus, setUploadStatus] = useState("");
  const [trackSuggestion, setTrackSuggestion] = useState<TrackSuggestion | null>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const audioFiltersRef = useRef<{ bass: BiquadFilterNode; mid: BiquadFilterNode; treble: BiquadFilterNode } | null>(null);
  const playbackIntentRef = useRef(0);
  const recordedPlaybackIntentRef = useRef(-1);
  const [audioSettings, setAudioSettings] = useState<AudioSettings>(() => readAudioSettings());
  const [audioSupported, setAudioSupported] = useState(false);
  const uploadIdRef = useRef<string | null>(null);
  const accountTypeMutation = trpc.scene.setAccountType.useMutation({ onError: error => toast.error(error.message.includes("10001") || error.message.toLowerCase().includes("login") ? "Sua sessão expirou. Entre novamente para continuar." : error.message) });
  const followMutation = trpc.scene.followArtist.useMutation();
  const interestMutation = trpc.scene.interestEvent.useMutation();
  const saveTrackMutation = trpc.scene.saveTrack.useMutation();
  const playMutation = trpc.scene.recordPlay.useMutation();
  const playlistMutation = trpc.scene.createPlaylist.useMutation();
  const addTrackMutation = trpc.scene.addTrackToPlaylist.useMutation();
  const eventMutation = trpc.scene.createEvent.useMutation();
  const deleteEventMutation = trpc.scene.deleteEvent.useMutation();
  const deleteAccountMutation = trpc.auth.deleteAccount.useMutation();
  const cancelEventMutation = trpc.scene.cancelEvent.useMutation();
  const updateEventMutation = trpc.scene.updateEvent.useMutation();
  const cleanupUploadMutation = trpc.scene.cleanupUpload.useMutation();
  const trackMutation = trpc.scene.createTrack.useMutation();
  const suggestTrackMetadataMutation = trpc.scene.suggestTrackMetadata.useMutation({ onSuccess: suggestion => { setTrackSuggestion(suggestion); setUploadDraft(previous => ({ ...previous, title: previous.title || suggestion.album, album: suggestion.album || previous.album, genre: suggestion.genre || previous.genre, description: suggestion.description || previous.description, creditsNote: suggestion.creditsNote || previous.creditsNote })); toast.success("Sugestão criada. Revise antes de publicar."); }, onError: error => toast.error(error.message) });
  const takedownMutation = trpc.scene.takedownTrack.useMutation();
  const reportMutation = trpc.scene.reportContent.useMutation();
  const artistProfileMutation = trpc.scene.createArtistProfile.useMutation({ onError: error => toast.error(error.message.includes("10001") || error.message.toLowerCase().includes("login") ? "Sua sessão expirou. Entre novamente para continuar." : error.message) });
  const updateArtistProfileMutation = trpc.scene.updateArtistProfile.useMutation();
  const updateTrackCreditsMutation = trpc.scene.updateTrackCredits.useMutation();
  const listenerProfileMutation = trpc.scene.updateListenerProfile.useMutation({ onError: error => toast.error(error.message.includes("10001") || error.message.toLowerCase().includes("login") ? "Sua sessão expirou. Entre novamente para continuar." : error.message) });
  const listenerProfile = trpc.scene.listenerProfile.useQuery(undefined, { enabled: isAuthenticated, staleTime: 30_000 });
  const notifications = trpc.scene.notifications.useQuery(undefined, { enabled: isAuthenticated, staleTime: 15_000 });
  const markNotificationsReadMutation = trpc.scene.markNotificationsRead.useMutation();
  const utils = trpc.useUtils();
  useEffect(() => {
    const profile = listenerProfile.data;
    if (!profile) return;
    setListenerDraft({ fullName: profile.fullName ?? "", phone: profile.phone ?? "", city: profile.city ?? "", interests: profile.interests.join(", "), sexGender: profile.sexGender ?? "" });
  }, [listenerProfile.data]);
  const openDeleteAccountDialog = () => {
    setDeleteConfirmationText("");
    setShowMenu(false);
    setShowDeleteAccountDialog(true);
  };
  const handleDeleteAccount = () => {
    if (deleteConfirmationText.trim().toUpperCase() !== "EXCLUIR" || deleteAccountMutation.isPending) return;
    deleteAccountMutation.mutate({ confirmation: "EXCLUIR" }, {
      onSuccess: async result => {
        setShowDeleteAccountDialog(false);
        setDeleteConfirmationText("");
        setIsPlaying(false);
        setQueue([]);
        setRecentTrackIds([]);
        try { await logout(); } catch { /* A conta já foi removida e a sessão é inválida no servidor. */ }
        try {
          localStorage.removeItem("manus-runtime-user-info");
          localStorage.removeItem("cena-player-state");
          localStorage.removeItem("cena-upload-draft-v2");
          sessionStorage.removeItem("manus-cookie");
        } catch { /* Armazenamento local é opcional. */ }
        utils.scene.library.setData(undefined, undefined);
        utils.scene.notifications.setData(undefined, undefined);
        utils.scene.myArtistProfile.setData(undefined, undefined);
        utils.scene.myCollectives.setData(undefined, undefined);
        utils.scene.pendingCollectiveInvites.setData(undefined, undefined);
        setSelectedArtist(null);
        setLocation("/");
        toast.success("Sua conta do CENA foi excluída.");
        if (result.mediaCleanup === "not_confirmed_orphan_possible") toast.message("A conta foi excluída. A remoção física de arquivos do storage não foi confirmada; mídias podem permanecer órfãs.");
      },
      onError: error => toast.error(error.message || "Não foi possível excluir sua conta. Tente novamente."),
    });
  };
  const customNotificationMutation = trpc.scene.createCustomNotification.useMutation({ onSuccess: result => { toast.success(`Notificação enviada para ${result.created} conta${result.created === 1 ? "" : "s"}.`); void utils.scene.notifications.invalidate(); }, onError: error => toast.error(error.message) });
  const moderationReports = trpc.scene.moderationReports.useQuery({}, { enabled: isAuthenticated && user?.role === "admin" && user?.adminRole !== "agenda", staleTime: 15_000 });
  const auditLogs = trpc.scene.auditLogs.useQuery(undefined, { enabled: isAuthenticated && user?.role === "admin" && user?.adminRole !== "agenda", staleTime: 15_000 });
  const myCollectives = trpc.scene.myCollectives.useQuery(undefined, { enabled: isAuthenticated && (user?.accountType === "artist" || user?.role === "admin"), staleTime: 30_000 });
  const pendingCollectiveInvites = trpc.scene.pendingCollectiveInvites.useQuery(undefined, { enabled: isAuthenticated, staleTime: 15_000 });
  const acceptPendingInviteMutation = trpc.scene.acceptPendingCollectiveInvite.useMutation({ onSuccess: () => { void pendingCollectiveInvites.refetch(); void myCollectives.refetch(); toast.success("Você entrou no coletivo."); }, onError: error => toast.error(error.message) });
  const declinePendingInviteMutation = trpc.scene.declineCollectiveInvite.useMutation({ onSuccess: () => { void pendingCollectiveInvites.refetch(); toast.success("Convite recusado."); }, onError: error => toast.error(error.message) });
  const collectiveMembers = trpc.scene.collectiveMembers.useQuery({ collectiveId: selectedCollectiveId ?? 0 }, { enabled: Boolean(selectedCollectiveId), staleTime: 15_000 });
  const updateCollectiveMemberMutation = trpc.scene.updateCollectiveMember.useMutation({ onSuccess: () => { void collectiveMembers.refetch(); void myCollectives.refetch(); toast.success("Permissão atualizada."); }, onError: error => toast.error(error.message) });
  const removeCollectiveMemberMutation = trpc.scene.removeCollectiveMember.useMutation({ onSuccess: () => { void collectiveMembers.refetch(); toast.success("Acesso removido do coletivo."); }, onError: error => toast.error(error.message) });
  const createCollectiveInviteMutation = trpc.scene.createCollectiveInvite.useMutation({ onSuccess: result => { setInviteLink(`${window.location.origin}?convite=${result.token}`); toast.success("Convite gerado por 7 dias."); }, onError: error => toast.error(error.message) });
  const inviteTokenFromUrl = new URLSearchParams(location.split("?")[1] || "").get("convite");
  const collectiveInvitePreview = trpc.scene.previewCollectiveInvite.useQuery({ token: inviteTokenFromUrl ?? "" }, { enabled: Boolean(isAuthenticated && inviteTokenFromUrl), staleTime: 30_000 });
  const acceptCollectiveInviteMutation = trpc.scene.acceptCollectiveInvite.useMutation({ onSuccess: () => { setLocation("/perfil"); void myCollectives.refetch(); toast.success("Você entrou no coletivo."); }, onError: error => toast.error(error.message) });
  const updateModerationReportMutation = trpc.scene.updateModerationReport.useMutation({ onSuccess: () => { void moderationReports.refetch(); void utils.scene.discovery.invalidate(); toast.success("Decisão de moderação registrada."); }, onError: error => toast.error(error.message) });
  const hideReportedContentMutation = trpc.scene.hideReportedContent.useMutation({ onSuccess: result => { void moderationReports.refetch(); void utils.scene.discovery.invalidate(); toast.success(result.hidden ? "Conteúdo ocultado e denúncia resolvida." : "Não foi possível localizar o conteúdo."); }, onError: error => toast.error(error.message) });
  const discovery = trpc.scene.discovery.useQuery({ city: activeCity, genre: activeGenre, search: searchTerm.slice(0, 120) }, { staleTime: 30_000 });
  // Perfis compartilhados não podem depender dos filtros/cidade ou do estado em memória da Home.
  const publicArtistLookup = trpc.scene.discovery.useQuery(
    { city: "", genre: "Tudo", search: publicArtistHandle ?? "" },
    { enabled: Boolean(publicArtistHandle), staleTime: 30_000 },
  );
  const matchedPublicArtist = findArtistByHandle(publicArtistLookup.data?.artists, publicArtistHandle);
  const publicArtistDetails = trpc.scene.discovery.useQuery(
    { city: "", genre: "Tudo", search: matchedPublicArtist?.name ?? "" },
    { enabled: Boolean(publicArtistHandle && matchedPublicArtist), staleTime: 30_000 },
  );
  const library = trpc.scene.library.useQuery(undefined, { enabled: isAuthenticated, staleTime: 15_000 });
  const managedEvents = trpc.scene.myEvents.useQuery(undefined, { enabled: isAuthenticated && (user?.accountType === "artist" || user?.role === "admin"), staleTime: 15_000 });
  const artistStats = trpc.scene.artistStats.useQuery(undefined, { enabled: isAuthenticated && (user?.accountType === "artist" || user?.role === "admin"), staleTime: 30_000 });
  const artistProfile = trpc.scene.myArtistProfile.useQuery(undefined, { enabled: isAuthenticated && (user?.accountType === "artist" || user?.role === "admin"), staleTime: 15_000 });
  const artistProfileComplete = hasSavedArtistIdentity(artistProfile.data);
  const artistCatalog = trpc.scene.artistCatalog.useQuery(undefined, { enabled: isAuthenticated && (user?.accountType === "artist" || user?.role === "admin"), staleTime: 15_000 });
  useEffect(() => {
    try { window.localStorage.setItem("cena-city", activeCity); } catch { /* storage optional */ }
  }, [activeCity]);
  useEffect(() => {
    try {
      const { audio: _audio, cover: _cover, bookletPages: _bookletPages, ...textDraft } = uploadDraft;
      window.localStorage.setItem("cena-upload-draft-v2", JSON.stringify(textDraft));
    } catch { /* rascunho local é opcional */ }
  }, [uploadDraft]);
  useEffect(() => {
    if (!library.data) return;
    setFollowed(library.data.followedArtistIds ?? []);
    setInterested(library.data.interestedEventIds ?? []);
    setSavedTracks(library.data.savedTrackIds ?? []);
  }, [library.data]);
  useEffect(() => {
    if (!artistProfile.data) return;
    setArtistDraft({ name: artistProfile.data.name, handle: artistProfile.data.handle, city: artistProfile.data.city, contactEmail: artistProfile.data.contactEmail ?? "", members: artistProfile.data.members ?? "", distributionConsentAccepted: Boolean(artistProfile.data.distributionConsentAt), authorshipDeclared: Boolean(artistProfile.data.authorshipDeclarationAt), profileType: artistProfile.data.profileType ?? "solo", genre: artistProfile.data.genre ?? "", bio: artistProfile.data.bio ?? "", manifesto: artistProfile.data.manifesto ?? "", instagramUrl: artistProfile.data.instagramUrl ?? "", bandcampUrl: artistProfile.data.bandcampUrl ?? "", supportUrl: artistProfile.data.supportUrl ?? "", pixUrl: artistProfile.data.pixUrl ?? "", merchUrl: artistProfile.data.merchUrl ?? "" });
  }, [artistProfile.data]);
  useEffect(() => {
    if (!user) return;
    setListenerDraft({ fullName: user.name ?? "", phone: "", city: user.city ?? "", interests: user.favoriteGenres ?? "", sexGender: "" });
  }, [user]);
  const content = useMemo<typeof fallbackContent>(() => {
    if (discovery.error) return { ...fallbackContent, tracks: [], artists: [], events: [], source: "unavailable" as const };
    if (!discovery.data) return { ...fallbackContent, tracks: [], artists: [], events: [], source: "unavailable" as const };
    return {
      ...fallbackContent,
      ...discovery.data,
      source: discovery.data.source,
      tracks: discovery.data.tracks.map(track => ({
        ...track,
        genre: track.genre ?? "Cena local",
        audioUrl: track.audioUrl ?? undefined,
        creditsNote: track.creditsNote ?? undefined,
        bookletPages: parseBookletPages(track.bookletPages),
        externalUrl: track.externalUrl ?? undefined,
        embedUrl: track.embedUrl ?? (track.externalUrl ? parseExternalTrackUrl(track.externalUrl)?.embedUrl : null),
        cover: track.cover || sceneTracks[0].cover,
        accent: track.accent || "#e53946",
      })),
      artists: discovery.data.artists.map(artist => ({
        ...artist,
        genre: artist.genre || "Cena local",
        bio: artist.bio || "",
        manifesto: artist.manifesto ?? undefined,
        supportUrl: artist.supportUrl ?? undefined,
        pixUrl: artist.pixUrl ?? undefined,
        merchUrl: artist.merchUrl ?? undefined,
        image: artist.image || sceneArtists[0].image,
        accent: artist.accent || "#e53946",
        followers: artist.followers || "—",
      })),
      events: discovery.data.events.map(event => ({
        ...event,
        description: event.description || "Uma noite para ouvir a cidade de perto.",
        day: event.day || "—",
        month: event.month || "—",
        time: event.time || "—",
        color: event.color || "coral",
        interest: event.interest || 0,
        ticketUrl: event.ticketUrl ?? undefined,
        accessibility: event.accessibility ?? undefined,
        ageRating: event.ageRating ?? undefined,
        program: event.program ?? undefined,
        eventType: event.eventType ?? "show",
        admissionType: event.admissionType ?? "ticket",
        safeSpace: Boolean(event.safeSpace),
        canceledAt: undefined,
      })),
    };
  }, [discovery.data]);
  const routeArtistCandidate = matchedPublicArtist
    ? {
        ...matchedPublicArtist,
        profileType: matchedPublicArtist.profileType ?? "solo",
        genre: matchedPublicArtist.genre || "Cena local",
        bio: matchedPublicArtist.bio || "",
        manifesto: matchedPublicArtist.manifesto ?? undefined,
        image: matchedPublicArtist.image || sceneArtists[0].image,
        accent: matchedPublicArtist.accent || "#e53946",
        followers: matchedPublicArtist.followers || "—",
      } satisfies SceneArtist
    : findArtistByHandle(content.artists, publicArtistHandle)
      ?? findArtistByHandle(selectedArtist ? [selectedArtist] : undefined, publicArtistHandle);
  const routeArtistContent = useMemo<typeof fallbackContent>(() => {
    const result = publicArtistDetails.data;
    if (!result || result.source !== "database" || !routeArtistCandidate) return content;
    const artistId = routeArtistCandidate.id;
    return {
      ...content,
      source: "database" as const,
      tracks: result.tracks.filter(track => track.artistId === artistId).map(track => ({
        ...track,
        genre: track.genre ?? "Cena local",
        audioUrl: track.audioUrl ?? undefined,
        creditsNote: track.creditsNote ?? undefined,
        bookletPages: parseBookletPages(track.bookletPages),
        externalUrl: track.externalUrl ?? undefined,
        embedUrl: track.embedUrl ?? (track.externalUrl ? parseExternalTrackUrl(track.externalUrl)?.embedUrl : null),
        cover: track.cover || sceneTracks[0].cover,
        accent: track.accent || "#e53946",
      })),
      events: result.events.filter(event => event.artistId === artistId).map(event => ({
        ...event,
        description: event.description || "Uma noite para ouvir a cidade de perto.",
        day: event.day || "—",
        month: event.month || "—",
        time: event.time || "—",
        color: event.color || "coral",
        interest: event.interest || 0,
        ticketUrl: event.ticketUrl ?? undefined,
        accessibility: event.accessibility ?? undefined,
        ageRating: event.ageRating ?? undefined,
        program: event.program ?? undefined,
        eventType: event.eventType ?? "show",
        admissionType: event.admissionType ?? "ticket",
        safeSpace: Boolean(event.safeSpace),
        canceledAt: undefined,
      })),
    };
  }, [content, publicArtistDetails.data, routeArtistCandidate]);
  const recentTracks = useMemo<SceneTrack[]>(() => (isAuthenticated ? library.data?.recentTracks ?? [] : []).map(track => ({
    id: track.id,
    title: track.title,
    album: track.album ?? undefined,
    artist: track.artist,
    artistId: track.artistId,
    genre: track.genre ?? "Cena local",
    city: track.city ?? "",
    duration: track.duration ?? 0,
    cover: track.cover || sceneTracks[0].cover,
    bookletPages: parseBookletPages(track.bookletPages),
    accent: "#e53946",
    audioUrl: track.audioUrl ?? undefined,
    sourceType: track.sourceType ?? undefined,
    externalUrl: track.externalUrl ?? undefined,
    embedUrl: track.externalUrl ? parseExternalTrackUrl(track.externalUrl)?.embedUrl ?? null : null,
    releaseType: track.releaseType ?? undefined,
    creditsNote: track.creditsNote ?? undefined,
  })), [isAuthenticated, library.data?.recentTracks]);
  const artistProfileTracks = useMemo<SceneTrack[]>(() => (artistCatalog.data?.tracks ?? []).map(track => ({
    id: track.id,
    title: track.title,
    artist: track.artist,
    artistId: track.artistId,
    genre: track.genre ?? "Cena local",
    city: track.city,
    duration: track.duration ?? 0,
    cover: track.cover ?? sceneTracks[0].cover,
    bookletPages: parseBookletPages(track.bookletPages),
    accent: "#e53946",
    audioUrl: track.audioUrl ?? undefined,
    sourceType: track.sourceType ?? "upload",
    externalUrl: track.externalUrl ?? undefined,
    releaseType: track.releaseType ?? "single",
    creditsNote: track.creditsNote ?? undefined,
    credits: track.credits ?? [],
    visibility: track.visibility,
    moderationStatus: track.moderationStatus,
    removedAt: track.removedAt,
    releaseDate: track.releaseDate,
    playable: track.playable,
  })), [artistCatalog.data]);
  const currentTrack = playbackTrackOverride ?? content.tracks[currentTrackIndex] ?? content.tracks[0] ?? sceneTracks[0];
  const isArtist = user?.accountType === "artist" || user?.role === "admin";
  const canAccessUpload = Boolean(isAuthenticated && user?.accountType === "artist");
  useEffect(() => {
    if (discovery.isFetching || discovery.error) return;
    setQueue(previous => {
      const available = new Set(content.tracks.map(track => track.id));
      const next = previous.filter(trackId => available.has(trackId));
      if (next.length !== previous.length) toast.info(`A fila foi ajustada para a cena de ${activeCity}.`);
      return next;
    });
  }, [activeCity, content.tracks, discovery.isFetching]);

  useEffect(() => {
    setView(viewFromPath(location));
    const titles: Record<string, string> = { "/": "CENA. — o som da sua cidade", "/buscar": "Buscar na cena — CENA.", "/eventos": "Eventos locais — CENA.", "/biblioteca": "Sua biblioteca — CENA.", "/perfil": "Seu perfil — CENA.", "/enviar": "Enviar som — CENA." };
    const title = isPublicArtistPath ? (routeArtistCandidate ? `${routeArtistCandidate.name} — CENA.` : "Perfil de artista — CENA.") : titles[location] || "CENA. — o som da sua cidade";
    document.title = title;
    const description = routeArtistCandidate ? `${routeArtistCandidate.name}: ${routeArtistCandidate.bio || "perfil de artista independente no CENA."}` : "Descubra faixas, artistas e shows feitos por quem vive a cena local.";
    let meta = document.querySelector('meta[name="description"]') as HTMLMetaElement | null;
    if (!meta) { meta = document.createElement("meta"); meta.name = "description"; document.head.appendChild(meta); }
    meta.content = description;
    const canonical = document.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
    if (canonical) canonical.href = window.location.origin + location;
    const routeUrl = window.location.origin + location;
    let ogUrl = document.querySelector('meta[property="og:url"]') as HTMLMetaElement | null;
    if (!ogUrl) { ogUrl = document.createElement("meta"); ogUrl.setAttribute("property", "og:url"); document.head.appendChild(ogUrl); }
    ogUrl.content = routeUrl;
    let ogImage = document.querySelector('meta[property="og:image"]') as HTMLMetaElement | null;
    if (!ogImage) { ogImage = document.createElement("meta"); ogImage.setAttribute("property", "og:image"); document.head.appendChild(ogImage); }
    ogImage.content = routeArtistCandidate?.image || `${window.location.origin}/cena-logo.png`;
    ["og:title", "twitter:title"].forEach(property => { let tag = document.querySelector(`meta[property="${property}"], meta[name="${property}"]`) as HTMLMetaElement | null; if (!tag) { tag = document.createElement("meta"); tag.setAttribute(property.startsWith("og:") ? "property" : "name", property); document.head.appendChild(tag); } tag.content = title; });
    ["og:description", "twitter:description"].forEach(property => { let tag = document.querySelector(`meta[property="${property}"], meta[name="${property}"]`) as HTMLMetaElement | null; if (!tag) { tag = document.createElement("meta"); tag.setAttribute(property.startsWith("og:") ? "property" : "name", property); document.head.appendChild(tag); } tag.content = description; });
  }, [location, publicArtistHandle, routeArtistCandidate?.name, routeArtistCandidate?.bio, routeArtistCandidate?.image]);
  useEffect(() => {
    const handler = (event: Event) => { event.preventDefault(); setInstallPrompt(event); };
    window.addEventListener("beforeinstallprompt", handler);
    return () => window.removeEventListener("beforeinstallprompt", handler);
  }, []);

  useEffect(() => {
    if (selectedCollectiveId === null && myCollectives.data?.length) setSelectedCollectiveId(myCollectives.data[0].id);
  }, [selectedCollectiveId, myCollectives.data]);
  useEffect(() => { if (inviteTokenFromUrl && !isAuthenticated) setShowAuth(true); }, [inviteTokenFromUrl, isAuthenticated]);
  useEffect(() => {
    if (!isAuthenticated || !library.data) return;
    setFollowed(library.data.followedArtistIds);
    setInterested(library.data.interestedEventIds);
  }, [isAuthenticated, library.data]);

  useEffect(() => {
    let pendingRole: string | null = null;
    try { pendingRole = window.localStorage.getItem("cena-pending-role"); } catch { /* storage optional */ }
    if (
      !isAuthenticated ||
      (pendingRole !== "listener" && pendingRole !== "artist") ||
      accountTypeMutation.isPending ||
      pendingRoleAttemptRef.current === pendingRole
    ) return;

    const nextRole = pendingRole;
    pendingRoleAttemptRef.current = nextRole;
    setRole(nextRole);
    accountTypeMutation.mutate({ accountType: nextRole }, {
      onSuccess: async () => {
        try { window.localStorage.removeItem("cena-pending-role"); } catch { /* storage optional */ }
        pendingRoleAttemptRef.current = null;
        await utils.auth.me.invalidate();
        setShowAuth(false);
        if (nextRole === "artist") openMyArtistWorkspace();
        toast.success(nextRole === "artist" ? "Acesso artístico ativado. Vamos configurar seu projeto." : "Perfil de ouvinte ativado.");
      },
    });
  }, [isAuthenticated, accountTypeMutation.isPending, accountTypeMutation.mutate, utils]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || typeof window === "undefined") return;
    audio.crossOrigin = "anonymous";
    const AudioContextClass = window.AudioContext || (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextClass) return;
    try {
      const context = new AudioContextClass();
      const source = context.createMediaElementSource(audio);
      const bass = context.createBiquadFilter(); bass.type = "lowshelf"; bass.frequency.value = 160;
      const mid = context.createBiquadFilter(); mid.type = "peaking"; mid.frequency.value = 1000; mid.Q.value = 0.8;
      const treble = context.createBiquadFilter(); treble.type = "highshelf"; treble.frequency.value = 4000;
      source.connect(bass).connect(mid).connect(treble).connect(context.destination);
      audioContextRef.current = context; audioFiltersRef.current = { bass, mid, treble }; bass.gain.value = audioSettings.bass; mid.gain.value = audioSettings.mid; treble.gain.value = audioSettings.treble; setAudioSupported(true);
    } catch { setAudioSupported(false); }
    return () => { audioFiltersRef.current = null; audioContextRef.current?.close().catch(() => undefined); audioContextRef.current = null; };
  }, []);
  useEffect(() => {
    const filters = audioFiltersRef.current;
    if (!filters) return;
    filters.bass.gain.value = audioSettings.bass;
    filters.mid.gain.value = audioSettings.mid;
    filters.treble.gain.value = audioSettings.treble;
    try { window.localStorage.setItem("cena-audio-settings", JSON.stringify(audioSettings)); } catch { /* optional storage */ }
  }, [audioSettings]);
  useEffect(() => {
    try {
      window.localStorage.setItem("cena-player-state", JSON.stringify({ trackId: currentTrack.id, position: progress, currentTrackIndex, queue, recentTrackIds }));
    } catch {
      // Storage can be unavailable in private browsing; playback must continue.
    }
  }, [currentTrack.id, progress, currentTrackIndex, queue, recentTrackIds]);
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    if (!hasPlaybackIntent) return;
    setDuration(0);
    setAudioError(null);
    setAudioLoading(Boolean(currentTrack.audioUrl));
    if (!currentTrack.audioUrl) {
      audio.removeAttribute("src");
      audio.load();
      setIsPlaying(false);
      setAudioLoading(false);
      if (!currentTrack.embedUrl && !currentTrack.externalUrl) setAudioError("Esta faixa ainda não tem áudio publicado.");
      return;
    }
    audio.src = currentTrack.audioUrl;
    audio.load();
    if (isPlaying) audio.play().catch(() => { setIsPlaying(false); setAudioError("O navegador bloqueou a reprodução. Toque novamente para continuar."); });
  }, [currentTrack.id, currentTrack.audioUrl]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    if (isPlaying) { void audioContextRef.current?.resume(); audio.play().catch(() => setIsPlaying(false)); }
    else audio.pause();
  }, [isPlaying]);

  const playTrack = (track: SceneTrack) => {
    const index = content.tracks.findIndex(item => item.id === track.id);
    setPlaybackTrackOverride(index >= 0 ? null : track);
    setCurrentTrackIndex(index >= 0 ? index : 0);
    setProgress(0);
    if (!track.audioUrl && !track.embedUrl && !track.externalUrl) { setAudioError("Esta faixa ainda não tem áudio publicado."); setIsPlaying(false); toast.info("Essa faixa ainda está em processamento."); return; }
    playbackIntentRef.current += 1;
    setHasPlaybackIntent(true);
    setIsPlaying(true);
  };
  const recordCurrentPlayback = () => {
    if (!currentTrack.audioUrl || recordedPlaybackIntentRef.current === playbackIntentRef.current) return;
    recordedPlaybackIntentRef.current = playbackIntentRef.current;
    setRecentTrackIds(previous => [currentTrack.id, ...previous.filter(id => id !== currentTrack.id)].slice(0, 20));
    playMutation.mutate({ trackId: currentTrack.id }, {
      onSuccess: () => {
        if (isAuthenticated) void utils.scene.library.invalidate();
      },
    });
  };
  const retryPlayback = () => { if (!currentTrack.audioUrl) return; setAudioError(null); setAudioLoading(true); setIsPlaying(true); const audio = audioRef.current; if (audio) { audio.load(); void audio.play().catch(() => { setIsPlaying(false); setAudioLoading(false); setAudioError("Não foi possível retomar a reprodução."); }); } };
  const nextTrack = () => { if (!content.tracks.length) { setIsPlaying(false); return; } playbackIntentRef.current += 1; setCurrentTrackIndex(index => playbackTrackOverride ? 0 : (index + 1) % content.tracks.length); setPlaybackTrackOverride(null); setProgress(0); setIsPlaying(true); };
  const previousTrack = () => { if (!content.tracks.length) { setIsPlaying(false); return; } playbackIntentRef.current += 1; setCurrentTrackIndex(index => playbackTrackOverride ? content.tracks.length - 1 : (index - 1 + content.tracks.length) % content.tracks.length); setPlaybackTrackOverride(null); setProgress(0); setIsPlaying(true); };
  const onFollow = (artistId: number) => { if (!isAuthenticated) { setShowAuth(true); return; } const wasFollowing = followed.includes(artistId); setFollowed(value => wasFollowing ? value.filter(id => id !== artistId) : [...value, artistId]); followMutation.mutate({ artistId }, { onSuccess: () => { void utils.scene.library.invalidate(); }, onError: () => { setFollowed(value => wasFollowing ? [...value, artistId] : value.filter(id => id !== artistId)); toast.error("Não foi possível atualizar esse follow agora."); } }); };
  const onInterest = (eventId: number) => { if (!isAuthenticated) { setShowAuth(true); return; } const wasInterested = interested.includes(eventId); setInterested(value => wasInterested ? value.filter(id => id !== eventId) : [...value, eventId]); interestMutation.mutate({ eventId }, { onSuccess: () => { void utils.scene.library.invalidate(); }, onError: () => { setInterested(value => wasInterested ? [...value, eventId] : value.filter(id => id !== eventId)); toast.error("Não foi possível atualizar esse interesse agora."); } }); };
  const onSaveTrack = (trackId: number) => { if (!isAuthenticated) { setSavedTracks(value => value.includes(trackId) ? value.filter(id => id !== trackId) : [...value, trackId]); setShowAuth(true); return; } const wasSaved = savedTracks.includes(trackId); setSavedTracks(value => wasSaved ? value.filter(id => id !== trackId) : [...value, trackId]); if (content.source === "database") saveTrackMutation.mutate({ trackId }, { onSuccess: () => { void utils.scene.library.invalidate(); }, onError: () => { setSavedTracks(value => wasSaved ? [...value, trackId] : value.filter(id => id !== trackId)); toast.error("Não foi possível salvar essa faixa agora."); } }); else toast.success(wasSaved ? "Faixa removida das salvas." : "Faixa salva nesta sessão."); };
  const share = async (label: string, path?: string) => {
    const link = new URL(path || window.location.pathname, window.location.origin).toString();
    if (navigator.share) {
      try {
        await navigator.share({ title: `CENA. — ${label}`, url: link });
        toast.success(`${label} compartilhado.`);
        return;
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") {
          toast.info("Compartilhamento cancelado.");
          return;
        }
      }
    }
    try {
      if (!navigator.clipboard?.writeText) throw new Error("Clipboard API indisponível");
      await navigator.clipboard.writeText(link);
      toast.success(`Link de ${label.toLowerCase()} copiado.`);
    } catch {
      toast.error("Não foi possível copiar o link. Selecione e copie o endereço da página.");
    }
  };
  const installApp = async () => { if (installPrompt) { await installPrompt.prompt(); setInstallPrompt(null); return; } toast.info("No Chrome Android, abra ⋮ e escolha 'Adicionar à tela inicial' ou 'Instalar app'."); };
  const requestNotifications = async () => { if (!("Notification" in window)) { toast.info("Este navegador não oferece notificações web."); return; } const permission = await Notification.requestPermission(); toast.info(permission === "granted" ? "Avisos ativados neste dispositivo." : "Avisos não foram ativados."); };
  const chooseRole = (nextRole: "listener" | "artist") => {
    setRole(nextRole);
    if (!isAuthenticated) {
      if (nextRole === "artist" && authIntent === "create") {
        setShowArtistSignupForm(true);
        return;
      }
      try { window.localStorage.setItem("cena-pending-role", nextRole); } catch { /* storage optional */ }
      pendingRoleAttemptRef.current = null;
      startLogin();
      return;
    }

    try { window.localStorage.removeItem("cena-pending-role"); } catch { /* storage optional */ }
    pendingRoleAttemptRef.current = null;
    accountTypeMutation.mutate({ accountType: nextRole }, {
      onSuccess: async () => {
        await utils.auth.me.invalidate();
        setShowAuth(false);
        if (nextRole === "artist") openMyArtistWorkspace();
        toast.success(nextRole === "artist" ? "Acesso artístico ativado. Vamos configurar seu projeto." : "Perfil de ouvinte ativado.");
      },
    });
  };
  const continueArtistSignup = () => {
    const missing = [!artistDraft.name.trim() && "nome da banda", !artistDraft.contactEmail.trim() && "e-mail de contato", !artistDraft.members.trim() && "integrantes", !artistDraft.city.trim() && "cidade e estado", !artistDraft.distributionConsentAccepted && "autorização de divulgação e distribuição", !artistDraft.authorshipDeclared && "declaração de autoria"].filter(Boolean);
    if (missing.length) { toast.error(`Preencha antes de continuar: ${missing.join(", ")}.`); return; }
    try {
      window.localStorage.setItem("cena-pending-role", "artist");
      window.localStorage.setItem("cena-pending-artist-draft", JSON.stringify(artistDraft));
    } catch { toast.error("Não foi possível guardar a ficha neste dispositivo. Tente novamente."); return; }
    pendingRoleAttemptRef.current = null;
    setShowArtistSignupForm(false);
    startLogin();
  };
  const submitArtistProfile = () => {
    const missing = [!artistDraft.name.trim() && "nome da banda", !artistDraft.contactEmail.trim() && "e-mail de contato", !artistDraft.members.trim() && "integrantes", !artistDraft.city.trim() && "cidade e estado", !artistDraft.distributionConsentAccepted && "autorização de divulgação e distribuição", !artistDraft.authorshipDeclared && "declaração de autoria"].filter(Boolean);
    if (missing.length) { toast.error(`Preencha antes de salvar: ${missing.join(", ")}.`); return; }
    const profileInput = {
      ...artistDraft,
      distributionConsentAccepted: true as const,
      authorshipDeclared: true as const,
      handle: artistDraft.handle.trim() || artistDraft.name.trim().toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 70) || "projeto",
      genre: artistDraft.genre || undefined,
      bio: artistDraft.bio || undefined,
      manifesto: artistDraft.manifesto || undefined,
      supportUrl: artistDraft.supportUrl || undefined,
      pixUrl: artistDraft.pixUrl || undefined,
      merchUrl: artistDraft.merchUrl || undefined,
    };
    const onSaved = (persisted: boolean) => {
      try { window.localStorage.removeItem("cena-pending-artist-draft"); } catch { /* storage optional */ }
      void utils.scene.myArtistProfile.invalidate();
      setShowArtistStudio(true);
      openMyArtistWorkspace();
      toast.success(persisted ? "Perfil de artista salvo." : "Perfil salvo para a demonstração.");
    };
    if (artistProfile.data) {
      updateArtistProfileMutation.mutate(profileInput, { onSuccess: () => onSaved(true), onError: error => toast.error(error.message) });
    } else {
      artistProfileMutation.mutate(profileInput, { onSuccess: result => onSaved(result.persisted), onError: error => toast.error(error.message) });
    }
  };
  const saveArtistProfile = () => { updateArtistProfileMutation.mutate({ ...artistDraft, genre: artistDraft.genre || undefined, bio: artistDraft.bio || undefined, manifesto: artistDraft.manifesto || undefined, instagramUrl: artistDraft.instagramUrl || undefined, bandcampUrl: artistDraft.bandcampUrl || undefined, supportUrl: artistDraft.supportUrl || undefined, pixUrl: artistDraft.pixUrl || undefined, merchUrl: artistDraft.merchUrl || undefined }, { onSuccess: () => { void artistProfile.refetch(); toast.success("Perfil atualizado."); }, onError: error => toast.error(error.message) }); };
  const saveTrackCredits = async (trackId: number, credits: SceneTrackCredit[]) => { await updateTrackCreditsMutation.mutateAsync({ trackId, credits }); await artistCatalog.refetch(); await utils.scene.discovery.invalidate(); toast.success("Créditos da faixa atualizados."); };
  const saveListenerProfile = () => { const interests = listenerDraft.interests.split(",").map(value => value.trim()).filter(Boolean).slice(0, 20); listenerProfileMutation.mutate({ fullName: listenerDraft.fullName, phone: listenerDraft.phone, city: listenerDraft.city, interests, sexGender: listenerDraft.sexGender || undefined }, { onSuccess: () => { void utils.auth.me.invalidate(); void utils.scene.listenerProfile.invalidate(); toast.success("Perfil privado de ouvinte atualizado."); }, onError: error => toast.error(error.message) }); };
  const addTrackToPlaylist = (playlistId: number) => { if (!trackToAdd) return; addTrackMutation.mutate({ playlistId, trackId: trackToAdd }, { onSuccess: result => { setTrackToAdd(null); toast.success(result.added ? "Faixa adicionada à playlist." : "Essa faixa já está na playlist."); void utils.scene.library.invalidate(); }, onError: error => toast.error(error.message) }); };
  const removeFromQueue = (trackId: number) => setQueue(value => value.filter(id => id !== trackId));
  const onQueueTrack = (trackId: number) => { setQueue(value => value.includes(trackId) ? value : [...value, trackId]); toast.success("Faixa adicionada à fila."); };
  const openAddToPlaylist = (trackId: number) => { if (!isAuthenticated) { setShowAuth(true); return; } if (!library?.data?.playlists?.length) { goTo("library"); toast.info("Crie uma playlist antes de adicionar faixas."); return; } setTrackToAdd(trackId); };
  const createPlaylist = () => { if (!playlistName.trim()) return; if (!isAuthenticated) { setShowAuth(true); return; } playlistMutation.mutate({ name: playlistName.trim(), collaborative }, { onSuccess: result => { void utils.scene.library.invalidate(); setShowPlaylist(false); setPlaylistName(""); toast.success(result.persisted ? "Playlist criada na sua biblioteca." : "Playlist salva para a demonstração."); } }); };
  const createEvent = async (draft: { name: string; venue: string; city: string; eventDate: string; collectiveId?: number | null; eventType: NonNullable<SceneEvent["eventType"]>; admissionType: NonNullable<SceneEvent["admissionType"]>; description: string; program: string; accessibility: string; safeSpace: boolean; ageRating: string; ticketUrl?: string }): Promise<boolean> => {
    if (!isAuthenticated) { setShowAuth(true); return false; }
    if (!artistProfile.data) { toast.error("Complete seu perfil de artista antes de criar um evento."); goTo("profile"); return false; }
    try {
      const result = await eventMutation.mutateAsync({ ...draft, ticketUrl: draft.ticketUrl || undefined, program: draft.program || undefined, accessibility: draft.accessibility || undefined, ageRating: draft.ageRating || undefined, eventDate: new Date(draft.eventDate).toISOString(), collectiveId: draft.collectiveId || undefined });
      if (!result.persisted) { toast.error("O evento não foi salvo: o serviço de dados está indisponível. Seus dados continuam no formulário."); return false; }
      void utils.scene.discovery.invalidate();
      void managedEvents.refetch();
      toast.success("Evento publicado na agenda.");
      return true;
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível publicar o evento. Revise os dados e tente novamente.");
      return false;
    }
  };
  const removeTrack = (id: number) => { if (!window.confirm("Remover esta faixa da Cena? Ela ficará indisponível publicamente.")) return; takedownMutation.mutate({ trackId: id }, { onSuccess: () => { void utils.scene.discovery.invalidate(); void artistStats.refetch(); void artistCatalog.refetch(); toast.success("Faixa removida da publicação."); }, onError: error => toast.error(error.message) }); };
  const deleteEvent = (id: number) => { if (!window.confirm("Excluir este evento da agenda?")) return; deleteEventMutation.mutate({ id }, { onSuccess: () => { void managedEvents.refetch(); void utils.scene.discovery.invalidate(); toast.success("Evento excluído."); }, onError: error => toast.error(error.message) }); };
  const updateEvent = async (draft: { id: number; name: string; venue: string; city: string; eventDate: string; eventType: NonNullable<SceneEvent["eventType"]>; admissionType: NonNullable<SceneEvent["admissionType"]>; description: string; program: string; accessibility: string; safeSpace: boolean; ageRating: string; ticketUrl?: string }): Promise<boolean> => {
    try {
      await updateEventMutation.mutateAsync({ ...draft, ticketUrl: draft.ticketUrl || undefined, program: draft.program || undefined, accessibility: draft.accessibility || undefined, ageRating: draft.ageRating || undefined, eventDate: new Date(draft.eventDate).toISOString() });
      void managedEvents.refetch();
      void utils.scene.discovery.invalidate();
      toast.success("Evento atualizado.");
      return true;
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível atualizar o evento.");
      return false;
    }
  };
  const cancelEvent = (id: number) => { if (!window.confirm("Cancelar este evento e avisar quem marcou interesse?")) return; cancelEventMutation.mutate({ id }, { onSuccess: () => { void managedEvents.refetch(); void utils.scene.discovery.invalidate(); toast.success("Evento cancelado e interessados avisados."); }, onError: error => toast.error(error.message) }); };
  const reportArtist = (artistId: number) => { if (!isAuthenticated) { setShowAuth(true); return; } const reason = window.prompt("Por que você quer reportar este perfil?", "Conteúdo impróprio ou assédio"); if (!reason) return; reportMutation.mutate({ targetType: "artist", targetId: artistId, reason }, { onSuccess: () => toast.success("Recebemos o reporte. Vamos revisar com cuidado."), onError: error => toast.error(error.message) }); };
  const uploadFile = async (file: File, kind: "audio" | "image", slot = "primary") => {
    const maxAttempts = 3;
    let lastError: Error | null = null;
    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      try {
        const uploadKey = `${uploadIdRef.current ?? "pending"}-${kind}-${slot}`;
        const result = await new Promise<{ status: number; ok: boolean; stableUrl?: string; error?: string }>((resolve, reject) => {
          const request = new XMLHttpRequest();
          request.open("POST", "/api/upload");
          request.withCredentials = true;
          request.timeout = 300_000;
          for (const [name, value] of Object.entries({ ...readSessionAuthHeaders(), "Content-Type": file.type || mimeTypeForUploadName(kind, file.name), "X-Cena-Kind": kind, "X-Cena-File-Name": encodeURIComponent(file.name), "X-Cena-Upload-Key": uploadKey })) request.setRequestHeader(name, value);
          request.upload.onprogress = event => {
            const total = event.lengthComputable ? event.total : file.size;
            const percent = total ? Math.min(100, Math.round(event.loaded / total * 100)) : 0;
            setUploadStatus(`Enviando ${kind === "audio" ? "áudio" : "imagem"} — ${percent}%`);
          };
          request.onload = () => {
            let body: { stableUrl?: string; error?: string } = {};
            try { body = JSON.parse(request.responseText) as typeof body; } catch { /* erro HTTP sem JSON será traduzido abaixo */ }
            resolve({ status: request.status, ok: request.status >= 200 && request.status < 300, ...body });
          };
          request.onerror = () => reject(new Error("Falha de conexão durante o envio do arquivo."));
          request.ontimeout = () => reject(new Error("O envio demorou demais. O rascunho foi mantido; tente novamente."));
          request.onabort = () => reject(new Error("O envio foi interrompido. O rascunho foi mantido; tente novamente."));
          request.send(file);
        });
        const response = result;
        if (response.ok && result.stableUrl) return result.stableUrl;
        const fallbackMessage = response.status === 401
          ? "Sua sessão expirou. Entre novamente antes de enviar o arquivo."
          : response.status === 413
            ? `O arquivo excede o limite de ${kind === "audio" ? "50 MB" : "10 MB"}.`
            : response.status >= 500
              ? "O servidor não conseguiu gravar o arquivo agora. Tente novamente em instantes."
              : `Não foi possível enviar o arquivo (tentativa ${attempt} de ${maxAttempts}).`;
        lastError = new Error(result.error || fallbackMessage);
        if (response.status >= 400 && response.status < 500) break;
      } catch (error) {
        lastError = error instanceof Error ? error : new Error("Falha de rede durante o envio.");
      }
      if (attempt < maxAttempts) {
        setUploadStatus(`${kind === "audio" ? "Áudio" : "Capa"}: tentando novamente (${attempt + 1}/${maxAttempts})...`);
        await new Promise(resolve => window.setTimeout(resolve, 700 * attempt));
      }
    }
    throw lastError ?? new Error("Não foi possível enviar o arquivo.");
  };
  const uploadArtistAsset = async (file: File, field: "avatarUrl" | "coverUrl") => {
    if (!file.type.startsWith("image/") || file.size > 10 * 1024 * 1024) { toast.error("A imagem deve ser JPG, PNG ou WebP de até 10 MB."); return; }
    setUploadStatus(field === "avatarUrl" ? "Enviando foto do projeto..." : "Enviando capa do perfil...");
    try {
      const url = await uploadFile(file, "image", field);
      const nextDraft = { ...artistDraft, [field]: url };
      setArtistDraft(nextDraft);
      await updateArtistProfileMutation.mutateAsync({ ...nextDraft, genre: nextDraft.genre || undefined, bio: nextDraft.bio || undefined, manifesto: nextDraft.manifesto || undefined, avatarUrl: nextDraft.avatarUrl || undefined, coverUrl: nextDraft.coverUrl || undefined, instagramUrl: nextDraft.instagramUrl || undefined, bandcampUrl: nextDraft.bandcampUrl || undefined, supportUrl: nextDraft.supportUrl || undefined, pixUrl: nextDraft.pixUrl || undefined, merchUrl: nextDraft.merchUrl || undefined });
      await artistProfile.refetch();
      toast.success(field === "avatarUrl" ? "Foto do projeto atualizada." : "Capa do perfil atualizada.");
    } catch (error) { toast.error(error instanceof Error ? error.message : "Não foi possível atualizar a imagem."); }
    finally { setUploadStatus(""); }
  };
  const submitUpload = async () => {
    if (!isAuthenticated) { setShowAuth(true); return; }
    if (!isArtist) { setShowAuth(true); return; }
    if (!artistProfile.data) { toast.error("Complete seu perfil de artista antes de enviar uma faixa."); goTo("profile"); return; }
    const isExternal = uploadDraft.sourceType !== "upload";
    const externalSource = uploadDraft.externalUrl ? parseExternalTrackUrl(uploadDraft.externalUrl) : null;
    if (!isExternal && (!uploadDraft.audio || !uploadDraft.rights)) { toast.error("Escolha um áudio e confirme os direitos autorais."); return; }
    if (isExternal && (!externalSource || externalSource.sourceType !== uploadDraft.sourceType || !uploadDraft.rights)) { toast.error("Cole um link válido do provedor escolhido e confirme que você tem autorização para divulgar esta publicação."); return; }
    if (!isExternal && (!uploadDraft.audio!.type.startsWith("audio/") || uploadDraft.audio!.size > 50 * 1024 * 1024)) { toast.error("Use um áudio compatível de até 50 MB."); return; }
    if (uploadDraft.cover && (uploadDraft.cover.size > 10 * 1024 * 1024 || !uploadDraft.cover.type.startsWith("image/"))) { toast.error("A capa deve ser uma imagem de até 10 MB."); return; }
    setUploadStatus(isExternal ? "Validando link..." : "Preparando o envio...");
    const uploadedPaths: string[] = [];
    const idempotencyKey = uploadIdRef.current ?? globalThis.crypto.randomUUID();
    uploadIdRef.current = idempotencyKey;
    try {
      let audioUrl: string | undefined;
      if (!isExternal) {
        setUploadStatus("Enviando áudio...");
        audioUrl = await uploadFile(uploadDraft.audio!, "audio");
        uploadedPaths.push(audioUrl);
      }
      let coverUrl: string | undefined;
      if (uploadDraft.cover) { setUploadStatus("Enviando capa..."); coverUrl = await uploadFile(uploadDraft.cover, "image", "cover"); uploadedPaths.push(coverUrl); }
      const bookletPages: string[] = [];
      for (const [index, page] of uploadDraft.bookletPages.entries()) { const pageUrl = await uploadFile(page, "image", `booklet-${index}`); bookletPages.push(pageUrl); uploadedPaths.push(pageUrl); }
      let durationSeconds: number | undefined;
      if (!isExternal) {
        if (!uploadDraft.aiPolicyAccepted) { toast.error("Leia e aceite a política de autoria do CENA antes de publicar."); return; }
      setUploadStatus("Lendo duração do áudio...");
        durationSeconds = await new Promise<number>(resolve => { const audio = new Audio(); const url = URL.createObjectURL(uploadDraft.audio!); audio.onloadedmetadata = () => { resolve(Math.round(audio.duration || 0)); URL.revokeObjectURL(url); }; audio.onerror = () => { resolve(0); URL.revokeObjectURL(url); }; audio.src = url; });
      }
      setUploadStatus("Publicando sua faixa...");
      const trackInput = { idempotencyKey, title: uploadDraft.title, album: uploadDraft.album || undefined, genre: uploadDraft.genre, city: uploadDraft.city, collectiveId: uploadDraft.collectiveId ?? undefined, description: uploadDraft.description || undefined, releaseType: uploadDraft.releaseType, releaseDate: uploadDraft.releaseDate ? new Date(uploadDraft.releaseDate).toISOString() : undefined, visibility: uploadDraft.visibility, sourceType: uploadDraft.sourceType, externalUrl: isExternal ? externalSource!.externalUrl : undefined, creditsNote: uploadDraft.creditsNote || undefined, audioUrl, coverUrl, bookletPages, durationSeconds, rightsDeclared: true as const, aiPolicyAccepted: true as const };
      let publication: Awaited<ReturnType<typeof trackMutation.mutateAsync>>;
      try { publication = await trackMutation.mutateAsync(trackInput); } catch (firstError) { setUploadStatus("Confirmando a publicação (tentativa 2/2)..."); await new Promise(resolve => window.setTimeout(resolve, 800)); try { publication = await trackMutation.mutateAsync(trackInput); } catch { throw firstError; } }
      if (!publication.persisted || publication.id === null) throw new Error("A faixa não foi salva: o serviço de dados está indisponível. Seus dados continuam no formulário; tente novamente mais tarde.");
      await utils.scene.discovery.invalidate();
      await artistCatalog.refetch();
      toast.success(publication.duplicate ? "Publicação confirmada. A faixa já estava na Cena." : "Faixa publicada. A cidade vai ouvir.");
      uploadIdRef.current = null;
      setUploadStatus("");
      try { window.localStorage.removeItem("cena-upload-draft-v2"); } catch { /* storage opcional */ }
      setUploadDraft(previous => ({ ...previous, title: "", sourceType: "spotify", externalUrl: "", album: "", genre: "Punk", city: activeCity, description: "", releaseType: "single", releaseDate: "", visibility: "public", creditsNote: "", rights: false, aiPolicyAccepted: false, audio: null, cover: null, bookletPages: [], collectiveId: null }));
      setShowArtistStudio(false);
      setView("profile");
      setLocation("/perfil?publicado=1");
    } catch (error) { if (uploadedPaths.length) cleanupUploadMutation.mutate({ paths: uploadedPaths }); setUploadStatus(""); toast.error(error instanceof Error ? error.message : "Não foi possível concluir a publicação."); }
  };

  const suggestTrackMetadata = () => {
    if (!uploadDraft.audio) { toast.error("Escolha um áudio antes de gerar a sugestão."); return; }
    suggestTrackMetadataMutation.mutate({ title: uploadDraft.title || uploadDraft.audio.name, album: uploadDraft.album || undefined, genre: uploadDraft.genre, city: uploadDraft.city, description: uploadDraft.description || undefined, releaseType: uploadDraft.releaseType, creditsNote: uploadDraft.creditsNote || undefined, audioName: uploadDraft.audio.name, artistName: artistProfile.data?.name, artistBio: artistProfile.data?.bio ?? undefined, artistGenre: artistProfile.data?.genre ?? undefined, profileType: artistProfile.data?.profileType ?? undefined });
  };
  const navItems: Array<{ id: View; label: string; icon: typeof HomeIcon }> = [{ id: "home", label: "Início", icon: HomeIcon }, { id: "search", label: "Buscar", icon: Search }, { id: "events", label: "Eventos", icon: CalendarDays }, { id: "library", label: "Biblioteca", icon: ListMusic }, { id: "profile", label: "Perfil", icon: UserRound }];
  const goTo = (nextView: View) => { setView(nextView); setLocation(pathFromView(nextView)); setSelectedArtist(null); setShowMenu(false); };
  const openProfileEditor = () => {
    const targetId = isArtist ? (artistProfileComplete ? "artist-profile-editor" : "artist-profile-setup") : "listener-profile-editor";
    if (isArtist && artistProfileComplete) setShowArtistStudio(true);
    goTo("profile");
    window.requestAnimationFrame(() => document.getElementById(targetId)?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };
  useEffect(() => {
    if (!isAuthenticated || !isArtist || artistProfile.isLoading || artistProfile.isError || artistProfileComplete || isPublicArtistPath) return;
    if (view !== "profile") goTo("profile");
  }, [isAuthenticated, isArtist, artistProfile.isLoading, artistProfile.isError, artistProfileComplete, view]);
  useEffect(() => {
    if (!isAuthenticated || !isArtist || !showArtistStudio || !artistProfile.data || view !== "profile") return;
    const frame = window.requestAnimationFrame(() => document.getElementById("artist-profile-editor")?.scrollIntoView({ behavior: "smooth", block: "start" }));
    return () => window.cancelAnimationFrame(frame);
  }, [isAuthenticated, isArtist, showArtistStudio, artistProfile.data, view]);
  const openMyArtistWorkspace = () => { goTo("profile"); setShowArtistStudio(true); };
  const openArtist = (artist: SceneArtist) => { setSelectedArtist(artist); setView("profile"); setLocation(`/artistas/${encodeURIComponent(artist.handle.replace(/^@/, ""))}`); setShowMenu(false); };

  return <div className="scene-app"><a className="skip-link" href="#main-content">Pular para o conteúdo</a><audio ref={audioRef} crossOrigin="anonymous" preload="metadata" onPlaying={recordCurrentPlayback} onLoadStart={() => setAudioLoading(true)} onCanPlay={() => { setAudioLoading(false); setAudioError(null); }} onError={() => { setIsPlaying(false); setAudioLoading(false); setAudioError("Não foi possível tocar esta faixa agora."); }} onTimeUpdate={event => setProgress(event.currentTarget.currentTime)} onLoadedMetadata={event => { const nextDuration = event.currentTarget.duration || 0; setDuration(nextDuration); setAudioLoading(false); setAudioError(null); const stored = readStoredPlayerState(); if (stored.trackId === currentTrack.id && stored.position > 0 && stored.position < nextDuration) { event.currentTarget.currentTime = stored.position; setProgress(stored.position); } }} onEnded={nextTrack} /><aside className="side-rail"><button className="brand-lockup" onClick={() => goTo("home")}><span className="brand-mark"><Radio size={15} strokeWidth={3} /></span><span>CENA<span className="brand-dot">.</span></span></button><div className="rail-label">Sua cena</div><nav className="rail-nav">{navItems.map(item => { const Icon = item.icon; return <button key={item.id} className={`nav-item ${view === item.id && !selectedArtist ? "active" : ""}`} onClick={() => goTo(item.id)}><Icon size={18} /><span>{item.label}</span>{item.id === "events" && <span className="nav-badge">{content.events.length}</span>}</button>; })}</nav><div className="rail-divider" /><div className="rail-label">Atalhos</div>{canAccessUpload && <button className="nav-item" onClick={() => goTo("upload")}><UploadCloud size={18} /><span>Enviar som</span><span className="shortcut-plus">+</span></button>}<button className="nav-item" onClick={() => setShowPlaylist(true)}><Plus size={18} /><span>Nova playlist</span></button><div className="side-note"><span className="note-orb"><Sparkles size={15} /></span><p><strong>Sem anúncios.</strong><br />Só música feita perto de você.</p></div><button className="account-pill" onClick={() => isAuthenticated ? handleLogout() : setShowAuth(true)}><span className="avatar small">{isAuthenticated ? initials(user?.name || "Você") : "?"}</span><span className="account-copy"><strong>{isAuthenticated ? user?.name || "Sua conta" : "Entrar na Cena"}</strong><small>{isAuthenticated ? "Sair da conta" : "ou criar acesso"}</small></span>{isAuthenticated ? <LogOut size={16} /> : <LogIn size={16} />}</button>{isAuthenticated && <button className="account-delete-link" type="button" onClick={openDeleteAccountDialog}><Trash2 size={14} /> Excluir conta</button>}</aside><main id="main-content" className="main-column"><header className="top-bar"><button className="mobile-brand brand-lockup" onClick={() => goTo("home")}><span className="brand-mark"><Radio size={14} strokeWidth={3} /></span><span>CENA<span className="brand-dot">.</span></span></button><button type="button" className="location-switch" aria-label={activeCity ? `Alterar cidade, atual ${displayCity(activeCity)}` : "Escolher cidade"} onClick={() => { goTo("home"); window.setTimeout(() => { const picker = document.querySelector<HTMLInputElement>(".home-page .city-picker-input"); picker?.scrollIntoView({ behavior: "smooth", block: "center" }); picker?.focus(); }, 0); }}><MapPin size={15} /><span>{activeCity ? displayCity(activeCity) : "Escolha sua cidade"}</span><ChevronRight size={14} /></button><span className={`data-mode ${content.source === "seed" ? "is-demo" : "is-live"}`}>{content.source === "seed" ? "modo demonstração" : content.source === "empty" ? "cidade sem catálogo" : content.source === "unavailable" ? "dados indisponíveis" : activeCity ? "cena ao vivo" : "escolha sua cidade"}</span><div className="top-actions">{!isAuthenticated && <div className="auth-entry-actions"><button className="top-auth-button" onClick={() => { setAuthIntent("login"); setShowAuth(true); }}>Entrar</button><button className="top-auth-button primary" onClick={() => { setAuthIntent("create"); setShowAuth(true); }}>Criar perfil</button></div>}<button className="icon-button notification-button" aria-label="Abrir notificações" aria-expanded={showNotifications} onClick={() => { setShowNotifications(value => !value); if (isAuthenticated) markNotificationsReadMutation.mutate(); }}><Bell size={18} />{Boolean(notifications.data?.some(item => !item.readAt)) && <span />}</button><button className="profile-trigger" onClick={() => isAuthenticated ? goTo("profile") : setShowAuth(true)}><span className="avatar">{isAuthenticated ? initials(user?.name || "Você") : "?"}</span><span className="profile-trigger-name">{isAuthenticated ? user?.name?.split(" ")[0] || "Você" : "Você"}</span></button><button className="icon-button mobile-menu" onClick={() => setShowMenu(value => !value)} aria-label="Abrir menu"><Menu size={19} /></button></div></header><nav className="bottom-nav">{navItems.map(item => { const Icon = item.icon; return <button key={item.id} className={view === item.id && !selectedArtist ? "active" : ""} onClick={() => goTo(item.id)}><Icon size={18} /><span>{item.label}</span></button>; })}</nav>{showNotifications && <div className="notification-panel" role="dialog" aria-label="Notificações"><div className="notification-panel-head"><strong>Sua cena</strong><button className="icon-button quiet" aria-label="Fechar notificações" onClick={() => setShowNotifications(false)}><X size={15} /></button></div>{!isAuthenticated ? <p className="notification-empty">Entre para receber avisos de lançamentos e shows.</p> : notifications.data?.length ? notifications.data.map(item => <a className={`notification-item ${item.readAt ? "is-read" : ""}`} key={item.id} href={item.href || "#"} onClick={() => setShowNotifications(false)}><span className="notification-kind"><Bell size={13} /></span><span><strong>{item.title}</strong><small>{item.body}</small></span></a>) : <p className="notification-empty">Você está em dia com a sua cena.</p>}<button className="install-hint" onClick={installApp}>Instalar como app</button></div>}{showMenu && <div className="mobile-menu-panel">{!isAuthenticated && <><button onClick={() => { setAuthIntent("login"); setShowAuth(true); setShowMenu(false); }}>Entrar</button><button onClick={() => { setAuthIntent("create"); setShowAuth(true); setShowMenu(false); }}>Criar perfil</button></>}{navItems.map(item => <button key={item.id} onClick={() => goTo(item.id)}>{item.label}</button>)}{canAccessUpload && <button onClick={() => goTo("upload")}>Enviar som</button>}{isAuthenticated && <button className="mobile-logout-button" onClick={handleLogout}><LogOut size={15} /> Sair</button>}{isAuthenticated && <button className="account-delete-link" type="button" onClick={openDeleteAccountDialog}><Trash2 size={15} /> Excluir conta</button>}<button onClick={installApp}>Instalar CENA.</button></div>}<div className="content-wrap">{isAuthenticated && collectiveInvitePreview.data && inviteTokenFromUrl && <InviteConfirmation preview={collectiveInvitePreview.data} isSaving={acceptCollectiveInviteMutation.isPending} onAccept={() => acceptCollectiveInviteMutation.mutate({ token: inviteTokenFromUrl })} onClose={() => setLocation("/")} />}{(location.startsWith("/faixas/") || location.startsWith("/eventos/") || location.startsWith("/playlists/")) && !selectedArtist && <EntityView path={location} content={content} onPlay={playTrack} onInterest={onInterest} interested={interested} onSaveTrack={onSaveTrack} savedTracks={savedTracks} onShare={share} onOpenArtist={openArtist} onAddToPlaylist={openAddToPlaylist} onQueueTrack={onQueueTrack} />}{view === "home" && !selectedArtist && <HomeView content={content} discoveryMeta={discovery.data ? { scopeLabel: discovery.data.scopeLabel, fallbackKind: discovery.data.fallbackKind } : undefined} recentTracks={recentTracks} searchTerm={searchTerm} setSearchTerm={setSearchTerm} activeGenre={activeGenre} setActiveGenre={setActiveGenre} activeCity={activeCity} setActiveCity={setActiveCity} setView={goTo} onPlay={playTrack} onOpenArtist={openArtist} followed={followed} onFollow={onFollow} interested={interested} onInterest={onInterest} onShare={share} savedTracks={savedTracks} onSaveTrack={onSaveTrack} onAddToPlaylist={openAddToPlaylist} onQueueTrack={onQueueTrack} personalization={{ city: user?.city, favoriteGenres: user?.favoriteGenres, recentTrackIds: isAuthenticated ? library.data?.recentTrackIds ?? [] : recentTrackIds, interestedEventIds: interested, eventArtistIds: [], isAuthenticated }} />}{view === "search" && !isDetailPath(window.location.pathname) && !selectedArtist && <SearchView content={content} activeCity={activeCity} setActiveCity={setActiveCity} searchTerm={searchTerm} setSearchTerm={setSearchTerm} activeGenre={activeGenre} setActiveGenre={setActiveGenre} onPlay={playTrack} onOpenArtist={openArtist} followed={followed} onFollow={onFollow} interested={interested} onInterest={onInterest} onShare={share} savedTracks={savedTracks} onSaveTrack={onSaveTrack} onAddToPlaylist={openAddToPlaylist} onQueueTrack={onQueueTrack} />}{view === "events" && !isDetailPath(window.location.pathname) && !selectedArtist && <EventsView content={content} activeCity={activeCity} interested={interested} onInterest={onInterest} onShare={share} onCreateEvent={createEvent} isArtist={Boolean(isArtist && artistProfile.data)} managedEvents={managedEvents.data ?? undefined} onCancelEvent={cancelEvent} onUpdateEvent={updateEvent} collectives={(myCollectives.data ?? [])} />}{view === "library" && !isDetailPath(window.location.pathname) && !selectedArtist && <LibraryView content={content} followed={followed} onPlay={playTrack} onOpenArtist={openArtist} onCreatePlaylist={() => setShowPlaylist(true)} isAuthenticated={isAuthenticated} library={library.data} recentTrackIds={recentTrackIds} savedTracks={savedTracks} onSaveTrack={onSaveTrack} />}{view === "profile" && (isPublicArtistPath ? (publicArtistHandle && routeArtistCandidate ? <ArtistProfile artist={routeArtistCandidate} content={routeArtistContent} followed={followed.includes(routeArtistCandidate.id)} interested={interested} onInterest={onInterest} onFollow={() => onFollow(routeArtistCandidate.id)} onPlay={playTrack} onShare={share} onReport={() => reportArtist(routeArtistCandidate.id)} /> : <div className="page"><EmptyState title={publicArtistLookup.isFetching ? "Carregando perfil…" : publicArtistLookup.error ? "Não foi possível carregar o perfil." : "Perfil não encontrado."} message={!publicArtistHandle ? "O endereço do perfil está incompleto ou inválido." : publicArtistLookup.isFetching ? "Buscando este perfil público." : publicArtistLookup.error ? "Confira sua conexão e tente novamente." : "O endereço pode estar incorreto ou o perfil não está publicado."} action={publicArtistHandle && publicArtistLookup.error ? "Tentar novamente" : undefined} onAction={() => void publicArtistLookup.refetch()} /></div>) : selectedArtist ? <ArtistProfile artist={selectedArtist} content={content} followed={followed.includes(selectedArtist.id)} interested={interested} onInterest={onInterest} onFollow={() => onFollow(selectedArtist.id)} onPlay={playTrack} onShare={share} onReport={() => reportArtist(selectedArtist.id)} /> : <div className="page account-page"><div className="page-intro"><span className="eyebrow">seu perfil</span><h1>{isAuthenticated ? `Olá, ${user?.name?.split(" ")[0] || "ouvinte"}.` : "Encontre o seu lugar na cena."}</h1><p>{isAuthenticated ? "Escolha como você participa e mantenha sua biblioteca perto." : "Entre para seguir artistas, guardar playlists e receber os shows que combinam com você."}</p></div>{isAuthenticated && isArtist && artistProfile.isLoading && <section className="composer-card artist-setup-card" role="status" aria-live="polite"><span className="eyebrow brand-accent">perfil artístico</span><h2>Preparando seu cadastro…</h2><p>Estamos verificando se seu projeto já tem um perfil.</p></section>}{isAuthenticated && isArtist && !artistProfile.isLoading && !artistProfile.isError && !artistProfileComplete && <div className="artist-onboarding"><span className="eyebrow brand-accent">cadastro obrigatório</span><h2>Complete seu perfil de artista</h2><p>Seu perfil só estará criado depois que você preencher e salvar os dados do projeto.</p><ArtistSetupView draft={artistDraft} setDraft={setArtistDraft} onSubmit={submitArtistProfile} isSaving={artistProfileMutation.isPending} /></div>}{isAuthenticated && (!isArtist || artistProfileComplete || artistProfile.isError) && <AccountProfileView user={user} isArtist={isArtist} artistProfile={artistProfile.data} artistStats={artistStats.data} artistCatalog={{ tracks: artistProfileTracks, events: artistCatalog.data?.events ?? [] }} library={library.data} onEdit={openProfileEditor} onUpload={() => goTo("upload")} onPlay={playTrack} onShare={() => share(`Perfil de ${isArtist && artistProfile.data ? artistProfile.data.name : user?.name || "usuário"}`, "/perfil")} onSaveCredits={saveTrackCredits} />}{isAuthenticated && <button className="secondary-button account-logout-button" type="button" onClick={handleLogout}><LogOut size={16} /> Sair da conta</button>}{isAuthenticated && <AlertPreferences />}<PendingCollectiveInvites invites={(pendingCollectiveInvites.data ?? []) as Array<{ id: number; collectiveName: string; collectiveHandle: string; inviterName: string | null; permission: string; expiresAt: Date | string }>} isLoading={pendingCollectiveInvites.isLoading} onAccept={id => acceptPendingInviteMutation.mutate({ inviteId: id })} onDecline={id => declinePendingInviteMutation.mutate({ inviteId: id })} isSaving={acceptPendingInviteMutation.isPending || declinePendingInviteMutation.isPending} /><div className="role-panel"><div><span className="eyebrow">tipo de acesso</span><h2>Como você chega?</h2><p>Você pode mudar de papel depois, sem perder nada.</p></div><div className="role-options"><button className={user?.accountType === "listener" ? "selected" : ""} onClick={() => chooseRole("listener")}><Headphones size={22} /><strong>Ouvinte</strong><span>Descobrir, seguir e montar playlists.</span>{user?.accountType === "listener" && <Check size={16} />}</button><button className={user?.accountType === "artist" ? "selected" : ""} onClick={() => chooseRole("artist")}><Disc3 size={22} /><strong>Artista / banda</strong><span>Publicar faixas e colocar shows na agenda.</span>{user?.accountType === "artist" && <Check size={16} />}</button></div>{!isAuthenticated && <button className="primary-button" onClick={() => setShowAuth(true)}><LogIn size={16} /> Entrar com Manus</button>}</div></div>)}{isAuthenticated && user?.role === "admin" && <AdminNotificationComposer onSubmit={input => customNotificationMutation.mutate(input)} isSending={customNotificationMutation.isPending} />}{isAuthenticated && user?.role === "admin" && user?.adminRole !== "agenda" && <><ModerationQueue reports={(moderationReports.data ?? []) as ModerationReportItem[]} isLoading={moderationReports.isLoading} onResolve={(id, status) => updateModerationReportMutation.mutate({ id, status })} onHide={id => hideReportedContentMutation.mutate({ reportId: id })} isUpdating={updateModerationReportMutation.isPending || hideReportedContentMutation.isPending} /><AuditHistory logs={(auditLogs.data ?? []) as AuditLogItem[]} isLoading={auditLogs.isLoading} /></>}{view === "profile" && !selectedArtist && isAuthenticated && user?.accountType === "listener" && <div id="listener-profile-editor"><ListenerProfileView draft={listenerDraft} setDraft={setListenerDraft} onSubmit={saveListenerProfile} isSaving={listenerProfileMutation.isPending} email={user?.email} /></div>}{view === "profile" && !selectedArtist && isAuthenticated && isArtist && artistProfile.isLoading && <section className="composer-card artist-setup-card" role="status" aria-live="polite"><span className="eyebrow brand-accent">perfil artístico</span><h2>Verificando seu perfil…</h2><p>Estamos conferindo se seu projeto já está cadastrado no CENA.</p></section>}{view === "profile" && !selectedArtist && isAuthenticated && isArtist && artistProfile.isError && !artistProfile.data && <section className="composer-card artist-setup-card" role="alert"><span className="eyebrow brand-accent">perfil artístico</span><h2>Não foi possível carregar seu perfil.</h2><p>Tente novamente para continuar. Seu cadastro não será duplicado.</p><button className="primary-button" type="button" onClick={() => { void artistProfile.refetch(); }}>Tentar novamente</button></section>}{view === "profile" && !selectedArtist && isAuthenticated && isArtist && artistProfile.data && <><button className="primary-button" type="button" onClick={() => setShowArtistStudio(value => !value)}>{showArtistStudio ? "Fechar estúdio" : "Abrir estúdio do artista"}</button>{showArtistStudio && <ArtistStudioView profile={artistProfile.data} stats={artistStats.data} draft={artistDraft} setDraft={setArtistDraft} onSave={saveArtistProfile} onRemoveTrack={removeTrack} onUpload={() => goTo("upload")} onUploadAsset={uploadArtistAsset} isSaving={updateArtistProfileMutation.isPending} />}</>}{view === "profile" && !selectedArtist && isAuthenticated && isArtist && <CollectiveStudio collectives={(myCollectives.data ?? []).filter(collective => collective.permission === "owner")} selectedId={selectedCollectiveId} onSelect={setSelectedCollectiveId} members={(collectiveMembers.data ?? []) as Array<{ artistId: number; name: string; handle: string; permission: string; memberRole: string | null }>} isLoading={collectiveMembers.isLoading} onUpdate={(artistId, permission) => selectedCollectiveId && updateCollectiveMemberMutation.mutate({ collectiveId: selectedCollectiveId, artistId, permission })} onRemove={artistId => selectedCollectiveId && removeCollectiveMemberMutation.mutate({ collectiveId: selectedCollectiveId, artistId })} onInvite={(permission, email) => selectedCollectiveId && createCollectiveInviteMutation.mutate({ collectiveId: selectedCollectiveId, permission, email })} inviteLink={inviteLink} isSaving={updateCollectiveMemberMutation.isPending || removeCollectiveMemberMutation.isPending || createCollectiveInviteMutation.isPending} />}{view === "upload" && (!canAccessUpload ? <section className="composer-card upload-access-card" aria-labelledby="upload-access-title"><span className="eyebrow brand-accent">área de artista</span><h1 id="upload-access-title">Enviar som é exclusivo para perfis artísticos.</h1><p>O público pode descobrir, ouvir e seguir projetos. Para publicar faixas, entre ou crie uma conta com perfil de artista, banda ou projeto cultural.</p>{!isAuthenticated ? <button className="primary-button" type="button" onClick={() => { setAuthIntent("create"); setShowAuth(true); }}>Entrar ou criar acesso artístico <ChevronRight size={15} /></button> : <button className="primary-button" type="button" onClick={() => goTo("profile")}>Abrir meu perfil <ChevronRight size={15} /></button>}</section> : artistProfile.isLoading ? <section className="composer-card upload-access-card" aria-live="polite"><span className="eyebrow brand-accent">área de artista</span><h1>Verificando seu perfil artístico…</h1></section> : !artistProfile.data ? <section className="composer-card upload-access-card" aria-labelledby="upload-profile-title"><span className="eyebrow brand-accent">antes de publicar</span><h1 id="upload-profile-title">Conclua seu perfil artístico.</h1><p>Depois de criar o perfil do seu projeto, você poderá enviar faixas e editar suas publicações.</p><button className="primary-button" type="button" onClick={() => goTo("profile")}>Concluir perfil artístico <ChevronRight size={15} /></button></section> : <UploadView draft={uploadDraft} setDraft={setUploadDraft} onSubmit={submitUpload} isArtist={true} uploadStatus={uploadStatus} onOpenProfile={() => goTo("profile")} onRequestNotifications={requestNotifications} onSuggest={suggestTrackMetadata} isSuggesting={suggestTrackMetadataMutation.isPending} suggestion={trackSuggestion} collectives={(myCollectives.data ?? []).filter(collective => collective.permission === "owner" || collective.permission === "editor")} onApplyArtistBio={bio => setArtistDraft(previous => ({ ...previous, bio }))} />)}</div></main>{hasPlaybackIntent && <Player track={currentTrack} isPlaying={isPlaying} onToggle={() => setIsPlaying(value => !value)} onNext={nextTrack} onPrevious={previousTrack} progress={progress} duration={duration} queueCount={queue.length} onQueueOpen={() => setShowQueue(true)} audioSettings={audioSettings} audioSupported={audioSupported} audioLoading={audioLoading} audioError={audioError} onRetry={retryPlayback} onPreset={preset => { const next = audioPresets.find(item => item.id === preset); if (next) setAudioSettings({ preset: next.id, bass: next.bass, mid: next.mid, treble: next.treble }); }} onBandChange={(band, value) => setAudioSettings(previous => ({ ...previous, preset: "flat", [band]: value }))} onSeek={value => { setProgress(value); if (audioRef.current) audioRef.current.currentTime = value; }} />}{showQueue && <div className="modal-backdrop" onClick={() => setShowQueue(false)}><div className="small-modal" onClick={event => event.stopPropagation()}><button type="button" aria-label="Fechar" className="modal-close" onClick={() => setShowQueue(false)}><X size={18} /></button><span className="eyebrow">player</span><h2>Fila de reprodução.</h2>{queue.length ? <div className="playlist-picker">{queue.map(id => { const track = content.tracks.find(item => item.id === id); return track ? <div className="playlist-picker-item" key={id}><ListMusic size={18} /><span>{track.title}</span><button className="icon-button quiet" onClick={() => removeFromQueue(id)} aria-label={`Remover ${track.title} da fila`}><X size={15} /></button></div> : null; })}</div> : <EmptyState title="Sua fila está vazia." message="Use o ícone de fila em uma faixa para decidir o que vem depois." />}</div></div>}{showAuth && <div className="modal-backdrop" onClick={() => { setShowAuth(false); setShowArtistSignupForm(false); }}><div className={`auth-modal ${showArtistSignupForm ? "artist-signup-modal" : ""}`} onClick={event => event.stopPropagation()}><button type="button" aria-label="Fechar" className="modal-close" onClick={() => { setShowAuth(false); setShowArtistSignupForm(false); }}><X size={18} /></button>{showArtistSignupForm ? <><button type="button" className="ghost-button" onClick={() => setShowArtistSignupForm(false)}>Voltar às opções</button><span className="eyebrow brand-accent">inscrição de artista/divulgador</span><h2>Apresente seu projeto.</h2><p>Preencha sua ficha antes de conectar o e-mail. Ela será retomada depois do login; o nome do seu acesso não será usado como nome artístico.</p><ArtistSetupView draft={artistDraft} setDraft={setArtistDraft} onSubmit={continueArtistSignup} isSaving={false} beforeLogin /></> : <><span className="eyebrow brand-accent">{authIntent === "create" ? "criar presença" : "entrar na cena"}</span><h2>{authIntent === "create" ? "Crie seu lugar na cena." : "Chegue do seu jeito."}</h2><p>{authIntent === "create" ? "Comece como ouvinte ou inscreva seu projeto artístico para divulgar conteúdo independente." : "Entre para ouvir, seguir artistas e acompanhar a agenda da sua região."}</p><div className="role-options modal-roles"><button className={role === "listener" ? "selected" : ""} onClick={() => chooseRole("listener")}><Headphones size={21} /><strong>Ouvinte</strong><span>Quero descobrir sons perto de mim.</span></button><button className={role === "artist" ? "selected" : ""} onClick={() => chooseRole("artist")}><Disc3 size={21} /><strong>Artista / banda</strong><span>Quero publicar meu trabalho.</span></button></div><div className="auth-role-note"><strong>Quem pode divulgar conteúdo?</strong><span>Artistas, bandas, MCs, produtores, coletivos, selos, venues e projetos culturais.</span></div>{role === "artist" && <BandAccountForm />}<button className="primary-button full-button" onClick={() => chooseRole(role)}><LogIn size={16} /> {authIntent === "create" ? "Continuar" : "Entrar com Manus"}</button></>}</div></div>}{showPlaylist && <div className="modal-backdrop" onClick={() => setShowPlaylist(false)}><form className="small-modal" onSubmit={event => { event.preventDefault(); createPlaylist(); }} onClick={event => event.stopPropagation()}><button type="button" aria-label="Fechar" className="modal-close" onClick={() => setShowPlaylist(false)}><X size={18} /></button><span className="eyebrow">nova playlist</span><h2>Faça sua própria rota.</h2><input autoFocus required value={playlistName} onChange={event => setPlaylistName(event.target.value)} placeholder="Nome da playlist" /><label className="switch-line"><input type="checkbox" checked={collaborative} onChange={event => setCollaborative(event.target.checked)} /><span><strong>Playlist colaborativa</strong><small>Outras pessoas podem adicionar faixas.</small></span></label><button className="primary-button full-button" type="submit"><Plus size={16} /> Criar playlist</button></form></div>}{trackToAdd !== null && <div className="modal-backdrop" onClick={() => setTrackToAdd(null)}><div className="small-modal" onClick={event => event.stopPropagation()}><button type="button" aria-label="Fechar" className="modal-close" onClick={() => setTrackToAdd(null)}><X size={18} /></button><span className="eyebrow">adicionar faixa</span><h2>Escolha uma playlist.</h2>{library?.data?.playlists?.length ? <div className="playlist-picker">{library.data.playlists.map(playlist => <button key={playlist.id} className="playlist-picker-item" onClick={() => addTrackToPlaylist(playlist.id)}><ListMusic size={18} /><span>{playlist.name}</span><small>{playlist.trackIds.length} faixas</small></button>)}</div> : <EmptyState title="Você ainda não criou playlists." message="Crie uma playlist na Biblioteca para guardar esta faixa." />}</div></div>}    <AccountDeletionDialog open={showDeleteAccountDialog} onOpenChange={open => { setShowDeleteAccountDialog(open); if (!open) setDeleteConfirmationText(""); }} confirmationText={deleteConfirmationText} onConfirmationTextChange={value => setDeleteConfirmationText(value.toUpperCase())} isPending={deleteAccountMutation.isPending} onConfirm={handleDeleteAccount} />
</div>;
}
