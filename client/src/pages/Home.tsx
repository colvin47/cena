import { startLogin } from "@/const";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import {
  ArrowLeft,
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
  Eye,
  Flag,
  Headphones,
  Heart,
  Home as HomeIcon,
  Link2,
  ListMusic,
  Maximize2,
  LogIn,
  LogOut,
  MapPin,
  Menu,
  Pause,
  Play,
  Plus,
  Package,
  Pencil,
  Radio,
  Trash2,
  Search,
  Share2,
  Send,
  ShieldCheck,
  SkipBack,
  SkipForward,
  Sparkles,
  Ticket,
  UploadCloud,
  UserRound,
  Users,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState, type CSSProperties, type SyntheticEvent } from "react";
import { toast } from "sonner";
import { useLocation } from "wouter";
import { sceneActivity, sceneArtists, sceneEvents, sceneGenres, scenePlaylists, sceneTracks, type SceneArtist, type SceneEvent, type SceneTrack } from "@shared/scene-seed";
import { profileLabels as taxonomyProfileLabels, sceneGenres as knownSceneGenres } from "@shared/scene-taxonomy";
import { mergeById } from "@/lib/home-pagination";
import { hasReachedPlayThreshold } from "@/lib/play-threshold";

type View = "home" | "search" | "events" | "library" | "profile" | "studio" | "upload";

const fallbackCover = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 800 800'%3E%3Crect width='800' height='800' fill='%23120f18'/%3E%3Ccircle cx='180' cy='160' r='280' fill='%23f2385a' opacity='.86'/%3E%3Ccircle cx='650' cy='650' r='300' fill='%23ff6f86' opacity='.58'/%3E%3Cpath d='M0 570 800 120M0 720 800 270' stroke='%23f6edf0' stroke-opacity='.35' stroke-width='8'/%3E%3Ctext x='52' y='730' fill='%23f6edf0' font-family='Arial,sans-serif' font-size='76' font-weight='900'%3ECENA.%3C/text%3E%3C/svg%3E";

function handleImageError(event: SyntheticEvent<HTMLImageElement>) {
  event.currentTarget.onerror = null;
  event.currentTarget.src = fallbackCover;
}

type UploadDraft = {
  title: string;
  album: string;
  genre: string;
  city: string;
  description: string;
  releaseType: NonNullable<SceneTrack["releaseType"]>;
  creditsNote: string;
  rights: boolean;
  audio: File | null;
  cover: File | null;
};

type TrackSuggestion = { description: string; genre: string; album: string; creditsNote: string; artistBio: string; tags: string[] };

type CreatorTrack = { id: number; title: string; album: string | null; genre: string | null; city: string; description?: string | null; releaseType: NonNullable<SceneTrack["releaseType"]>; visibility?: "public" | "private" | null; releaseDate?: Date | string | null; creditsNote?: string | null; lyrics?: string | null; coverUrl?: string | null; durationSeconds: number | null; moderationStatus: "published" | "pending_review" | "takedown"; takedownReason: string | null; createdAt: Date | string };
type CreatorRelease = { key: string; title: string; releaseType: string; coverUrl: string | null; tracks: CreatorTrack[] };
type CreatorMerchandise = { id: number; artistId: number; title: string; description: string | null; price: string | number; stock: number; externalUrl: string | null };
type MerchandiseDraft = { title: string; description: string; price: string; stock: string; externalUrl: string };
type CreatorCenterViewPropsEvents = Array<{ id: number; name: string; venue: string; city: string; eventDate: Date | string; eventType: NonNullable<SceneEvent["eventType"]>; canceledAt: Date | string | null; interest: number }>;

type ArtistDraft = {
  name: string;
  handle: string;
  city: string;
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

type ListenerDraft = { city: string; favoriteGenres: string; publicBio: string };

type LibrarySnapshot = {
  savedTrackIds?: number[];
  recentTrackIds?: number[];
  playlists?: Array<{ id: number; name: string; collaborative: boolean; trackIds: number[] }>;
} | null;
type HistorySnapshot = Array<{ trackId: number; playedAt: Date | string; title: string; artist: string; artistId: number; genre: string | null; city: string; duration: number | null; cover: string | null; audioUrl: string | null }>;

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
  const parts = city.split(",").map(part => part.trim());
  return parts.length > 1 ? parts.at(-1) : "BR";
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
  return <><input className={compact ? "city-picker-input" : undefined} list="brazil-cities" value={value} onChange={event => onChange(event.target.value)} placeholder="Cidade, UF" aria-label="Escolher cidade brasileira" /><datalist id="brazil-cities">{cities.map(city => <option key={city} value={city} />)}</datalist></>;
}

function formatTime(seconds: number) {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60).toString().padStart(2, "0");
  return `${mins}:${secs}`;
}

function initials(name: string) {
  return name.split(" ").map(word => word[0]).join("").slice(0, 2).toUpperCase();
}

const releaseLabels: Record<NonNullable<SceneTrack["releaseType"]>, string> = { single: "single", album: "álbum", demo: "demo", live: "ao vivo", split: "split", compilation: "compilação" };
const profileLabels: Record<NonNullable<SceneArtist["profileType"]>, string> = { ...taxonomyProfileLabels };
const eventTypeLabels: Record<NonNullable<SceneEvent["eventType"]>, string> = { show: "show", battle: "batalha", cypher: "cypher", cultural_round: "roda cultural", diy_festival: "festival DIY", occupation: "ocupação", zine_fair: "feira de zines", workshop: "oficina", listening_party: "escuta coletiva", release: "lançamento" };

function viewFromPath(path: string): View {
  if (path === "/buscar") return "search";
  if (path === "/eventos") return "events";
  if (path.startsWith("/eventos/")) return "events";
  if (path === "/biblioteca") return "library";
  if (path.startsWith("/playlists/")) return "library";
  if (path === "/perfil" || path.startsWith("/artistas/")) return "profile";
  if (path === "/criador") return "studio";
  if (path.startsWith("/faixas/")) return "search";
  if (path === "/enviar") return "upload";
  return "home";
}

