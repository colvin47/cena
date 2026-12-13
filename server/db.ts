import { createHash, randomBytes } from "node:crypto";
import { and, asc, count, desc, eq, gt, gte, inArray, isNull, like, lte, lt, or, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import {
  artists,
  auditLogs,
  collectiveMembers,
  collectiveInvites,
  collectives,
  moderationReports,
  nativeAuthTickets,
  eventInterests,
  events,
  follows,
  InsertUser,
  listenerProfiles,
  playlistTracks,
  playlists,
  notifications,
  savedTracks,
  trackPlays,
  trackCredits,
  tracks,
  users,
} from "../drizzle/schema";
import { ENV } from "./_core/env";
import { moderationDecisionNotice } from "./_core/moderation-notice";
import { isTrackRecordable } from "./_core/track-play";
import { normalizeArtistHandle } from "../shared/artist-route";
import { resolveArtistProfileMedia } from "./_core/artist-profile-media";
import { isArtistCatalogTrackPlayable } from "./_core/artist-catalog";

let _db: ReturnType<typeof drizzle> | null = null;

export async function getDb() {
  const databaseUrl = process.env.CENA_TEST_DATABASE_URL || process.env.DATABASE_URL;
  if (!_db && databaseUrl) {
    try {
      _db = drizzle(databaseUrl);
    } catch (error) {
      console.warn("[Database] Failed to connect:", error);
      _db = null;
    }
  }
  return _db;
}

/**
 * Verifica a presença do schema mínimo usado pela descoberta pública.
 * A função é deliberadamente somente leitura: não cria, altera ou migra tabelas.
 */
export async function getPublicCatalogHealth(): Promise<{ status: "ready" | "schema_mismatch" | "unavailable" | "unverified"; missing?: string[] }> {
  const db = await getDb();
  if (!db) return { status: "unavailable" };
  try {
    const [rows] = await db.execute(sql`SELECT TABLE_NAME AS tableName, COLUMN_NAME AS columnName
      FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE()
        AND ((TABLE_NAME = 'artists' AND COLUMN_NAME IN ('municipalityCode'))
          OR (TABLE_NAME = 'tracks' AND COLUMN_NAME IN ('municipalityCode'))
          OR (TABLE_NAME = 'events' AND COLUMN_NAME IN ('municipalityCode')))`);
    const rowsAsRecords = rows as unknown as Array<{ tableName?: string; columnName?: string }>;
    const present = new Set(rowsAsRecords.map(row => `${row.tableName}.${row.columnName}`));
    const required = ["artists.municipalityCode", "tracks.municipalityCode", "events.municipalityCode"];
    const missing = required.filter(column => !present.has(column));
    return missing.length ? { status: "schema_mismatch", missing } : { status: "ready" };
  } catch (error) {
    console.warn("[Database] Catalog schema could not be verified:", error instanceof Error ? error.message : "UnknownError");
    return { status: "unverified" };
  }
}

export async function getUserOwnedStorageKeys(userId: number): Promise<string[]> {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");

  const [artistAssets, collectiveAssets, trackAssets] = await Promise.all([
    db.select({ avatarUrl: artists.avatarUrl, coverUrl: artists.coverUrl }).from(artists).where(eq(artists.ownerId, userId)),
    db.select({ imageUrl: collectives.imageUrl }).from(collectives).where(eq(collectives.ownerId, userId)),
    db.select({ audioUrl: tracks.audioUrl, coverUrl: tracks.coverUrl, bookletPages: tracks.bookletPages }).from(tracks).innerJoin(artists, eq(tracks.artistId, artists.id)).where(eq(artists.ownerId, userId)),
  ]);

  const keys = new Set<string>();
  const addOwnedPath = (value: unknown) => {
    if (typeof value !== "string" || !value.startsWith("/manus-storage/")) return;
    const key = value.slice("/manus-storage/".length);
    const parts = key.split("/");
    const safe = parts.length >= 4 && parts.every(part => /^[A-Za-z0-9._-]+$/.test(part) && part !== "." && part !== "..");
    const owned = (parts[0] === "private" || parts[0] === "public")
      ? parts[1] === "cena" && parts[2] === String(userId)
      : parts[0] === "cena" && parts[1] === String(userId);
    if (safe && owned) keys.add(key);
  };

  artistAssets.forEach(asset => {
    addOwnedPath(asset.avatarUrl);
    addOwnedPath(asset.coverUrl);
  });
  collectiveAssets.forEach(asset => addOwnedPath(asset.imageUrl));
  trackAssets.forEach(track => {
    addOwnedPath(track.audioUrl);
    addOwnedPath(track.coverUrl);
    if (typeof track.bookletPages === "string") {
      try {
        const pages: unknown = JSON.parse(track.bookletPages);
        if (Array.isArray(pages)) pages.forEach(addOwnedPath);
      } catch {
        // A malformed legacy encarte must not prevent the account data from being removed.
      }
    }
  });

  return [...keys];
}

export async function deleteUserAccount(userId: number): Promise<void> {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  await db.delete(users).where(eq(users.id, userId));
}

export async function upsertUser(user: InsertUser): Promise<void> {
  if (!user.openId) throw new Error("User openId is required for upsert");
  const db = await getDb();
  if (!db) throw new Error("Database is not available");

  const values: InsertUser = { openId: user.openId };
  const updateSet: Record<string, unknown> = {};
  const textFields = ["name", "email", "loginMethod"] as const;

  for (const field of textFields) {
    if (user[field] !== undefined) {
      const value = user[field] ?? null;
      values[field] = value;
      updateSet[field] = value;
    }
  }

  if (user.lastSignedIn !== undefined) {
    values.lastSignedIn = user.lastSignedIn;
    updateSet.lastSignedIn = user.lastSignedIn;
  }
  if (user.role !== undefined) {
    values.role = user.role;
    updateSet.role = user.role;
  } else if (user.openId === ENV.ownerOpenId) {
    values.role = "admin";
    updateSet.role = "admin";
  }
  if (user.accountType !== undefined) {
    values.accountType = user.accountType;
    updateSet.accountType = user.accountType;
  }

  if (!values.lastSignedIn) values.lastSignedIn = new Date();
  if (Object.keys(updateSet).length === 0) updateSet.lastSignedIn = new Date();

  await db.insert(users).values(values).onDuplicateKeyUpdate({ set: updateSet });
}

export async function getUserByOpenId(openId: string) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(users).where(eq(users.openId, openId)).limit(1);
  return result[0];
}

export async function setAccountType(userId: number, accountType: "listener" | "artist") {
  const db = await getDb();
  if (!db) return false;
  await db.update(users).set({ accountType, updatedAt: new Date() }).where(eq(users.id, userId));
  return true;
}

export async function getListenerProfile(userId: number) {
  const db = await getDb();
  if (!db) return null;
  const rows = await db.select({ email: users.email, city: users.city, municipalityCode: users.municipalityCode, fullName: listenerProfiles.fullName, phone: listenerProfiles.phone, sexGender: listenerProfiles.sexGender, interests: listenerProfiles.interests }).from(users).leftJoin(listenerProfiles, eq(listenerProfiles.userId, users.id)).where(eq(users.id, userId)).limit(1);
  const row = rows[0];
  if (!row) return null;
  let interests: string[] = [];
  try {
    const parsed: unknown = row.interests ? JSON.parse(row.interests) : [];
    if (Array.isArray(parsed)) interests = parsed.filter((item): item is string => typeof item === "string").slice(0, 20);
  } catch { /* malformed legacy data remains private and is ignored */ }
  return { ...row, interests };
}

export async function updateListenerProfile(userId: number, input: { fullName: string; phone: string; city: string; municipalityCode: string; interests: string[]; sexGender?: string }) {
  const db = await getDb();
  if (!db) return false;
  await db.transaction(async tx => {
    await tx.update(users).set({ city: input.city, municipalityCode: input.municipalityCode, favoriteGenres: input.interests.join(", ").slice(0, 255) || null, publicBio: null, updatedAt: new Date() }).where(eq(users.id, userId));
    await tx.insert(listenerProfiles).values({ userId, fullName: input.fullName, phone: input.phone, municipalityCode: input.municipalityCode, interests: JSON.stringify(input.interests), sexGender: input.sexGender || null, updatedAt: new Date() }).onDuplicateKeyUpdate({ set: { fullName: input.fullName, phone: input.phone, municipalityCode: input.municipalityCode, interests: JSON.stringify(input.interests), sexGender: input.sexGender || null, updatedAt: new Date() } });
  });
  return true;
}

