import { and, asc, count, countDistinct, desc, eq, gte, inArray, isNotNull, isNull, lte, like, or } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import {
  artists,
  eventTicketLots,
  moderationReports,
  eventInterests,
  events,
  follows,
  InsertUser,
  playlistTracks,
  playlists,
  notifications,
  merchandiseItems,
  savedTracks,
  trackPlays,
  trackCredits,
  tracks,
  mobileOAuthTickets,
  users,
} from "../drizzle/schema";
import { ENV } from "./_core/env";
import { isCENAStoragePath, isPublicTrackState } from "./content-visibility";
import { groupDerivedReleases } from "./releases";

let _db: ReturnType<typeof drizzle> | null = null;

export async function getDb() {
  if (!_db && process.env.DATABASE_URL) {
    try {
      _db = drizzle(process.env.DATABASE_URL);
    } catch (error) {
      console.warn("[Database] Failed to connect:", error);
      _db = null;
    }
  }
  return _db;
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

  if (user.email !== undefined && user.email) {
    values.emailVerifiedAt = new Date();
    updateSet.emailVerifiedAt = new Date();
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

export function isAdultDate(dateOfBirth: string) {
  const parsed = new Date(`${dateOfBirth}T00:00:00.000Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateOfBirth) || Number.isNaN(parsed.getTime())) return false;
  const [year, month, day] = dateOfBirth.split("-").map(Number);
  if (parsed.getUTCFullYear() !== year || parsed.getUTCMonth() + 1 !== month || parsed.getUTCDate() !== day) return false;
  const today = new Date();
  let age = today.getUTCFullYear() - parsed.getUTCFullYear();
  const monthDelta = today.getUTCMonth() - parsed.getUTCMonth();
  if (monthDelta < 0 || (monthDelta === 0 && today.getUTCDate() < parsed.getUTCDate())) age -= 1;
  return age >= 18 && parsed <= today;
}

export async function getUserCompliance(userId: number) {
  const db = await getDb();
  if (!db) return null;
  const result = await db.select({ dateOfBirth: users.dateOfBirth, adultVerifiedAt: users.adultVerifiedAt, email: users.email, emailVerifiedAt: users.emailVerifiedAt }).from(users).where(eq(users.id, userId)).limit(1);
  const row = result[0];
  if (!row) return null;
  return { adultVerified: Boolean(row.dateOfBirth && row.adultVerifiedAt), emailVerified: Boolean(row.email && row.emailVerifiedAt), email: row.email ? `${row.email.slice(0, 2)}***${row.email.slice(row.email.indexOf("@"))}` : null };
}

export async function completeUserCompliance(userId: number, dateOfBirth: string) {
  const db = await getDb();
  if (!db || !isAdultDate(dateOfBirth)) return false;
  await db.update(users).set({ dateOfBirth, adultVerifiedAt: new Date(), updatedAt: new Date() }).where(eq(users.id, userId));
  return true;
}

export async function createMobileOAuthTransaction(input: { stateId: string; appState: string; appStateHash: string; redirectUri: string; expiresAt: Date }) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  await db.insert(mobileOAuthTickets).values(input);
}

export async function completeMobileOAuthTransaction(input: { stateId: string; ticketHash: string; openId: string }) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const rows = await db.select().from(mobileOAuthTickets).where(and(eq(mobileOAuthTickets.stateId, input.stateId), isNull(mobileOAuthTickets.usedAt))).limit(1);
  const row = rows[0];
  if (!row || row.expiresAt.getTime() <= Date.now()) return null;
  await db.update(mobileOAuthTickets).set({ ticketHash: input.ticketHash, openId: input.openId }).where(eq(mobileOAuthTickets.id, row.id));
  return row;
}

export async function consumeMobileOAuthTicket(input: { ticketHash: string; appStateHash: string }) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const rows = await db.select().from(mobileOAuthTickets).where(and(eq(mobileOAuthTickets.ticketHash, input.ticketHash), eq(mobileOAuthTickets.appStateHash, input.appStateHash), isNull(mobileOAuthTickets.usedAt))).limit(1);
  const row = rows[0];
  if (!row || !row.openId || row.expiresAt.getTime() <= Date.now()) return null;
  const result = await db.update(mobileOAuthTickets).set({ usedAt: new Date() }).where(and(eq(mobileOAuthTickets.id, row.id), isNull(mobileOAuthTickets.usedAt)));
  if (Number(result[0]?.affectedRows ?? 0) !== 1) return null;
  return row;
}

export async function setAccountType(userId: number, accountType: "listener" | "artist") {
  const db = await getDb();
  if (!db) return false;
  await db.update(users).set({ accountType, updatedAt: new Date() }).where(eq(users.id, userId));
  return true;
}

export async function updateListenerProfile(userId: number, input: { city: string; favoriteGenres?: string; publicBio?: string }) {
  const db = await getDb();
  if (!db) return false;
  await db.update(users).set({ city: input.city, favoriteGenres: input.favoriteGenres || null, publicBio: input.publicBio || null, updatedAt: new Date() }).where(eq(users.id, userId));
  return true;
}

export async function getArtistByOwnerId(ownerId: number) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(artists).where(and(eq(artists.ownerId, ownerId), isNull(artists.deletedAt))).limit(1);
  return result[0];
}

async function getArtistRecordByOwnerId(ownerId: number) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(artists).where(eq(artists.ownerId, ownerId)).limit(1);
  return result[0];
}

export async function createArtistProfile(ownerId: number, input: { name: string; handle: string; city: string; genre?: string; bio?: string; profileType?: "solo" | "band" | "mc" | "producer" | "dj" | "collective" | "label" | "venue" | "bar" | "zine" | "cultural_space" | "festival" | "media" | "record_store" | "organizer" | "other"; manifesto?: string; supportUrl?: string; pixUrl?: string; merchUrl?: string }) {
  const db = await getDb();
  if (!db) return null;
  const existing = await getArtistRecordByOwnerId(ownerId);
  if (existing?.deletedAt) throw new Error("ARTIST_PROFILE_DELETED");
  if (existing) return existing;
  const result = await db.insert(artists).values({ ownerId, name: input.name, handle: input.handle, city: input.city, genre: input.genre || null, bio: input.bio || null, profileType: input.profileType || "solo", manifesto: input.manifesto || null, supportUrl: input.supportUrl || null, pixUrl: input.pixUrl || null, merchUrl: input.merchUrl || null });
  const created = await db.select().from(artists).where(eq(artists.id, Number(result[0].insertId))).limit(1);
  return created[0] ?? null;
}

export async function updateArtistProfile(ownerId: number, input: { name: string; handle: string; city: string; genre?: string; bio?: string; profileType?: "solo" | "band" | "mc" | "producer" | "dj" | "collective" | "label" | "venue" | "bar" | "zine" | "cultural_space" | "festival" | "media" | "record_store" | "organizer" | "other"; manifesto?: string; avatarUrl?: string; coverUrl?: string; instagramUrl?: string; bandcampUrl?: string; supportUrl?: string; pixUrl?: string; merchUrl?: string }) {
  const db = await getDb();
  if (!db) return null;
  const existing = await getArtistByOwnerId(ownerId);
  if (!existing) return null;
  await db.update(artists).set({ ...input, genre: input.genre || null, bio: input.bio || null, manifesto: input.manifesto || null, avatarUrl: input.avatarUrl || null, coverUrl: input.coverUrl || null, instagramUrl: input.instagramUrl || null, bandcampUrl: input.bandcampUrl || null, supportUrl: input.supportUrl || null, pixUrl: input.pixUrl || null, merchUrl: input.merchUrl || null, updatedAt: new Date() }).where(eq(artists.ownerId, ownerId));
  return getArtistByOwnerId(ownerId);
}

export async function deleteArtistProfile(ownerId: number) {
  const db = await getDb();
  if (!db) return false;
  const artist = await getArtistRecordByOwnerId(ownerId);
  if (!artist || artist.deletedAt) return false;
  const now = new Date();
  await db.update(artists).set({ deletedAt: now, hiddenAt: now, updatedAt: now }).where(eq(artists.id, artist.id));
  await db.update(users).set({ accountType: "listener", updatedAt: now }).where(eq(users.id, ownerId));
  return true;
}

export async function getArtistStats(ownerId: number) {
  const db = await getDb();
  if (!db) return null;
  const artist = await getArtistByOwnerId(ownerId);
  if (!artist) return null;
  const cutoff = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const [playRows, recentPlayRows, listenerRows, listenerCityRows, followerRows, eventRows, topTracks] = await Promise.all([
    db.select({ total: count(trackPlays.id) }).from(trackPlays).innerJoin(tracks, eq(trackPlays.trackId, tracks.id)).where(and(eq(tracks.artistId, artist.id), eq(tracks.visibility, "public"), eq(tracks.moderationStatus, "published"), or(isNull(tracks.releaseDate), lte(tracks.releaseDate, new Date())))),
    db.select({ total: count(trackPlays.id) }).from(trackPlays).innerJoin(tracks, eq(trackPlays.trackId, tracks.id)).where(and(eq(tracks.artistId, artist.id), eq(tracks.visibility, "public"), eq(tracks.moderationStatus, "published"), or(isNull(tracks.releaseDate), lte(tracks.releaseDate, new Date())), gte(trackPlays.playedAt, cutoff))),
    db.select({ total: countDistinct(trackPlays.userId) }).from(trackPlays).innerJoin(tracks, eq(trackPlays.trackId, tracks.id)).where(and(eq(tracks.artistId, artist.id), eq(tracks.visibility, "public"), eq(tracks.moderationStatus, "published"), or(isNull(tracks.releaseDate), lte(tracks.releaseDate, new Date())), isNotNull(trackPlays.userId))),
    db.select({ city: users.city, listeners: countDistinct(trackPlays.userId) }).from(trackPlays).innerJoin(tracks, eq(trackPlays.trackId, tracks.id)).innerJoin(users, eq(trackPlays.userId, users.id)).where(and(eq(tracks.artistId, artist.id), eq(tracks.visibility, "public"), eq(tracks.moderationStatus, "published"), or(isNull(tracks.releaseDate), lte(tracks.releaseDate, new Date())), isNotNull(trackPlays.userId), isNotNull(users.city))).groupBy(users.city),
    db.select({ total: count(follows.artistId) }).from(follows).where(eq(follows.artistId, artist.id)),
    db.select({ id: events.id, name: events.name, interest: count(eventInterests.eventId) }).from(events).leftJoin(eventInterests, eq(eventInterests.eventId, events.id)).where(and(eq(events.artistId, artist.id), isNull(events.canceledAt), isNull(events.hiddenAt))).groupBy(events.id, events.name).orderBy(desc(events.eventDate)).limit(10),
    db.select({ id: tracks.id, title: tracks.title, plays: count(trackPlays.id) }).from(tracks).leftJoin(trackPlays, eq(trackPlays.trackId, tracks.id)).where(and(eq(tracks.artistId, artist.id), eq(tracks.visibility, "public"), eq(tracks.moderationStatus, "published"), or(isNull(tracks.releaseDate), lte(tracks.releaseDate, new Date())))).groupBy(tracks.id, tracks.title).orderBy(desc(count(trackPlays.id))).limit(5),
  ]);
  return {
    plays: Number(playRows[0]?.total ?? 0),
    playsLast30Days: Number(recentPlayRows[0]?.total ?? 0),
    uniqueListeners: Number(listenerRows[0]?.total ?? 0),
    listenerCities: listenerCityRows.filter(row => Number(row.listeners ?? 0) >= 5).map(row => ({ city: row.city, listeners: Number(row.listeners ?? 0) })),
    followers: Number(followerRows[0]?.total ?? 0),
    events: eventRows.map(event => ({ ...event, interest: Number(event.interest ?? 0) })),
    topTracks: topTracks.map(track => ({ ...track, plays: Number(track.plays ?? 0) })),
  };
}

export async function getTrackDetail(trackId: number) {
  const db = await getDb();
  if (!db) return null;
  const result = await db.select({ id: tracks.id, title: tracks.title, artistId: tracks.artistId, artist: artists.name, handle: artists.handle, genre: tracks.genre, city: tracks.city, album: tracks.album, duration: tracks.durationSeconds, cover: tracks.coverUrl, audioUrl: tracks.audioUrl, description: tracks.description, releaseType: tracks.releaseType, creditsNote: tracks.creditsNote, lyrics: tracks.lyrics }).from(tracks).innerJoin(artists, eq(tracks.artistId, artists.id)).where(and(eq(tracks.id, trackId), eq(tracks.visibility, "public"), eq(tracks.moderationStatus, "published"), or(isNull(tracks.releaseDate), lte(tracks.releaseDate, new Date())), isNull(artists.hiddenAt), isNull(artists.deletedAt))).limit(1);
  return result[0] ?? null;
}

export async function getEventDetail(eventId: number) {
  const db = await getDb();
  if (!db) return null;
  const result = await db.select({ id: events.id, title: events.name, place: events.venue, city: events.city, eventDate: events.eventDate, description: events.description, eventType: events.eventType, admissionType: events.admissionType, accessibility: events.accessibility, safeSpace: events.safeSpace, ageRating: events.ageRating, program: events.program, canceledAt: events.canceledAt, cancelReason: events.cancelReason, ticketUrl: events.ticketUrl, artistId: events.artistId, artist: artists.name, handle: artists.handle, interest: count(eventInterests.eventId) }).from(events).innerJoin(artists, eq(events.artistId, artists.id)).leftJoin(eventInterests, eq(eventInterests.eventId, events.id)).where(and(eq(events.id, eventId), isNull(events.hiddenAt), isNull(artists.hiddenAt), isNull(artists.deletedAt))).groupBy(events.id, artists.name, artists.handle).limit(1);
  return result[0] ?? null;
}

export async function getArtistDetailByHandle(handle: string) {
  const db = await getDb();
  if (!db) return null;
  const normalized = handle.startsWith("@") ? handle : `@${handle}`;
  const artistRows = await db.select().from(artists).where(and(or(eq(artists.handle, normalized), eq(artists.handle, handle)), isNull(artists.hiddenAt), isNull(artists.deletedAt))).limit(1);
  const artist = artistRows[0];
  if (!artist) return null;
  const [artistTracks, artistEvents] = await Promise.all([
    db.select({ id: tracks.id, title: tracks.title, artistId: tracks.artistId, artist: artists.name, handle: artists.handle, genre: tracks.genre, city: tracks.city, album: tracks.album, duration: tracks.durationSeconds, cover: tracks.coverUrl, coverUrl: tracks.coverUrl, audioUrl: tracks.audioUrl, description: tracks.description, releaseType: tracks.releaseType, creditsNote: tracks.creditsNote, createdAt: tracks.createdAt }).from(tracks).innerJoin(artists, eq(tracks.artistId, artists.id)).where(and(eq(tracks.artistId, artist.id), eq(tracks.visibility, "public"), eq(tracks.moderationStatus, "published"), or(isNull(tracks.releaseDate), lte(tracks.releaseDate, new Date())), isNull(artists.hiddenAt), isNull(artists.deletedAt))).orderBy(desc(tracks.createdAt)).limit(100),
    db.select({ id: events.id, title: events.name, place: events.venue, city: events.city, eventDate: events.eventDate, description: events.description, ticketUrl: events.ticketUrl, eventType: events.eventType, admissionType: events.admissionType, accessibility: events.accessibility, safeSpace: events.safeSpace, ageRating: events.ageRating, program: events.program, canceledAt: events.canceledAt, cancelReason: events.cancelReason, artistId: events.artistId, artist: artists.name, handle: artists.handle }).from(events).innerJoin(artists, eq(events.artistId, artists.id)).where(and(eq(events.artistId, artist.id), isNull(events.hiddenAt), isNull(events.canceledAt), isNull(artists.hiddenAt), isNull(artists.deletedAt), gte(events.eventDate, new Date(Date.now() - 24 * 60 * 60 * 1000)))).orderBy(asc(events.eventDate)).limit(100),
  ]);
  return { artist: { ...artist, image: artist.avatarUrl ?? null, followers: "—" }, tracks: artistTracks, releases: groupDerivedReleases(artistTracks), events: artistEvents };
}

export async function listEventTicketLots(eventId: number) {
  const db = await getDb();
  if (!db) return [];
  const visible = await db.select({ id: events.id }).from(events).innerJoin(artists, eq(events.artistId, artists.id)).where(and(eq(events.id, eventId), isNull(events.hiddenAt), isNull(artists.hiddenAt), isNull(artists.deletedAt), isNull(events.canceledAt))).limit(1);
  if (!visible.length) return [];
  return db.select({ id: eventTicketLots.id, eventId: eventTicketLots.eventId, name: eventTicketLots.name, price: eventTicketLots.price, quantityAvailable: eventTicketLots.quantityAvailable, pixKey: eventTicketLots.pixKey }).from(eventTicketLots).where(and(eq(eventTicketLots.eventId, eventId), gte(eventTicketLots.quantityAvailable, 1))).orderBy(asc(eventTicketLots.price));
}

export async function listArtistMerchandise(artistId: number) {
  const db = await getDb();
  if (!db) return [];
  const visible = await db.select({ id: artists.id }).from(artists).where(and(eq(artists.id, artistId), isNull(artists.hiddenAt), isNull(artists.deletedAt))).limit(1);
  if (!visible.length) return [];
  return db.select({ id: merchandiseItems.id, artistId: merchandiseItems.artistId, title: merchandiseItems.title, description: merchandiseItems.description, price: merchandiseItems.price, stock: merchandiseItems.stock, externalUrl: merchandiseItems.externalUrl }).from(merchandiseItems).where(and(eq(merchandiseItems.artistId, artistId), gte(merchandiseItems.stock, 1))).orderBy(asc(merchandiseItems.title));
}

export async function findArtists(searchTerm?: string, city?: string) {
  const db = await getDb();
  if (!db) return [];
  const conditions = [];
  if (searchTerm) {
    const pattern = `%${searchTerm}%`;
    conditions.push(or(like(artists.name, pattern), like(artists.handle, pattern), like(artists.genre, pattern), like(artists.city, pattern)));
  }
  if (city) conditions.push(eq(artists.city, city));
  conditions.push(isNull(artists.hiddenAt), isNull(artists.deletedAt));
  return db.select().from(artists).where(and(...conditions)).orderBy(asc(artists.name)).limit(50);
}

export async function findTracks(searchTerm?: string, genre?: string, city?: string) {
  const db = await getDb();
  if (!db) return [];
  const conditions = [];
  if (searchTerm) {
    const pattern = `%${searchTerm}%`;
    conditions.push(or(like(tracks.title, pattern), like(tracks.album, pattern), like(tracks.genre, pattern), like(tracks.city, pattern), like(artists.name, pattern), like(artists.handle, pattern)));
  }
  if (genre && genre !== "Tudo") conditions.push(eq(tracks.genre, genre));
  if (city) conditions.push(eq(tracks.city, city));
  return db.select({
    id: tracks.id,
    title: tracks.title,
    artistId: tracks.artistId,
    genre: tracks.genre,
    city: tracks.city,
    album: tracks.album,
    description: tracks.description,
    releaseType: tracks.releaseType,
    creditsNote: tracks.creditsNote,
    lyrics: tracks.lyrics,
    duration: tracks.durationSeconds,
    cover: tracks.coverUrl,
    audioUrl: tracks.audioUrl,
    artist: artists.name,
  }).from(tracks).innerJoin(artists, eq(tracks.artistId, artists.id)).where(and(eq(tracks.visibility, "public"), eq(tracks.moderationStatus, "published"), or(isNull(tracks.releaseDate), lte(tracks.releaseDate, new Date())), isNull(artists.hiddenAt), isNull(artists.deletedAt), ...(conditions.length ? conditions : []))).orderBy(desc(tracks.createdAt)).limit(50);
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
  const result = await db.update(tracks).set({ moderationStatus: "takedown", takedownReason: reason || "Removida pelo artista", removedAt: new Date(), updatedAt: new Date() }).where(and(eq(tracks.id, trackId), eq(tracks.artistId, artist.id), eq(tracks.visibility, "public"), eq(tracks.moderationStatus, "published"), or(isNull(tracks.releaseDate), lte(tracks.releaseDate, new Date()))));
  if (Number(result[0]?.affectedRows ?? 0) > 0) {
    await db.insert(notifications).values({ userId: artist.ownerId, kind: "moderation", title: "Faixa removida da publicação", body: reason || "A faixa foi retirada do ar e não aparece mais na descoberta pública.", href: "/perfil" });
  }
  return Number(result[0]?.affectedRows ?? 0) > 0;
}

export async function listEvents(city?: string, filters: { eventType?: "show" | "battle" | "cypher" | "cultural_round" | "diy_festival" | "occupation" | "zine_fair" | "workshop" | "listening_party" | "release"; from?: Date; to?: Date } = {}) {
  const db = await getDb();
  if (!db) return [];
  const conditions = [gte(events.eventDate, new Date()), isNull(events.canceledAt), isNull(events.hiddenAt), isNull(artists.hiddenAt), isNull(artists.deletedAt)];
  if (city) conditions.push(eq(events.city, city));
  if (filters.eventType) conditions.push(eq(events.eventType, filters.eventType));
  if (filters.from) conditions.push(gte(events.eventDate, filters.from));
  if (filters.to) conditions.push(lte(events.eventDate, filters.to));
  return db.select({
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
    artist: artists.name,
    interest: count(eventInterests.eventId),
  }).from(events).innerJoin(artists, eq(events.artistId, artists.id)).leftJoin(eventInterests, eq(eventInterests.eventId, events.id)).where(and(...conditions)).groupBy(events.id, artists.name).orderBy(asc(events.eventDate)).limit(50);
}

export async function listArtistEvents(ownerId: number) {
  const db = await getDb();
  if (!db) return [];
  const artist = await getArtistByOwnerId(ownerId);
  if (!artist) return [];
  return db.select({ id: events.id, artistId: events.artistId, name: events.name, venue: events.venue, city: events.city, eventType: events.eventType, admissionType: events.admissionType, eventDate: events.eventDate, description: events.description, program: events.program, accessibility: events.accessibility, safeSpace: events.safeSpace, ageRating: events.ageRating, ticketUrl: events.ticketUrl, canceledAt: events.canceledAt, cancelReason: events.cancelReason, interest: count(eventInterests.eventId) }).from(events).leftJoin(eventInterests, eq(eventInterests.eventId, events.id)).where(eq(events.artistId, artist.id)).groupBy(events.id).orderBy(asc(events.eventDate)).limit(50);
}

export async function listArtistTracks(ownerId: number) {
  const db = await getDb();
  if (!db) return [];
  const artist = await getArtistByOwnerId(ownerId);
  if (!artist) return [];
  return db.select({ id: tracks.id, title: tracks.title, album: tracks.album, genre: tracks.genre, city: tracks.city, description: tracks.description, releaseType: tracks.releaseType, visibility: tracks.visibility, releaseDate: tracks.releaseDate, creditsNote: tracks.creditsNote, lyrics: tracks.lyrics, coverUrl: tracks.coverUrl, audioUrl: tracks.audioUrl, durationSeconds: tracks.durationSeconds, moderationStatus: tracks.moderationStatus, takedownReason: tracks.takedownReason, removedAt: tracks.removedAt, createdAt: tracks.createdAt, updatedAt: tracks.updatedAt }).from(tracks).where(eq(tracks.artistId, artist.id)).orderBy(desc(tracks.createdAt)).limit(100);
}

export async function isPublicCENAStorageAsset(path: string): Promise<boolean | null> {
  if (!isCENAStoragePath(path)) return null;
  const db = await getDb();
  if (!db) return false;
  const publicPath = `/manus-storage/${path}`;
  const artistRows = await db.select({ deletedAt: artists.deletedAt }).from(artists).where(or(eq(artists.avatarUrl, publicPath), eq(artists.coverUrl, publicPath))).limit(1);
  if (artistRows.length) return !artistRows[0].deletedAt;
  const trackRows = await db.select({ visibility: tracks.visibility, moderationStatus: tracks.moderationStatus, releaseDate: tracks.releaseDate, artistDeletedAt: artists.deletedAt }).from(tracks).innerJoin(artists, eq(tracks.artistId, artists.id)).where(or(eq(tracks.audioUrl, publicPath), eq(tracks.coverUrl, publicPath), like(tracks.bookletPages, `%${publicPath}%`))).limit(20);
  if (!trackRows.length) return null;
  return trackRows.every(track => isPublicTrackState(track));
}

export async function listArtistReleases(ownerId: number) {
  const rows = await listArtistTracks(ownerId);
  return groupDerivedReleases(rows);
}

export async function updateArtistTrack(ownerId: number, trackId: number, input: { title: string; album?: string; genre?: string; city: string; description?: string; releaseType: "single" | "ep" | "album" | "demo" | "live" | "split" | "compilation"; creditsNote?: string; lyrics?: string; coverUrl?: string; visibility: "public" | "private"; releaseDate?: Date | null }) {
  const db = await getDb();
  if (!db) return null;
  const artist = await getArtistByOwnerId(ownerId);
  if (!artist) return null;
  await db.update(tracks).set({ ...input, album: input.album || null, genre: input.genre || null, description: input.description || null, creditsNote: input.creditsNote || null, lyrics: input.lyrics || null, coverUrl: input.coverUrl || null, releaseDate: input.releaseDate || null, updatedAt: new Date() }).where(and(eq(tracks.id, trackId), eq(tracks.artistId, artist.id)));
  const result = await db.select().from(tracks).where(and(eq(tracks.id, trackId), eq(tracks.artistId, artist.id))).limit(1);
  return result[0] ?? null;
}

export async function listOwnedMerchandise(ownerId: number) {
  const db = await getDb();
  if (!db) return [];
  const artist = await getArtistByOwnerId(ownerId);
  if (!artist) return [];
  return db.select({ id: merchandiseItems.id, artistId: merchandiseItems.artistId, title: merchandiseItems.title, description: merchandiseItems.description, price: merchandiseItems.price, stock: merchandiseItems.stock, externalUrl: merchandiseItems.externalUrl, createdAt: merchandiseItems.createdAt, updatedAt: merchandiseItems.updatedAt }).from(merchandiseItems).where(eq(merchandiseItems.artistId, artist.id)).orderBy(asc(merchandiseItems.title)).limit(100);
}

export async function createArtistMerchandise(ownerId: number, input: { title: string; description?: string; price: string; stock: number; externalUrl?: string }) {
  const db = await getDb();
  if (!db) return null;
  const artist = await getArtistByOwnerId(ownerId);
  if (!artist) return null;
  const result = await db.insert(merchandiseItems).values({ artistId: artist.id, title: input.title, description: input.description || null, price: input.price.replace(",", "."), stock: input.stock, externalUrl: input.externalUrl || null });
  const created = await db.select({ id: merchandiseItems.id, artistId: merchandiseItems.artistId, title: merchandiseItems.title, description: merchandiseItems.description, price: merchandiseItems.price, stock: merchandiseItems.stock, externalUrl: merchandiseItems.externalUrl, createdAt: merchandiseItems.createdAt, updatedAt: merchandiseItems.updatedAt }).from(merchandiseItems).where(and(eq(merchandiseItems.id, Number(result[0].insertId)), eq(merchandiseItems.artistId, artist.id))).limit(1);
  return created[0] ?? null;
}

export async function updateArtistMerchandise(ownerId: number, itemId: number, input: { title: string; description?: string; price: string; stock: number; externalUrl?: string }) {
  const db = await getDb();
  if (!db) return null;
  const artist = await getArtistByOwnerId(ownerId);
  if (!artist) return null;
  await db.update(merchandiseItems).set({ title: input.title, description: input.description || null, price: input.price.replace(",", "."), stock: input.stock, externalUrl: input.externalUrl || null, updatedAt: new Date() }).where(and(eq(merchandiseItems.id, itemId), eq(merchandiseItems.artistId, artist.id)));
  const updated = await db.select({ id: merchandiseItems.id, artistId: merchandiseItems.artistId, title: merchandiseItems.title, description: merchandiseItems.description, price: merchandiseItems.price, stock: merchandiseItems.stock, externalUrl: merchandiseItems.externalUrl, createdAt: merchandiseItems.createdAt, updatedAt: merchandiseItems.updatedAt }).from(merchandiseItems).where(and(eq(merchandiseItems.id, itemId), eq(merchandiseItems.artistId, artist.id))).limit(1);
  return updated[0] ?? null;
}

export async function deleteArtistMerchandise(ownerId: number, itemId: number) {
  const db = await getDb();
  if (!db) return false;
  const artist = await getArtistByOwnerId(ownerId);
  if (!artist) return false;
  const result = await db.delete(merchandiseItems).where(and(eq(merchandiseItems.id, itemId), eq(merchandiseItems.artistId, artist.id)));
  return Number(result[0]?.affectedRows ?? 0) > 0;
}

export async function updateArtistEvent(ownerId: number, eventId: number, input: { name: string; venue: string; city: string; eventDate: Date; description?: string; ticketUrl?: string; eventType?: "show" | "battle" | "cypher" | "cultural_round" | "diy_festival" | "occupation" | "zine_fair" | "workshop" | "listening_party" | "release"; admissionType?: "ticket" | "free" | "contribution"; accessibility?: string; safeSpace?: boolean; ageRating?: string; program?: string }) {
  const db = await getDb();
  if (!db) return null;
  const artist = await getArtistByOwnerId(ownerId);
  if (!artist) return null;
  const { name, venue, city, eventDate, eventType, admissionType, description, ticketUrl, accessibility, safeSpace, ageRating, program } = input;
  await db.update(events).set({ name, venue, city, eventDate, eventType, admissionType, description: description || null, ticketUrl: ticketUrl || null, accessibility: accessibility || null, safeSpace, ageRating: ageRating || null, program: program || null, updatedAt: new Date() }).where(and(eq(events.id, eventId), eq(events.artistId, artist.id)));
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

export async function createModerationReport(input: { reporterId: number; targetType: "track" | "artist" | "event" | "collective"; targetId: number; reason: string; details?: string }) {
  const db = await getDb();
  if (!db) return null;
  const result = await db.insert(moderationReports).values({ reporterId: input.reporterId, targetType: input.targetType, targetId: input.targetId, reason: input.reason, details: input.details || null });
  return Number(result[0].insertId);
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
  const visible = await db.select({ id: events.id }).from(events).innerJoin(artists, eq(events.artistId, artists.id)).where(and(eq(events.id, eventId), isNull(events.hiddenAt), isNull(events.canceledAt), isNull(artists.hiddenAt), isNull(artists.deletedAt))).limit(1);
  if (!visible.length) return false;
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
  const trackRows = await db.select({ visibility: tracks.visibility, moderationStatus: tracks.moderationStatus, releaseDate: tracks.releaseDate, artistDeletedAt: artists.deletedAt }).from(tracks).innerJoin(artists, eq(tracks.artistId, artists.id)).where(eq(tracks.id, trackId)).limit(1);
  if (!trackRows[0] || !isPublicTrackState(trackRows[0])) return false;
  if (userId) {
    const recent = await db.select({ id: trackPlays.id }).from(trackPlays).where(and(eq(trackPlays.trackId, trackId), eq(trackPlays.userId, userId), gte(trackPlays.playedAt, new Date(Date.now() - 30_000)))).limit(1);
    if (recent.length) return false;
  }
  await db.insert(trackPlays).values({ trackId, userId: userId ?? null });
  return true;
}

export async function toggleSavedTrack(userId: number, trackId: number) {
  const db = await getDb();
  if (!db) return { saved: false, persisted: false };
  const track = await db.select({ id: tracks.id, visibility: tracks.visibility, moderationStatus: tracks.moderationStatus, releaseDate: tracks.releaseDate, artistDeletedAt: artists.deletedAt }).from(tracks).innerJoin(artists, eq(tracks.artistId, artists.id)).where(eq(tracks.id, trackId)).limit(1);
  if (!track[0]) return { saved: false, persisted: true, missing: true };
  if (!isPublicTrackState(track[0])) return { saved: false, persisted: true, unavailable: true };
  const existing = await db.select().from(savedTracks).where(and(eq(savedTracks.userId, userId), eq(savedTracks.trackId, trackId))).limit(1);
  if (existing.length) {
    await db.delete(savedTracks).where(and(eq(savedTracks.userId, userId), eq(savedTracks.trackId, trackId)));
    return { saved: false, persisted: true };
  }
  await db.insert(savedTracks).values({ userId, trackId });
  return { saved: true, persisted: true };
}

export async function setSavedTrack(userId: number, trackId: number, saved: boolean) {
  const db = await getDb();
  if (!db) return { saved: false, persisted: false };
  const track = await db.select({ id: tracks.id, visibility: tracks.visibility, moderationStatus: tracks.moderationStatus, releaseDate: tracks.releaseDate, artistDeletedAt: artists.deletedAt }).from(tracks).innerJoin(artists, eq(tracks.artistId, artists.id)).where(eq(tracks.id, trackId)).limit(1);
  if (!track[0] || !isPublicTrackState(track[0])) return { saved: false, persisted: true, unavailable: true };
  const existing = await db.select({ trackId: savedTracks.trackId }).from(savedTracks).where(and(eq(savedTracks.userId, userId), eq(savedTracks.trackId, trackId))).limit(1);
  if (saved && !existing.length) await db.insert(savedTracks).values({ userId, trackId });
  if (!saved && existing.length) await db.delete(savedTracks).where(and(eq(savedTracks.userId, userId), eq(savedTracks.trackId, trackId)));
  return { saved, persisted: true };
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
  const track = await db.select({ id: tracks.id, visibility: tracks.visibility, moderationStatus: tracks.moderationStatus, releaseDate: tracks.releaseDate, artistDeletedAt: artists.deletedAt }).from(tracks).innerJoin(artists, eq(tracks.artistId, artists.id)).where(eq(tracks.id, trackId)).limit(1);
  if (!track[0]) return { ok: false as const, reason: "TRACK_NOT_FOUND" as const };
  if (!isPublicTrackState(track[0])) return { ok: false as const, reason: "TRACK_NOT_PUBLIC" as const };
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
  const [followRows, interestRows, playlistRows, savedRows, recentRows, savedTrackRows] = await Promise.all([
    db.select({ artistId: follows.artistId }).from(follows).where(eq(follows.followerId, userId)),
    db.select({ eventId: eventInterests.eventId }).from(eventInterests).where(eq(eventInterests.userId, userId)),
    db.select({ id: playlists.id, name: playlists.name, collaborative: playlists.collaborative }).from(playlists).where(eq(playlists.ownerId, userId)).orderBy(desc(playlists.updatedAt)),
    db.select({ trackId: savedTracks.trackId }).from(savedTracks).where(eq(savedTracks.userId, userId)),
    db.select({ trackId: trackPlays.trackId }).from(trackPlays).where(eq(trackPlays.userId, userId)).orderBy(desc(trackPlays.playedAt)).limit(20),
    db.select({ id: tracks.id, title: tracks.title, artist: artists.name, artistId: tracks.artistId, genre: tracks.genre, city: tracks.city, duration: tracks.durationSeconds, cover: tracks.coverUrl, audioUrl: tracks.audioUrl, releaseType: tracks.releaseType }).from(savedTracks).innerJoin(tracks, eq(savedTracks.trackId, tracks.id)).innerJoin(artists, eq(tracks.artistId, artists.id)).where(eq(savedTracks.userId, userId)).orderBy(desc(savedTracks.createdAt)),
  ]);
  const playlistsWithTracks = await Promise.all(playlistRows.map(async playlist => {
    const rows = await db.select({ trackId: playlistTracks.trackId, addedBy: playlistTracks.addedBy, addedByName: users.name }).from(playlistTracks).leftJoin(users, eq(playlistTracks.addedBy, users.id)).where(eq(playlistTracks.playlistId, playlist.id)).orderBy(asc(playlistTracks.position));
    return { ...playlist, trackIds: rows.map(row => row.trackId), trackAttributions: rows.map(row => ({ trackId: row.trackId, addedBy: row.addedBy, addedByName: row.addedByName })) };
  }));
  return {
    followedArtistIds: followRows.map(row => row.artistId),
    interestedEventIds: interestRows.map(row => row.eventId),
    savedTrackIds: savedRows.map(row => row.trackId),
    savedTracks: savedTrackRows,
    recentTrackIds: Array.from(new Set(recentRows.map(row => row.trackId))),
    playlists: playlistsWithTracks,
  };
}

export async function getUserHistory(userId: number, limit = 50) {
  const db = await getDb();
  if (!db) return [];
  const rows = await db.select({ trackId: trackPlays.trackId, playedAt: trackPlays.playedAt, title: tracks.title, artist: artists.name, artistId: tracks.artistId, genre: tracks.genre, city: tracks.city, duration: tracks.durationSeconds, cover: tracks.coverUrl, audioUrl: tracks.audioUrl }).from(trackPlays).innerJoin(tracks, eq(trackPlays.trackId, tracks.id)).innerJoin(artists, eq(tracks.artistId, artists.id)).where(eq(trackPlays.userId, userId)).orderBy(desc(trackPlays.playedAt)).limit(Math.min(Math.max(limit, 1), 100));
  const seen = new Set<number>();
  return rows.filter(row => {
    if (seen.has(row.trackId)) return false;
    seen.add(row.trackId);
    return true;
  });
}

export async function clearUserHistory(userId: number) {
  const db = await getDb();
  if (!db) return false;
  await db.delete(trackPlays).where(eq(trackPlays.userId, userId));
  return true;
}

export type ModerationTargetType = "track" | "artist" | "event" | "collective";
export type ModerationAction = "review" | "hide" | "dismiss";

async function describeModerationTarget(targetType: ModerationTargetType, targetId: number) {
  const db = await getDb();
  if (!db) return { label: `#${targetId}`, ownerId: null as number | null };
  if (targetType === "track") {
    const rows = await db.select({ title: tracks.title, artist: artists.name, ownerId: artists.ownerId }).from(tracks).leftJoin(artists, eq(tracks.artistId, artists.id)).where(eq(tracks.id, targetId)).limit(1);
    const row = rows[0];
    return { label: row ? `${row.title} — ${row.artist ?? "artista"}` : `faixa #${targetId}`, ownerId: row?.ownerId ?? null };
  }
  if (targetType === "artist") {
    const rows = await db.select({ name: artists.name, ownerId: artists.ownerId }).from(artists).where(eq(artists.id, targetId)).limit(1);
    return { label: rows[0] ? `Perfil: ${rows[0].name}` : `perfil #${targetId}`, ownerId: rows[0]?.ownerId ?? null };
  }
  if (targetType === "event") {
    const rows = await db.select({ name: events.name, ownerId: artists.ownerId }).from(events).leftJoin(artists, eq(events.artistId, artists.id)).where(eq(events.id, targetId)).limit(1);
    return { label: rows[0] ? `Evento: ${rows[0].name}` : `evento #${targetId}`, ownerId: rows[0]?.ownerId ?? null };
  }
  return { label: `coletivo #${targetId}`, ownerId: null };
}

/** Fila de moderação: reportes abertos ou já revisados, com o alvo legível para a pessoa administradora. */
export async function listModerationQueue() {
  const db = await getDb();
  if (!db) return [];
  const rows = await db.select().from(moderationReports).where(inArray(moderationReports.status, ["open", "reviewed"])).orderBy(desc(moderationReports.createdAt)).limit(100);
  return Promise.all(rows.map(async report => {
    const target = await describeModerationTarget(report.targetType as ModerationTargetType, report.targetId);
    return { ...report, targetLabel: target.label };
  }));
}

/** Resolve um reporte. `hide` bloqueia o conteúdo, `dismiss` arquiva e `review` apenas marca como revisado. */
export async function resolveModerationReport(input: { reportId: number; reviewerId: number; action: ModerationAction; note?: string }) {
  const db = await getDb();
  if (!db) return null;
  const rows = await db.select().from(moderationReports).where(eq(moderationReports.id, input.reportId)).limit(1);
  const report = rows[0];
  if (!report) return null;

  const note = input.note?.trim() ? input.note.trim().slice(0, 500) : null;
  const targetType = report.targetType as ModerationTargetType;
  const target = await describeModerationTarget(targetType, report.targetId);

  if (input.action === "hide") {
    if (targetType === "track") {
      await db.update(tracks).set({ moderationStatus: "takedown", takedownReason: note || "Removida pela moderação", removedAt: new Date(), updatedAt: new Date() }).where(eq(tracks.id, report.targetId));
    } else if (targetType === "artist") {
      await db.update(artists).set({ hiddenAt: new Date(), updatedAt: new Date() }).where(eq(artists.id, report.targetId));
    } else if (targetType === "event") {
      await db.update(events).set({ hiddenAt: new Date(), updatedAt: new Date() }).where(eq(events.id, report.targetId));
    }
  }

  const status = input.action === "hide" ? "resolved" : input.action === "dismiss" ? "rejected" : "reviewed";
  await db.update(moderationReports).set({ status, action: input.action, resolutionNote: note, reviewedBy: input.reviewerId, resolvedAt: input.action === "review" ? null : new Date() }).where(eq(moderationReports.id, report.id));

  const reporterTitle = input.action === "hide" ? "Seu reporte foi atendido" : input.action === "dismiss" ? "Seu reporte foi analisado" : "Seu reporte está em revisão";
  const reporterBody = input.action === "hide"
    ? `${target.label} foi retirado da vitrine pública depois da revisão da equipe.`
    : input.action === "dismiss"
      ? `Revisamos ${target.label} e ele permanece na Cena. Obrigado por cuidar da comunidade.`
      : `Recebemos seu reporte sobre ${target.label} e a equipe vai revisar com calma.`;
  await db.insert(notifications).values({ userId: report.reporterId, kind: "moderation", title: reporterTitle, body: reporterBody, href: "/comunidade" });

  if (input.action === "hide" && target.ownerId) {
    await db.insert(notifications).values({ userId: target.ownerId, kind: "moderation", title: "Conteúdo retirado da vitrine", body: `${target.label} foi retirado após uma revisão de moderação.${note ? ` Motivo: ${note}` : ""}`, href: "/perfil" });
  }

  return { status, action: input.action, targetLabel: target.label };
}