function pathFromView(view: View) {
  return view === "home" ? "/" : `/${view === "search" ? "buscar" : view === "events" ? "eventos" : view === "library" ? "biblioteca" : view === "profile" ? "perfil" : view === "studio" ? "criador" : "enviar"}`;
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

function EmptyState({ title, message }: { title: string; message: string }) {
  return <div className="empty-card"><Search size={22} /><strong>{title}</strong><span>{message}</span></div>;
}

function AdminNotificationComposer({ onSubmit, isSending }: { onSubmit: (input: { title: string; body: string; href?: string }) => void; isSending: boolean }) {
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [href, setHref] = useState("");
  return <form className="composer-card admin-notification-card" onSubmit={event => { event.preventDefault(); onSubmit({ title, body, href: href || undefined }); setTitle(""); setBody(""); setHref(""); }}>
    <div className="composer-heading"><div><span className="eyebrow lime">administração</span><h2>Avisar a comunidade.</h2><p>Envie um aviso personalizado para todas as contas cadastradas no CENA.</p></div><Send size={20} className="admin-notification-icon" /></div>
    <div className="form-grid"><label>Título<input required minLength={3} maxLength={220} value={title} onChange={event => setTitle(event.target.value)} placeholder="Ex.: Escuta coletiva no sábado" /></label><label>Link opcional<input value={href} onChange={event => setHref(event.target.value)} placeholder="/eventos/123 ou https://..." /></label></div>
    <label>Mensagem<textarea required minLength={3} maxLength={1000} value={body} onChange={event => setBody(event.target.value)} placeholder="Escreva um aviso curto e direto para a cena." /></label>
    <button className="primary-button" type="submit" disabled={isSending}><Send size={15} /> {isSending ? "Enviando..." : "Enviar notificação"}</button>
  </form>;
}

function TrackRow({ track, active, playing, onPlay, onShare, saved, onSave, onAdd, onQueue }: { track: SceneTrack; active: boolean; playing: boolean; onPlay: () => void; onShare: () => void; saved?: boolean; onSave?: () => void; onAdd?: () => void; onQueue?: () => void }) {
  return (
    <article className={`track-row ${active ? "is-active" : ""}`}>
      <button className="track-art" style={{ "--accent": track.accent } as CSSProperties} onClick={onPlay} aria-label={`Tocar ${track.title}`}>
        <img src={track.cover} alt="" onError={handleImageError} />
        <span className="track-art-overlay">{active && playing ? <Pause size={16} /> : <Play size={16} fill="currentColor" />}</span>
      </button>
      <div className="track-copy" onClick={onPlay}>
        <strong>{track.title}</strong>
        <span>{track.artist} · {track.genre}</span>
        {track.releaseType && <small className="track-format">{releaseLabels[track.releaseType]}{track.creditsNote ? ` · ${track.creditsNote.split(" · ")[0]}` : ""}</small>}
      </div>
      <span className="track-city"><MapPin size={12} />{track.city}</span>
      <span className="track-duration">{formatTime(track.duration)}</span>
      {onQueue && <button className="icon-button quiet" onClick={onQueue} aria-label={`Adicionar ${track.title} à fila`}><ListMusic size={16} /></button>}{onAdd && <button className="icon-button quiet" onClick={onAdd} aria-label={`Adicionar ${track.title} a uma playlist`}><Plus size={16} /></button>}{onSave && <button className={`icon-button quiet ${saved ? "is-saved" : ""}`} onClick={onSave} aria-label={saved ? `Remover ${track.title} das faixas salvas` : `Salvar ${track.title}`} aria-pressed={saved}><Bookmark size={16} fill={saved ? "currentColor" : "none"} /></button>}
      <button className="icon-button quiet" onClick={onShare} aria-label={`Compartilhar ${track.title}`}><Share2 size={16} /></button>
    </article>
  );
}

type ModerationReportRow = {
  id: number;
  targetType: "track" | "artist" | "event" | "collective";
  targetId: number;
  targetLabel: string;
  reason: string;
  details: string | null;
  status: "open" | "reviewed" | "resolved" | "rejected";
  createdAt: Date | string;
};

function ModerationPanel({ reports, onResolve, isResolving }: { reports: ModerationReportRow[] | undefined; onResolve: (input: { reportId: number; action: "review" | "hide" | "dismiss"; note?: string }) => void; isResolving: boolean }) {
  const [note, setNote] = useState("");
  const resolveWithNote = (reportId: number, action: "review" | "hide" | "dismiss") => onResolve({ reportId, action, note: note.trim() || undefined });
  return (
    <section className="composer-card moderation-card">
      <div className="composer-heading">
        <div>
          <span className="eyebrow coral">moderação</span>
          <h2>Fila da comunidade.</h2>
          <p>Revise reportes de faixas, perfis, eventos e coletivos. Ocultar retira o conteúdo da vitrine pública e avisa quem reportou.</p>
        </div>
        <ShieldCheck size={20} className="admin-notification-icon" />
      </div>
      <label>Motivo ou observação (opcional)<input value={note} maxLength={500} onChange={event => setNote(event.target.value)} placeholder="Ex.: discurso de ódio nos créditos" /></label>
      {reports === undefined ? <p className="moderation-empty">Carregando reportes...</p> : reports.length === 0 ? <p className="moderation-empty">Nenhum reporte aberto. A cena está em dia.</p> : (
        <div className="moderation-list">
          {reports.map(report => (
            <article className={`moderation-item status-${report.status}`} key={report.id}>
              <div className="moderation-copy">
                <span className="card-kicker">{report.targetType} #{report.targetId} · {report.status === "reviewed" ? "em revisão" : "aberto"}</span>
                <strong>{report.targetLabel}</strong>
                <span>{report.reason}{report.details ? ` — ${report.details}` : ""}</span>
                <small>{new Date(report.createdAt).toLocaleString("pt-BR")}</small>
              </div>
              <div className="moderation-actions">
                <button className="ghost-button" type="button" disabled={isResolving} onClick={() => resolveWithNote(report.id, "review")}>Revisar</button>
                <button className="ghost-button" type="button" disabled={isResolving} onClick={() => resolveWithNote(report.id, "dismiss")}>Arquivar</button>
                <button className="ghost-button danger-button" type="button" disabled={isResolving} onClick={() => { if (window.confirm(`Ocultar ${report.targetLabel} da vitrine pública?`)) resolveWithNote(report.id, "hide"); }}>Ocultar</button>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

function ArtistCard({ artist, onOpen, followed, onFollow }: { artist: SceneArtist; onOpen: () => void; followed: boolean; onFollow: () => void }) {
  return (
    <article className="artist-card" style={{ "--accent": artist.accent } as CSSProperties}>
      <button className="artist-image" onClick={onOpen} aria-label={`Abrir perfil de ${artist.name}`}><img src={artist.image} alt="" onError={handleImageError} /><span>{initials(artist.name)}</span></button>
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
        <button className="event-place" onClick={onOpenArtist}>{event.place} <ArrowUpRight size={13} /></button>
        <p>{event.description}</p>{(event.safeSpace || event.accessibility || event.ageRating) && <div className="event-context">{event.safeSpace && <span><ShieldCheck size={13} /> espaço seguro</span>}{event.accessibility && <span>{event.accessibility}</span>}{event.ageRating && <span>{event.ageRating}</span>}</div>}
        {event.ticketUrl && <a className="event-place" href={event.ticketUrl} target="_blank" rel="noreferrer">Ingressos <Ticket size={12} /></a>}
        <div className="event-actions"><button className={`interest-button ${interested ? "is-interested" : ""}`} onClick={onInterest}>{interested ? <Check size={15} /> : <Heart size={15} />} {interested ? "Você vai" : "Tenho interesse"}</button><span className="event-interest-count" aria-label={`${event.interest ?? 0} pessoas interessadas`}>{event.interest ?? 0} interessadas</span><button className="icon-button quiet" onClick={() => addEventToCalendar(event)} aria-label="Adicionar evento ao calendário"><CalendarDays size={16} /></button><button className="icon-button quiet" onClick={() => onShare()} aria-label="Compartilhar evento"><Share2 size={16} /></button></div>
      </div>
      <Ticket size={18} className="event-ticket" />
    </article>
  );
}

function HomeView({ content, activeGenre, setActiveGenre, activeCity, setActiveCity, onPlay, onOpenArtist, followed, onFollow, interested, onInterest, onShare, savedTracks, onSaveTrack, onAddToPlaylist, onQueueTrack, setView, onLoadMore, onRetry, showRetry, canLoadMore, isLoadingMore }: { content: typeof fallbackContent; activeGenre: string; setActiveGenre: (genre: string) => void; activeCity: string; setActiveCity: (city: string) => void; onPlay: (track: SceneTrack) => void; onOpenArtist: (artist: SceneArtist) => void; followed: number[]; onFollow: (id: number) => void; interested: number[]; onInterest: (id: number) => void; onShare: (label: string, path?: string) => void; savedTracks: number[]; onSaveTrack: (id: number) => void; onAddToPlaylist: (id: number) => void; onQueueTrack: (id: number) => void; setView: (view: View) => void; onLoadMore: () => void; onRetry: () => void; showRetry: boolean; canLoadMore: boolean; isLoadingMore: boolean }) {
  const personalizationPaused = typeof window !== "undefined" && window.localStorage.getItem("cena-personalization-paused") === "true";
  const cityLabel = activeCity || "SUA CIDADE";
  return (
    <div className="page home-page">
      <section className="hero-block">
        <div className="hero-copy"><span className="eyebrow lime"><Radio size={13} /> AO VIVO EM {cityLabel}</span><h1>A cidade tem<br /><em>som novo.</em></h1><p>Descubra faixas, artistas e shows feitos por quem vive a cena local.</p><div className="hero-actions"><button className="primary-button" onClick={() => content.tracks[0] && onPlay(content.tracks[0])}><Play size={16} fill="currentColor" /> Ouvir agora</button><button className="ghost-button" onClick={() => setView("events")}>Ver agenda <ChevronRight size={16} /></button></div><nav className="home-shortcuts" aria-label="Atalhos da Home"><button onClick={() => setView("search")}>Faixas</button><button onClick={() => setView("search")}>Artistas</button><button onClick={() => setView("events")}>Shows</button><button onClick={() => setView("library")}>Biblioteca</button></nav></div>
        <div className="hero-art"><div className="hero-orb orb-one" /><div className="hero-orb orb-two" /><div className="hero-stamp"><span>escute<br />perto</span><Disc3 size={26} /></div><div className="hero-ticker"><span>• CENA LOCAL</span><span>• {cityLabel}</span><span>• SEM ANÚNCIOS</span></div></div>
      </section>

      <section className="content-section">
        <SectionTitle eyebrow="descoberta regional" title="Em alta na sua cidade" action="Ver tudo" onAction={() => setView("search")} />
        <div className="filter-row"><label className="city-chip"><MapPin size={14} /><BrazilCityPicker value={activeCity} onChange={setActiveCity} compact /><ChevronRight size={14} /></label><div className="genre-filters">{content.genres.map(genre => <button key={genre} className={activeGenre === genre ? "active" : ""} onClick={() => setActiveGenre(genre)}>{genre}</button>)}</div></div>
        {content.source !== "seed" && !content.tracks.length && !content.artists.length && !content.events.length && <div className="empty-card city-empty-card"><MapPin size={22} /><strong>{content.source === "unavailable" ? "Não conseguimos carregar essa cena agora." : `Ainda não há catálogo em ${cityLabel}.`}</strong><span>{content.source === "unavailable" ? "Tente novamente em alguns instantes." : "Essa cidade ainda está abrindo espaço para artistas, bandas e venues publicarem."}</span></div>}
        <div className="track-list">{content.tracks.length ? content.tracks.map((track, index) => <TrackRow key={track.id} track={track} active={index === 0} playing={false} onPlay={() => onPlay(track)} onShare={() => onShare(`Faixa ${track.title}`, `/faixas/${track.id}`)} saved={savedTracks.includes(track.id)} onSave={() => onSaveTrack(track.id)} onAdd={() => onAddToPlaylist(track.id)} onQueue={() => onQueueTrack(track.id)} />) : <EmptyState title={`Nada novo em ${cityLabel}.`} message="Tente outro gênero ou escolha outra cidade para descobrir mais sons." />}</div>
        {canLoadMore && <button className="load-more-button" type="button" onClick={onLoadMore} disabled={isLoadingMore}>{isLoadingMore ? "Carregando mais…" : "Carregar mais da cena"}</button>}
        {showRetry && <button className="load-more-button retry-button" type="button" onClick={onRetry}>Tentar carregar novamente</button>}
      </section>

      <section className="content-section recommendation-section"><SectionTitle eyebrow="curadoria local" title={personalizationPaused ? "Descoberta sem personalização" : "Por que isso apareceu para você"} />{personalizationPaused ? <div className="empty-card"><Sparkles size={22} /><strong>Personalização pausada.</strong><span>Estas sugestões não usam seu histórico. Você pode reativar essa opção na Biblioteca.</span></div> : <div className="recommendation-grid">{content.tracks.slice(1, 4).map(track => <article className="recommendation-card" key={track.id}><img src={track.cover} alt="" onError={handleImageError} /><div><span className="card-kicker">{track.releaseType ? releaseLabels[track.releaseType] : "novo"} · {track.city}</span><h3>{track.title}</h3><p>{track.artist} · {track.genre}</p><button className="ghost-button" onClick={() => onPlay(track)}>Ouvir porque é da sua cidade <Play size={14} /></button></div></article>)}</div>}</section>

      <section className="collective-banner"><div className="collective-banner-copy"><span className="eyebrow lime"><Users size={14} /> cena em movimento</span><h2>Não é só ouvir.<br /><em>É fazer circular.</em></h2><p>Compilações, selos, palcos, zines e pessoas que dividem equipamento para a cena continuar de pé.</p></div><div className="collective-pills"><span><strong>01</strong> coletivos e selos</span><span><strong>02</strong> créditos visíveis</span><span><strong>03</strong> apoio direto</span><span><strong>04</strong> espaço seguro</span></div></section>

      <section className="content-section split-section"><div className="split-main"><SectionTitle eyebrow="gente que faz" title="Artistas da cena" action="Conhecer artistas" onAction={() => setView("search")} /><div className="artist-strip">{content.artists.map(artist => <ArtistCard key={artist.id} artist={artist} onOpen={() => onOpenArtist(artist)} followed={followed.includes(artist.id)} onFollow={() => onFollow(artist.id)} />)}</div></div><div className="quote-card"><Sparkles size={18} /><p>“O melhor som é aquele que você encontra a três quarteirões de casa.”</p><span>— Caderno de rua, Cambuí</span></div></section>

      <section className="content-section"><SectionTitle eyebrow="chegue antes do refrão" title="Próximos shows" action="Abrir agenda" onAction={() => setView("events")} /><div className="event-list">{content.events.map(event => <EventCard key={event.id} event={event} interested={interested.includes(event.id)} onInterest={() => onInterest(event.id)} onShare={() => onShare(`Evento ${event.title}`, `/eventos/${event.id}`)} onOpenArtist={() => setView("events")} />)}</div></section>
    </div>
  );
}

function SearchView({ content, activeCity, searchTerm, setSearchTerm, activeGenre, setActiveGenre, onPlay, onOpenArtist, followed, onFollow, onShare, savedTracks, onSaveTrack, onAddToPlaylist, onQueueTrack }: { content: typeof fallbackContent; activeCity: string; searchTerm: string; setSearchTerm: (term: string) => void; activeGenre: string; setActiveGenre: (genre: string) => void; onPlay: (track: SceneTrack) => void; onOpenArtist: (artist: SceneArtist) => void; followed: number[]; onFollow: (id: number) => void; onShare: (label: string, path?: string) => void; savedTracks: number[]; onSaveTrack: (id: number) => void; onAddToPlaylist: (id: number) => void; onQueueTrack: (id: number) => void }) {
  const term = searchTerm.trim().toLowerCase();
  const tracks = content.tracks.filter(track => (activeGenre === "Tudo" || track.genre === activeGenre) && (!term || [track.title, track.artist, track.genre, track.city, track.releaseType, track.creditsNote].filter(Boolean).some(value => String(value).toLowerCase().includes(term))));
  const artists = content.artists.filter(artist => !term || [artist.name, artist.handle, artist.genre, artist.city, artist.profileType, artist.bio, artist.manifesto].filter(Boolean).some(value => String(value).toLowerCase().includes(term)));
  return <div className="page"><div className="page-intro"><span className="eyebrow">explorar</span><h1>Buscar na cena.</h1><p>Artistas, faixas, gêneros, coletivos e lugares para ouvir a cena de {activeCity}.</p></div><div className="search-box"><Search size={20} /><input value={searchTerm} onChange={event => setSearchTerm(event.target.value)} placeholder="Busque por artista, faixa, selo, gênero ou cidade" autoFocus /></div><div className="filter-row search-filters"><div className="genre-filters">{content.genres.map(genre => <button key={genre} className={activeGenre === genre ? "active" : ""} onClick={() => setActiveGenre(genre)}>{genre}</button>)}</div></div><section className="content-section"><SectionTitle title={`Faixas ${searchTerm ? `para “${searchTerm}”` : "em destaque"}`} />{tracks.length ? <div className="track-list">{tracks.map(track => <TrackRow key={track.id} track={track} active={false} playing={false} onPlay={() => onPlay(track)} onShare={() => onShare(`Faixa ${track.title}`, `/faixas/${track.id}`)} saved={savedTracks.includes(track.id)} onSave={() => onSaveTrack(track.id)} onAdd={() => onAddToPlaylist(track.id)} onQueue={() => onQueueTrack(track.id)} />)}</div> : <EmptyState title="Nenhuma faixa encontrada." message="Tente outro termo, gênero ou cidade para continuar explorando." />}</section><section className="content-section"><SectionTitle title="Artistas, bandas e coletivos" />{artists.length ? <div className="artist-strip">{artists.map(artist => <ArtistCard key={artist.id} artist={artist} onOpen={() => onOpenArtist(artist)} followed={followed.includes(artist.id)} onFollow={() => onFollow(artist.id)} />)}</div> : <EmptyState title="Nenhum projeto encontrado." message="Ainda não há esse projeto no radar da sua cidade." />}</section></div>;
}

function EventsView({ content, interested, onInterest, onShare, onCreateEvent, isArtist, managedEvents, onCancelEvent, onUpdateEvent }: { content: typeof fallbackContent; interested: number[]; onInterest: (id: number) => void; onShare: (label: string, path?: string) => void; onCreateEvent: (draft: { name: string; venue: string; city: string; eventDate: string; eventType: NonNullable<SceneEvent["eventType"]>; admissionType: NonNullable<SceneEvent["admissionType"]>; description: string; program: string; accessibility: string; safeSpace: boolean; ageRating: string; ticketUrl?: string }) => void; isArtist: boolean; managedEvents?: Array<{ id: number; name: string; venue: string; city: string; eventDate: Date; description: string | null; ticketUrl: string | null; eventType?: NonNullable<SceneEvent["eventType"]>; admissionType?: NonNullable<SceneEvent["admissionType"]>; program?: string | null; accessibility?: string | null; safeSpace?: boolean; ageRating?: string | null; interest?: number }>; onCancelEvent: (id: number) => void; onUpdateEvent: (draft: { id: number; name: string; venue: string; city: string; eventDate: string; eventType: NonNullable<SceneEvent["eventType"]>; admissionType: NonNullable<SceneEvent["admissionType"]>; description: string; program: string; accessibility: string; safeSpace: boolean; ageRating: string; ticketUrl?: string }) => void }) {
  const [showComposer, setShowComposer] = useState(false);
  const [dateFilter, setDateFilter] = useState("all");
  const [cityFilter, setCityFilter] = useState("Todas");
  const [draft, setDraft] = useState({ name: "", venue: "", city: "", eventDate: "", eventType: "show" as NonNullable<SceneEvent["eventType"]>, admissionType: "ticket" as NonNullable<SceneEvent["admissionType"]>, description: "", program: "", accessibility: "", safeSpace: false, ageRating: "", ticketUrl: "" });
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editDraft, setEditDraft] = useState({ name: "", venue: "", city: "", eventDate: "", eventType: "show" as NonNullable<SceneEvent["eventType"]>, admissionType: "ticket" as NonNullable<SceneEvent["admissionType"]>, description: "", program: "", accessibility: "", safeSpace: false, ageRating: "", ticketUrl: "" });
  const cities = ["Todas", ...Array.from(new Set(content.events.map(event => event.city)))];
  const filteredEvents = content.events.filter(event => {
    if (cityFilter !== "Todas" && event.city !== cityFilter) return false;
    if (dateFilter === "all" || !event.isoDate) return true;
    const days = (new Date(event.isoDate).getTime() - Date.now()) / 86_400_000;
    return days >= -1 && days <= Number(dateFilter);
  });
  return <div className="page"><div className="page-intro page-intro-row"><div><span className="eyebrow">agenda local</span><h1>Onde a cena se encontra.</h1><p>Shows, feiras e noites que merecem sair de casa.</p></div>{isArtist && <button className="primary-button" onClick={() => setShowComposer(value => !value)}><Plus size={16} /> Criar evento</button>}</div>{showComposer && <form className="composer-card" onSubmit={event => { event.preventDefault(); onCreateEvent(draft); setShowComposer(false); }}><div className="composer-heading"><div><span className="eyebrow">artista</span><h2>Coloque seu show na agenda.</h2></div><button type="button" className="icon-button" onClick={() => setShowComposer(false)}><X size={18} /></button></div><div className="form-grid"><label>Nome do evento<input required value={draft.name} onChange={event => setDraft({ ...draft, name: event.target.value })} placeholder="Festival, show, sessão..." /></label><label>Local<input required value={draft.venue} onChange={event => setDraft({ ...draft, venue: event.target.value })} placeholder="Nome da casa" /></label><label>Cidade<BrazilCityPicker value={draft.city} onChange={city => setDraft({ ...draft, city })} /></label><label>Data e hora<input required type="datetime-local" value={draft.eventDate} onChange={event => setDraft({ ...draft, eventDate: event.target.value })} /></label><label>Tipo<select value={draft.eventType} onChange={event => setDraft({ ...draft, eventType: event.target.value as NonNullable<SceneEvent["eventType"]> })}>{Object.entries(eventTypeLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label><label>Entrada<select value={draft.admissionType} onChange={event => setDraft({ ...draft, admissionType: event.target.value as NonNullable<SceneEvent["admissionType"]> })}><option value="ticket">Ingresso</option><option value="free">Gratuito</option><option value="contribution">Contribuição</option></select></label></div><datalist id="scene-genres">{knownSceneGenres.filter(genre => genre !== "Tudo" && genre !== "Outro").map(genre => <option key={genre} value={genre} />)}</datalist><label>Descrição<textarea value={draft.description} onChange={event => setDraft({ ...draft, description: event.target.value })} placeholder="O que acontece nessa noite?" /></label><label>Programação<textarea value={draft.program} onChange={event => setDraft({ ...draft, program: event.target.value })} placeholder="Horários, participantes, discotecagem..." /></label><label>Acessibilidade<textarea value={draft.accessibility} onChange={event => setDraft({ ...draft, accessibility: event.target.value })} placeholder="Rampa, Libras, banheiro acessível..." /></label><label className="rights-check"><input type="checkbox" checked={draft.safeSpace} onChange={event => setDraft({ ...draft, safeSpace: event.target.checked })} /><span><strong>Espaço seguro</strong> A produção se compromete com acolhimento e combate a assédio, racismo e LGBTfobia.</span></label><label>Classificação<input value={draft.ageRating} onChange={event => setDraft({ ...draft, ageRating: event.target.value })} placeholder="Livre, 16 anos..." /></label><label>Link de ingresso<input type="url" value={draft.ticketUrl} onChange={event => setDraft({ ...draft, ticketUrl: event.target.value })} placeholder="https://... (opcional)" /></label><button className="primary-button" type="submit">Publicar na agenda <ArrowUpRight size={16} /></button></form>}<div className="event-filters"><span className="eyebrow">filtrar agenda</span><select value={cityFilter} onChange={event => setCityFilter(event.target.value)}>{cities.map(city => <option key={city}>{city}</option>)}</select><select value={dateFilter} onChange={event => setDateFilter(event.target.value)}><option value="all">Todas as datas</option><option value="7">Próximos 7 dias</option><option value="30">Próximos 30 dias</option></select></div><>{isArtist && managedEvents?.length ? <section className="content-section managed-events"><SectionTitle eyebrow="seu painel" title="Meus eventos" />{managedEvents.map(event => editingId === event.id ? <form className="managed-event-edit" key={event.id} onSubmit={submit => { submit.preventDefault(); onUpdateEvent({ id: event.id, ...editDraft, ticketUrl: editDraft.ticketUrl || undefined }); setEditingId(null); }}><input required value={editDraft.name} onChange={input => setEditDraft({ ...editDraft, name: input.target.value })} /><input required value={editDraft.venue} onChange={input => setEditDraft({ ...editDraft, venue: input.target.value })} /><input required value={editDraft.city} onChange={input => setEditDraft({ ...editDraft, city: input.target.value })} /><input required type="datetime-local" value={editDraft.eventDate} onChange={input => setEditDraft({ ...editDraft, eventDate: input.target.value })} /><textarea value={editDraft.description} onChange={input => setEditDraft({ ...editDraft, description: input.target.value })} /><input type="url" value={editDraft.ticketUrl} onChange={input => setEditDraft({ ...editDraft, ticketUrl: input.target.value })} placeholder="Link de ingresso" /><div><button className="primary-button" type="submit">Salvar</button><button className="ghost-button" type="button" onClick={() => setEditingId(null)}>Cancelar</button></div></form> : <div className="managed-event-row" key={event.id}><div><strong>{event.name}</strong><span>{event.eventDate.toLocaleDateString("pt-BR")} · {event.venue}, {event.city} · {event.interest ?? 0} interessado(s)</span></div><div className="managed-event-actions"><button className="ghost-button" onClick={() => { setEditingId(event.id); setEditDraft({ name: event.name, venue: event.venue, city: event.city, eventDate: new Date(event.eventDate).toISOString().slice(0, 16), eventType: event.eventType ?? "show", admissionType: event.admissionType ?? "ticket", description: event.description ?? "", program: event.program ?? "", accessibility: event.accessibility ?? "", safeSpace: Boolean(event.safeSpace), ageRating: event.ageRating ?? "", ticketUrl: event.ticketUrl ?? "" }); }}>Editar</button><button className="ghost-button danger-button" onClick={() => onCancelEvent(event.id)}>Cancelar evento</button></div></div>)}</section> : null}</><div className="event-list event-page-list">{filteredEvents.map(event => <EventCard key={event.id} event={event} interested={interested.includes(event.id)} onInterest={() => onInterest(event.id)} onShare={() => onShare(`Evento ${event.title}`, `/eventos/${event.id}`)} onOpenArtist={() => undefined} />)}</div></div>;
}

function LibraryView({ content, followed, onPlay, onOpenArtist, onCreatePlaylist, isAuthenticated, library, savedTracks, onSaveTrack, history, onClearHistory }: { content: typeof fallbackContent; followed: number[]; onPlay: (track: SceneTrack) => void; onOpenArtist: (artist: SceneArtist) => void; onCreatePlaylist: () => void; isAuthenticated: boolean; library: LibrarySnapshot | undefined; savedTracks: number[]; onSaveTrack: (id: number) => void; history?: HistorySnapshot; onClearHistory: () => void }) {
  const [personalizationPaused, setPersonalizationPaused] = useState(() => typeof window !== "undefined" && window.localStorage.getItem("cena-personalization-paused") === "true");
  const followedArtists = content.artists.filter(artist => followed.includes(artist.id));
  const saved = content.tracks.filter(track => savedTracks.includes(track.id));
  const recent = content.tracks.filter(track => library?.recentTrackIds?.includes(track.id));
  const playlists = library?.playlists?.length ? library.playlists.map(playlist => ({ ...playlist, owner: "Você", description: playlist.collaborative ? "Aberta para a sua comunidade adicionar faixas." : "Sua rota pessoal pela cidade.", tracks: playlist.trackIds })) : content.playlists;
  return <div className="page"><div className="page-intro page-intro-row"><div><span className="eyebrow">seu canto</span><h1>Biblioteca.</h1><p>O que você guardou, seguiu e quer ouvir de novo.</p></div><button className="primary-button" onClick={onCreatePlaylist}><Plus size={16} /> Nova playlist</button></div><section className="content-section"><SectionTitle title="Personalização" /><label className="switch-line"><input type="checkbox" checked={!personalizationPaused} onChange={event => { const paused = !event.target.checked; setPersonalizationPaused(paused); window.localStorage.setItem("cena-personalization-paused", String(paused)); }} /><span><strong>Usar meu histórico para recomendações</strong><small>{personalizationPaused ? "Pausada neste aparelho. Seu histórico continua privado." : "As sugestões podem explicar se foram baseadas em gênero, cidade ou artistas seguidos."}</small></span></label></section><section className="content-section"><SectionTitle title="Atividade" /><div className="activity-list">{content.activity.map(item => <div className="activity-item" key={item.id}><span className="activity-icon" style={{ background: item.accent }} /> <div><strong>{item.title}</strong><span>{item.time}</span></div><ArrowUpRight size={15} /></div>)}</div></section><section className="content-section"><div className="section-title"><div><h2>Histórico privado</h2><span className="eyebrow">somente sua conta</span></div>{isAuthenticated && history?.length ? <button className="text-button" onClick={onClearHistory}>Apagar histórico</button> : null}</div>{history?.length ? <div className="history-list">{history.slice(0, 20).map(item => { const track = content.tracks.find(candidate => candidate.id === item.trackId); return <div className="activity-item" key={`${item.trackId}-${String(item.playedAt)}`}><div><strong>{item.title}</strong><span>{item.artist} · {new Date(item.playedAt).toLocaleDateString("pt-BR")}</span></div>{track ? <button className="icon-button quiet" onClick={() => onPlay(track)} aria-label={`Ouvir ${item.title}`}><Play size={15} /></button> : null}</div>; })}</div> : <div className="empty-card"><CirclePlay size={22} /><strong>Seu histórico começa aqui.</strong><span>Toque uma faixa para encontrá-la de novo. O histórico é privado e pode ser apagado.</span></div>}</section><section className="content-section"><SectionTitle title="Continuar ouvindo" />{recent.length ? <div className="track-list">{recent.slice(0, 5).map(track => <TrackRow key={track.id} track={track} active={false} playing={false} onPlay={() => onPlay(track)} onShare={() => undefined} saved={savedTracks.includes(track.id)} onSave={() => onSaveTrack(track.id)} />)}</div> : null}</section><section className="content-section"><SectionTitle title="Faixas salvas" />{saved.length ? <div className="track-list">{saved.map(track => <TrackRow key={track.id} track={track} active={false} playing={false} onPlay={() => onPlay(track)} onShare={() => undefined} saved onSave={() => onSaveTrack(track.id)} />)}</div> : <div className="empty-card"><Bookmark size={22} /><strong>Suas faixas favoritas ficam aqui.</strong><span>Salve uma música durante a descoberta para ouvi-la de novo.</span></div>}</section><section className="content-section"><SectionTitle title={library?.playlists?.length ? "Suas playlists" : "Playlists seed"} /><div className="playlist-strip">{playlists.map(playlist => <article className="playlist-card" key={playlist.id}><div className="playlist-collage"><span style={{ background: "#F2385A" }} /><span style={{ background: "#FF6F86" }} /><span style={{ background: "#D2B7C0" }} /><ListMusic size={22} /></div><span className="card-kicker">{playlist.collaborative ? "colaborativa" : "playlist local"}</span><h3>{playlist.name}</h3><p>{playlist.description}</p><small>{playlist.owner} · {playlist.tracks.length} faixas</small></article>)}</div></section><section className="content-section"><SectionTitle title="Artistas seguidos" />{followedArtists.length ? <div className="artist-strip">{followedArtists.map(artist => <ArtistCard key={artist.id} artist={artist} onOpen={() => onOpenArtist(artist)} followed onFollow={() => undefined} />)}</div> : <div className="empty-card"><Heart size={22} /><strong>Você ainda não segue ninguém.</strong><span>Descubra artistas da sua cidade e monte seu próprio radar.</span></div>}</section>{!isAuthenticated && <div className="login-callout"><LogIn size={20} /><div><strong>Entre para guardar sua cena.</strong><span>Follows, playlists e interesses ficam com você em qualquer tela.</span></div></div>}</div>;
}

function EntityView({ path, content, onPlay, onInterest, interested, onSaveTrack, savedTracks, onShare, onOpenArtist, onAddToPlaylist, onQueueTrack }: { path: string; content: typeof fallbackContent; onPlay: (track: SceneTrack) => void; onInterest: (id: number) => void; interested: number[]; onSaveTrack: (id: number) => void; savedTracks: number[]; onShare: (label: string, path?: string) => void; onOpenArtist: (artist: SceneArtist) => void; onAddToPlaylist: (id: number) => void; onQueueTrack: (id: number) => void }) {
  const parts = path.split("/");
  const id = Number(parts[2]);
  const trackDetail = trpc.scene.trackDetail.useQuery({ id }, { enabled: path.startsWith("/faixas/") && Number.isSafeInteger(id) && id > 0, staleTime: 30_000 });
  const remoteTrack: SceneTrack | undefined = trackDetail.data ? { ...trackDetail.data, genre: trackDetail.data.genre || "Cena local", city: trackDetail.data.city || "Brasil", duration: trackDetail.data.duration || 0, album: trackDetail.data.album || undefined, cover: trackDetail.data.cover || sceneTracks[0].cover, accent: "#F2385A", releaseType: (trackDetail.data.releaseType as SceneTrack["releaseType"]) || "single", description: trackDetail.data.description || undefined, creditsNote: trackDetail.data.creditsNote || undefined, lyrics: trackDetail.data.lyrics || undefined, audioUrl: trackDetail.data.audioUrl || undefined } : undefined;
  if (path.startsWith("/faixas/")) {
    const contentTrack = content.tracks.find(item => item.id === id);
    if (!contentTrack && trackDetail.isLoading) return <div className="page"><EmptyState title="Carregando faixa…" message="Buscando os créditos e a letra publicados pelo artista." /></div>;
    const track = remoteTrack ?? contentTrack;
    if (!track) return <div className="page"><EmptyState title="Faixa não encontrada." message="Esse som pode ter sido removido ou ainda não chegou à sua cidade." /></div>;
    return <div className="page detail-page"><span className="eyebrow lime">faixa compartilhada</span><div className="detail-hero"><img src={track.cover} alt={`Capa de ${track.title}`} onError={handleImageError} /><div><h1>{track.title}</h1><p>{track.artist} · {track.genre} · {track.city}</p><p className="detail-meta">{[track.album, track.releaseType && releaseLabels[track.releaseType], formatTime(track.duration)].filter(Boolean).join(" · ")}</p><div className="hero-actions"><button className="primary-button" onClick={() => onPlay(track)}><Play size={16} fill="currentColor" /> Ouvir agora</button><button className="ghost-button" onClick={() => onQueueTrack(track.id)}><ListMusic size={16} /> Fila</button><button className={`ghost-button ${savedTracks.includes(track.id) ? "is-saved" : ""}`} onClick={() => onSaveTrack(track.id)}><Bookmark size={16} /> {savedTracks.includes(track.id) ? "Salva" : "Salvar"}</button><button className="icon-button" onClick={() => onShare(`Faixa ${track.title}`, `/faixas/${track.id}`)} aria-label="Compartilhar faixa"><Share2 size={16} /></button></div></div></div>{track.description && <section className="detail-panel"><span className="eyebrow">sobre a faixa</span><p className="detail-description">{track.description}</p></section>}{track.creditsNote && <section className="detail-panel"><span className="eyebrow">créditos</span><p className="detail-description">{track.creditsNote}</p></section>}<section className="detail-panel lyrics-panel"><span className="eyebrow">letra</span>{track.lyrics?.trim() ? <p className="lyrics-text">{track.lyrics.trim()}</p> : <p className="detail-description">O artista ainda não cadastrou uma letra para esta faixa.</p>}</section></div>;
  }
  if (path.startsWith("/eventos/")) {
    const event = content.events.find(item => item.id === id);
    if (!event) return <div className="page"><EmptyState title="Evento não encontrado." message="Confira a agenda para descobrir os próximos encontros." /></div>;
    return <div className="page detail-page"><span className="eyebrow coral">evento compartilhado</span><div className="detail-event-date"><strong>{event.day}</strong><span>{event.month}</span></div><h1>{event.title}</h1><p className="detail-meta">{event.place} · {event.city} · {event.time}</p><p className="detail-description">{event.description}</p><div className="hero-actions"><button className="primary-button" onClick={() => onInterest(event.id)}>{interested.includes(event.id) ? "Você vai" : "Tenho interesse"}</button>{event.ticketUrl && <a className="ghost-button" href={event.ticketUrl} target="_blank" rel="noreferrer"><Ticket size={16} /> Ingressos</a>}<button className="icon-button" onClick={() => onShare(`Evento ${event.title}`, `/eventos/${event.id}`)}><Share2 size={16} /></button></div></div>;
  }
  const playlist = content.playlists.find(item => item.id === id) ?? content.playlists[0];
  if (!playlist) return <div className="page"><EmptyState title="Playlist não encontrada." message="Crie uma nova rota pela cidade na sua Biblioteca." /></div>;
  const playlistTracks = content.tracks.filter(track => playlist.tracks.includes(track.id));
  return <div className="page detail-page"><span className="eyebrow lavender">playlist local</span><h1>{playlist.name}</h1><p>{playlist.description}</p><div className="track-list">{playlistTracks.length ? playlistTracks.map(track => <TrackRow key={track.id} track={track} active={false} playing={false} onPlay={() => onPlay(track)} onShare={() => onShare(`Faixa ${track.title}`, `/faixas/${track.id}`)} saved={savedTracks.includes(track.id)} onSave={() => onSaveTrack(track.id)} onAdd={() => onAddToPlaylist(track.id)} onQueue={() => onQueueTrack(track.id)} />) : <EmptyState title="Essa playlist ainda está vazia." message="Adicione faixas para construir sua rota pela cena." />}</div></div>;
}

function ArtistProfile({ artist, content, followed, onFollow, onPlay, onShare, onReport }: { artist: SceneArtist; content: typeof fallbackContent; followed: boolean; onFollow: () => void; onPlay: (track: SceneTrack) => void; onShare: (label: string, path?: string) => void; onReport: () => void }) {
  const artistTracks = content.tracks.filter(track => track.artistId === artist.id);
  const artistEvents = content.events.filter(event => event.artistId === artist.id);
  const publicDetail = trpc.scene.artistDetail.useQuery({ handle: artist.handle }, { staleTime: 30_000 });
  const profileLabel = artist.profileType ? profileLabels[artist.profileType] : "artista";
  const releases = publicDetail.data?.releases ?? [];
  return <div className="page artist-profile-page"><div className="artist-cover" style={{ "--accent": artist.accent } as CSSProperties}><img src={artist.image} alt="" onError={handleImageError} /><div className="artist-cover-shade" /><span className="artist-cover-label">{artist.city}</span></div><div className="artist-profile-head"><div><span className="eyebrow">{profileLabel} · {artist.handle} · {artist.genre}</span><h1>{artist.name}{artist.profileType === "collective" && <BadgeCheck size={20} className="verified-mark" />}</h1><p>{artist.bio}</p>{artist.manifesto && <blockquote className="artist-manifesto">“{artist.manifesto}”</blockquote>}</div><div className="profile-actions"><button className={`follow-button large ${followed ? "is-followed" : ""}`} onClick={onFollow}>{followed ? <Check size={15} /> : <Plus size={15} />} {followed ? "Seguindo" : "Seguir"}</button><button className="icon-button" onClick={() => onShare(`Perfil de ${artist.name}`, `/artistas/${encodeURIComponent(artist.handle.replace(/^@/, ""))}`)}><Share2 size={17} /></button></div></div><section className="support-strip"><div><span className="eyebrow lime">apoie sem intermediário</span><strong>O dinheiro fica com quem faz.</strong></div><div className="support-actions">{artist.pixUrl && <button className="ghost-button" onClick={() => { void navigator.clipboard?.writeText(artist.pixUrl!); toast.success("Chave Pix copiada."); }}>Pix <ArrowUpRight size={13} /></button>}{artist.supportUrl && <a className="ghost-button" href={artist.supportUrl} target="_blank" rel="noreferrer">Apoiar <ArrowUpRight size={13} /></a>}{artist.merchUrl && <a className="ghost-button" href={artist.merchUrl} target="_blank" rel="noreferrer">Merch <ArrowUpRight size={13} /></a>}</div></section>{releases.length > 0 && <section className="content-section"><SectionTitle eyebrow="discografia" title="Singles, EPs e álbuns" /><div className="creator-release-list">{releases.map(release => <div className="creator-release" key={release.key}><strong>{release.title}</strong><span>{release.releaseType} · {release.tracks.length} faixa{release.tracks.length === 1 ? "" : "s"}</span></div>)}</div></section>}<section className="content-section"><SectionTitle eyebrow="faixas e créditos" title={`O som de ${artist.name}`} /><div className="track-list">{artistTracks.map(track => <TrackRow key={track.id} track={track} active={false} playing={false} onPlay={() => onPlay(track)} onShare={() => onShare(`Faixa ${track.title}`, `/faixas/${track.id}`)} />)}</div>{artistTracks.some(track => track.creditsNote) && <div className="credits-note"><Users size={15} /><span>Créditos visíveis: {artistTracks.filter(track => track.creditsNote).map(track => track.creditsNote).join(" · ")}</span></div>}</section>{artistEvents.length > 0 && <section className="content-section"><SectionTitle eyebrow="agenda" title="Próximos encontros" /><div className="event-list event-page-list">{artistEvents.map(event => <EventCard key={event.id} event={event} interested={false} onInterest={() => undefined} onShare={() => onShare(`Evento ${event.title}`, `/eventos/${event.id}`)} onOpenArtist={() => undefined} />)}</div></section>}<section className="profile-links"><span><Users size={15} /> {artist.followers} ouvintes</span>{artist.instagramUrl && <a href={artist.instagramUrl} target="_blank" rel="noreferrer">Instagram <ArrowUpRight size={13} /></a>}{artist.bandcampUrl && <a href={artist.bandcampUrl} target="_blank" rel="noreferrer">Bandcamp <ArrowUpRight size={13} /></a>}<button className="text-button report-button" onClick={onReport}><Flag size={13} /> Reportar</button></section></div>;
}

function UploadView({ draft, setDraft, onSubmit, isArtist, uploadStatus, onOpenProfile, onRequestNotifications, onSuggest, isSuggesting, suggestion, onApplyArtistBio }: { draft: UploadDraft; setDraft: (draft: UploadDraft) => void; onSubmit: () => void; isArtist: boolean; uploadStatus: string; onOpenProfile: () => void; onRequestNotifications: () => void; onSuggest: () => void; isSuggesting: boolean; suggestion: TrackSuggestion | null; onApplyArtistBio: (bio: string) => void }) {
  const audioInputRef = useRef<HTMLInputElement>(null);
  const coverInputRef = useRef<HTMLInputElement>(null);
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
  return <div className="page"><div className="page-intro"><span className="eyebrow">selo aberto</span><h1>Seu som merece<br /><em>um lugar na cidade.</em></h1><p>Envie uma faixa, conte de onde ela vem e deixe a cena encontrar você.</p></div><div className="android-permission-card"><strong>Pronto para enviar pelo Android?</strong><span>Ao tocar em “Escolher áudio”, o Chrome abre o seletor de arquivos do aparelho. Não é necessário liberar acesso geral ao armazenamento: você escolhe apenas o arquivo que deseja enviar.</span>{canNotify && notificationPermission === "default" && <button className="ghost-button" type="button" onClick={onRequestNotifications}>Permitir avisos de lançamentos</button>}{canNotify && notificationPermission === "denied" && <small>Os avisos estão bloqueados no Chrome. Abra as permissões do site para permitir notificações.</small>}</div><form className="upload-form" onSubmit={event => { event.preventDefault(); onSubmit(); }}>{uploadStatus && <div className="upload-status" role="status"><strong>{uploadStatus}</strong><span>Não feche esta tela até a publicação terminar.</span></div>}{!isArtist && <div className="upload-lock" role="status"><strong>Seu acesso atual é de ouvinte.</strong><span>Para publicar uma faixa, crie primeiro um perfil de artista ou banda.</span><button className="ghost-button" type="button" onClick={onOpenProfile}>Criar perfil de artista</button></div>}<div className="upload-drop"><UploadCloud size={26} /><strong>{draft.audio ? draft.audio.name : "Escolha o arquivo de áudio"}</strong><span>MP3, WAV, M4A ou OGG · até 50 MB</span><button className="primary-button" type="button" onClick={() => audioInputRef.current?.click()}>Escolher áudio</button><input ref={audioInputRef} required type="file" accept="audio/*,.mp3,.wav,.m4a,.ogg" onChange={event => handleAudioChange(event.target.files?.[0] ?? null)} /></div>{audioMeta && <div className="audio-meta-read"><span>Leitura técnica</span><strong>{audioMeta.format} · {formatTime(audioMeta.duration)}</strong><small>Duração detectada automaticamente antes do envio.</small></div>}<div className="ai-suggest-row"><div><strong>Quer uma primeira versão da descrição?</strong><span>A IA usa os dados preenchidos e o perfil da banda como rascunho editável.</span></div><button className="ghost-button" type="button" disabled={!draft.audio || isSuggesting} onClick={onSuggest}><Sparkles size={15} /> {isSuggesting ? "Lendo e sugerindo..." : "Gerar sugestão"}</button></div>{suggestion && <div className="ai-suggestion-card"><span className="eyebrow lime">rascunho automático</span><p>{suggestion.description}</p>{suggestion.tags.length > 0 && <div className="suggestion-tags">{suggestion.tags.map(tag => <span key={tag}>#{tag}</span>)}</div>}{suggestion.artistBio && <div className="artist-bio-suggestion"><small>Sugestão para a bio da banda/artista</small><p>{suggestion.artistBio}</p><button className="ghost-button" type="button" onClick={() => onApplyArtistBio(suggestion.artistBio)}>Usar na bio do perfil</button></div>}<small>Revise tudo antes de publicar. A sugestão não confirma autoria, direitos ou créditos.</small></div>}<div className="form-grid"><label>Título da faixa<input required value={draft.title} onChange={event => setDraft({ ...draft, title: event.target.value })} placeholder="Como ela se chama?" /></label><label>Álbum ou projeto<input value={draft.album} onChange={event => setDraft({ ...draft, album: event.target.value })} placeholder="Opcional" /></label><label>Formato<select value={draft.releaseType} onChange={event => setDraft({ ...draft, releaseType: event.target.value as UploadDraft["releaseType"] })}>{Object.entries(releaseLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label><label>Gênero<input list="scene-genres" value={draft.genre} onChange={event => setDraft({ ...draft, genre: event.target.value })} placeholder="Escolha ou escreva seu estilo" /></label><label>Cidade<BrazilCityPicker value={draft.city} onChange={city => setDraft({ ...draft, city })} /></label></div><label>Descrição<textarea value={draft.description} onChange={event => setDraft({ ...draft, description: event.target.value })} placeholder="Uma frase sobre essa faixa" /></label><label>Créditos<textarea value={draft.creditsNote} onChange={event => setDraft({ ...draft, creditsNote: event.target.value })} placeholder="Voz · beat · produção · gravação · mix · arte" /></label><div className="cover-input"><span>Capa da faixa</span><button className="ghost-button" type="button" onClick={() => coverInputRef.current?.click()}>{draft.cover ? draft.cover.name : "Escolher imagem"}</button><input ref={coverInputRef} type="file" accept="image/*,.jpg,.jpeg,.png,.webp" onChange={event => setDraft({ ...draft, cover: event.target.files?.[0] ?? null })} /></div><label className="rights-check"><input type="checkbox" checked={draft.rights} onChange={event => setDraft({ ...draft, rights: event.target.checked })} /><span><strong>Declaro que tenho os direitos.</strong> Confirmo que sou o artista ou representante autorizado do áudio e da imagem enviados. A Cena pode hospedar e reproduzir este conteúdo conforme os termos de uso.</span></label><button className="primary-button" type="submit" disabled={!isArtist || !draft.audio || !draft.rights || Boolean(uploadStatus)}><UploadCloud size={16} /> {isArtist ? "Enviar para a Cena" : "Crie um perfil de artista primeiro"}</button></form></div>;
}
function ArtistSetupView({ draft, setDraft, onSubmit, isSaving }: { draft: ArtistDraft; setDraft: (draft: ArtistDraft) => void; onSubmit: () => void; isSaving: boolean }) {
  return <form className="composer-card artist-setup-card" onSubmit={event => { event.preventDefault(); onSubmit(); }}><div className="composer-heading"><div><span className="eyebrow lime">primeiro passo</span><h2>Apresente seu projeto.</h2><p>Seu perfil é a porta de entrada para faixas, shows e novos ouvintes.</p></div></div><div className="form-grid"><label>Nome artístico<input required minLength={2} value={draft.name} onChange={event => setDraft({ ...draft, name: event.target.value })} placeholder="Como a cidade conhece você?" /></label><label>@ do projeto<input required pattern="@?[A-Za-z0-9_]+" value={draft.handle} onChange={event => setDraft({ ...draft, handle: event.target.value })} placeholder="lumeazul" /></label><label>Você é<select value={draft.profileType} onChange={event => setDraft({ ...draft, profileType: event.target.value as ArtistDraft["profileType"] })}>{Object.entries(profileLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label><label>Cidade<BrazilCityPicker value={draft.city} onChange={city => setDraft({ ...draft, city })} /></label><label>Gênero<input list="scene-genres" value={draft.genre} onChange={event => setDraft({ ...draft, genre: event.target.value })} placeholder="Punk, rap, grime..." /></label></div><label>Bio<textarea value={draft.bio} onChange={event => setDraft({ ...draft, bio: event.target.value })} placeholder="Conte em poucas linhas de onde vem o seu som." maxLength={1000} /></label><label>Manifesto ou jeito de fazer<textarea value={draft.manifesto} onChange={event => setDraft({ ...draft, manifesto: event.target.value })} placeholder="O que você quer fortalecer na cena?" maxLength={1500} /></label><div className="form-grid"><label>Link de apoio<input type="url" value={draft.supportUrl ?? ""} onChange={event => setDraft({ ...draft, supportUrl: event.target.value })} placeholder="https://apoia.se/..." /></label><label>Chave Pix<input value={draft.pixUrl ?? ""} onChange={event => setDraft({ ...draft, pixUrl: event.target.value })} placeholder="sua-chave-ou-email" /></label></div><button className="primary-button" type="submit" disabled={isSaving}>{isSaving ? "Salvando perfil..." : "Criar perfil de artista"} <ArrowUpRight size={16} /></button></form>;
}

function ListenerProfileView({ draft, setDraft, onSubmit, isSaving }: { draft: ListenerDraft; setDraft: (draft: ListenerDraft) => void; onSubmit: () => void; isSaving: boolean }) {
  return <form className="composer-card listener-profile-card" onSubmit={event => { event.preventDefault(); onSubmit(); }}><div className="composer-heading"><div><span className="eyebrow lavender">perfil de público</span><h2>Monte seu radar local.</h2><p>Esse perfil é separado do perfil de artista e serve para personalizar cidade, gêneros e agenda.</p></div></div><div className="form-grid"><label>Sua cidade<BrazilCityPicker value={draft.city} onChange={city => setDraft({ ...draft, city })} /></label><label>Gêneros favoritos<input value={draft.favoriteGenres} onChange={event => setDraft({ ...draft, favoriteGenres: event.target.value })} placeholder="Indie, MPB, eletrônico" /></label></div><label>Sobre você<textarea maxLength={500} value={draft.publicBio} onChange={event => setDraft({ ...draft, publicBio: event.target.value })} placeholder="O que você gosta de encontrar na cena?" /></label><button className="primary-button" type="submit" disabled={isSaving}>{isSaving ? "Salvando perfil..." : "Salvar perfil de público"} <ArrowUpRight size={16} /></button></form>;
}

function ArtistStudioView({ profile, stats, draft, setDraft, onSave, onRemoveTrack, onUpload, isSaving }: { profile: NonNullable<Awaited<ReturnType<typeof Promise.resolve>>> & { name: string; handle: string; city: string; genre?: string | null; bio?: string | null }; stats: { plays: number; playsLast30Days: number; uniqueListeners: number; listenerCities: Array<{ city: string | null; listeners: number }>; followers: number; events: Array<{ id: number; name: string; interest: number }>; topTracks: Array<{ id: number; title: string; plays: number }> } | null | undefined; draft: ArtistDraft; setDraft: (draft: ArtistDraft) => void; onSave: () => void; onRemoveTrack: (id: number) => void; onUpload: () => void; isSaving: boolean }) {
  return <div className="artist-studio"><div className="section-title"><div><span className="eyebrow lime">seu estúdio</span><h2>O pulso do seu projeto.</h2></div><div className="studio-actions"><span className="data-mode is-live">dados reais</span><button className="primary-button" type="button" onClick={onUpload}><UploadCloud size={15} /> Enviar nova faixa</button></div></div><div className="stats-grid"><div className="stat-card"><strong>{stats?.plays ?? 0}</strong><span>reproduções</span></div><div className="stat-card"><strong>{stats?.uniqueListeners ?? 0}</strong><span>ouvintes únicos</span></div><div className="stat-card"><strong>{stats?.playsLast30Days ?? 0}</strong><span>reproduções nos últimos 30 dias</span></div><div className="stat-card"><strong>{stats?.events?.reduce((sum, event) => sum + event.interest, 0) ?? 0}</strong><span>interesses em shows</span></div></div><div className="composer-card"><div className="composer-heading"><div><span className="eyebrow">editar presença</span><h2>Deixe seu perfil mais completo.</h2></div><button className="primary-button" type="button" onClick={onSave} disabled={isSaving}>{isSaving ? "Salvando..." : "Salvar perfil"}</button></div><div className="form-grid"><label>Nome artístico<input value={draft.name} onChange={event => setDraft({ ...draft, name: event.target.value })} /></label><label>@ do projeto<input value={draft.handle} onChange={event => setDraft({ ...draft, handle: event.target.value })} /></label><label>Você é<select value={draft.profileType} onChange={event => setDraft({ ...draft, profileType: event.target.value as ArtistDraft["profileType"] })}>{Object.entries(profileLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label><label>Cidade<BrazilCityPicker value={draft.city} onChange={city => setDraft({ ...draft, city })} /></label><label>Gênero<input list="scene-genres" value={draft.genre} onChange={event => setDraft({ ...draft, genre: event.target.value })} /></label></div><label>Bio<textarea maxLength={1000} value={draft.bio} onChange={event => setDraft({ ...draft, bio: event.target.value })} /></label><label>Manifesto<textarea maxLength={1500} value={draft.manifesto} onChange={event => setDraft({ ...draft, manifesto: event.target.value })} placeholder="O que você quer fortalecer na cena?" /></label><div className="form-grid"><label>Instagram<input type="url" value={draft.instagramUrl ?? ""} onChange={event => setDraft({ ...draft, instagramUrl: event.target.value })} placeholder="https://instagram.com/..." /></label><label>Bandcamp<input type="url" value={draft.bandcampUrl ?? ""} onChange={event => setDraft({ ...draft, bandcampUrl: event.target.value })} placeholder="https://..." /></label><label>Link de apoio<input type="url" value={draft.supportUrl ?? ""} onChange={event => setDraft({ ...draft, supportUrl: event.target.value })} placeholder="https://apoia.se/..." /></label><label>Chave Pix<input value={draft.pixUrl ?? ""} onChange={event => setDraft({ ...draft, pixUrl: event.target.value })} placeholder="sua-chave" /></label><label>Merch<input type="url" value={draft.merchUrl ?? ""} onChange={event => setDraft({ ...draft, merchUrl: event.target.value })} placeholder="https://..." /></label></div></div><div className="content-section"><SectionTitle eyebrow="desempenho" title="Faixas mais ouvidas" /><p className="muted-note">Os dados de ouvintes são agregados. Nenhum nome, e-mail ou identidade individual é exibido.</p>{stats?.listenerCities?.length ? <div className="listener-audience"><strong>Público por cidade (mínimo de 5 ouvintes)</strong>{stats.listenerCities.map(item => <span key={item.city}>{item.city}: {item.listeners}</span>)}</div> : null}{stats?.topTracks?.length ? <div className="activity-list">{stats.topTracks.map(track => <div className="activity-item" key={track.id}><span className="activity-icon" style={{ background: "#F2385A" }} /><div><strong>{track.title}</strong><span>{track.plays} reproduções</span></div><button className="icon-button quiet" type="button" aria-label={`Remover ${track.title}`} onClick={() => onRemoveTrack(track.id)}><X size={15} /></button></div>)}</div> : <EmptyState title="Ainda não há reproduções." message="Publique uma faixa e compartilhe seu perfil para começar a acompanhar a cena." />}</div></div>;
}

function CreatorCenterView({ profile, stats, tracks, events, merchandise, draft, setDraft, onSaveProfile, onRemoveTrack, onUpdateTrack, onDeleteProfile, releases, onUpload, onOpenPublicProfile, onCreateMerchandise, onUpdateMerchandise, onDeleteMerchandise, isSaving }: {
  profile: { name: string; handle: string; city: string; profileType?: string | null; genre?: string | null; bio?: string | null; supportUrl?: string | null; pixUrl?: string | null; merchUrl?: string | null };
  stats: { plays: number; playsLast30Days: number; uniqueListeners: number; listenerCities: Array<{ city: string | null; listeners: number }>; followers: number; events: Array<{ id: number; name: string; interest: number }>; topTracks: Array<{ id: number; title: string; plays: number }> } | null | undefined;
  tracks: CreatorTrack[];
  events: CreatorCenterViewPropsEvents;
  merchandise: CreatorMerchandise[];
  draft: ArtistDraft;
  setDraft: (draft: ArtistDraft) => void;
  onSaveProfile: () => void;
  onRemoveTrack: (id: number) => void;
  onUpdateTrack: (input: { id: number; title: string; album?: string; genre?: string; city: string; description?: string; releaseType: NonNullable<SceneTrack["releaseType"]>; creditsNote?: string; lyrics?: string; coverUrl?: string; visibility: "public" | "private"; releaseDate?: string | null }) => void;
  onDeleteProfile: () => void;
  releases: CreatorRelease[];
  onUpload: () => void;
  onOpenPublicProfile: () => void;
  onCreateMerchandise: (input: { title: string; description: string; price: string; stock: number; externalUrl: string }) => void;
  onUpdateMerchandise: (id: number, input: { title: string; description: string; price: string; stock: number; externalUrl: string }) => void;
  onDeleteMerchandise: (id: number) => void;
  isSaving: boolean;
}) {
  const [merchDraft, setMerchDraft] = useState<MerchandiseDraft>({ title: "", description: "", price: "", stock: "0", externalUrl: "" });
  const [editingMerchandiseId, setEditingMerchandiseId] = useState<number | null>(null);
  const [editingTrack, setEditingTrack] = useState<CreatorTrack | null>(null);
  const profileType = profile.profileType ? profileLabels[profile.profileType as keyof typeof profileLabels] ?? profile.profileType : "projeto cultural";
  const resetMerchandise = () => { setEditingMerchandiseId(null); setMerchDraft({ title: "", description: "", price: "", stock: "0", externalUrl: "" }); };
  const submitMerchandise = (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    const stock = Number.parseInt(merchDraft.stock, 10);
    if (!merchDraft.title.trim() || !merchDraft.price.trim() || !Number.isInteger(stock) || stock < 0) return;
    const input = { title: merchDraft.title.trim(), description: merchDraft.description.trim(), price: merchDraft.price.trim(), stock, externalUrl: merchDraft.externalUrl.trim() };
    if (editingMerchandiseId) onUpdateMerchandise(editingMerchandiseId, input); else onCreateMerchandise(input);
    resetMerchandise();
  };
  const editMerchandise = (item: CreatorMerchandise) => { setEditingMerchandiseId(item.id); setMerchDraft({ title: item.title, description: item.description ?? "", price: String(item.price), stock: String(item.stock), externalUrl: item.externalUrl ?? "" }); };
  return <div className="page creator-page">
    <div className="page-intro-row"><div className="page-intro"><span className="eyebrow lime">centro do criador</span><h1>O lugar de cuidar<br /><em>da sua presença.</em></h1><p>Catálogo, agenda, apoio e leitura da sua cena em uma área só.</p></div><div className="studio-actions"><button className="ghost-button" type="button" onClick={onOpenPublicProfile}><Eye size={15} /> Ver perfil público</button><button className="primary-button" type="button" onClick={onUpload}><UploadCloud size={15} /> Enviar faixa</button></div></div>
    <div className="creator-banner"><div><span className="eyebrow">{profileType} · {profile.city}</span><h2>{profile.name}</h2><p>{profile.bio || "Complete seu perfil para que a cidade entenda de onde vem o seu trabalho."}</p></div><div className="creator-banner-meta"><strong>{profile.handle}</strong><span>Os pagamentos e compras acontecem fora do CENA.</span></div></div>
    <div className="stats-grid creator-stats"><div className="stat-card"><strong>{stats?.plays ?? 0}</strong><span>reproduções totais</span></div><div className="stat-card"><strong>{stats?.playsLast30Days ?? 0}</strong><span>últimos 30 dias</span></div><div className="stat-card"><strong>{stats?.uniqueListeners ?? 0}</strong><span>ouvintes únicos</span></div><div className="stat-card"><strong>{stats?.followers ?? 0}</strong><span>pessoas que seguem</span></div><div className="stat-card"><strong>{stats?.events?.reduce((sum, event) => sum + event.interest, 0) ?? 0}</strong><span>interesses em eventos</span></div></div>
    <div className="creator-grid">
      <section className="creator-section composer-card"><div className="section-title"><div><span className="eyebrow">catálogo de músicas</span><h2>O que está no ar.</h2></div><button className="text-button" type="button" onClick={onUpload}>Nova faixa <ChevronRight size={15} /></button></div><p className="muted-note">A retirada de publicação esconde a faixa da descoberta sem apagar seu registro. Faixas privadas continuam disponíveis somente para você.</p>{tracks.length ? <div className="creator-list">{tracks.map(track => <div className="creator-list-row" key={track.id}><div className="creator-list-icon"><Disc3 size={17} /></div><div className="creator-list-copy"><strong>{track.title}</strong><span>{[track.album, track.genre || "Cena local", releaseLabels[track.releaseType], track.durationSeconds ? formatTime(track.durationSeconds) : "duração pendente"].filter(Boolean).join(" · ")}</span><small>{new Date(track.createdAt).toLocaleDateString("pt-BR")} · {track.city} · {track.visibility === "private" ? "privada" : track.moderationStatus === "published" ? "pública" : "retirada"}</small></div><span className={`creator-status ${track.moderationStatus}`}>{track.moderationStatus === "published" ? "publicada" : track.moderationStatus === "pending_review" ? "em revisão" : "retirada"}</span><button className="icon-button quiet" type="button" onClick={() => setEditingTrack(track)} aria-label={`Editar ${track.title}`}><Pencil size={15} /></button>{track.moderationStatus === "published" && <button className="icon-button quiet" type="button" onClick={() => onRemoveTrack(track.id)} aria-label={`Retirar ${track.title} da publicação`}><Trash2 size={15} /></button>}</div>)}</div> : <EmptyState title="Seu catálogo ainda está vazio." message="Envie a primeira faixa para começar a construir sua presença." />}{releases.length > 0 && <div className="creator-release-list"><span className="eyebrow">discografia agrupada</span>{releases.map(release => <div className="creator-release" key={release.key}><strong>{release.title}</strong><span>{releaseLabels[release.releaseType as keyof typeof releaseLabels] || release.releaseType} · {release.tracks.length} faixa{release.tracks.length === 1 ? "" : "s"}</span></div>)}</div>}{editingTrack && <form className="composer-card track-edit-card" onSubmit={event => { event.preventDefault(); onUpdateTrack({ id: editingTrack.id, title: editingTrack.title.trim(), album: editingTrack.album || undefined, genre: editingTrack.genre || undefined, city: editingTrack.city, description: editingTrack.description || undefined, releaseType: editingTrack.releaseType, creditsNote: editingTrack.creditsNote || undefined, lyrics: editingTrack.lyrics || undefined, coverUrl: editingTrack.coverUrl || undefined, visibility: editingTrack.visibility === "private" ? "private" : "public", releaseDate: editingTrack.releaseDate ? new Date(editingTrack.releaseDate).toISOString() : null }); setEditingTrack(null); }}><div className="section-title"><div><span className="eyebrow">editar faixa</span><h3>{editingTrack.title}</h3></div><button type="button" className="icon-button quiet" onClick={() => setEditingTrack(null)}><X size={15} /></button></div><div className="form-grid"><label>Título<input required value={editingTrack.title} onChange={event => setEditingTrack({ ...editingTrack, title: event.target.value })} /></label><label>Álbum ou projeto<input value={editingTrack.album || ""} onChange={event => setEditingTrack({ ...editingTrack, album: event.target.value })} /></label><label>Formato<select value={editingTrack.releaseType} onChange={event => setEditingTrack({ ...editingTrack, releaseType: event.target.value as CreatorTrack["releaseType"] })}>{Object.entries(releaseLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label><label>Visibilidade<select value={editingTrack.visibility === "private" ? "private" : "public"} onChange={event => setEditingTrack({ ...editingTrack, visibility: event.target.value as "public" | "private" })}><option value="public">Pública</option><option value="private">Privada</option></select></label></div><label>Descrição<textarea value={editingTrack.description || ""} onChange={event => setEditingTrack({ ...editingTrack, description: event.target.value })} /></label><label>Créditos<textarea value={editingTrack.creditsNote || ""} onChange={event => setEditingTrack({ ...editingTrack, creditsNote: event.target.value })} /></label><label>Letra<textarea value={editingTrack.lyrics || ""} onChange={event => setEditingTrack({ ...editingTrack, lyrics: event.target.value })} /></label><div className="studio-actions"><button type="button" className="ghost-button" onClick={() => setEditingTrack(null)}>Cancelar</button><button type="submit" className="primary-button">Salvar faixa</button></div></form>}</section>
      <section className="creator-section composer-card"><div className="section-title"><div><span className="eyebrow">agenda</span><h2>Próximos encontros.</h2></div><button className="text-button" type="button" onClick={() => window.location.href = "/eventos"}>Gerenciar <ChevronRight size={15} /></button></div>{events.length ? <div className="creator-list">{events.slice(0, 6).map(event => <div className="creator-list-row" key={event.id}><div className="creator-list-icon event"><CalendarDays size={17} /></div><div className="creator-list-copy"><strong>{event.name}</strong><span>{event.venue} · {event.city}</span><small>{new Date(event.eventDate).toLocaleDateString("pt-BR")} · {event.interest} interessado{event.interest === 1 ? "" : "s"}</small></div><span className={`creator-status ${event.canceledAt ? "takedown" : "published"}`}>{event.canceledAt ? "cancelado" : "ativo"}</span></div>)}</div> : <EmptyState title="Nenhum evento cadastrado." message="Crie uma data na agenda para avisar a sua comunidade." />}</section>
    </div>
    <section className="creator-section composer-card"><div className="section-title"><div><span className="eyebrow">merchandise informativo</span><h2>Deixe o apoio encontrar um caminho.</h2></div><Package size={21} className="admin-notification-icon" /></div><p className="muted-note">O CENA só exibe as informações. A compra, o Pix e qualquer pagamento acontecem no endereço externo escolhido por você.</p><form className="creator-merch-form" onSubmit={submitMerchandise}><div className="form-grid"><label>Nome do item<input required value={merchDraft.title} onChange={event => setMerchDraft({ ...merchDraft, title: event.target.value })} placeholder="Camiseta, zine, fita..." /></label><label>Preço<input required value={merchDraft.price} onChange={event => setMerchDraft({ ...merchDraft, price: event.target.value })} inputMode="decimal" placeholder="60,00" /></label><label>Estoque<input required type="number" min="0" value={merchDraft.stock} onChange={event => setMerchDraft({ ...merchDraft, stock: event.target.value })} /></label><label>Link externo<input type="url" value={merchDraft.externalUrl} onChange={event => setMerchDraft({ ...merchDraft, externalUrl: event.target.value })} placeholder="https://..." /></label></div><label>Descrição<textarea value={merchDraft.description} onChange={event => setMerchDraft({ ...merchDraft, description: event.target.value })} placeholder="Tamanho, edição, retirada..." /></label><div className="studio-actions"><button className="ghost-button" type="button" onClick={resetMerchandise} disabled={!editingMerchandiseId && !merchDraft.title}>Limpar</button><button className="primary-button" type="submit">{editingMerchandiseId ? "Salvar item" : "Adicionar item"}</button></div></form>{merchandise.length ? <div className="creator-list merch-list">{merchandise.map(item => <div className="creator-list-row" key={item.id}><div className="creator-list-icon merch"><Package size={17} /></div><div className="creator-list-copy"><strong>{item.title}</strong><span>R$ {String(item.price).replace(".", ",")} · {item.stock} em estoque</span><small>{item.externalUrl ? "Link externo configurado" : "Adicione um link externo para orientar o apoio"}</small></div><button className="icon-button quiet" type="button" onClick={() => editMerchandise(item)} aria-label={`Editar ${item.title}`}><Pencil size={15} /></button><button className="icon-button quiet" type="button" onClick={() => { if (window.confirm(`Remover ${item.title} do perfil?`)) onDeleteMerchandise(item.id); }} aria-label={`Remover ${item.title}`}><Trash2 size={15} /></button></div>)}</div> : <p className="muted-note">Nenhum item ainda. O perfil público continuará mostrando apenas o que estiver disponível.</p>}</section>
    <div className="creator-grid"><section className="creator-section composer-card"><div className="section-title"><div><span className="eyebrow">apoio direto</span><h2>Seja claro sobre como ajudar.</h2></div></div><p className="muted-note">Esses caminhos levam para fora do CENA. Não guardamos dados de pagamento nem exibimos a identidade de quem apoia.</p><div className="creator-support-links">{profile.pixUrl && <span><strong>Pix</strong>{profile.pixUrl}</span>}{profile.supportUrl && <a href={profile.supportUrl} target="_blank" rel="noreferrer">Apoio externo <ArrowUpRight size={13} /></a>}{profile.merchUrl && <a href={profile.merchUrl} target="_blank" rel="noreferrer">Merch externo <ArrowUpRight size={13} /></a>}{!profile.pixUrl && !profile.supportUrl && !profile.merchUrl && <span>Nenhum caminho de apoio configurado ainda.</span>}</div></section><section className="creator-section composer-card"><div className="section-title"><div><span className="eyebrow">prévia pública</span><h2>Assim a cidade vê você.</h2></div><button className="text-button" type="button" onClick={onOpenPublicProfile}>Abrir perfil <ArrowUpRight size={15} /></button></div><div className="creator-preview"><span className="card-kicker">{profileType} · {profile.city}</span><strong>{profile.name}</strong><span>{profile.genre || "Cena local"}</span><p>{profile.bio || "Sua bio aparecerá aqui depois que você completar o perfil."}</p><div><span>{tracks.filter(track => track.moderationStatus === "published").length} faixas públicas</span><span>{events.filter(event => !event.canceledAt).length} eventos ativos</span><span>{merchandise.filter(item => item.stock > 0).length} itens de merch</span></div></div></section></div>
    <section className="creator-section composer-card"><div className="section-title"><div><span className="eyebrow">público agregado</span><h2>Onde sua cena aparece.</h2></div><span className="data-mode is-live">sem dados individuais</span></div>{stats?.listenerCities?.length ? <div className="creator-audience">{stats.listenerCities.map(item => <span key={item.city}><strong>{item.city}</strong>{item.listeners} ouvintes</span>)}</div> : <p className="muted-note">As cidades só aparecem quando alcançam o mínimo de cinco ouvintes, preservando a privacidade.</p>}</section>
    <section className="creator-section composer-card"><div className="section-title"><div><span className="eyebrow">editar presença</span><h2>Perfil que acompanha o catálogo.</h2></div><button className="primary-button" type="button" onClick={onSaveProfile} disabled={isSaving}>{isSaving ? "Salvando..." : "Salvar perfil"}</button></div><div className="form-grid"><label>Nome artístico<input value={draft.name} onChange={event => setDraft({ ...draft, name: event.target.value })} /></label><label>@ do projeto<input value={draft.handle} onChange={event => setDraft({ ...draft, handle: event.target.value })} /></label><label>Cidade<BrazilCityPicker value={draft.city} onChange={city => setDraft({ ...draft, city })} /></label><label>Gênero<input list="scene-genres" value={draft.genre} onChange={event => setDraft({ ...draft, genre: event.target.value })} /></label></div><label>Bio<textarea maxLength={1000} value={draft.bio} onChange={event => setDraft({ ...draft, bio: event.target.value })} /></label><div className="studio-actions"><button className="ghost-button danger-button" type="button" onClick={onDeleteProfile}>Excluir perfil artístico</button></div></section>
  </div>;
}
function Player({ track, isPlaying, onToggle, onNext, onPrevious, progress, duration, onSeek, queueCount, onQueueOpen, onExpand }: { track: SceneTrack; isPlaying: boolean; onToggle: () => void; onNext: () => void; onPrevious: () => void; progress: number; duration: number; onSeek: (value: number) => void; queueCount: number; onQueueOpen: () => void; onExpand: () => void }) {
  return <footer className={`scene-player ${isPlaying ? "is-playing" : ""}`}><button className="player-track" onClick={onExpand} aria-label={`Abrir player ampliado de ${track.title}`}><img src={track.cover} alt="" onError={handleImageError} /><span className="player-track-copy"><strong>{track.title}</strong><span>{track.artist}</span></span><Maximize2 size={14} /></button><div className="player-controls"><button className="player-skip" onClick={onPrevious} aria-label="Faixa anterior"><SkipBack size={16} fill="currentColor" /></button><button className="player-play" onClick={onToggle} aria-label={isPlaying ? "Pausar" : "Tocar"}>{isPlaying ? <Pause size={18} fill="currentColor" /> : <Play size={18} fill="currentColor" />}</button><button className="player-skip" onClick={onNext} aria-label="Próxima faixa"><SkipForward size={16} fill="currentColor" /></button></div><div className="player-progress"><button className="queue-count" onClick={onQueueOpen} aria-label="Abrir fila de reprodução">fila {queueCount}</button><span>{formatTime(progress)}</span><input aria-label="Progresso da faixa" type="range" min="0" max={Math.max(duration, track.duration)} value={Math.min(progress, Math.max(duration, track.duration))} onChange={event => onSeek(Number(event.target.value))} /><span>{formatTime(duration || track.duration)}</span></div></footer>;
}

function ExpandedPlayer({ track, isPlaying, onToggle, onNext, onPrevious, progress, duration, onSeek, queueCount, onQueueOpen, onClose, onOpenDetails }: { track: SceneTrack; isPlaying: boolean; onToggle: () => void; onNext: () => void; onPrevious: () => void; progress: number; duration: number; onSeek: (value: number) => void; queueCount: number; onQueueOpen: () => void; onClose: () => void; onOpenDetails: () => void }) {
  const total = Math.max(duration, track.duration);
  return <div className="modal-backdrop expanded-player-backdrop" onClick={onClose}><section className="expanded-player" role="dialog" aria-modal="true" aria-label={`Player ampliado de ${track.title}`} onClick={event => event.stopPropagation()}><div className="expanded-player-top"><span className="eyebrow lime">player CENA.</span><button className="icon-button quiet" onClick={onClose} aria-label="Fechar player ampliado"><X size={18} /></button></div><img className="expanded-player-art" src={track.cover} alt={`Capa de ${track.title}`} onError={handleImageError} /><div className="expanded-player-heading"><span className="card-kicker">{track.artist} · {track.city}</span><h2>{track.title}</h2><p>{[track.album, track.genre, track.releaseType && releaseLabels[track.releaseType]].filter(Boolean).join(" · ")}</p></div><div className="expanded-player-timeline"><input aria-label="Progresso da faixa" type="range" min="0" max={total} value={Math.min(progress, total)} onChange={event => onSeek(Number(event.target.value))} /><div><span>{formatTime(progress)}</span><span>{formatTime(duration || track.duration)}</span></div></div><div className="expanded-player-controls"><button className="player-skip" onClick={onPrevious} aria-label="Faixa anterior"><SkipBack size={21} fill="currentColor" /></button><button className="player-play large" onClick={onToggle} aria-label={isPlaying ? "Pausar" : "Tocar"}>{isPlaying ? <Pause size={23} fill="currentColor" /> : <Play size={23} fill="currentColor" />}</button><button className="player-skip" onClick={onNext} aria-label="Próxima faixa"><SkipForward size={21} fill="currentColor" /></button></div><div className="expanded-player-actions"><button className="ghost-button" onClick={onQueueOpen}><ListMusic size={15} /> Fila ({queueCount})</button><button className="ghost-button" onClick={onOpenDetails}>Detalhes da faixa <ArrowUpRight size={15} /></button></div><section className="lyrics-panel"><span className="eyebrow">letra</span>{track.lyrics?.trim() ? <p className="lyrics-text">{track.lyrics.trim()}</p> : <p className="detail-description">O artista ainda não cadastrou uma letra para esta faixa.</p>}</section></section></div>;
}

export default function Home() {
  const { user, isAuthenticated, logout } = useAuth();
  const [location, setLocation] = useLocation();
  const [birthDate, setBirthDate] = useState("");
  const [view, setView] = useState<View>(() => viewFromPath(location));
  const [activeGenre, setActiveGenre] = useState("Tudo");
  const [activeCity, setActiveCity] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [currentTrackIndex, setCurrentTrackIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(0);
  const [followed, setFollowed] = useState<number[]>([]);
  const [interested, setInterested] = useState<number[]>([]);
  const [savedTracks, setSavedTracks] = useState<number[]>([]);
  const [selectedArtist, setSelectedArtist] = useState<SceneArtist | null>(null);
  const [showAuth, setShowAuth] = useState(false);
  const [showMenu, setShowMenu] = useState(false);
  const [role, setRole] = useState<"listener" | "artist">("listener");
  const [showPlaylist, setShowPlaylist] = useState(false);
  const [trackToAdd, setTrackToAdd] = useState<number | null>(null);
  const [queue, setQueue] = useState<number[]>([]);
  const [showQueue, setShowQueue] = useState(false);
  const [showExpandedPlayer, setShowExpandedPlayer] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [installPrompt, setInstallPrompt] = useState<any>(null);
  const [playlistName, setPlaylistName] = useState("");
  const [collaborative, setCollaborative] = useState(true);
  const [uploadDraft, setUploadDraft] = useState<UploadDraft>({ title: "", album: "", genre: "Punk", city: "", description: "", releaseType: "single", creditsNote: "", rights: false, audio: null, cover: null });
  const [artistDraft, setArtistDraft] = useState<ArtistDraft>({ name: "", handle: "", city: "", profileType: "solo", genre: "", bio: "", manifesto: "" });
  const [listenerDraft, setListenerDraft] = useState<ListenerDraft>({ city: "", favoriteGenres: "", publicBio: "" });
  const [showArtistStudio, setShowArtistStudio] = useState(false);
  const [uploadStatus, setUploadStatus] = useState("");
  const [trackSuggestion, setTrackSuggestion] = useState<TrackSuggestion | null>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const countedPlaysRef = useRef<Set<number>>(new Set());
  const accountTypeMutation = trpc.scene.setAccountType.useMutation();
  const compliance = trpc.auth.compliance.useQuery(undefined, { enabled: isAuthenticated, staleTime: 15_000 });
  const completeComplianceMutation = trpc.auth.completeCompliance.useMutation({ onSuccess: () => { void compliance.refetch(); toast.success("Maioridade confirmada. A data de nascimento permanece privada."); }, onError: error => toast.error(error.message) });
  const followMutation = trpc.scene.followArtist.useMutation();
  const interestMutation = trpc.scene.interestEvent.useMutation();
  const saveTrackMutation = trpc.scene.saveTrack.useMutation();
  const playMutation = trpc.scene.recordPlay.useMutation();
  const history = trpc.scene.history.useQuery({ limit: 100 }, { enabled: isAuthenticated, staleTime: 15_000 });
  const clearHistoryMutation = trpc.scene.clearHistory.useMutation({ onSuccess: () => { void history.refetch(); toast.success("Histórico apagado."); }, onError: error => toast.error(error.message) });
  const playlistMutation = trpc.scene.createPlaylist.useMutation();
  const addTrackMutation = trpc.scene.addTrackToPlaylist.useMutation();
  const eventMutation = trpc.scene.createEvent.useMutation();
  const deleteEventMutation = trpc.scene.deleteEvent.useMutation();
  const cancelEventMutation = trpc.scene.cancelEvent.useMutation();
  const updateEventMutation = trpc.scene.updateEvent.useMutation();
  const cleanupUploadMutation = trpc.scene.cleanupUpload.useMutation();
  const trackMutation = trpc.scene.createTrack.useMutation();
  const suggestTrackMetadataMutation = trpc.scene.suggestTrackMetadata.useMutation({ onSuccess: suggestion => { setTrackSuggestion(suggestion); setUploadDraft(previous => ({ ...previous, title: previous.title || suggestion.album, album: suggestion.album || previous.album, genre: suggestion.genre || previous.genre, description: suggestion.description || previous.description, creditsNote: suggestion.creditsNote || previous.creditsNote })); toast.success("Sugestão criada. Revise antes de publicar."); }, onError: error => toast.error(error.message) });
  const takedownMutation = trpc.scene.takedownTrack.useMutation();
  const updateTrackMutation = trpc.scene.updateTrack.useMutation();
  const deleteArtistProfileMutation = trpc.scene.deleteArtistProfile.useMutation();
  const reportMutation = trpc.scene.reportContent.useMutation();
  const artistProfileMutation = trpc.scene.createArtistProfile.useMutation();
  const updateArtistProfileMutation = trpc.scene.updateArtistProfile.useMutation();
  const createMerchandiseMutation = trpc.scene.createMerchandise.useMutation();
  const updateMerchandiseMutation = trpc.scene.updateMerchandise.useMutation();
  const deleteMerchandiseMutation = trpc.scene.deleteMerchandise.useMutation();
  const listenerProfileMutation = trpc.scene.updateListenerProfile.useMutation();
  const notifications = trpc.scene.notifications.useQuery(undefined, { enabled: isAuthenticated, staleTime: 15_000 });
  const markNotificationsReadMutation = trpc.scene.markNotificationsRead.useMutation();
  const utils = trpc.useUtils();
  const customNotificationMutation = trpc.scene.createCustomNotification.useMutation({ onSuccess: result => { toast.success(`Notificação enviada para ${result.created} conta${result.created === 1 ? "" : "s"}.`); void utils.scene.notifications.invalidate(); }, onError: error => toast.error(error.message) });
  const moderationQueue = trpc.scene.moderationQueue.useQuery(undefined, { enabled: isAuthenticated && user?.role === "admin", staleTime: 15_000 });
  const resolveReportMutation = trpc.scene.resolveReport.useMutation({ onSuccess: result => { toast.success(result.action === "hide" ? `${result.targetLabel} saiu da vitrine e as pessoas foram avisadas.` : result.action === "dismiss" ? "Reporte arquivado. Quem reportou foi avisado." : "Reporte marcado em revisão."); void utils.scene.moderationQueue.invalidate(); void utils.scene.discovery.invalidate(); }, onError: error => toast.error(error.message) });
  const [homePage, setHomePage] = useState(0);
  const discovery = trpc.scene.discovery.useQuery({ city: activeCity, genre: activeGenre, search: searchTerm, page: homePage, pageSize: 12 }, { staleTime: 30_000 });
  const [homeCatalog, setHomeCatalog] = useState<any>(null);
  const library = trpc.scene.library.useQuery(undefined, { enabled: isAuthenticated, staleTime: 15_000 });
  const managedEvents = trpc.scene.myEvents.useQuery(undefined, { enabled: isAuthenticated && (user?.accountType === "artist" || user?.role === "admin"), staleTime: 15_000 });
  const artistStats = trpc.scene.artistStats.useQuery(undefined, { enabled: isAuthenticated && (user?.accountType === "artist" || user?.role === "admin"), staleTime: 30_000 });
  const artistProfile = trpc.scene.myArtistProfile.useQuery(undefined, { enabled: isAuthenticated && (user?.accountType === "artist" || user?.role === "admin"), staleTime: 15_000 });
  const creatorTracks = trpc.scene.myTracks.useQuery(undefined, { enabled: isAuthenticated && (user?.accountType === "artist" || user?.role === "admin"), staleTime: 15_000 });
  const creatorReleases = trpc.scene.myReleases.useQuery(undefined, { enabled: isAuthenticated && (user?.accountType === "artist" || user?.role === "admin"), staleTime: 15_000 });
  const creatorMerchandise = trpc.scene.myMerchandise.useQuery(undefined, { enabled: isAuthenticated && (user?.accountType === "artist" || user?.role === "admin"), staleTime: 15_000 });
  useEffect(() => {
    setHomePage(0);
    setHomeCatalog(null);
  }, [activeCity, activeGenre, searchTerm]);
  useEffect(() => {
    const data = discovery.data;
    if (!data || data.city !== activeCity || data.genre !== activeGenre || data.search !== searchTerm) return;
    setHomeCatalog((previous: any) => {
      if (!previous || data.page === 0 || previous.city !== data.city || previous.genre !== data.genre || previous.search !== data.search) return data;
      return { ...data, tracks: mergeById<any>(previous.tracks as any, data.tracks as any), artists: mergeById<any>(previous.artists as any, data.artists as any), events: mergeById<any>(previous.events as any, data.events as any) };
    });
  }, [discovery.data, activeCity, activeGenre, searchTerm]);
  useEffect(() => {
    if (!library.data) return;
    setFollowed(library.data.followedArtistIds ?? []);
    setInterested(library.data.interestedEventIds ?? []);
    setSavedTracks(library.data.savedTrackIds ?? []);
  }, [library.data]);
  useEffect(() => {
    if (!artistProfile.data) return;
    setArtistDraft({ name: artistProfile.data.name, handle: artistProfile.data.handle, city: artistProfile.data.city, profileType: artistProfile.data.profileType ?? "solo", genre: artistProfile.data.genre ?? "", bio: artistProfile.data.bio ?? "", manifesto: artistProfile.data.manifesto ?? "", instagramUrl: artistProfile.data.instagramUrl ?? "", bandcampUrl: artistProfile.data.bandcampUrl ?? "", supportUrl: artistProfile.data.supportUrl ?? "", pixUrl: artistProfile.data.pixUrl ?? "", merchUrl: artistProfile.data.merchUrl ?? "" });
  }, [artistProfile.data]);
  useEffect(() => {
    if (!user) return;
    setListenerDraft({ city: user.city ?? "", favoriteGenres: user.favoriteGenres ?? "", publicBio: user.publicBio ?? "" });
  }, [user]);
  const content = useMemo<typeof fallbackContent>(() => {
    const sourceData: any = view === "home" ? homeCatalog ?? discovery.data : discovery.data;
    if (discovery.error && !homeCatalog) return { ...fallbackContent, tracks: [], artists: [], events: [], source: "unavailable" as const };
    if (!sourceData) return { ...fallbackContent, tracks: [], artists: [], events: [], source: "unavailable" as const };
    return {
      ...fallbackContent,
      ...sourceData,
      source: sourceData.source,
      tracks: sourceData.tracks.map((track: any) => ({
        ...track,
        genre: track.genre ?? "Cena local",
        album: track.album ?? undefined,
        description: track.description ?? undefined,
        lyrics: track.lyrics ?? undefined,
        audioUrl: track.audioUrl ?? undefined,
        creditsNote: track.creditsNote ?? undefined,
        cover: track.cover || sceneTracks[0].cover,
        accent: track.accent || "#F2385A",
      })),
      artists: sourceData.artists.map((artist: any) => ({
        ...artist,
        genre: artist.genre || "Cena local",
        bio: artist.bio || "",
        manifesto: artist.manifesto ?? undefined,
        supportUrl: artist.supportUrl ?? undefined,
        pixUrl: artist.pixUrl ?? undefined,
        merchUrl: artist.merchUrl ?? undefined,
        image: artist.image || sceneArtists[0].image,
        accent: artist.accent || "#F2385A",
        followers: artist.followers || "—",
      })),
      events: sourceData.events.map((event: any) => ({
        ...event,
        description: event.description || "Uma noite para ouvir a cidade de perto.",
        day: event.day || "—",
        month: event.month || "—",
        time: event.time || "—",
        color: event.color || "lime",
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
  }, [discovery.data, discovery.error, homeCatalog, view]);
  const currentTrack = content.tracks[currentTrackIndex] ?? content.tracks[0] ?? sceneTracks[0];
  const isArtist = user?.accountType === "artist" || user?.role === "admin";
  const canLoadMoreHome = view === "home" && Boolean(homeCatalog?.hasMore) && !discovery.error;
  const loadMoreHome = () => {
    if (canLoadMoreHome && !discovery.isFetching) setHomePage(page => page + 1);
  };
  useEffect(() => {
    setQueue(previous => {
      const available = new Set(content.tracks.map(track => track.id));
      const next = previous.filter(trackId => available.has(trackId));
      if (next.length !== previous.length) toast.info(`A fila foi ajustada para a cena de ${activeCity}.`);
      return next;
    });
  }, [activeCity, content.tracks]);

  useEffect(() => {
    setView(viewFromPath(location));
    const titles: Record<string, string> = { "/": "CENA. — o som da sua cidade", "/buscar": "Buscar na cena — CENA.", "/eventos": "Eventos locais — CENA.", "/biblioteca": "Sua biblioteca — CENA.", "/perfil": "Seu perfil — CENA.", "/criador": "Centro do Criador — CENA.", "/enviar": "Enviar som — CENA." };
    const title = titles[location] || "CENA. — o som da sua cidade";
    document.title = title;
    const description = "Descubra faixas, artistas e shows feitos por quem vive a cena local.";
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
    ogImage.content = `${window.location.origin}/cena-logo.png`;
    ["og:title", "twitter:title"].forEach(property => { let tag = document.querySelector(`meta[property="${property}"], meta[name="${property}"]`) as HTMLMetaElement | null; if (!tag) { tag = document.createElement("meta"); tag.setAttribute(property.startsWith("og:") ? "property" : "name", property); document.head.appendChild(tag); } tag.content = title; });
    ["og:description", "twitter:description"].forEach(property => { let tag = document.querySelector(`meta[property="${property}"], meta[name="${property}"]`) as HTMLMetaElement | null; if (!tag) { tag = document.createElement("meta"); tag.setAttribute(property.startsWith("og:") ? "property" : "name", property); document.head.appendChild(tag); } tag.content = description; });
  }, [location]);
  useEffect(() => {
    const handler = (event: Event) => { event.preventDefault(); setInstallPrompt(event); };
    window.addEventListener("beforeinstallprompt", handler);
    return () => window.removeEventListener("beforeinstallprompt", handler);
  }, []);

  useEffect(() => {
    const match = location.match(/^\/artistas\/([^/]+)/);
    if (!match) return;
    const handle = decodeURIComponent(match[1]).toLowerCase();
    const artist = content.artists.find(item => item.handle.replace(/^@/, "").toLowerCase() === handle);
    if (artist) setSelectedArtist(artist);
  }, [location, content.artists]);

  useEffect(() => {
    if (!isAuthenticated || !library.data) return;
    setFollowed(library.data.followedArtistIds);
    setInterested(library.data.interestedEventIds);
  }, [isAuthenticated, library.data]);

  useEffect(() => {
    const pendingRole = localStorage.getItem("cena-pending-role");
    if (isAuthenticated && pendingRole && (pendingRole === "listener" || pendingRole === "artist")) {
      accountTypeMutation.mutate({ accountType: pendingRole }, { onSuccess: () => { localStorage.removeItem("cena-pending-role"); void utils.auth.me.invalidate(); } });
    }
  }, [isAuthenticated, accountTypeMutation, utils]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    setDuration(0);
    if (!currentTrack.audioUrl) {
      audio.removeAttribute("src");
      audio.load();
      setIsPlaying(false);
      return;
    }
    audio.src = currentTrack.audioUrl;
    audio.load();
    if (isPlaying) audio.play().catch(() => setIsPlaying(false));
  }, [currentTrack.id, currentTrack.audioUrl]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    if (isPlaying) audio.play().catch(() => setIsPlaying(false));
    else audio.pause();
  }, [isPlaying]);

  const handleAudioTimeUpdate = (event: SyntheticEvent<HTMLAudioElement>) => {
    const audio = event.currentTarget;
    setProgress(audio.currentTime);
    const reachedThreshold = hasReachedPlayThreshold(audio.currentTime, audio.duration);
    if (reachedThreshold && !countedPlaysRef.current.has(currentTrack.id)) {
      countedPlaysRef.current.add(currentTrack.id);
      playMutation.mutate({ trackId: currentTrack.id });
    }
  };

  const playTrack = (track: SceneTrack) => {
    const index = content.tracks.findIndex(item => item.id === track.id);
    setCurrentTrackIndex(index >= 0 ? index : 0);
    setProgress(0);
    setIsPlaying(true);
  };
  const nextTrack = () => { const queuedId = queue[0]; if (queuedId !== undefined) { const queuedIndex = content.tracks.findIndex(track => track.id === queuedId); setQueue(value => value.slice(1)); if (queuedIndex >= 0) { setCurrentTrackIndex(queuedIndex); setProgress(0); setIsPlaying(true); return; } } if (!content.tracks.length) { setIsPlaying(false); return; } const nextIndex = (currentTrackIndex + 1) % content.tracks.length; setCurrentTrackIndex(nextIndex); setProgress(0); setIsPlaying(true); };
  const previousTrack = () => { if (!content.tracks.length) { setIsPlaying(false); return; } const previousIndex = (currentTrackIndex - 1 + content.tracks.length) % content.tracks.length; setCurrentTrackIndex(previousIndex); setProgress(0); setIsPlaying(true); };
  const onFollow = (artistId: number) => { if (!isAuthenticated) { setShowAuth(true); return; } const wasFollowing = followed.includes(artistId); setFollowed(value => wasFollowing ? value.filter(id => id !== artistId) : [...value, artistId]); followMutation.mutate({ artistId }, { onSuccess: () => { void utils.scene.library.invalidate(); }, onError: () => { setFollowed(value => wasFollowing ? [...value, artistId] : value.filter(id => id !== artistId)); toast.error("Não foi possível atualizar esse follow agora."); } }); };
  const onInterest = (eventId: number) => { if (!isAuthenticated) { setShowAuth(true); return; } const wasInterested = interested.includes(eventId); setInterested(value => wasInterested ? value.filter(id => id !== eventId) : [...value, eventId]); interestMutation.mutate({ eventId }, { onSuccess: () => { void utils.scene.library.invalidate(); void utils.scene.discovery.invalidate(); }, onError: () => { setInterested(value => wasInterested ? [...value, eventId] : value.filter(id => id !== eventId)); toast.error("Não foi possível atualizar esse interesse agora."); } }); };
  const onSaveTrack = (trackId: number) => { if (!isAuthenticated) { setSavedTracks(value => value.includes(trackId) ? value.filter(id => id !== trackId) : [...value, trackId]); setShowAuth(true); return; } const wasSaved = savedTracks.includes(trackId); setSavedTracks(value => wasSaved ? value.filter(id => id !== trackId) : [...value, trackId]); if (content.source === "database") saveTrackMutation.mutate({ trackId }, { onSuccess: () => { void utils.scene.library.invalidate(); }, onError: () => { setSavedTracks(value => wasSaved ? [...value, trackId] : value.filter(id => id !== trackId)); toast.error("Não foi possível salvar essa faixa agora."); } }); else toast.success(wasSaved ? "Faixa removida das salvas." : "Faixa salva nesta sessão."); };
  const share = async (label: string, path?: string) => { const link = new URL(path || window.location.pathname, window.location.origin).toString(); try { if (navigator.share) await navigator.share({ title: `CENA. — ${label}`, url: link }); else await navigator.clipboard.writeText(link); toast.success(`${label} pronto para compartilhar.`); } catch { toast.success(`Link de ${label.toLowerCase()} copiado.`); } };
  const installApp = async () => { if (installPrompt) { await installPrompt.prompt(); setInstallPrompt(null); return; } toast.info("No Chrome Android, abra ⋮ e escolha 'Adicionar à tela inicial' ou 'Instalar app'."); };
  const requestNotifications = async () => { if (!("Notification" in window)) { toast.info("Este navegador não oferece notificações web."); return; } const permission = await Notification.requestPermission(); toast.info(permission === "granted" ? "Avisos ativados neste dispositivo." : "Avisos não foram ativados."); };
  const chooseRole = (nextRole: "listener" | "artist") => { setRole(nextRole); if (!isAuthenticated) { localStorage.setItem("cena-pending-role", nextRole); startLogin(); return; } accountTypeMutation.mutate({ accountType: nextRole }, { onSuccess: () => { void utils.auth.me.invalidate(); setShowAuth(false); toast.success(nextRole === "artist" ? "Perfil de artista ativado." : "Perfil de ouvinte ativado."); } }); };
  const submitArtistProfile = () => { if (!artistDraft.name.trim() || !artistDraft.handle.trim() || !artistDraft.city.trim()) return; artistProfileMutation.mutate({ ...artistDraft, genre: artistDraft.genre || undefined, bio: artistDraft.bio || undefined, manifesto: artistDraft.manifesto || undefined, supportUrl: artistDraft.supportUrl || undefined, pixUrl: artistDraft.pixUrl || undefined, merchUrl: artistDraft.merchUrl || undefined }, { onSuccess: result => { void utils.scene.myArtistProfile.invalidate(); toast.success(result.persisted ? "Perfil de artista criado." : "Perfil salvo para a demonstração."); } }); };
  const saveArtistProfile = () => { updateArtistProfileMutation.mutate({ ...artistDraft, genre: artistDraft.genre || undefined, bio: artistDraft.bio || undefined, manifesto: artistDraft.manifesto || undefined, instagramUrl: artistDraft.instagramUrl || undefined, bandcampUrl: artistDraft.bandcampUrl || undefined, supportUrl: artistDraft.supportUrl || undefined, pixUrl: artistDraft.pixUrl || undefined, merchUrl: artistDraft.merchUrl || undefined }, { onSuccess: () => { void artistProfile.refetch(); toast.success("Perfil atualizado."); }, onError: error => toast.error(error.message) }); };
  const saveListenerProfile = () => { listenerProfileMutation.mutate({ ...listenerDraft, favoriteGenres: listenerDraft.favoriteGenres || undefined, publicBio: listenerDraft.publicBio || undefined }, { onSuccess: () => { void utils.auth.me.invalidate(); toast.success("Perfil de público atualizado."); }, onError: error => toast.error(error.message) }); };
  const createMerchandise = (input: { title: string; description: string; price: string; stock: number; externalUrl: string }) => { createMerchandiseMutation.mutate({ ...input, description: input.description || undefined, externalUrl: input.externalUrl || undefined }, { onSuccess: () => { void creatorMerchandise.refetch(); toast.success("Item de merchandise adicionado."); }, onError: error => toast.error(error.message) }); };
  const updateMerchandise = (id: number, input: { title: string; description: string; price: string; stock: number; externalUrl: string }) => { updateMerchandiseMutation.mutate({ id, ...input, description: input.description || undefined, externalUrl: input.externalUrl || undefined }, { onSuccess: () => { void creatorMerchandise.refetch(); toast.success("Item de merchandise atualizado."); }, onError: error => toast.error(error.message) }); };
  const deleteMerchandise = (id: number) => { deleteMerchandiseMutation.mutate({ id }, { onSuccess: () => { void creatorMerchandise.refetch(); toast.success("Item removido do perfil."); }, onError: error => toast.error(error.message) }); };
  const addTrackToPlaylist = (playlistId: number) => { if (!trackToAdd) return; addTrackMutation.mutate({ playlistId, trackId: trackToAdd }, { onSuccess: result => { setTrackToAdd(null); toast.success(result.added ? "Faixa adicionada à playlist." : "Essa faixa já está na playlist."); void utils.scene.library.invalidate(); }, onError: error => toast.error(error.message) }); };
  const removeFromQueue = (trackId: number) => setQueue(value => value.filter(id => id !== trackId));
  const onQueueTrack = (trackId: number) => { if (currentTrack.id === trackId) { toast.info("Essa faixa já está tocando."); return; } setQueue(value => value.includes(trackId) ? value : [...value, trackId]); toast.success("Faixa adicionada à fila."); };
  const openAddToPlaylist = (trackId: number) => { if (!isAuthenticated) { setShowAuth(true); return; } if (!library?.data?.playlists?.length) { goTo("library"); toast.info("Crie uma playlist antes de adicionar faixas."); return; } setTrackToAdd(trackId); };
  const createPlaylist = () => { if (!playlistName.trim()) return; if (!isAuthenticated) { setShowAuth(true); return; } playlistMutation.mutate({ name: playlistName.trim(), collaborative }, { onSuccess: result => { void utils.scene.library.invalidate(); setShowPlaylist(false); setPlaylistName(""); toast.success(result.persisted ? "Playlist criada na sua biblioteca." : "Playlist salva para a demonstração."); } }); };
  const createEvent = (draft: { name: string; venue: string; city: string; eventDate: string; eventType: NonNullable<SceneEvent["eventType"]>; admissionType: NonNullable<SceneEvent["admissionType"]>; description: string; program: string; accessibility: string; safeSpace: boolean; ageRating: string; ticketUrl?: string }) => { if (!isAuthenticated) { setShowAuth(true); return; } if (!artistProfile.data) { toast.error("Complete seu perfil de artista antes de criar um evento."); goTo("profile"); return; } eventMutation.mutate({ ...draft, ticketUrl: draft.ticketUrl || undefined, program: draft.program || undefined, accessibility: draft.accessibility || undefined, ageRating: draft.ageRating || undefined, eventDate: new Date(draft.eventDate).toISOString() }, { onSuccess: result => { void utils.scene.discovery.invalidate(); toast.success(result.persisted ? "Evento publicado na agenda." : "Evento pronto para a demonstração."); } }); };
  const removeTrack = (id: number) => { if (!window.confirm("Retirar esta faixa da publicação? Ela não será apagada, mas ficará indisponível publicamente.")) return; takedownMutation.mutate({ trackId: id }, { onSuccess: () => { void utils.scene.discovery.invalidate(); void creatorTracks.refetch(); void creatorReleases.refetch(); void artistStats.refetch(); toast.success("Faixa retirada da publicação."); }, onError: error => toast.error(error.message) }); };
  const updateTrack = (input: { id: number; title: string; album?: string; genre?: string; city: string; description?: string; releaseType: NonNullable<SceneTrack["releaseType"]>; creditsNote?: string; lyrics?: string; coverUrl?: string; visibility: "public" | "private"; releaseDate?: string | null }) => { updateTrackMutation.mutate(input, { onSuccess: () => { void creatorTracks.refetch(); void creatorReleases.refetch(); void utils.scene.discovery.invalidate(); toast.success("Faixa atualizada."); }, onError: error => toast.error(error.message) }); };
  const deleteArtistProfile = () => { if (!window.confirm("Excluir seu perfil artístico? O perfil ficará oculto, as faixas serão preservadas no histórico e sua conta voltará a ser ouvinte.")) return; deleteArtistProfileMutation.mutate(undefined, { onSuccess: () => { void utils.auth.me.invalidate(); void utils.scene.myArtistProfile.invalidate(); toast.success("Perfil artístico excluído logicamente."); goTo("profile"); }, onError: error => toast.error(error.message) }); };
  const deleteEvent = (id: number) => { if (!window.confirm("Excluir este evento da agenda?")) return; deleteEventMutation.mutate({ id }, { onSuccess: () => { void managedEvents.refetch(); void utils.scene.discovery.invalidate(); toast.success("Evento excluído."); }, onError: error => toast.error(error.message) }); };
  const updateEvent = (draft: { id: number; name: string; venue: string; city: string; eventDate: string; eventType: NonNullable<SceneEvent["eventType"]>; admissionType: NonNullable<SceneEvent["admissionType"]>; description: string; program: string; accessibility: string; safeSpace: boolean; ageRating: string; ticketUrl?: string }) => { updateEventMutation.mutate({ ...draft, ticketUrl: draft.ticketUrl || undefined, program: draft.program || undefined, accessibility: draft.accessibility || undefined, ageRating: draft.ageRating || undefined, eventDate: new Date(draft.eventDate).toISOString() }, { onSuccess: () => { void managedEvents.refetch(); void utils.scene.discovery.invalidate(); toast.success("Evento atualizado."); }, onError: error => toast.error(error.message) }); };
  const cancelEvent = (id: number) => { if (!window.confirm("Cancelar este evento e avisar quem marcou interesse?")) return; cancelEventMutation.mutate({ id }, { onSuccess: () => { void managedEvents.refetch(); void utils.scene.discovery.invalidate(); toast.success("Evento cancelado e interessados avisados."); }, onError: error => toast.error(error.message) }); };
  const reportArtist = (artistId: number) => { if (!isAuthenticated) { setShowAuth(true); return; } const reason = window.prompt("Por que você quer reportar este perfil?", "Conteúdo impróprio ou assédio"); if (!reason) return; reportMutation.mutate({ targetType: "artist", targetId: artistId, reason }, { onSuccess: () => toast.success("Recebemos o reporte. Vamos revisar com cuidado."), onError: error => toast.error(error.message) }); };
  const uploadFile = async (file: File, kind: "audio" | "image", uploadId: string) => {
    const headers = { "Content-Type": file.type || (kind === "audio" ? "audio/mpeg" : "image/jpeg"), "X-Cena-Kind": kind, "X-Cena-File-Name": encodeURIComponent(file.name), "X-Cena-Upload-Id": uploadId };
    let lastError = "Não foi possível enviar o arquivo.";
    for (let attempt = 1; attempt <= 3; attempt += 1) {
      try {
        const response = await fetch("/api/upload", { method: "POST", headers, body: file });
        const result = (await response.json().catch(() => ({}))) as { stableUrl?: string; error?: string };
        if (response.ok && result.stableUrl) return result.stableUrl;
        lastError = result.error || lastError;
        // Formato, permissão ou limite de tamanho não melhoram repetindo o envio.
        if (response.status === 400 || response.status === 403) throw Object.assign(new Error(lastError), { definitive: true });
      } catch (error) {
        if ((error as { definitive?: boolean }).definitive) throw error;
        lastError = error instanceof Error ? error.message : lastError;
      }
      if (attempt < 3) {
        setUploadStatus(`O envio falhou. Tentando de novo (${attempt + 1}/3)...`);
        await new Promise(resolve => setTimeout(resolve, 700 * attempt));
      }
    }
    throw new Error(lastError);
  };
  const submitUpload = async () => {
    setUploadStatus("Preparando o envio...");
    if (!isAuthenticated) { setShowAuth(true); return; }
    if (!isArtist) { setShowAuth(true); return; }
    if (!artistProfile.data) { toast.error("Complete seu perfil de artista antes de enviar uma faixa."); goTo("profile"); return; }
    if (!uploadDraft.audio || !uploadDraft.rights) { toast.error("Escolha um áudio e confirme os direitos autorais."); return; }
    if (!uploadDraft.audio.type.startsWith("audio/") || uploadDraft.audio.size > 50 * 1024 * 1024) { toast.error("Use um áudio compatível de até 50 MB."); return; }
    if (uploadDraft.cover && (uploadDraft.cover.size > 10 * 1024 * 1024 || !uploadDraft.cover.type.startsWith("image/"))) { toast.error("A capa deve ser uma imagem de até 10 MB."); return; }
    const uploadedPaths: string[] = [];
    try {
      setUploadStatus("Enviando áudio...");
      const newUploadId = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2, 10)}`);
      const audioUploadId = newUploadId();
      const audioUrl = await uploadFile(uploadDraft.audio, "audio", audioUploadId);
      uploadedPaths.push(audioUrl);
      setUploadStatus("Áudio enviado. Validando capa...");
      let coverUrl: string | undefined;
      if (uploadDraft.cover) {
        coverUrl = await uploadFile(uploadDraft.cover, "image", newUploadId());
        uploadedPaths.push(coverUrl);
      }
      setUploadStatus("Lendo duração do áudio...");
      const durationSeconds = await new Promise<number>(resolve => { const audio = new Audio(); const url = URL.createObjectURL(uploadDraft.audio!); audio.onloadedmetadata = () => { resolve(Math.round(audio.duration || 0)); URL.revokeObjectURL(url); }; audio.onerror = () => { resolve(0); URL.revokeObjectURL(url); }; audio.src = url; });
      setUploadStatus("Publicando sua faixa...");
      await trackMutation.mutateAsync({ title: uploadDraft.title, album: uploadDraft.album || undefined, genre: uploadDraft.genre, city: uploadDraft.city, description: uploadDraft.description || undefined, releaseType: uploadDraft.releaseType, creditsNote: uploadDraft.creditsNote || undefined, audioUrl, coverUrl, durationSeconds, rightsDeclared: true });
      void utils.scene.discovery.invalidate();
      toast.success("Faixa enviada. A cidade vai ouvir.");
      setUploadStatus("");
      setUploadDraft({ title: "", album: "", genre: "Punk", city: "", description: "", releaseType: "single", creditsNote: "", rights: false, audio: null, cover: null });
      setView("home");
    } catch (error) { if (uploadedPaths.length) cleanupUploadMutation.mutate({ paths: uploadedPaths }); setUploadStatus(""); toast.error(error instanceof Error ? error.message : "Não foi possível concluir o upload."); }
  };

  const suggestTrackMetadata = () => {
    if (!uploadDraft.audio) { toast.error("Escolha um áudio antes de gerar a sugestão."); return; }
    suggestTrackMetadataMutation.mutate({ title: uploadDraft.title || uploadDraft.audio.name, album: uploadDraft.album || undefined, genre: uploadDraft.genre, city: uploadDraft.city, description: uploadDraft.description || undefined, releaseType: uploadDraft.releaseType, creditsNote: uploadDraft.creditsNote || undefined, audioName: uploadDraft.audio.name, artistName: artistProfile.data?.name, artistBio: artistProfile.data?.bio ?? undefined, artistGenre: artistProfile.data?.genre ?? undefined, profileType: artistProfile.data?.profileType ?? undefined });
  };
  const navItems: Array<{ id: View; label: string; icon: typeof HomeIcon }> = [{ id: "home", label: "Início", icon: HomeIcon }, { id: "search", label: "Buscar", icon: Search }, { id: "events", label: "Eventos", icon: CalendarDays }, { id: "library", label: "Biblioteca", icon: ListMusic }, { id: "profile", label: "Perfil", icon: UserRound }, ...(isArtist ? [{ id: "studio" as View, label: "Criador", icon: Disc3 }] : [])];
  const goTo = (nextView: View) => { setView(nextView); setLocation(pathFromView(nextView)); setSelectedArtist(null); setShowMenu(false); };
  const goBack = () => {
    const isDetail = location.startsWith("/faixas/") || location.startsWith("/eventos/") || location.startsWith("/playlists/") || location.startsWith("/artistas/");
    if (selectedArtist || isDetail) { setSelectedArtist(null); goTo(viewFromPath(location)); return; }
    if (view !== "home") { goTo("home"); return; }
    if (window.history.length > 1) window.history.back();
  };
  const openCreatorCenter = () => { if (!isAuthenticated) { setShowAuth(true); return; } if (!isArtist || !artistProfile.data) { toast.info("Ative seu perfil de artista para abrir o Centro do Criador."); goTo("profile"); return; } goTo("studio"); };
  const openArtist = (artist: SceneArtist) => { setSelectedArtist(artist); setView("profile"); setLocation(`/artistas/${encodeURIComponent(artist.handle.replace(/^@/, ""))}`); setShowMenu(false); };
  const clearHistory = () => { if (!isAuthenticated || clearHistoryMutation.isPending) return; if (window.confirm("Apagar todo o seu histórico de reprodução?")) clearHistoryMutation.mutate(); };

  if (isAuthenticated && compliance.data && (!compliance.data.adultVerified || !compliance.data.emailVerified)) return <div className="scene-app compliance-gate"><main className="main-column"><section className="page account-page"><div className="page-intro"><span className="eyebrow">CENA · ACESSO PROTEGIDO</span><h1>Somente para maiores de 18.</h1><p>Para proteger a comunidade e os criadores, informe sua data de nascimento. Ela fica restrita ao fluxo de conformidade e não aparece no perfil público.</p></div><div className="role-panel"><label htmlFor="cena-birth-date"><strong>Data de nascimento</strong></label><input id="cena-birth-date" type="date" value={birthDate} onChange={event => setBirthDate(event.target.value)} /><p>Identidade autenticada: {compliance.data.email || "e-mail não disponível"}</p><button className="primary-button" disabled={completeComplianceMutation.isPending || !/^\d{4}-\d{2}-\d{2}$/.test(birthDate) || !compliance.data.emailVerified} onClick={() => completeComplianceMutation.mutate({ dateOfBirth: birthDate })}>{completeComplianceMutation.isPending ? "Confirmando…" : "Confirmar e continuar"}</button><p className="caption">O e-mail informado pelo provedor de identidade é usado nesta fase como atributo da identidade. A confirmação independente por link será implementada quando houver provedor transacional configurado.</p><button className="text-button" onClick={() => void logout()}>Sair</button></div></section></main></div>;
  return <div className="scene-app"><a className="skip-link" href="#main-content">Pular para o conteúdo</a><audio ref={audioRef} preload="metadata" onError={() => { setIsPlaying(false); toast.error("Não foi possível tocar essa faixa agora."); }} onTimeUpdate={handleAudioTimeUpdate} onLoadedMetadata={event => setDuration(event.currentTarget.duration || 0)} onEnded={nextTrack} /><aside className="side-rail"><button className="brand-lockup" onClick={() => goTo("home")}><span className="brand-mark"><Radio size={15} strokeWidth={3} /></span><span>CENA<span className="brand-dot">.</span></span></button><div className="rail-label">Sua cena</div><nav className="rail-nav">{navItems.map(item => { const Icon = item.icon; return <button key={item.id} className={`nav-item ${view === item.id && !selectedArtist ? "active" : ""}`} onClick={() => goTo(item.id)}><Icon size={18} /><span>{item.label}</span>{item.id === "events" && <span className="nav-badge">{content.events.length}</span>}</button>; })}</nav><div className="rail-divider" /><div className="rail-label">Atalhos</div><button className="nav-item" onClick={() => goTo("upload")}><UploadCloud size={18} /><span>Enviar som</span><span className="shortcut-plus">+</span></button><button className="nav-item" onClick={() => setShowPlaylist(true)}><Plus size={18} /><span>Nova playlist</span></button><div className="side-note"><span className="note-orb"><Sparkles size={15} /></span><p><strong>Sem anúncios.</strong><br />Só música feita perto de você.</p></div><button className="account-pill" onClick={() => isAuthenticated ? logout() : setShowAuth(true)}><span className="avatar small">{isAuthenticated ? initials(user?.name || "Você") : "?"}</span><span className="account-copy"><strong>{isAuthenticated ? user?.name || "Sua conta" : "Entrar na Cena"}</strong><small>{isAuthenticated ? "Sair da conta" : "ou criar acesso"}</small></span>{isAuthenticated ? <LogOut size={16} /> : <LogIn size={16} />}</button></aside><main id="main-content" className="main-column"><header className="top-bar"><div className="top-bar-leading"><button className="mobile-brand brand-lockup" onClick={() => goTo("home")}><span className="brand-mark"><Radio size={14} strokeWidth={3} /></span><span>CENA<span className="brand-dot">.</span></span></button><button type="button" className="text-button nav-back-button" onClick={goBack} aria-label="Voltar"><ArrowLeft size={16} /> Voltar</button></div><div className="location-switch"><MapPin size={15} /><span>{activeCity}</span><ChevronRight size={14} /></div><span className={`data-mode ${content.source === "seed" ? "is-demo" : "is-live"}`}>{content.source === "seed" ? "modo demonstração" : content.source === "empty" ? "cidade sem catálogo" : content.source === "unavailable" ? "dados indisponíveis" : "cena ao vivo"}</span><div className="top-actions">{!isAuthenticated && <div className="auth-entry-actions"><button type="button" className="top-auth-button" onClick={() => setShowAuth(true)}>Entrar</button><button type="button" className="top-auth-button primary" onClick={() => setShowAuth(true)}>Criar perfil</button></div>}<button className="icon-button notification-button" aria-label="Abrir notificações" aria-expanded={showNotifications} onClick={() => { setShowNotifications(value => !value); if (isAuthenticated) markNotificationsReadMutation.mutate(); }}><Bell size={18} />{Boolean(notifications.data?.some(item => !item.readAt)) && <span />}</button><button className="profile-trigger" onClick={() => isAuthenticated ? goTo("profile") : setShowAuth(true)}><span className="avatar">{isAuthenticated ? initials(user?.name || "Você") : "?"}</span><span className="profile-trigger-name">{isAuthenticated ? user?.name?.split(" ")[0] || "Você" : "Você"}</span></button><button className="icon-button mobile-menu" onClick={() => setShowMenu(value => !value)} aria-label="Abrir menu"><Menu size={19} /></button></div></header>{showNotifications && <div className="notification-panel" role="dialog" aria-label="Notificações"><div className="notification-panel-head"><strong>Sua cena</strong><button className="icon-button quiet" aria-label="Fechar notificações" onClick={() => setShowNotifications(false)}><X size={15} /></button></div>{!isAuthenticated ? <p className="notification-empty">Entre para receber avisos de lançamentos e shows.</p> : notifications.data?.length ? notifications.data.map(item => <a className={`notification-item ${item.readAt ? "is-read" : ""}`} key={item.id} href={item.href || "#"} onClick={() => setShowNotifications(false)}><span className="notification-kind"><Bell size={13} /></span><span><strong>{item.title}</strong><small>{item.body}</small></span></a>) : <p className="notification-empty">Você está em dia com a sua cena.</p>}<button className="install-hint" onClick={installApp}>Instalar como app</button></div>}{showMenu && <div className="mobile-menu-panel">{navItems.map(item => <button key={item.id} onClick={() => goTo(item.id)}>{item.label}</button>)}<button onClick={() => goTo("upload")}>Enviar som</button><button onClick={installApp}>Instalar CENA.</button></div>}<div className="content-wrap">{(location.startsWith("/faixas/") || location.startsWith("/eventos/") || location.startsWith("/playlists/")) && !selectedArtist && <EntityView path={location} content={content} onPlay={playTrack} onInterest={onInterest} interested={interested} onSaveTrack={onSaveTrack} savedTracks={savedTracks} onShare={share} onOpenArtist={openArtist} onAddToPlaylist={openAddToPlaylist} onQueueTrack={onQueueTrack} />}{view === "home" && !selectedArtist && <HomeView content={content} activeGenre={activeGenre} setActiveGenre={setActiveGenre} activeCity={activeCity} setActiveCity={setActiveCity} setView={goTo} onPlay={playTrack} onOpenArtist={openArtist} followed={followed} onFollow={onFollow} interested={interested} onInterest={onInterest} onShare={share} savedTracks={savedTracks} onSaveTrack={onSaveTrack} onAddToPlaylist={openAddToPlaylist} onQueueTrack={onQueueTrack} onLoadMore={loadMoreHome} onRetry={() => { void discovery.refetch(); }} showRetry={Boolean(discovery.error && homePage > 0)} canLoadMore={canLoadMoreHome} isLoadingMore={discovery.isFetching && homePage > 0} />}{view === "search" && !selectedArtist && <SearchView content={content} activeCity={activeCity} searchTerm={searchTerm} setSearchTerm={setSearchTerm} activeGenre={activeGenre} setActiveGenre={setActiveGenre} onPlay={playTrack} onOpenArtist={openArtist} followed={followed} onFollow={onFollow} onShare={share} savedTracks={savedTracks} onSaveTrack={onSaveTrack} onAddToPlaylist={openAddToPlaylist} onQueueTrack={onQueueTrack} />}{view === "events" && !selectedArtist && <EventsView content={content} interested={interested} onInterest={onInterest} onShare={share} onCreateEvent={createEvent} isArtist={Boolean(isArtist && artistProfile.data)} managedEvents={managedEvents.data ?? undefined} onCancelEvent={cancelEvent} onUpdateEvent={updateEvent} />}{view === "library" && !selectedArtist && <LibraryView content={content} followed={followed} onPlay={playTrack} onOpenArtist={openArtist} onCreatePlaylist={() => setShowPlaylist(true)} isAuthenticated={isAuthenticated} library={library.data} savedTracks={savedTracks} onSaveTrack={onSaveTrack} history={history.data as HistorySnapshot | undefined} onClearHistory={clearHistory} />}{view === "profile" && (selectedArtist ? <ArtistProfile artist={selectedArtist} content={content} followed={followed.includes(selectedArtist.id)} onFollow={() => onFollow(selectedArtist.id)} onPlay={playTrack} onShare={share} onReport={() => reportArtist(selectedArtist.id)} /> : <div className="page account-page"><div className="page-intro"><span className="eyebrow">seu perfil</span><h1>{isAuthenticated ? `Olá, ${user?.name?.split(" ")[0] || "ouvinte"}.` : "Encontre o seu lugar na cena."}</h1><p>{isAuthenticated ? "Escolha como você participa e mantenha sua biblioteca perto." : "Entre para seguir artistas, guardar playlists e receber os shows que combinam com você."}</p></div><div className="role-panel"><div><span className="eyebrow">tipo de acesso</span><h2>Como você chega?</h2><p>Você pode mudar de papel depois, sem perder nada.</p></div><div className="role-options"><button className={user?.accountType === "listener" ? "selected" : ""} onClick={() => chooseRole("listener")}><Headphones size={22} /><strong>Ouvinte</strong><span>Descobrir, seguir e montar playlists.</span>{user?.accountType === "listener" && <Check size={16} />}</button><button className={user?.accountType === "artist" ? "selected" : ""} onClick={() => chooseRole("artist")}><Disc3 size={22} /><strong>Artista / banda</strong><span>Publicar faixas e colocar shows na agenda.</span>{user?.accountType === "artist" && <Check size={16} />}</button></div>{!isAuthenticated && <button className="primary-button" onClick={() => setShowAuth(true)}><LogIn size={16} /> Entrar com Manus</button>}</div></div>)}{isAuthenticated && user?.role === "admin" && <AdminNotificationComposer onSubmit={input => customNotificationMutation.mutate(input)} isSending={customNotificationMutation.isPending} />}{isAuthenticated && user?.role === "admin" && <ModerationPanel reports={moderationQueue.data} onResolve={input => resolveReportMutation.mutate(input)} isResolving={resolveReportMutation.isPending} />}{view === "profile" && !selectedArtist && isAuthenticated && user?.accountType === "listener" && <ListenerProfileView draft={listenerDraft} setDraft={setListenerDraft} onSubmit={saveListenerProfile} isSaving={listenerProfileMutation.isPending} />}{view === "profile" && !selectedArtist && isAuthenticated && isArtist && !artistProfile.data && <ArtistSetupView draft={artistDraft} setDraft={setArtistDraft} onSubmit={submitArtistProfile} isSaving={artistProfileMutation.isPending} />}{view === "profile" && !selectedArtist && isAuthenticated && isArtist && artistProfile.data && <><button className="primary-button" type="button" onClick={openCreatorCenter}><Disc3 size={15} /> Abrir Centro do Criador</button>{showArtistStudio && <ArtistStudioView profile={artistProfile.data} stats={artistStats.data} draft={artistDraft} setDraft={setArtistDraft} onSave={saveArtistProfile} onRemoveTrack={removeTrack} onUpload={() => goTo("upload")} isSaving={updateArtistProfileMutation.isPending} />}</>}{view === "studio" && !selectedArtist && isAuthenticated && isArtist && artistProfile.data && <CreatorCenterView profile={artistProfile.data} stats={artistStats.data} tracks={(creatorTracks.data ?? []) as CreatorTrack[]} events={(managedEvents.data ?? []) as CreatorCenterViewPropsEvents} merchandise={(creatorMerchandise.data ?? []) as CreatorMerchandise[]} draft={artistDraft} setDraft={setArtistDraft} onSaveProfile={saveArtistProfile} onRemoveTrack={removeTrack} onUpdateTrack={updateTrack} onDeleteProfile={deleteArtistProfile} releases={(creatorReleases.data ?? []) as unknown as CreatorRelease[]} onUpload={() => goTo("upload")} onOpenPublicProfile={() => { setLocation(`/artistas/${encodeURIComponent(artistProfile.data!.handle.replace(/^@/, ""))}`); }} onCreateMerchandise={createMerchandise} onUpdateMerchandise={updateMerchandise} onDeleteMerchandise={deleteMerchandise} isSaving={updateArtistProfileMutation.isPending} />}{view === "upload" && <UploadView draft={uploadDraft} setDraft={setUploadDraft} onSubmit={submitUpload} isArtist={Boolean(isArtist && artistProfile.data)} uploadStatus={uploadStatus} onOpenProfile={() => { if (!isAuthenticated) setShowAuth(true); else { chooseRole("artist"); goTo("profile"); } }} onRequestNotifications={requestNotifications} onSuggest={suggestTrackMetadata} isSuggesting={suggestTrackMetadataMutation.isPending} suggestion={trackSuggestion} onApplyArtistBio={bio => setArtistDraft(previous => ({ ...previous, bio }))} />}</div></main>{content.tracks.length > 0 && content.source !== "empty" && content.source !== "unavailable" && <Player track={currentTrack} isPlaying={isPlaying} onToggle={() => setIsPlaying(value => !value)} onNext={nextTrack} onPrevious={previousTrack} progress={progress} duration={duration} queueCount={queue.length} onQueueOpen={() => setShowQueue(true)} onExpand={() => setShowExpandedPlayer(true)} onSeek={value => { setProgress(value); if (audioRef.current) audioRef.current.currentTime = value; }} />}{showExpandedPlayer && <ExpandedPlayer track={currentTrack} isPlaying={isPlaying} onToggle={() => setIsPlaying(value => !value)} onNext={nextTrack} onPrevious={previousTrack} progress={progress} duration={duration} queueCount={queue.length} onQueueOpen={() => { setShowExpandedPlayer(false); setShowQueue(true); }} onClose={() => setShowExpandedPlayer(false)} onOpenDetails={() => { setShowExpandedPlayer(false); setLocation(`/faixas/${currentTrack.id}`); }} onSeek={value => { setProgress(value); if (audioRef.current) audioRef.current.currentTime = value; }} />}<nav className={`bottom-nav ${isArtist ? "has-creator" : ""}`}>{navItems.map(item => { const Icon = item.icon; return <button key={item.id} className={view === item.id && !selectedArtist ? "active" : ""} onClick={() => goTo(item.id)}><Icon size={18} /><span>{item.label}</span></button>; })}</nav>{showQueue && <div className="modal-backdrop" onClick={() => setShowQueue(false)}><div className="small-modal" onClick={event => event.stopPropagation()}><button className="modal-close" onClick={() => setShowQueue(false)}><X size={18} /></button><span className="eyebrow">player</span><h2>Fila de reprodução.</h2>{queue.length ? <div className="playlist-picker">{queue.map(id => { const track = content.tracks.find(item => item.id === id); return track ? <div className="playlist-picker-item" key={id}><ListMusic size={18} /><span>{track.title}</span><button className="icon-button quiet" onClick={() => removeFromQueue(id)} aria-label={`Remover ${track.title} da fila`}><X size={15} /></button></div> : null; })}</div> : <EmptyState title="Sua fila está vazia." message="Use o ícone de fila em uma faixa para decidir o que vem depois." />}</div></div>}{showAuth && <div className="modal-backdrop" onClick={() => setShowAuth(false)}><div className="auth-modal" onClick={event => event.stopPropagation()}><button className="modal-close" onClick={() => setShowAuth(false)}><X size={18} /></button><span className="eyebrow lime">entrar na cena</span><h2>Chegue do seu jeito.</h2><p>Escolha como você quer participar. O acesso é feito com Manus OAuth.</p><div className="role-options modal-roles"><button className={role === "listener" ? "selected" : ""} onClick={() => chooseRole("listener")}><Headphones size={21} /><strong>Ouvinte</strong><span>Quero descobrir sons perto de mim.</span></button><button className={role === "artist" ? "selected" : ""} onClick={() => chooseRole("artist")}><Disc3 size={21} /><strong>Artista / banda</strong><span>Quero publicar meu trabalho.</span></button></div><button className="primary-button full-button" onClick={() => chooseRole(role)}><LogIn size={16} /> Continuar com Manus</button></div></div>}{showPlaylist && <div className="modal-backdrop" onClick={() => setShowPlaylist(false)}><form className="small-modal" onSubmit={event => { event.preventDefault(); createPlaylist(); }} onClick={event => event.stopPropagation()}><button type="button" className="modal-close" onClick={() => setShowPlaylist(false)}><X size={18} /></button><span className="eyebrow">nova playlist</span><h2>Faça sua própria rota.</h2><input autoFocus required value={playlistName} onChange={event => setPlaylistName(event.target.value)} placeholder="Nome da playlist" /><label className="switch-line"><input type="checkbox" checked={collaborative} onChange={event => setCollaborative(event.target.checked)} /><span><strong>Playlist colaborativa</strong><small>Outras pessoas podem adicionar faixas.</small></span></label><button className="primary-button full-button" type="submit"><Plus size={16} /> Criar playlist</button></form></div>}{trackToAdd !== null && <div className="modal-backdrop" onClick={() => setTrackToAdd(null)}><div className="small-modal" onClick={event => event.stopPropagation()}><button className="modal-close" onClick={() => setTrackToAdd(null)}><X size={18} /></button><span className="eyebrow">adicionar faixa</span><h2>Escolha uma playlist.</h2>{library?.data?.playlists?.length ? <div className="playlist-picker">{library.data.playlists.map(playlist => <button key={playlist.id} className="playlist-picker-item" onClick={() => addTrackToPlaylist(playlist.id)}><ListMusic size={18} /><span>{playlist.name}</span><small>{playlist.trackIds.length} faixas</small></button>)}</div> : <EmptyState title="Você ainda não criou playlists." message="Crie uma playlist na Biblioteca para guardar esta faixa." />}</div></div>}</div>;
}