export async function getArtistByOwnerId(ownerId: number) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(artists).where(eq(artists.ownerId, ownerId)).limit(1);
  return result[0];
}

export async function createArtistProfile(ownerId: number, input: { name: string; handle: string; city: string; contactEmail: string; members: string; distributionConsentAccepted: true; authorshipDeclared: true; genre?: string; bio?: string; profileType?: "solo" | "band" | "mc" | "producer" | "dj" | "collective" | "label" | "venue"; manifesto?: string; avatarUrl?: string; coverUrl?: string; supportUrl?: string; pixUrl?: string; merchUrl?: string; instagramUrl?: string; bandcampUrl?: string }) {
  const db = await getDb();
  if (!db) return null;
  const existing = await getArtistByOwnerId(ownerId);
  if (existing) return existing;
  const now = new Date();
  const result = await db.insert(artists).values({ ownerId, name: input.name, handle: input.handle, city: input.city, contactEmail: input.contactEmail, members: input.members, distributionConsentAt: now, authorshipDeclarationAt: now, genre: input.genre || null, bio: input.bio || null, profileType: input.profileType || "band", manifesto: input.manifesto || null, avatarUrl: input.avatarUrl || null, coverUrl: input.coverUrl || null, supportUrl: input.supportUrl || null, pixUrl: input.pixUrl || null, merchUrl: input.merchUrl || null, instagramUrl: input.instagramUrl || null, bandcampUrl: input.bandcampUrl || null });
  const created = await db.select().from(artists).where(eq(artists.id, Number(result[0].insertId))).limit(1);
  return created[0] ?? null;
}

export async function updateArtistProfile(ownerId: number, input: { name?: string; handle?: string; city?: string; contactEmail?: string; members?: string; genre?: string; bio?: string; profileType?: "solo" | "band" | "mc" | "producer" | "dj" | "collective" | "label" | "venue"; manifesto?: string; avatarUrl?: string | null; coverUrl?: string | null; instagramUrl?: string; bandcampUrl?: string; supportUrl?: string; pixUrl?: string; merchUrl?: string }) {
  const db = await getDb();
  if (!db) return null;
  const existing = await getArtistByOwnerId(ownerId);
  if (!existing) return null;
  const media = resolveArtistProfileMedia(existing, input);
  const patch: Record<string, unknown> = { ...media, updatedAt: new Date() };
  for (const field of ["name", "handle", "city", "contactEmail", "members", "profileType"] as const) {
    if (input[field] !== undefined) patch[field] = input[field];
  }
  for (const field of ["genre", "bio", "manifesto", "instagramUrl", "bandcampUrl", "supportUrl", "pixUrl", "merchUrl"] as const) {
    if (input[field] !== undefined) patch[field] = input[field] || null;
  }
  await db.update(artists).set(patch as any).where(eq(artists.ownerId, ownerId));
  return getArtistByOwnerId(ownerId);
}

export async function getArtistStats(ownerId: number) {
  const db = await getDb();
  if (!db) return null;
  const artist = await getArtistByOwnerId(ownerId);
  if (!artist) return null;
  const [playRows, followerRows, eventRows, topTracks] = await Promise.all([
    db.select({ total: count(trackPlays.id) }).from(trackPlays).innerJoin(tracks, eq(trackPlays.trackId, tracks.id)).where(eq(tracks.artistId, artist.id)),
    db.select({ total: count(follows.artistId) }).from(follows).where(eq(follows.artistId, artist.id)),
    db.select({ id: events.id, name: events.name, interest: count(eventInterests.eventId) }).from(events).leftJoin(eventInterests, eq(eventInterests.eventId, events.id)).where(eq(events.artistId, artist.id)).groupBy(events.id, events.name).orderBy(desc(events.eventDate)).limit(10),
    db.select({ id: tracks.id, title: tracks.title, plays: count(trackPlays.id) }).from(tracks).leftJoin(trackPlays, eq(trackPlays.trackId, tracks.id)).where(eq(tracks.artistId, artist.id)).groupBy(tracks.id, tracks.title).orderBy(desc(count(trackPlays.id))).limit(5),
  ]);
  return { plays: Number(playRows[0]?.total ?? 0), followers: Number(followerRows[0]?.total ?? 0), events: eventRows.map(event => ({ ...event, interest: Number(event.interest ?? 0) })), topTracks: topTracks.map(track => ({ ...track, plays: Number(track.plays ?? 0) })) };
}

export async function getArtistCatalog(ownerId: number) {
  const db = await getDb();
  if (!db) return { tracks: [], events: [] };
  const artist = await getArtistByOwnerId(ownerId);
  if (!artist) return { tracks: [], events: [] };
  const [artistTracks, artistEvents] = await Promise.all([
    db.select({ id: tracks.id, title: tracks.title, album: tracks.album, artist: artists.name, artistId: tracks.artistId, genre: tracks.genre, city: tracks.city, municipalityCode: tracks.municipalityCode, duration: tracks.durationSeconds, cover: tracks.coverUrl, audioUrl: tracks.audioUrl, sourceType: tracks.sourceType, externalUrl: tracks.externalUrl, description: tracks.description, releaseType: tracks.releaseType, releaseDate: tracks.releaseDate, visibility: tracks.visibility, moderationStatus: tracks.moderationStatus, removedAt: tracks.removedAt, creditsNote: tracks.creditsNote, bookletPages: tracks.bookletPages }).from(tracks).innerJoin(artists, eq(tracks.artistId, artists.id)).where(eq(tracks.artistId, artist.id)).orderBy(desc(tracks.createdAt)).limit(100),
    db.select({ id: events.id, title: events.name, place: events.venue, city: events.city, municipalityCode: events.municipalityCode, eventDate: events.eventDate, description: events.description, ticketUrl: events.ticketUrl, eventType: events.eventType, admissionType: events.admissionType, accessibility: events.accessibility, safeSpace: events.safeSpace, ageRating: events.ageRating, program: events.program, canceledAt: events.canceledAt, artistId: events.artistId }).from(events).where(eq(events.artistId, artist.id)).orderBy(asc(events.eventDate)).limit(100),
  ]);
  const creditRows = artistTracks.length ? await db.select({ trackId: trackCredits.trackId, name: trackCredits.creditName, role: trackCredits.creditRole, artistId: trackCredits.artistId }).from(trackCredits).where(inArray(trackCredits.trackId, artistTracks.map(track => track.id))) : [];
  const creditsByTrack = new Map<number, Array<{ name: string; role: string; artistId: number | null }>>();
  for (const credit of creditRows) creditsByTrack.set(credit.trackId, [...(creditsByTrack.get(credit.trackId) ?? []), { name: credit.name, role: credit.role, artistId: credit.artistId }]);
  return { tracks: artistTracks.map(track => {
    const playable = isArtistCatalogTrackPlayable(track);
    return { ...track, playable, audioUrl: playable && track.sourceType === "upload" && track.audioUrl ? `/api/scene/tracks/${track.id}/audio` : playable ? track.audioUrl : null, credits: creditsByTrack.get(track.id) ?? [] };
  }), events: artistEvents };
}

