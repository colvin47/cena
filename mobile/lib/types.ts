export type ContentSource = "database" | "seed" | "empty" | "unavailable";

export type TrackCredit = { name: string; role: string; artistId?: number | null };

export type Track = {
  id: number;
  title: string;
  artist: string;
  artistId: number;
  handle?: string | null;
  genre?: string | null;
  city?: string | null;
  duration?: number | null;
  cover?: string | null;
  coverUrl?: string | null;
  accent?: string | null;
  audioUrl?: string | null;
  externalUrl?: string | null;
  _demo?: boolean;
  album?: string | null;
  releaseType?: string | null;
  description?: string | null;
  creditsNote?: string | null;
  credits?: TrackCredit[];
  releaseDate?: string | Date | null;
};

export type Artist = {
  id: number;
  name: string;
  handle: string;
  profileType?: string | null;
  genre?: string | null;
  bio?: string | null;
  manifesto?: string | null;
  city?: string | null;
  image?: string | null;
  avatarUrl?: string | null;
  coverUrl?: string | null;
  accent?: string | null;
  followers?: string | number | null;
  supportUrl?: string | null;
  pixUrl?: string | null;
  merchUrl?: string | null;
  instagramUrl?: string | null;
  bandcampUrl?: string | null;
};

export type SceneEvent = {
  id: number;
  title: string;
  place?: string | null;
  city?: string | null;
  time?: string | null;
  day?: string | null;
  month?: string | null;
  isoDate?: string | null;
  eventDate?: string | Date | null;
  description?: string | null;
  color?: string | null;
  interest?: number | null;
  artistId: number;
  artist?: string | null;
  handle?: string | null;
  ticketUrl?: string | null;
  eventType?: string | null;
  admissionType?: string | null;
  accessibility?: string | null;
  safeSpace?: boolean | null;
  ageRating?: string | null;
  program?: string | null;
  canceledAt?: string | Date | null;
  cancelReason?: string | null;
};

export type DiscoveryResult = {
  tracks: Track[];
  artists: Artist[];
  events: SceneEvent[];
  source: ContentSource;
  city: string;
  genres: string[];
  fallbackKind?: "none" | "nearby" | "new_releases" | "most_heard";
  scopeLabel?: string;
  radiusKm?: number | null;
};

export type ArtistDetail = { artist: Artist; tracks: Track[]; events: SceneEvent[] };