export async function getPublicArtistDetail(handleInput: string) {
  const handle = normalizeArtistHandle(handleInput);
  if (!handle) return null;
  const db = await getDb();
  if (!db) return null;

  const artistRows = await db.select({
    id: artists.id,
    name: artists.name,
    handle: artists.handle,
    profileType: artists.profileType,
    genre: artists.genre,
    bio: artists.bio,
    manifesto: artists.manifesto,
    city: artists.city,
    avatarUrl: artists.avatarUrl,
    coverUrl: artists.coverUrl,
    supportUrl: artists.supportUrl,
    pixUrl: artists.pixUrl,
    merchUrl: artists.merchUrl,
    instagramUrl: artists.instagramUrl,
    bandcampUrl: artists.bandcampUrl,
  }).from(artists).where(sql`LOWER(REPLACE(${artists.handle}, '@', '')) = ${handle}`).limit(1);
  const artist = artistRows[0];
  if (!artist) return null;

  const [artistTracks, artistEvents] = await Promise.all([
    db.select({
      id: tracks.id,
      title: tracks.title,
      album: tracks.album,
      artist: artists.name,
      artistId: tracks.artistId,
      handle: artists.handle,
      genre: tracks.genre,
      city: tracks.city,
      duration: tracks.durationSeconds,
      cover: tracks.coverUrl,
      audioUrl: tracks.audioUrl,
      sourceType: tracks.sourceType,
      externalUrl: tracks.externalUrl,
      description: tracks.description,
      releaseType: tracks.releaseType,
      creditsNote: tracks.creditsNote,
    }).from(tracks).innerJoin(artists, eq(tracks.artistId, artists.id)).where(and(
      eq(tracks.artistId, artist.id),
      eq(tracks.visibility, "public"),
      eq(tracks.moderationStatus, "published"),
      isNull(tracks.removedAt),
      or(isNull(tracks.releaseDate), lte(tracks.releaseDate, new Date())),
    )).orderBy(desc(tracks.createdAt)).limit(100),
    db.select({
      id: events.id,
      title: events.name,
      place: events.venue,
      city: events.city,
      eventDate: events.eventDate,
      description: events.description,
      ticketUrl: events.ticketUrl,
      eventType: events.eventType,
      admissionType: events.admissionType,
      accessibility: events.accessibility,
      safeSpace: events.safeSpace,
      ageRating: events.ageRating,
      program: events.program,
      canceledAt: events.canceledAt,
      artistId: events.artistId,
    }).from(events).where(and(eq(events.artistId, artist.id), isNull(events.canceledAt))).orderBy(asc(events.eventDate)).limit(100),
  ]);

  const creditRows = artistTracks.length ? await db.select({ trackId: trackCredits.trackId, name: trackCredits.creditName, role: trackCredits.creditRole, artistId: trackCredits.artistId }).from(trackCredits).where(inArray(trackCredits.trackId, artistTracks.map(track => track.id))) : [];
  const creditsByTrack = new Map<number, Array<{ name: string; role: string; artistId: number | null }>>();
  for (const credit of creditRows) creditsByTrack.set(credit.trackId, [...(creditsByTrack.get(credit.trackId) ?? []), { name: credit.name, role: credit.role, artistId: credit.artistId }]);
  return {
    artist: {
      ...artist,
      image: artist.avatarUrl,
      accent: "#F2385A",
      followers: "—",
    },
    tracks: artistTracks.map(track => ({ ...track, credits: creditsByTrack.get(track.id) ?? [], audioUrl: track.sourceType === "upload" && track.audioUrl ? `/api/scene/tracks/${track.id}/audio` : track.audioUrl, accent: "#F2385A" })),
    events: artistEvents,
  };
}

export async function getPublishedTrackAudioKey(trackId: number): Promise<string | null> {
  const db = await getDb(); if (!db) throw new Error("Database unavailable");
  const rows = await db.select({ audioUrl: tracks.audioUrl }).from(tracks).where(and(eq(tracks.id, trackId), eq(tracks.sourceType, "upload"), eq(tracks.moderationStatus, "published"), eq(tracks.visibility, "public"), isNull(tracks.removedAt), or(isNull(tracks.releaseDate), lte(tracks.releaseDate, new Date())))).limit(1);
  return rows[0]?.audioUrl ?? null;
}
export async function getTrackDetail(trackId: number) {
  const db = await getDb();
  if (!db) return null;
  const result = await db.select({ id: tracks.id, title: tracks.title, album: tracks.album, artistId: tracks.artistId, artist: artists.name, handle: artists.handle, genre: tracks.genre, city: tracks.city, duration: tracks.durationSeconds, cover: tracks.coverUrl, audioUrl: tracks.audioUrl, sourceType: tracks.sourceType, externalUrl: tracks.externalUrl, description: tracks.description, releaseType: tracks.releaseType, releaseDate: tracks.releaseDate, visibility: tracks.visibility, creditsNote: tracks.creditsNote, bookletPages: tracks.bookletPages }).from(tracks).innerJoin(artists, eq(tracks.artistId, artists.id)).where(and(eq(tracks.id, trackId), eq(tracks.moderationStatus, "published"), eq(tracks.visibility, "public"), isNull(tracks.removedAt), or(isNull(tracks.releaseDate), lte(tracks.releaseDate, new Date())))).limit(1);
  const track = result[0];
  if (!track) return null;
  const credits = await db.select({ name: trackCredits.creditName, role: trackCredits.creditRole, artistId: trackCredits.artistId }).from(trackCredits).where(eq(trackCredits.trackId, trackId));
  return { ...track, credits, audioUrl: track.sourceType === "upload" && track.audioUrl ? `/api/scene/tracks/${track.id}/audio` : track.audioUrl };
}

export async function updateTrackCredits(ownerId: number, trackId: number, credits: Array<{ name: string; role: string }>) {
  const db = await getDb();
  if (!db) return false;
  const ownedTrack = await db.select({ id: tracks.id }).from(tracks).innerJoin(artists, eq(tracks.artistId, artists.id)).where(and(eq(tracks.id, trackId), eq(artists.ownerId, ownerId))).limit(1);
  if (!ownedTrack[0]) return null;
  const uniqueCredits = new Map<string, { name: string; role: string }>();
  for (const credit of credits.slice(0, 30)) {
    const name = credit.name.trim(); const role = credit.role.trim();
    if (name && role) uniqueCredits.set(`${name.toLocaleLowerCase()}\u0000${role.toLocaleLowerCase()}`, { name, role });
  }
  const normalized = [...uniqueCredits.values()];
  await db.transaction(async tx => {
    await tx.delete(trackCredits).where(eq(trackCredits.trackId, trackId));
    if (normalized.length) await tx.insert(trackCredits).values(normalized.map(credit => ({ trackId, creditName: credit.name, creditRole: credit.role })));
  });
  return true;
}

export async function getEventDetail(eventId: number) {
  const db = await getDb();
  if (!db) return null;
  const result = await db.select({ id: events.id, title: events.name, place: events.venue, city: events.city, eventDate: events.eventDate, description: events.description, ticketUrl: events.ticketUrl, eventType: events.eventType, admissionType: events.admissionType, accessibility: events.accessibility, safeSpace: events.safeSpace, ageRating: events.ageRating, program: events.program, canceledAt: events.canceledAt, artistId: events.artistId, artist: artists.name, handle: artists.handle }).from(events).innerJoin(artists, eq(events.artistId, artists.id)).where(and(eq(events.id, eventId), isNull(events.canceledAt))).limit(1);
  return result[0] ?? null;
}

function citySearchPattern(city: string) {
  return city.split(",")[0]?.trim() || city.trim();
}

export type MunicipalityFilter = { codes: string[]; labels?: string[] };

export async function findArtists(searchTerm?: string, city?: string, municipalityFilter?: MunicipalityFilter) {
  const db = await getDb();
  if (!db) return [];
  const conditions = [];
  if (searchTerm) {
    const pattern = `%${searchTerm}%`;
    conditions.push(or(like(artists.name, pattern), like(artists.handle, pattern), like(artists.genre, pattern), like(artists.city, pattern), like(artists.bio, pattern), like(artists.manifesto, pattern)));
  }
  if (municipalityFilter?.codes.length) conditions.push(or(inArray(artists.municipalityCode, municipalityFilter.codes), ...(municipalityFilter.labels?.length ? [inArray(artists.city, municipalityFilter.labels)] : [])));
  else if (city) conditions.push(like(artists.city, `${citySearchPattern(city)}%`));
  return db.select().from(artists).where(conditions.length ? and(...conditions) : undefined).orderBy(asc(artists.name)).limit(50);
}

export async function findTracks(searchTerm?: string, genre?: string, city?: string, municipalityFilter?: MunicipalityFilter) {
  const db = await getDb();
  if (!db) return [];
  const conditions = [];
  if (searchTerm) {
    const pattern = `%${searchTerm}%`;
    conditions.push(or(like(tracks.title, pattern), like(tracks.album, pattern), like(tracks.genre, pattern), like(tracks.city, pattern), like(artists.name, pattern), like(artists.handle, pattern)));
  }
  if (genre && genre !== "Tudo") conditions.push(eq(tracks.genre, genre));
  if (municipalityFilter?.codes.length) conditions.push(or(inArray(tracks.municipalityCode, municipalityFilter.codes), ...(municipalityFilter.labels?.length ? [inArray(tracks.city, municipalityFilter.labels)] : [])));
  else if (city) conditions.push(like(tracks.city, `${citySearchPattern(city)}%`));
  const result = await db.select({
    id: tracks.id,
    title: tracks.title,
    album: tracks.album,
    artistId: tracks.artistId,
    genre: tracks.genre,
    city: tracks.city,
    municipalityCode: tracks.municipalityCode,
    releaseType: tracks.releaseType,
    sourceType: tracks.sourceType,
    externalUrl: tracks.externalUrl,
    creditsNote: tracks.creditsNote,
    duration: tracks.durationSeconds,
    cover: tracks.coverUrl,
    audioUrl: sql<string>`CASE WHEN ${tracks.sourceType} = 'upload' THEN CONCAT('/api/scene/tracks/', ${tracks.id}, '/audio') ELSE ${tracks.audioUrl} END`,
    bookletPages: tracks.bookletPages,
    artist: artists.name,
  }).from(tracks).innerJoin(artists, eq(tracks.artistId, artists.id)).where(and(eq(tracks.moderationStatus, "published"), eq(tracks.visibility, "public"), isNull(tracks.removedAt), or(isNull(tracks.releaseDate), lte(tracks.releaseDate, new Date())), ...(conditions.length ? conditions : []))).orderBy(desc(tracks.createdAt)).limit(50);
  const creditRows = result.length ? await db.select({ trackId: trackCredits.trackId, name: trackCredits.creditName, role: trackCredits.creditRole, artistId: trackCredits.artistId }).from(trackCredits).where(inArray(trackCredits.trackId, result.map(track => track.id))) : [];
  const creditsByTrack = new Map<number, Array<{ name: string; role: string; artistId: number | null }>>();
  for (const credit of creditRows) creditsByTrack.set(credit.trackId, [...(creditsByTrack.get(credit.trackId) ?? []), { name: credit.name, role: credit.role, artistId: credit.artistId }]);
  return result.map(track => ({ ...track, credits: creditsByTrack.get(track.id) ?? [] }));
}

/** Ranked fallback based only on persisted, publicly playable listening events. */
export async function findPopularTracks(limit = 20) {
  const db = await getDb();
  if (!db) return [];
  const result = await db.select({
    id: tracks.id,
    title: tracks.title,
    album: tracks.album,
    artistId: tracks.artistId,
    genre: tracks.genre,
    city: tracks.city,
    municipalityCode: tracks.municipalityCode,
    releaseType: tracks.releaseType,
    releaseDate: tracks.releaseDate,
    sourceType: tracks.sourceType,
    externalUrl: tracks.externalUrl,
    creditsNote: tracks.creditsNote,
    duration: tracks.durationSeconds,
    cover: tracks.coverUrl,
    audioUrl: sql<string>`CASE WHEN ${tracks.sourceType} = 'upload' THEN CONCAT('/api/scene/tracks/', ${tracks.id}, '/audio') ELSE ${tracks.audioUrl} END`,
    bookletPages: tracks.bookletPages,
    artist: artists.name,
    handle: artists.handle,
    plays: count(trackPlays.id),
  }).from(tracks)
    .innerJoin(artists, eq(tracks.artistId, artists.id))
    .leftJoin(trackPlays, eq(trackPlays.trackId, tracks.id))
    .where(and(eq(tracks.moderationStatus, "published"), eq(tracks.visibility, "public"), isNull(tracks.removedAt), or(isNull(tracks.releaseDate), lte(tracks.releaseDate, new Date()))))
    .groupBy(tracks.id, artists.name, artists.handle)
    .orderBy(desc(count(trackPlays.id)), desc(tracks.createdAt))
    .limit(Math.max(1, Math.min(50, Math.trunc(limit))));
  const creditRows = result.length ? await db.select({ trackId: trackCredits.trackId, name: trackCredits.creditName, role: trackCredits.creditRole, artistId: trackCredits.artistId }).from(trackCredits).where(inArray(trackCredits.trackId, result.map(track => track.id))) : [];
  const creditsByTrack = new Map<number, Array<{ name: string; role: string; artistId: number | null }>>();
  for (const credit of creditRows) creditsByTrack.set(credit.trackId, [...(creditsByTrack.get(credit.trackId) ?? []), { name: credit.name, role: credit.role, artistId: credit.artistId }]);
  return result.map(track => ({ ...track, credits: creditsByTrack.get(track.id) ?? [] }));
}

export async function listNotifications(userId: number) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(notifications).where(eq(notifications.userId, userId)).orderBy(desc(notifications.createdAt)).limit(30);
}

export async function markNotificationsRead(userId: number) {
  const db = await getDb();
  if (!db) return false;
  await db.update(notifications).set({ readAt: new Date() }).where(eq(notifications.userId, userId));
  return true;
}

export async function createCustomNotification(input: { title: string; body: string; href?: string }) {
  const db = await getDb();
  if (!db) return { created: 0 };
  const recipients = await db.select({ id: users.id }).from(users);
  if (!recipients.length) return { created: 0 };
  await db.insert(notifications).values(recipients.map(recipient => ({ userId: recipient.id, kind: "system" as const, title: input.title, body: input.body, href: input.href || null })));
  return { created: recipients.length };
}

export async function takedownTrack(ownerId: number, trackId: number, reason?: string) {
  const db = await getDb();
  if (!db) return false;
  const artist = await getArtistByOwnerId(ownerId);
  if (!artist) return false;
  const result = await db.update(tracks).set({ moderationStatus: "takedown", takedownReason: reason || "Removida pelo artista", removedAt: new Date(), updatedAt: new Date() }).where(and(eq(tracks.id, trackId), eq(tracks.artistId, artist.id), eq(tracks.moderationStatus, "published")));
  if (Number(result[0]?.affectedRows ?? 0) > 0) {
    await db.insert(notifications).values({ userId: artist.ownerId, kind: "moderation", title: "Faixa removida da publicação", body: reason || "A faixa foi retirada do ar e não aparece mais na descoberta pública.", href: "/perfil" });
  }
  return Number(result[0]?.affectedRows ?? 0) > 0;
}

export async function updateArtistTrack(ownerId: number, trackId: number, input: {
  title: string; album?: string | null; genre?: string | null; description?: string | null;
  creditsNote?: string | null; releaseType?: "single" | "ep" | "album" | "demo" | "live" | "split" | "compilation";
  visibility?: "public" | "private"; sourceType?: "upload" | "spotify" | "youtube" | "bandcamp" | "soundcloud";
  externalUrl?: string | null; audioUrl?: string | null; coverUrl?: string | null; durationSeconds?: number | null;
}) {
  const db = await getDb();
  if (!db) return null;
  const artist = await getArtistByOwnerId(ownerId);
  if (!artist) return null;
  const { title, album, genre, description, creditsNote, releaseType, visibility, sourceType, externalUrl, audioUrl, coverUrl, durationSeconds } = input;
  const set: Partial<typeof tracks.$inferInsert> = { title, album: album || null, genre: genre || null, description: description || null, creditsNote: creditsNote || null, releaseType, visibility, updatedAt: new Date() };
  if (sourceType) set.sourceType = sourceType;
  if (externalUrl !== undefined) set.externalUrl = externalUrl || null;
  if (audioUrl !== undefined) set.audioUrl = audioUrl || null;
  if (coverUrl !== undefined) set.coverUrl = coverUrl || null;
  if (durationSeconds !== undefined) set.durationSeconds = durationSeconds;
  const result = await db.update(tracks).set(set).where(and(eq(tracks.id, trackId), eq(tracks.artistId, artist.id)));
  return Number(result[0]?.affectedRows ?? 0) > 0;
}

/** Remove catálogo e referências associadas, sem alegar que os bytes do storage foram apagados. */
export async function deleteArtistTrack(ownerId: number, trackId: number) {
  const db = await getDb();
  if (!db) return false;
  const artist = await getArtistByOwnerId(ownerId);
  if (!artist) return false;
  const result = await db.delete(tracks).where(and(eq(tracks.id, trackId), eq(tracks.artistId, artist.id)));
  return Number(result[0]?.affectedRows ?? 0) > 0;
}

export async function listEvents(city?: string, searchTerm?: string, municipalityFilter?: MunicipalityFilter) {
  const db = await getDb();
  if (!db) return [];
  const conditions = [gte(events.eventDate, new Date()), isNull(events.canceledAt)];
  if (municipalityFilter?.codes.length) {
    const geographic = or(inArray(events.municipalityCode, municipalityFilter.codes), ...(municipalityFilter.labels?.length ? [inArray(events.city, municipalityFilter.labels)] : []));
    if (geographic) conditions.push(geographic);
  }
  else if (city) conditions.push(like(events.city, `${citySearchPattern(city)}%`));
  if (searchTerm) {
    const pattern = `%${searchTerm}%`;
    const searchCondition = or(like(events.name, pattern), like(events.venue, pattern), like(events.city, pattern), like(events.description, pattern), like(events.program, pattern), like(artists.name, pattern));
    if (searchCondition) conditions.push(searchCondition);
  }
  return db.select({
    id: events.id,
    title: events.name,
    place: events.venue,
    city: events.city,
    municipalityCode: events.municipalityCode,
    eventDate: events.eventDate,
    description: events.description,
    ticketUrl: events.ticketUrl,
    eventType: events.eventType,
    admissionType: events.admissionType,
    accessibility: events.accessibility,
    safeSpace: events.safeSpace,
    ageRating: events.ageRating,
    program: events.program,
    canceledAt: events.canceledAt,
    artistId: events.artistId,
    artist: artists.name,
    interest: count(eventInterests.eventId),
  }).from(events).innerJoin(artists, eq(events.artistId, artists.id)).leftJoin(eventInterests, eq(eventInterests.eventId, events.id)).where(and(...conditions)).groupBy(events.id, artists.name).orderBy(asc(events.eventDate)).limit(50);
}

export async function listArtistEvents(ownerId: number) {
  const db = await getDb();
  if (!db) return [];
  const artist = await getArtistByOwnerId(ownerId);
  if (!artist) return [];
  return db.select().from(events).where(eq(events.artistId, artist.id)).orderBy(asc(events.eventDate)).limit(50);
}

export async function updateArtistEvent(ownerId: number, eventId: number, input: { name: string; venue: string; city: string; municipalityCode?: string | null; eventDate: Date; description?: string; ticketUrl?: string; eventType?: "show" | "battle" | "cypher" | "cultural_round" | "diy_festival" | "occupation" | "zine_fair" | "workshop" | "listening_party" | "release"; admissionType?: "ticket" | "free" | "contribution"; accessibility?: string; safeSpace?: boolean; ageRating?: string; program?: string }) {
  const db = await getDb();
  if (!db) return null;
  const artist = await getArtistByOwnerId(ownerId);
  if (!artist) return null;
  const { name, venue, city, municipalityCode, eventDate, eventType, admissionType, description, ticketUrl, accessibility, safeSpace, ageRating, program } = input;
  await db.update(events).set({ name, venue, city, municipalityCode: municipalityCode || null, eventDate, eventType, admissionType, description: description || null, ticketUrl: ticketUrl || null, accessibility: accessibility || null, safeSpace, ageRating: ageRating || null, program: program || null, updatedAt: new Date() }).where(and(eq(events.id, eventId), eq(events.artistId, artist.id)));
  const result = await db.select().from(events).where(and(eq(events.id, eventId), eq(events.artistId, artist.id))).limit(1);
  return result[0] ?? null;
}

export async function deleteArtistEvent(ownerId: number, eventId: number) {
  const db = await getDb();
  if (!db) return false;
  const artist = await getArtistByOwnerId(ownerId);
  if (!artist) return false;
  const result = await db.delete(events).where(and(eq(events.id, eventId), eq(events.artistId, artist.id)));
  return Number(result[0]?.affectedRows ?? 0) > 0;
}

export async function cancelArtistEvent(ownerId: number, eventId: number, reason?: string) {
  const db = await getDb();
  if (!db) return false;
  const artist = await getArtistByOwnerId(ownerId);
  if (!artist) return false;
  const result = await db.update(events).set({ canceledAt: new Date(), cancelReason: reason || "Evento cancelado pelo artista", updatedAt: new Date() }).where(and(eq(events.id, eventId), eq(events.artistId, artist.id)));
  if (Number(result[0]?.affectedRows ?? 0) > 0) {
    const interested = await db.select({ userId: eventInterests.userId }).from(eventInterests).where(eq(eventInterests.eventId, eventId));
    if (interested.length) await db.insert(notifications).values(interested.map(row => ({ userId: row.userId, kind: "event" as const, title: "Evento cancelado", body: reason || "Um evento da sua agenda foi cancelado pelo artista.", href: "/eventos" })));
  }
  return Number(result[0]?.affectedRows ?? 0) > 0;
}

export async function writeAuditLog(input: { actorId: number; action: string; targetType: string; targetId?: number; metadata?: Record<string, unknown> }) {
  const db = await getDb();
  if (!db) return null;
  const result = await db.insert(auditLogs).values({ actorId: input.actorId, action: input.action, targetType: input.targetType, targetId: input.targetId ?? null, metadata: input.metadata ? JSON.stringify(input.metadata) : null });
  return Number(result[0].insertId);
}
export async function listAuditLogs() {
  const db = await getDb();
  if (!db) return [];
  return db.select({ id: auditLogs.id, action: auditLogs.action, targetType: auditLogs.targetType, targetId: auditLogs.targetId, metadata: auditLogs.metadata, createdAt: auditLogs.createdAt, actorName: users.name }).from(auditLogs).leftJoin(users, eq(auditLogs.actorId, users.id)).orderBy(desc(auditLogs.createdAt)).limit(50);
}
export async function getCollectivePermission(userId: number, collectiveId: number) {
  const db = await getDb();
  if (!db) return null;
  const owner = await db.select({ id: collectives.id }).from(collectives).where(and(eq(collectives.id, collectiveId), eq(collectives.ownerId, userId))).limit(1);
  if (owner[0]) return "owner" as const;
  const member = await db.select({ permission: collectiveMembers.permission }).from(collectiveMembers).innerJoin(artists, eq(artists.id, collectiveMembers.artistId)).where(and(eq(collectiveMembers.collectiveId, collectiveId), eq(artists.ownerId, userId))).limit(1);
  return member[0]?.permission ?? null;
}
export async function createCollective(ownerId: number, input: { name: string; handle: string; type: "collective" | "label" | "venue" | "media" | "festival"; city: string; bio?: string; manifesto?: string; supportUrl?: string; pixUrl?: string }) {
  const db = await getDb();
  if (!db) return null;
  const result = await db.insert(collectives).values({ ownerId, ...input, bio: input.bio || null, manifesto: input.manifesto || null, supportUrl: input.supportUrl || null, pixUrl: input.pixUrl || null });
  const id = Number(result[0].insertId);
  await writeAuditLog({ actorId: ownerId, action: "collective.created", targetType: "collective", targetId: id, metadata: { name: input.name, city: input.city } });
  return db.select().from(collectives).where(eq(collectives.id, id)).limit(1).then(rows => rows[0] ?? null);
}
export async function listUserCollectives(userId: number) {
  const db = await getDb();
  if (!db) return [];
  const rows = await db.select({ id: collectives.id, name: collectives.name, handle: collectives.handle, type: collectives.type, city: collectives.city, ownerId: collectives.ownerId, memberPermission: collectiveMembers.permission }).from(collectives).leftJoin(collectiveMembers, eq(collectiveMembers.collectiveId, collectives.id)).leftJoin(artists, eq(artists.id, collectiveMembers.artistId)).where(or(eq(collectives.ownerId, userId), eq(artists.ownerId, userId))).orderBy(asc(collectives.name));
  return rows.map(row => ({ id: row.id, name: row.name, handle: row.handle, type: row.type, city: row.city, permission: row.ownerId === userId ? "owner" : row.memberPermission }));
}
export async function addCollectiveMember(ownerId: number, input: { collectiveId: number; artistId: number; permission: "editor" | "agenda" | "member"; memberRole?: string }) {
  const db = await getDb();
  if (!db) return false;
  const collective = await db.select({ id: collectives.id }).from(collectives).where(and(eq(collectives.id, input.collectiveId), eq(collectives.ownerId, ownerId))).limit(1);
  if (!collective[0]) return false;
  await db.insert(collectiveMembers).values({ collectiveId: input.collectiveId, artistId: input.artistId, permission: input.permission, memberRole: input.memberRole || null }).onDuplicateKeyUpdate({ set: { permission: input.permission, memberRole: input.memberRole || null } });
  await writeAuditLog({ actorId: ownerId, action: "collective.member_added", targetType: "collective", targetId: input.collectiveId, metadata: { artistId: input.artistId, permission: input.permission } });
  return true;
}
export async function createCollectiveInvite(ownerId: number, input: { collectiveId: number; permission: "editor" | "agenda" | "member"; email?: string }) {
  const db = await getDb();
  if (!db) return null;
  const collective = await db.select({ id: collectives.id }).from(collectives).where(and(eq(collectives.id, input.collectiveId), eq(collectives.ownerId, ownerId))).limit(1);
  if (!collective[0]) return null;
  const token = randomBytes(32).toString("base64url");
  const tokenHash = createHash("sha256").update(token).digest("hex");
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  await db.insert(collectiveInvites).values({ collectiveId: input.collectiveId, inviterId: ownerId, tokenHash, permission: input.permission, email: input.email || null, expiresAt });
  await writeAuditLog({ actorId: ownerId, action: "collective.invite_created", targetType: "collective", targetId: input.collectiveId, metadata: { permission: input.permission, email: input.email || null } });
  return { token, expiresAt };
}
export async function listPendingCollectiveInvites(userId: number) {
  const db = await getDb();
  if (!db) return [];
  const user = await db.select({ email: users.email }).from(users).where(eq(users.id, userId)).limit(1);
  if (!user[0]?.email) return [];
  return db.select({ id: collectiveInvites.id, collectiveId: collectiveInvites.collectiveId, collectiveName: collectives.name, collectiveHandle: collectives.handle, inviterName: users.name, permission: collectiveInvites.permission, expiresAt: collectiveInvites.expiresAt }).from(collectiveInvites).innerJoin(collectives, eq(collectives.id, collectiveInvites.collectiveId)).innerJoin(users, eq(users.id, collectiveInvites.inviterId)).where(and(eq(collectiveInvites.email, user[0].email), isNull(collectiveInvites.acceptedAt), isNull(collectiveInvites.declinedAt), gte(collectiveInvites.expiresAt, new Date()))).orderBy(desc(collectiveInvites.createdAt));
}
export async function declineCollectiveInvite(userId: number, inviteId: number) {
  const db = await getDb();
  if (!db) return false;
  const user = await db.select({ email: users.email }).from(users).where(eq(users.id, userId)).limit(1);
  if (!user[0]?.email) return false;
  const result = await db.update(collectiveInvites).set({ declinedAt: new Date() }).where(and(eq(collectiveInvites.id, inviteId), eq(collectiveInvites.email, user[0].email), isNull(collectiveInvites.acceptedAt), isNull(collectiveInvites.declinedAt)));
  return Number(result[0]?.affectedRows ?? 0) > 0;
}
export async function acceptPendingCollectiveInvite(userId: number, inviteId: number) {
  const db = await getDb();
  if (!db) return { accepted: false, reason: "DATABASE_UNAVAILABLE" as const };
  const user = await db.select({ email: users.email }).from(users).where(eq(users.id, userId)).limit(1);
  if (!user[0]?.email) return { accepted: false, reason: "EMAIL_REQUIRED" as const };
  const artist = await db.select({ id: artists.id }).from(artists).where(eq(artists.ownerId, userId)).limit(1);
  if (!artist[0]) return { accepted: false, reason: "ARTIST_PROFILE_REQUIRED" as const };

  return db.transaction(async tx => {
    const rows = await tx.select({ id: collectiveInvites.id, collectiveId: collectiveInvites.collectiveId, permission: collectiveInvites.permission }).from(collectiveInvites).where(and(eq(collectiveInvites.id, inviteId), eq(collectiveInvites.email, user[0].email!), isNull(collectiveInvites.acceptedAt), isNull(collectiveInvites.declinedAt), gte(collectiveInvites.expiresAt, new Date()))).limit(1);
    const invite = rows[0];
    if (!invite) return { accepted: false, reason: "INVITE_INVALID" as const };
    const claimed = await tx.update(collectiveInvites).set({ acceptedAt: new Date() }).where(and(eq(collectiveInvites.id, invite.id), eq(collectiveInvites.email, user[0].email!), isNull(collectiveInvites.acceptedAt), isNull(collectiveInvites.declinedAt), gte(collectiveInvites.expiresAt, new Date())));
    if (Number(claimed[0]?.affectedRows ?? 0) !== 1) return { accepted: false, reason: "INVITE_INVALID" as const };
    await tx.insert(collectiveMembers).values({ collectiveId: invite.collectiveId, artistId: artist[0].id, permission: invite.permission }).onDuplicateKeyUpdate({ set: { permission: invite.permission } });
    await tx.insert(auditLogs).values({ actorId: userId, action: "collective.invite_accepted", targetType: "collective", targetId: invite.collectiveId, metadata: JSON.stringify({ permission: invite.permission, source: "pending" }) });
    return { accepted: true as const, collectiveId: invite.collectiveId };
  });
}
export async function previewCollectiveInvite(token: string) {
  const db = await getDb();
  if (!db) return null;
  const tokenHash = createHash("sha256").update(token).digest("hex");
  const rows = await db.select({ collectiveName: collectives.name, collectiveHandle: collectives.handle, inviterName: users.name, permission: collectiveInvites.permission, expiresAt: collectiveInvites.expiresAt }).from(collectiveInvites).innerJoin(collectives, eq(collectives.id, collectiveInvites.collectiveId)).innerJoin(users, eq(users.id, collectiveInvites.inviterId)).where(and(eq(collectiveInvites.tokenHash, tokenHash), isNull(collectiveInvites.acceptedAt), isNull(collectiveInvites.declinedAt), gte(collectiveInvites.expiresAt, new Date()))).limit(1);
  return rows[0] ?? null;
}
export async function acceptCollectiveInvite(userId: number, token: string) {
  const db = await getDb();
  if (!db) return { accepted: false, reason: "DATABASE_UNAVAILABLE" as const };
  const tokenHash = createHash("sha256").update(token).digest("hex");
  const user = await db.select({ email: users.email }).from(users).where(eq(users.id, userId)).limit(1);
  const userEmail = user[0]?.email?.trim().toLowerCase() ?? null;
  const artist = await db.select({ id: artists.id }).from(artists).where(eq(artists.ownerId, userId)).limit(1);
  if (!artist[0]) return { accepted: false, reason: "ARTIST_PROFILE_REQUIRED" as const };

  return db.transaction(async tx => {
    const rows = await tx.select({ id: collectiveInvites.id, collectiveId: collectiveInvites.collectiveId, permission: collectiveInvites.permission, email: collectiveInvites.email }).from(collectiveInvites).where(and(eq(collectiveInvites.tokenHash, tokenHash), isNull(collectiveInvites.acceptedAt), isNull(collectiveInvites.declinedAt), gte(collectiveInvites.expiresAt, new Date()))).limit(1);
    const invite = rows[0];
    if (!invite) return { accepted: false, reason: "INVITE_INVALID" as const };
    if (invite.email && !userEmail) return { accepted: false, reason: "EMAIL_REQUIRED" as const };
    if (invite.email && invite.email.trim().toLowerCase() !== userEmail) return { accepted: false, reason: "INVITE_RECIPIENT_MISMATCH" as const };
    const claimed = await tx.update(collectiveInvites).set({ acceptedAt: new Date() }).where(and(eq(collectiveInvites.id, invite.id), isNull(collectiveInvites.acceptedAt), isNull(collectiveInvites.declinedAt), gte(collectiveInvites.expiresAt, new Date())));
    if (Number(claimed[0]?.affectedRows ?? 0) !== 1) return { accepted: false, reason: "INVITE_INVALID" as const };
    await tx.insert(collectiveMembers).values({ collectiveId: invite.collectiveId, artistId: artist[0].id, permission: invite.permission }).onDuplicateKeyUpdate({ set: { permission: invite.permission } });
    await tx.insert(auditLogs).values({ actorId: userId, action: "collective.invite_accepted", targetType: "collective", targetId: invite.collectiveId, metadata: JSON.stringify({ permission: invite.permission }) });
    return { accepted: true as const, collectiveId: invite.collectiveId };
  });
}
export async function listCollectiveMembers(userId: number, collectiveId: number) {
  const db = await getDb();
  if (!db) return [];
  const owner = await db.select({ id: collectives.id }).from(collectives).where(and(eq(collectives.id, collectiveId), eq(collectives.ownerId, userId))).limit(1);
  if (!owner[0]) return [];
  return db.select({ artistId: artists.id, name: artists.name, handle: artists.handle, permission: collectiveMembers.permission, memberRole: collectiveMembers.memberRole }).from(collectiveMembers).innerJoin(artists, eq(artists.id, collectiveMembers.artistId)).where(eq(collectiveMembers.collectiveId, collectiveId)).orderBy(asc(artists.name));
}
export async function removeCollectiveMember(ownerId: number, input: { collectiveId: number; artistId: number }) {
  const db = await getDb();
  if (!db) return false;
  const collective = await db.select({ id: collectives.id }).from(collectives).where(and(eq(collectives.id, input.collectiveId), eq(collectives.ownerId, ownerId))).limit(1);
  if (!collective[0]) return false;
  const result = await db.delete(collectiveMembers).where(and(eq(collectiveMembers.collectiveId, input.collectiveId), eq(collectiveMembers.artistId, input.artistId)));
  const removed = Number(result[0]?.affectedRows ?? 0) > 0;
  if (removed) await writeAuditLog({ actorId: ownerId, action: "collective.member_removed", targetType: "collective", targetId: input.collectiveId, metadata: { artistId: input.artistId } });
  return removed;
}
export async function updateCollectiveMember(ownerId: number, input: { collectiveId: number; artistId: number; permission: "editor" | "agenda" | "member"; memberRole?: string }) {
  const db = await getDb();
  if (!db) return false;
  const collective = await db.select({ id: collectives.id }).from(collectives).where(and(eq(collectives.id, input.collectiveId), eq(collectives.ownerId, ownerId))).limit(1);
  if (!collective[0]) return false;
  const result = await db.update(collectiveMembers).set({ permission: input.permission, memberRole: input.memberRole || null }).where(and(eq(collectiveMembers.collectiveId, input.collectiveId), eq(collectiveMembers.artistId, input.artistId)));
  if (Number(result[0]?.affectedRows ?? 0) > 0) await writeAuditLog({ actorId: ownerId, action: "collective.member_updated", targetType: "collective", targetId: input.collectiveId, metadata: { artistId: input.artistId, permission: input.permission } });
  return Number(result[0]?.affectedRows ?? 0) > 0;
}
export async function createModerationReport(input: { reporterId: number; targetType: "track" | "artist" | "event" | "collective"; targetId: number; reason: string; details?: string }) {
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");
  const target = input.targetType === "track" ? tracks : input.targetType === "artist" ? artists : input.targetType === "event" ? events : collectives;
  return db.transaction(async tx => {
    const recentReports = await tx.select({ id: moderationReports.id, targetType: moderationReports.targetType, targetId: moderationReports.targetId, reason: moderationReports.reason, status: moderationReports.status, createdAt: moderationReports.createdAt }).from(moderationReports).where(and(eq(moderationReports.reporterId, input.reporterId), gt(moderationReports.createdAt, new Date(Date.now() - 60 * 60 * 1000)))).limit(21);
    if (recentReports.length >= 20) return { rateLimited: true as const };
    const duplicate = recentReports.find(report => report.targetType === input.targetType && report.targetId === input.targetId && report.reason.toLowerCase() === input.reason.toLowerCase() && report.status === "open");
    if (duplicate) return { duplicate: true as const, id: duplicate.id };
    const exists = await tx.select({ id: target.id, ...(input.targetType === "track" ? { status: tracks.moderationStatus, visibility: tracks.visibility, removedAt: tracks.removedAt } : {}) }).from(target).where(eq(target.id, input.targetId)).for("update").limit(1);
    const row = exists[0] as any;
    const reportable = Boolean(row) && (input.targetType !== "track" || (row.status === "published" && row.visibility === "public" && row.removedAt === null));
    if (!reportable) return { missing: true as const };
    const result = await tx.insert(moderationReports).values({ reporterId: input.reporterId, targetType: input.targetType, targetId: input.targetId, reason: input.reason, details: input.details || null });
    return { id: Number(result[0].insertId), missing: false as const };
  });
}
export async function listModerationReports(status?: "open" | "reviewed" | "resolved" | "rejected") {
  const db = await getDb();
  if (!db) return [];
  return db.select({
    id: moderationReports.id,
    targetType: moderationReports.targetType,
    targetId: moderationReports.targetId,
    reason: moderationReports.reason,
    details: moderationReports.details,
    status: moderationReports.status,
    createdAt: moderationReports.createdAt,
    resolvedAt: moderationReports.resolvedAt,
    reporterName: users.name,
  }).from(moderationReports).leftJoin(users, eq(moderationReports.reporterId, users.id)).where(status ? eq(moderationReports.status, status) : undefined).orderBy(asc(moderationReports.createdAt)).limit(100);
}
export async function updateModerationReport(reportId: number, status: "open" | "reviewed" | "resolved" | "rejected") {
  const db = await getDb();
  if (!db) return false;
  const existing = await db.select({ reporterId: moderationReports.reporterId, status: moderationReports.status }).from(moderationReports).where(eq(moderationReports.id, reportId)).limit(1);
  if (!existing[0]) return false;
  const result = await db.update(moderationReports).set({ status, resolvedAt: status === "resolved" || status === "rejected" ? new Date() : null }).where(eq(moderationReports.id, reportId));
  const updated = Number(result[0]?.affectedRows ?? 0) > 0;
  const notice = existing[0].status === status ? null : moderationDecisionNotice(status);
  if (updated && notice) {
    try {
      await db.insert(notifications).values({ userId: existing[0].reporterId, kind: "moderation", title: notice.title, body: notice.body });
    } catch (error) {
      console.warn("[Moderation] Could not notify the report author:", error instanceof Error ? error.message : "unknown error");
    }
  }
  return updated;
}
export async function hideReportedContent(reportId: number) {
  const db = await getDb();
  if (!db) return false;
  const report = await db.select({ targetType: moderationReports.targetType, targetId: moderationReports.targetId }).from(moderationReports).where(eq(moderationReports.id, reportId)).limit(1);
  if (!report[0]) return false;
  let affected = 0;
  if (report[0].targetType === "track") {
    const result = await db.update(tracks).set({ moderationStatus: "takedown", takedownReason: "Ocultada após revisão da comunidade", removedAt: new Date(), updatedAt: new Date() }).where(eq(tracks.id, report[0].targetId));
    affected = Number(result[0]?.affectedRows ?? 0);
  } else if (report[0].targetType === "event") {
    const result = await db.update(events).set({ canceledAt: new Date(), cancelReason: "Evento ocultado após revisão da comunidade", updatedAt: new Date() }).where(eq(events.id, report[0].targetId));
    affected = Number(result[0]?.affectedRows ?? 0);
  }
  if (affected > 0) await updateModerationReport(reportId, "resolved");
  return affected > 0;
}

export async function toggleFollow(userId: number, artistId: number) {
  const db = await getDb();
  if (!db) return false;
  const existing = await db.select().from(follows).where(and(eq(follows.followerId, userId), eq(follows.artistId, artistId))).limit(1);
  if (existing.length) {
    await db.delete(follows).where(and(eq(follows.followerId, userId), eq(follows.artistId, artistId)));
    return false;
  }
  await db.insert(follows).values({ followerId: userId, artistId });
  return true;
}

export async function toggleEventInterest(userId: number, eventId: number) {
  const db = await getDb();
  if (!db) return false;
  const existing = await db.select().from(eventInterests).where(and(eq(eventInterests.userId, userId), eq(eventInterests.eventId, eventId))).limit(1);
  if (existing.length) {
    await db.delete(eventInterests).where(and(eq(eventInterests.userId, userId), eq(eventInterests.eventId, eventId)));
    return false;
  }
  await db.insert(eventInterests).values({ userId, eventId });
  return true;
}

export async function recordTrackPlay(trackId: number, userId?: number) {
  const db = await getDb();
  if (!db) return false;
  const candidates = await db.select({ visibility: tracks.visibility, moderationStatus: tracks.moderationStatus, audioUrl: tracks.audioUrl, releaseDate: tracks.releaseDate }).from(tracks).where(eq(tracks.id, trackId)).limit(1);
  if (!candidates[0] || !isTrackRecordable(candidates[0])) return false;
  if (userId) {
    const recent = await db.select({ id: trackPlays.id }).from(trackPlays).where(and(eq(trackPlays.trackId, trackId), eq(trackPlays.userId, userId), gt(trackPlays.playedAt, new Date(Date.now() - 30 * 1000)))).limit(1);
    if (recent.length) return false;
  }
  await db.insert(trackPlays).values({ trackId, userId: userId ?? null });
  return true;
}

export async function toggleSavedTrack(userId: number, trackId: number) {
  const db = await getDb();
  if (!db) return { saved: false, persisted: false };
  const track = await db.select({ id: tracks.id }).from(tracks).where(eq(tracks.id, trackId)).limit(1);
  if (!track[0]) return { saved: false, persisted: true, missing: true };
  const existing = await db.select().from(savedTracks).where(and(eq(savedTracks.userId, userId), eq(savedTracks.trackId, trackId))).limit(1);
  if (existing.length) {
    await db.delete(savedTracks).where(and(eq(savedTracks.userId, userId), eq(savedTracks.trackId, trackId)));
    return { saved: false, persisted: true };
  }
  await db.insert(savedTracks).values({ userId, trackId });
  return { saved: true, persisted: true };
}

export async function createPlaylist(userId: number, name: string, collaborative: boolean) {
  const db = await getDb();
  if (!db) return null;
  const result = await db.insert(playlists).values({ ownerId: userId, name, collaborative });
  return Number(result[0].insertId);
}

export async function addTrackToPlaylist(userId: number, playlistId: number, trackId: number) {
  const db = await getDb();
  if (!db) return { ok: false as const, reason: "DATABASE" as const };
  const playlist = await db.select({ ownerId: playlists.ownerId, collaborative: playlists.collaborative }).from(playlists).where(eq(playlists.id, playlistId)).limit(1);
  if (!playlist[0]) return { ok: false as const, reason: "NOT_FOUND" as const };
  if (playlist[0].ownerId !== userId && !playlist[0].collaborative) return { ok: false as const, reason: "FORBIDDEN" as const };
  const track = await db.select({ id: tracks.id }).from(tracks).where(eq(tracks.id, trackId)).limit(1);
  if (!track[0]) return { ok: false as const, reason: "TRACK_NOT_FOUND" as const };
  const existing = await db.select().from(playlistTracks).where(and(eq(playlistTracks.playlistId, playlistId), eq(playlistTracks.trackId, trackId))).limit(1);
  if (existing.length) return { ok: true as const, added: false };
  const last = await db.select({ position: playlistTracks.position }).from(playlistTracks).where(eq(playlistTracks.playlistId, playlistId)).orderBy(desc(playlistTracks.position)).limit(1);
  await db.insert(playlistTracks).values({ playlistId, trackId, addedBy: userId, position: (last[0]?.position ?? -1) + 1 });
  await db.update(playlists).set({ updatedAt: new Date() }).where(eq(playlists.id, playlistId));
  return { ok: true as const, added: true };
}

export async function getUserLibrary(userId: number) {
  const db = await getDb();
  if (!db) return null;
  const [followRows, interestRows, playlistRows, savedRows, recentRows] = await Promise.all([
    db.select({ artistId: follows.artistId }).from(follows).where(eq(follows.followerId, userId)),
    db.select({ eventId: eventInterests.eventId }).from(eventInterests).where(eq(eventInterests.userId, userId)),
    db.select({ id: playlists.id, name: playlists.name, collaborative: playlists.collaborative }).from(playlists).where(eq(playlists.ownerId, userId)).orderBy(desc(playlists.updatedAt)),
    db.select({ trackId: savedTracks.trackId }).from(savedTracks).where(eq(savedTracks.userId, userId)),
    db.select({ trackId: trackPlays.trackId }).from(trackPlays).where(eq(trackPlays.userId, userId)).orderBy(desc(trackPlays.playedAt)).limit(20),
  ]);
  const playlistsWithTracks = await Promise.all(playlistRows.map(async playlist => {
    const rows = await db.select({ trackId: playlistTracks.trackId }).from(playlistTracks).where(eq(playlistTracks.playlistId, playlist.id)).orderBy(asc(playlistTracks.position));
    return { ...playlist, trackIds: rows.map(row => row.trackId) };
  }));
  const recentTrackIds = Array.from(new Set(recentRows.map(row => row.trackId)));
  const recentTrackRows = recentTrackIds.length
    ? await db.select({
      id: tracks.id,
      title: tracks.title,
      album: tracks.album,
      artist: artists.name,
      artistId: tracks.artistId,
      genre: tracks.genre,
      city: tracks.city,
      duration: tracks.durationSeconds,
      cover: tracks.coverUrl,
      audioUrl: sql<string>`CASE WHEN ${tracks.sourceType} = 'upload' THEN CONCAT('/api/scene/tracks/', ${tracks.id}, '/audio') ELSE ${tracks.audioUrl} END`,
      sourceType: tracks.sourceType,
      externalUrl: tracks.externalUrl,
      releaseType: tracks.releaseType,
      creditsNote: tracks.creditsNote,
      bookletPages: tracks.bookletPages,
    }).from(tracks).innerJoin(artists, eq(tracks.artistId, artists.id)).where(and(
      inArray(tracks.id, recentTrackIds),
      eq(tracks.moderationStatus, "published"),
      eq(tracks.visibility, "public"),
      isNull(tracks.removedAt),
      or(isNull(tracks.releaseDate), lte(tracks.releaseDate, new Date())),
    ))
    : [];
  const recentTrackById = new Map(recentTrackRows.map(track => [track.id, track]));
  const recentTracks = recentTrackIds.flatMap(id => {
    const track = recentTrackById.get(id);
    return track ? [{ ...track, audioUrl: track.sourceType === "upload" && track.audioUrl ? `/api/scene/tracks/${track.id}/audio` : track.audioUrl }] : [];
  });
  return {
    followedArtistIds: followRows.map(row => row.artistId),
    interestedEventIds: interestRows.map(row => row.eventId),
    savedTrackIds: savedRows.map(row => row.trackId),
    recentTrackIds,
    recentTracks,
    playlists: playlistsWithTracks,
  };
}

/** Durable per-user upload quota. Serialized on the user's row so concurrent app instances cannot overspend.
 * Product defaults: max 120 upload attempts/hour, 500 MiB accepted bytes/day; one-hour and UTC-day windows. */
export async function consumeUploadQuota(userId: number, bytes: number, now = new Date()): Promise<{ allowed: boolean; retryAfterSeconds: number; attemptId?: number }> {
  const db = await getDb();
  if (!db) throw new Error("Upload quota database unavailable");
  const hourAgo = new Date(now.getTime() - 60 * 60 * 1000);
  const staleAttemptCutoff = new Date(now.getTime() - 15 * 60 * 1000);
  const dayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  return db.transaction(async tx => {
    await tx.select({ id: users.id }).from(users).where(eq(users.id, userId)).for("update");
    // Recover durable reservations left pending by a crash/disconnect. Lazy sweep runs on quota traffic.
    await tx.update(auditLogs).set({ action: "upload.failed" }).where(and(eq(auditLogs.actorId, userId), eq(auditLogs.action, "upload.attempt"), lt(auditLogs.createdAt, staleAttemptCutoff)));
    const recent = await tx.select({ total: count() }).from(auditLogs).where(and(eq(auditLogs.actorId, userId), inArray(auditLogs.action, ["upload.attempt", "upload.accepted", "upload.failed"]), gte(auditLogs.createdAt, hourAgo)));
    const daily = await tx.select({ total: sql<number>`COALESCE(SUM(CAST(JSON_UNQUOTE(JSON_EXTRACT(${auditLogs.metadata}, '$.bytes')) AS UNSIGNED)), 0)` }).from(auditLogs).where(and(eq(auditLogs.actorId, userId), inArray(auditLogs.action, ["upload.accepted", "upload.attempt"]), gte(auditLogs.createdAt, dayStart)));
    const dailyBytes = Number(daily[0]?.total ?? 0);
    if (Number(recent[0]?.total ?? 0) >= 120 || dailyBytes + bytes > 500 * 1024 * 1024) return { allowed: false, retryAfterSeconds: 3600 };
    const inserted = await tx.insert(auditLogs).values({ actorId: userId, action: "upload.attempt", targetType: "upload", metadata: JSON.stringify({ bytes }) });
    return { allowed: true, retryAfterSeconds: 0, attemptId: Number(inserted[0].insertId) };
  });
}

/** Finaliza a reserva: somente storage aceito é contabilizado como bytes diários consumidos. */
export async function finalizeUploadQuota(attemptId: number, accepted: boolean): Promise<void> {
  const db = await getDb();
  if (!db) throw new Error("Upload quota database unavailable");
  await db.update(auditLogs).set({ action: accepted ? "upload.accepted" : "upload.failed" }).where(and(eq(auditLogs.id, attemptId), eq(auditLogs.action, "upload.attempt")));
}


export async function createNativeAuthTicket(userId: number, tokenHash: string, expiresAt: Date) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  await db.insert(nativeAuthTickets).values({ userId, tokenHash, expiresAt });
}

export async function consumeNativeAuthTicket(tokenHash: string) {
  const db = await getDb();
  if (!db) return null;
  const now = new Date();
  const [ticket] = await db.select({ userId: nativeAuthTickets.userId }).from(nativeAuthTickets)
    .where(and(eq(nativeAuthTickets.tokenHash, tokenHash), isNull(nativeAuthTickets.usedAt), gt(nativeAuthTickets.expiresAt, now))).limit(1);
  if (!ticket) return null;
  const result = await db.update(nativeAuthTickets).set({ usedAt: now }).where(and(eq(nativeAuthTickets.tokenHash, tokenHash), isNull(nativeAuthTickets.usedAt), gt(nativeAuthTickets.expiresAt, now)));
  if (Number(result[0]?.affectedRows ?? 0) !== 1) return null;
  const [user] = await db.select().from(users).where(eq(users.id, ticket.userId)).limit(1);
  return user ?? null;
}
