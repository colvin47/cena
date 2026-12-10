import { sceneArtists, sceneActivity, sceneEvents, sceneGenres, scenePlaylists, sceneTracks } from "@shared/scene-seed";
import { eq } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { artists, events, follows, notifications, tracks } from "../drizzle/schema";
import { addTrackToPlaylist, cancelArtistEvent, clearUserHistory, completeUserCompliance, createArtistMerchandise, createArtistProfile, createCustomNotification, createModerationReport, createPlaylist, deleteArtistEvent, deleteArtistMerchandise, deleteArtistProfile, findArtists, findTracks, getArtistByOwnerId, getArtistDetailByHandle, getArtistStats, getDb, getEventDetail, getTrackDetail, getUserCompliance, getUserHistory, getUserLibrary, isAdultDate, listArtistEvents, listArtistMerchandise, listArtistTracks, listArtistReleases, listEventTicketLots, listEvents, listModerationQueue, listNotifications, listOwnedMerchandise, markNotificationsRead, recordTrackPlay, resolveModerationReport, setAccountType, setSavedTrack, takedownTrack, updateArtistTrack, toggleEventInterest, toggleFollow, toggleSavedTrack, updateArtistEvent, updateArtistMerchandise, updateArtistProfile, updateListenerProfile } from "./db";
import { storageDelete, storagePresignPut } from "./storage";
import { getSessionCookieOptions } from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import { protectedProcedure, publicProcedure, router } from "./_core/trpc";
import { invokeLLM } from "./_core/llm";

const discoveryInput = z.object({
  city: z.string().trim().max(120).default(""),
  genre: z.string().trim().max(80).default("Tudo"),
  search: z.string().trim().max(120).default(""),
  page: z.number().int().min(0).max(1000).default(0),
  pageSize: z.number().int().min(1).max(24).default(12),
});

function pageDiscovery<T>(items: T[], page: number, pageSize: number) {
  const start = page * pageSize;
  return { items: items.slice(start, start + pageSize), hasMore: start + pageSize < items.length };
}

function filterSeed(input: z.infer<typeof discoveryInput>) {
  const query = input.search.toLowerCase();
  const tracksResult = sceneTracks.filter(track => {
    const matchesCity = !input.city || track.city.toLowerCase().includes(input.city.toLowerCase());
    const matchesGenre = input.genre === "Tudo" || track.genre === input.genre;
    const haystack = `${track.title} ${track.artist} ${track.genre} ${track.city}`.toLowerCase();
    return matchesCity && matchesGenre && (!query || haystack.includes(query));
  });
  const artistsResult = sceneArtists.filter(artist => {
    const matchesCity = !input.city || artist.city.toLowerCase().includes(input.city.toLowerCase());
    const haystack = `${artist.name} ${artist.handle} ${artist.genre} ${artist.city}`.toLowerCase();
    return matchesCity && (!query || haystack.includes(query));
  });
  const eventsResult = sceneEvents.filter(event => {
    const matchesCity = !input.city || event.city.toLowerCase().includes(input.city.toLowerCase());
    const haystack = `${event.title} ${event.place} ${event.city}`.toLowerCase();
    return matchesCity && (!query || haystack.includes(query));
  });
  return { tracks: tracksResult, artists: artistsResult, events: eventsResult, source: "seed" as const };
}

function demoOrEmpty(input: z.infer<typeof discoveryInput>) {
  if (process.env.NODE_ENV === "production") return { tracks: [], artists: [], events: [], source: "empty" as const };
  const isDemoCity = input.city.trim().toLowerCase() === "campinas" || input.city.trim().toLowerCase() === "campinas, sp";
  if (isDemoCity) return filterSeed(input);
  return { tracks: [], artists: [], events: [], source: "empty" as const };
}

export const appRouter = router({
  system: systemRouter,
  auth: router({
    me: publicProcedure.query(opts => {
      const user = opts.ctx.user;
      if (!user) return null;
      return {
        id: user.id,
        name: user.name,
        email: user.email,
        accountType: user.accountType,
        role: user.role,
        city: user.city,
        favoriteGenres: user.favoriteGenres,
        publicBio: user.publicBio,
      };
    }),
    compliance: protectedProcedure.query(({ ctx }) => getUserCompliance(ctx.user.id)),
    completeCompliance: protectedProcedure.input(z.object({ dateOfBirth: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Informe a data no formato AAAA-MM-DD.") })).mutation(async ({ ctx, input }) => {
      if (!isAdultDate(input.dateOfBirth)) throw new TRPCError({ code: "FORBIDDEN", message: "O CENA é exclusivo para maiores de 18 anos." });
      const persisted = await completeUserCompliance(ctx.user.id, input.dateOfBirth);
      return { persisted, adultVerified: persisted };
    }),
    logout: publicProcedure.mutation(({ ctx }) => {
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie("webdev_app_session", { ...cookieOptions, maxAge: -1 });
      return { success: true } as const;
    }),
  }),

  scene: router({
    discovery: publicProcedure.input(discoveryInput).query(async ({ input }) => {
      const db = await getDb();
      const paginateFallback = (source: ReturnType<typeof demoOrEmpty>) => {
        const tracks = pageDiscovery(source.tracks, input.page, input.pageSize);
        const artists = pageDiscovery(source.artists, input.page, input.pageSize);
        const events = pageDiscovery(source.events, input.page, input.pageSize);
        return { ...source, tracks: tracks.items, artists: artists.items, events: events.items, city: input.city, genre: input.genre, search: input.search, page: input.page, pageSize: input.pageSize, hasMore: tracks.hasMore || artists.hasMore || events.hasMore, genres: sceneGenres, playlists: scenePlaylists, activity: sceneActivity };
      };
      if (!db) return paginateFallback(demoOrEmpty(input));
      const [dbTracks, dbArtists, dbEvents] = await Promise.all([
        findTracks(input.search, input.genre, input.city),
        findArtists(input.search, input.city),
        listEvents(input.city),
      ]);
      if (!dbTracks.length && !dbArtists.length && !dbEvents.length) return paginateFallback(demoOrEmpty(input));
      const tracks = pageDiscovery(dbTracks, input.page, input.pageSize);
      const artists = pageDiscovery(dbArtists, input.page, input.pageSize);
      const events = pageDiscovery(dbEvents, input.page, input.pageSize);
      return {
        tracks: tracks.items.map(track => ({ ...track, duration: track.duration ?? 0, releaseType: track.releaseType ?? "single", creditsNote: track.creditsNote ?? "", lyrics: track.lyrics ?? "", cover: track.cover ?? sceneTracks[0].cover, accent: "#F2385A" })),
        artists: artists.items.map(artist => ({ id: artist.id, name: artist.name, handle: artist.handle, profileType: artist.profileType ?? "solo", genre: artist.genre ?? "Cena local", bio: artist.bio ?? "", manifesto: artist.manifesto ?? "", city: artist.city, image: artist.avatarUrl ?? sceneArtists[0].image, accent: "#F2385A", followers: "—", supportUrl: artist.supportUrl ?? undefined, pixUrl: artist.pixUrl ?? undefined, merchUrl: artist.merchUrl ?? undefined, instagramUrl: artist.instagramUrl ?? undefined, bandcampUrl: artist.bandcampUrl ?? undefined })),
        events: events.items.map(event => ({ ...event, day: event.eventDate.toLocaleDateString("pt-BR", { day: "2-digit" }), month: event.eventDate.toLocaleDateString("pt-BR", { month: "short" }).replace(".", "").toUpperCase(), time: event.eventDate.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }), isoDate: event.eventDate.toISOString(), color: "lime" as const, interest: Number(event.interest ?? 0) })),
        source: "database" as const,
        city: input.city,
        genre: input.genre,
        search: input.search,
        page: input.page,
        pageSize: input.pageSize,
        hasMore: tracks.hasMore || artists.hasMore || events.hasMore,
        genres: sceneGenres,
        playlists: scenePlaylists,
        activity: sceneActivity,
      };
    }),
    agenda: publicProcedure.input(z.object({ city: z.string().trim().max(120).default(""), eventType: z.enum(["show", "battle", "cypher", "cultural_round", "diy_festival", "occupation", "zine_fair", "workshop", "listening_party", "release"]).optional(), from: z.string().datetime().optional(), to: z.string().datetime().optional() })).query(({ input }) => listEvents(input.city, { eventType: input.eventType, from: input.from ? new Date(input.from) : undefined, to: input.to ? new Date(input.to) : undefined })),

    setAccountType: protectedProcedure.input(z.object({ accountType: z.enum(["listener", "artist"]) })).mutation(async ({ ctx, input }) => {
      const updated = await setAccountType(ctx.user.id, input.accountType);
      return { accountType: input.accountType, persisted: updated };
    }),
    updateListenerProfile: protectedProcedure.input(z.object({ city: z.string().trim().min(2).max(120), favoriteGenres: z.string().trim().max(255).optional(), publicBio: z.string().trim().max(500).optional() })).mutation(async ({ ctx, input }) => ({ persisted: await updateListenerProfile(ctx.user.id, input) })),

    library: protectedProcedure.query(({ ctx }) => getUserLibrary(ctx.user.id)),
    history: protectedProcedure.input(z.object({ limit: z.number().int().min(1).max(100).default(50) })).query(({ ctx, input }) => getUserHistory(ctx.user.id, input.limit)),
    clearHistory: protectedProcedure.mutation(({ ctx }) => clearUserHistory(ctx.user.id).then(cleared => ({ cleared }))),
    notifications: protectedProcedure.query(({ ctx }) => listNotifications(ctx.user.id)),
    markNotificationsRead: protectedProcedure.mutation(({ ctx }) => markNotificationsRead(ctx.user.id)),
    createCustomNotification: protectedProcedure.input(z.object({ title: z.string().trim().min(3).max(220), body: z.string().trim().min(3).max(1000), href: z.string().trim().max(255).optional() })).mutation(async ({ ctx, input }) => {
      if (ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN", message: "Apenas administradores podem enviar avisos." });
      return createCustomNotification(input);
    }),

    moderationQueue: protectedProcedure.query(async ({ ctx }) => {
      if (ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN", message: "Apenas administradores podem ver a fila de moderação." });
      return listModerationQueue();
    }),
    resolveReport: protectedProcedure.input(z.object({ reportId: z.number().int().positive(), action: z.enum(["review", "hide", "dismiss"]), note: z.string().trim().max(500).optional() })).mutation(async ({ ctx, input }) => {
      if (ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN", message: "Apenas administradores podem resolver reportes." });
      const result = await resolveModerationReport({ reportId: input.reportId, reviewerId: ctx.user.id, action: input.action, note: input.note });
      if (!result) throw new TRPCError({ code: "NOT_FOUND", message: "Reporte não encontrado." });
      return result;
    }),
    suggestTrackMetadata: protectedProcedure.input(z.object({ title: z.string().trim().min(1).max(220), album: z.string().trim().max(220).optional(), genre: z.string().trim().max(80).optional(), city: z.string().trim().max(120), description: z.string().trim().max(1000).optional(), releaseType: z.string().trim().max(40), creditsNote: z.string().trim().max(1000).optional(), audioName: z.string().trim().max(255).optional(), durationSeconds: z.number().int().nonnegative().max(86400).optional(), artistName: z.string().trim().max(160).optional(), artistBio: z.string().trim().max(1000).optional(), artistGenre: z.string().trim().max(80).optional(), profileType: z.string().trim().max(40).optional() })).mutation(async ({ ctx, input }) => {
      if (ctx.user.accountType !== "artist" && ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN", message: "Ative o perfil de artista antes de gerar sugestões." });
      const result = await invokeLLM({
        messages: [
          { role: "system", content: "Você é uma pessoa editora cuidadosa do CENA, uma plataforma brasileira de música independente. Gere sugestões em português do Brasil, sem inventar fatos não fornecidos. Seja específico sobre o contexto underground somente quando houver pistas nos dados. Nunca confirme direitos autorais, autoria ou identidade. O resultado será revisado pelo artista antes da publicação." },
          { role: "user", content: JSON.stringify({ tarefa: "Sugerir descrição de faixa, gênero editorial, créditos e bio da banda/artista", dados: input }) },
        ],
        outputSchema: { name: "cena_track_suggestion", strict: true, schema: { type: "object", additionalProperties: false, properties: { description: { type: "string", description: "Descrição editorial curta da faixa, em 1 ou 2 frases." }, genre: { type: "string", description: "Gênero ou subgênero sugerido, mantendo o gênero informado quando não houver evidência para mudar." }, album: { type: "string", description: "Álbum/projeto sugerido; vazio quando não houver informação." }, creditsNote: { type: "string", description: "Créditos organizados a partir do texto fornecido; não invente nomes." }, artistBio: { type: "string", description: "Sugestão curta para a bio do artista, baseada somente nos dados fornecidos." }, tags: { type: "array", items: { type: "string" }, description: "Até cinco tags editoriais curtas." } }, required: ["description", "genre", "album", "creditsNote", "artistBio", "tags"] } },
        maxTokens: 900,
      });
      const content = result.choices?.[0]?.message?.content;
      const text = typeof content === "string" ? content : Array.isArray(content) ? content.filter(part => part.type === "text").map(part => part.text).join(" ") : "";
      if (!text) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "A IA não retornou uma sugestão. Tente novamente ou preencha manualmente." });
      try {
        const parsed = JSON.parse(text) as { description?: string; genre?: string; album?: string; creditsNote?: string; artistBio?: string; tags?: string[] };
        return { description: parsed.description?.slice(0, 1000) || input.description || "", genre: parsed.genre?.slice(0, 80) || input.genre || "", album: parsed.album?.slice(0, 220) || input.album || "", creditsNote: parsed.creditsNote?.slice(0, 1000) || input.creditsNote || "", artistBio: parsed.artistBio?.slice(0, 1000) || input.artistBio || "", tags: Array.isArray(parsed.tags) ? parsed.tags.filter(tag => typeof tag === "string").slice(0, 5) : [] };
      } catch {
        throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "A sugestão veio em um formato inesperado. Tente novamente ou preencha manualmente." });
      }
    }),

    myArtistProfile: protectedProcedure.query(({ ctx }) => getArtistByOwnerId(ctx.user.id)),
    artistStats: protectedProcedure.query(({ ctx }) => getArtistStats(ctx.user.id)),
    myEvents: protectedProcedure.query(({ ctx }) => listArtistEvents(ctx.user.id)),
    myTracks: protectedProcedure.query(({ ctx }) => listArtistTracks(ctx.user.id)),
    myReleases: protectedProcedure.query(({ ctx }) => listArtistReleases(ctx.user.id)),
    myMerchandise: protectedProcedure.query(({ ctx }) => listOwnedMerchandise(ctx.user.id)),
    trackDetail: publicProcedure.input(z.object({ id: z.number().int().positive() })).query(({ input }) => getTrackDetail(input.id)),
    eventDetail: publicProcedure.input(z.object({ id: z.number().int().positive() })).query(({ input }) => getEventDetail(input.id)),
    artistDetail: publicProcedure.input(z.object({ handle: z.string().trim().min(1).max(80).regex(/^@?[a-zA-Z0-9_]+$/) })).query(({ input }) => getArtistDetailByHandle(input.handle)),
    eventTickets: publicProcedure.input(z.object({ eventId: z.number().int().positive() })).query(({ input }) => listEventTicketLots(input.eventId)),
    artistMerchandise: publicProcedure.input(z.object({ artistId: z.number().int().positive() })).query(({ input }) => listArtistMerchandise(input.artistId)),

    createArtistProfile: protectedProcedure.input(z.object({ name: z.string().trim().min(2).max(160), handle: z.string().trim().min(2).max(80).regex(/^@?[a-zA-Z0-9_]+$/), city: z.string().trim().min(2).max(120), profileType: z.enum(["solo", "band", "mc", "producer", "dj", "collective", "label", "venue", "bar", "zine", "cultural_space", "festival", "media", "record_store", "organizer", "other"]).default("solo"), genre: z.string().trim().max(80).optional(), bio: z.string().trim().max(1000).optional(), manifesto: z.string().trim().max(1500).optional(), supportUrl: z.string().url().max(2048).optional(), pixUrl: z.string().trim().max(255).optional(), merchUrl: z.string().url().max(2048).optional() })).mutation(async ({ ctx, input }) => {
      if (ctx.user.accountType !== "artist" && ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN", message: "Ative o perfil de artista antes de continuar." });
      const handle = input.handle.startsWith("@") ? input.handle : `@${input.handle}`;
      try {
        const profile = await createArtistProfile(ctx.user.id, { ...input, handle });
        if (!profile) return { persisted: false, profile: null };
        return { persisted: true, profile };
      } catch (error) {
        if (String(error).includes("ARTIST_PROFILE_DELETED")) throw new TRPCError({ code: "CONFLICT", message: "Este perfil artístico foi excluído e não pode ser reutilizado." });
        if (String(error).toLowerCase().includes("duplicate")) throw new TRPCError({ code: "CONFLICT", message: "Esse @ já está em uso. Escolha outro." });
        throw error;
      }
    }),

    deleteArtistProfile: protectedProcedure.mutation(async ({ ctx }) => {
      if (ctx.user.accountType !== "artist" && ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN", message: "Apenas perfis artísticos ativos podem ser excluídos." });
      const deleted = await deleteArtistProfile(ctx.user.id);
      if (!deleted) throw new TRPCError({ code: "NOT_FOUND", message: "Perfil artístico não encontrado ou já excluído." });
      return { deleted: true, accountType: "listener" as const };
    }),

    updateArtistProfile: protectedProcedure.input(z.object({ name: z.string().trim().min(2).max(160), handle: z.string().trim().min(2).max(80).regex(/^@?[a-zA-Z0-9_]+$/), city: z.string().trim().min(2).max(120), profileType: z.enum(["solo", "band", "mc", "producer", "dj", "collective", "label", "venue", "bar", "zine", "cultural_space", "festival", "media", "record_store", "organizer", "other"]).optional(), genre: z.string().trim().max(80).optional(), bio: z.string().trim().max(1000).optional(), manifesto: z.string().trim().max(1500).optional(), avatarUrl: z.string().url().max(2048).optional(), coverUrl: z.string().url().max(2048).optional(), instagramUrl: z.string().url().max(2048).optional(), bandcampUrl: z.string().url().max(2048).optional(), supportUrl: z.string().url().max(2048).optional(), pixUrl: z.string().trim().max(255).optional(), merchUrl: z.string().url().max(2048).optional() })).mutation(async ({ ctx, input }) => {
      if (ctx.user.accountType !== "artist" && ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN", message: "Ative o perfil de artista antes de editar." });
      const handle = input.handle.startsWith("@") ? input.handle : `@${input.handle}`;
      try {
        const profile = await updateArtistProfile(ctx.user.id, { ...input, handle });
        if (!profile) throw new TRPCError({ code: "NOT_FOUND", message: "Crie seu perfil de artista antes de editar." });
        return { persisted: true, profile };
      } catch (error) {
        if (String(error).toLowerCase().includes("duplicate")) throw new TRPCError({ code: "CONFLICT", message: "Esse @ já está em uso. Escolha outro." });
        throw error;
      }
    }),

    followArtist: protectedProcedure.input(z.object({ artistId: z.number().int().positive() })).mutation(async ({ ctx, input }) => ({ followed: await toggleFollow(ctx.user.id, input.artistId) })),
    interestEvent: protectedProcedure.input(z.object({ eventId: z.number().int().positive() })).mutation(async ({ ctx, input }) => ({ interested: await toggleEventInterest(ctx.user.id, input.eventId) })),
    saveTrack: protectedProcedure.input(z.object({ trackId: z.number().int().positive() })).mutation(async ({ ctx, input }) => {
      const result = await toggleSavedTrack(ctx.user.id, input.trackId);
      if (result.missing || result.unavailable) throw new TRPCError({ code: "NOT_FOUND", message: "Essa faixa não está disponível para salvar." });
      return result;
    }),
    setSavedTrack: protectedProcedure.input(z.object({ trackId: z.number().int().positive(), saved: z.boolean() })).mutation(async ({ ctx, input }) => {
      const result = await setSavedTrack(ctx.user.id, input.trackId, input.saved);
      if (result.unavailable) throw new TRPCError({ code: "NOT_FOUND", message: "Essa faixa não está disponível para sincronização." });
      return result;
    }),
    takedownTrack: protectedProcedure.input(z.object({ trackId: z.number().int().positive(), reason: z.string().trim().max(500).optional() })).mutation(async ({ ctx, input }) => {
      if (ctx.user.accountType !== "artist" && ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN", message: "Apenas artistas podem remover suas faixas." });
      const removed = await takedownTrack(ctx.user.id, input.trackId, input.reason);
      if (!removed) throw new TRPCError({ code: "NOT_FOUND", message: "Faixa não encontrada ou já removida." });
      return { removed: true };
    }),
    updateTrack: protectedProcedure.input(z.object({ id: z.number().int().positive(), title: z.string().trim().min(1).max(180), album: z.string().trim().max(180).optional(), genre: z.string().trim().max(80).optional(), city: z.string().trim().min(1).max(120), description: z.string().trim().max(1000).optional(), releaseType: z.enum(["single", "ep", "album", "demo", "live", "split", "compilation"]), creditsNote: z.string().trim().max(1500).optional(), lyrics: z.string().max(20000).optional(), coverUrl: z.string().trim().max(2048).optional(), visibility: z.enum(["public", "private"]), releaseDate: z.string().datetime().nullable().optional() })).mutation(async ({ ctx, input }) => {
      if (ctx.user.accountType !== "artist" && ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN", message: "Apenas artistas podem editar suas faixas." });
      const ownedCoverPrefix = `/manus-storage/cena/${ctx.user.id}/image/`;
      if (input.coverUrl && !input.coverUrl.startsWith(ownedCoverPrefix)) throw new TRPCError({ code: "BAD_REQUEST", message: "A capa precisa ser um arquivo enviado pelo fluxo oficial do CENA." });
      const track = await updateArtistTrack(ctx.user.id, input.id, { ...input, releaseDate: input.releaseDate ? new Date(input.releaseDate) : null });
      if (!track) throw new TRPCError({ code: "NOT_FOUND", message: "Faixa não encontrada." });
      return { persisted: true, track };
    }),
    recordPlay: publicProcedure.input(z.object({ trackId: z.number().int().positive() })).mutation(async ({ ctx, input }) => ({ recorded: await recordTrackPlay(input.trackId, ctx.user?.id) })),

    requestUpload: protectedProcedure.input(z.object({ kind: z.enum(["audio", "image"]), fileName: z.string().trim().min(1).max(180), contentType: z.string().trim().min(1).max(120), size: z.number().int().positive() })).mutation(async ({ ctx, input }) => {
      if (ctx.user.accountType !== "artist" && ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN", message: "Apenas artistas podem enviar arquivos." });
      const maxSize = input.kind === "audio" ? 50 * 1024 * 1024 : 10 * 1024 * 1024;
      if (input.size > maxSize) throw new TRPCError({ code: "BAD_REQUEST", message: `O arquivo excede o limite de ${input.kind === "audio" ? "50 MB" : "10 MB"}.` });
      const extension = input.fileName.includes(".") ? input.fileName.split(".").pop()?.toLowerCase() : "bin";
      const allowed = input.kind === "audio" ? ["mp3", "wav", "m4a", "ogg"] : ["jpg", "jpeg", "png", "webp"];
      if (!extension || !allowed.includes(extension)) throw new TRPCError({ code: "BAD_REQUEST", message: "Formato de arquivo não suportado." });
      const allowedContentTypes = input.kind === "audio" ? ["audio/mpeg", "audio/wav", "audio/x-wav", "audio/mp4", "audio/ogg"] : ["image/jpeg", "image/png", "image/webp"];
      if (!allowedContentTypes.includes(input.contentType.toLowerCase())) throw new TRPCError({ code: "BAD_REQUEST", message: "O tipo MIME do arquivo não é suportado." });
      const safeName = input.fileName.replace(/[^a-zA-Z0-9._-]/g, "-").slice(-140);
      return storagePresignPut(`cena/${ctx.user.id}/${input.kind}/${Date.now()}-${safeName}`, input.contentType.toLowerCase());
    }),

    cleanupUpload: protectedProcedure.input(z.object({ paths: z.array(z.string().trim().min(1).max(2048)).max(2) })).mutation(async ({ ctx, input }) => {
      if (ctx.user.accountType !== "artist" && ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN", message: "Apenas artistas podem limpar uploads." });
      const prefix = `/manus-storage/cena/${ctx.user.id}/`;
      const ownedPaths = input.paths.filter(path => path.startsWith(prefix));
      const results = await Promise.allSettled(ownedPaths.map(path => storageDelete(path.replace(/^\/manus-storage\//, ""))));
      return { attempted: ownedPaths.length, removed: results.filter(result => result.status === "fulfilled" && result.value).length };
    }),
    createPlaylist: protectedProcedure.input(z.object({ name: z.string().trim().min(1).max(160), collaborative: z.boolean().default(false) })).mutation(async ({ ctx, input }) => {
      const id = await createPlaylist(ctx.user.id, input.name, input.collaborative);
      return { id, name: input.name, collaborative: input.collaborative, persisted: id !== null };
    }),

    addTrackToPlaylist: protectedProcedure.input(z.object({ playlistId: z.number().int().positive(), trackId: z.number().int().positive() })).mutation(async ({ ctx, input }) => {
      const result = await addTrackToPlaylist(ctx.user.id, input.playlistId, input.trackId);
      if (result.reason === "FORBIDDEN") throw new TRPCError({ code: "FORBIDDEN", message: "Essa playlist não está aberta para colaboração." });
      if (result.reason === "NOT_FOUND" || result.reason === "TRACK_NOT_FOUND" || result.reason === "TRACK_NOT_PUBLIC") throw new TRPCError({ code: "NOT_FOUND", message: "Playlist ou faixa não encontrada." });
      return result;
    }),

    updateEvent: protectedProcedure.input(z.object({ id: z.number().int().positive(), name: z.string().trim().min(1).max(180), venue: z.string().trim().min(1).max(180), city: z.string().trim().min(1).max(120), eventDate: z.string().datetime(), eventType: z.enum(["show", "battle", "cypher", "cultural_round", "diy_festival", "occupation", "zine_fair", "workshop", "listening_party", "release"]).default("show"), admissionType: z.enum(["ticket", "free", "contribution"]).default("ticket"), description: z.string().max(500).optional(), program: z.string().max(1000).optional(), accessibility: z.string().max(500).optional(), safeSpace: z.boolean().default(false), ageRating: z.string().max(40).optional(), ticketUrl: z.string().url().optional() })).mutation(async ({ ctx, input }) => {
      if (ctx.user.accountType !== "artist" && ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN", message: "Apenas artistas podem editar eventos." });
      const event = await updateArtistEvent(ctx.user.id, input.id, { ...input, eventDate: new Date(input.eventDate) });
      if (!event) throw new TRPCError({ code: "NOT_FOUND", message: "Evento não encontrado." });
      return { persisted: true, event };
    }),
    cancelEvent: protectedProcedure.input(z.object({ id: z.number().int().positive(), reason: z.string().trim().max(500).optional() })).mutation(async ({ ctx, input }) => {
      if (ctx.user.accountType !== "artist" && ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN", message: "Apenas artistas podem cancelar eventos." });
      const canceled = await cancelArtistEvent(ctx.user.id, input.id, input.reason);
      if (!canceled) throw new TRPCError({ code: "NOT_FOUND", message: "Evento não encontrado." });
      return { canceled: true };
    }),
    deleteEvent: protectedProcedure.input(z.object({ id: z.number().int().positive() })).mutation(async ({ ctx, input }) => {
      if (ctx.user.accountType !== "artist" && ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN", message: "Apenas artistas podem excluir eventos." });
      const deleted = await deleteArtistEvent(ctx.user.id, input.id);
      if (!deleted) throw new TRPCError({ code: "NOT_FOUND", message: "Evento não encontrado." });
      return { deleted: true };
    }),
    createMerchandise: protectedProcedure.input(z.object({ title: z.string().trim().min(1).max(180), description: z.string().trim().max(1000).optional(), price: z.string().trim().regex(/^\d+(?:[.,]\d{1,2})?$/).max(20), stock: z.number().int().min(0).max(100000), externalUrl: z.string().url().max(2048).optional() })).mutation(async ({ ctx, input }) => {
      if (ctx.user.accountType !== "artist" && ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN", message: "Apenas artistas podem gerenciar merchandise." });
      const item = await createArtistMerchandise(ctx.user.id, input);
      if (!item) throw new TRPCError({ code: "BAD_REQUEST", message: "Crie seu perfil de artista antes de cadastrar merchandise." });
      return { persisted: true, item };
    }),
    updateMerchandise: protectedProcedure.input(z.object({ id: z.number().int().positive(), title: z.string().trim().min(1).max(180), description: z.string().trim().max(1000).optional(), price: z.string().trim().regex(/^\d+(?:[.,]\d{1,2})?$/).max(20), stock: z.number().int().min(0).max(100000), externalUrl: z.string().url().max(2048).optional() })).mutation(async ({ ctx, input }) => {
      if (ctx.user.accountType !== "artist" && ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN", message: "Apenas artistas podem gerenciar merchandise." });
      const item = await updateArtistMerchandise(ctx.user.id, input.id, input);
      if (!item) throw new TRPCError({ code: "NOT_FOUND", message: "Item de merchandise não encontrado." });
      return { persisted: true, item };
    }),
    deleteMerchandise: protectedProcedure.input(z.object({ id: z.number().int().positive() })).mutation(async ({ ctx, input }) => {
      if (ctx.user.accountType !== "artist" && ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN", message: "Apenas artistas podem gerenciar merchandise." });
      const deleted = await deleteArtistMerchandise(ctx.user.id, input.id);
      if (!deleted) throw new TRPCError({ code: "NOT_FOUND", message: "Item de merchandise não encontrado." });
      return { deleted: true };
    }),
    createEvent: protectedProcedure.input(z.object({ name: z.string().trim().min(1).max(180), venue: z.string().trim().min(1).max(180), city: z.string().trim().min(1).max(120), eventDate: z.string().datetime(), eventType: z.enum(["show", "battle", "cypher", "cultural_round", "diy_festival", "occupation", "zine_fair", "workshop", "listening_party", "release"]).default("show"), admissionType: z.enum(["ticket", "free", "contribution"]).default("ticket"), description: z.string().max(500).optional(), program: z.string().max(1000).optional(), accessibility: z.string().max(500).optional(), safeSpace: z.boolean().default(false), ageRating: z.string().max(40).optional(), ticketUrl: z.string().url().optional() })).mutation(async ({ ctx, input }) => {
      if (ctx.user.accountType !== "artist" && ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN", message: "Apenas artistas podem criar eventos." });
      const db = await getDb();
      if (!db) return { persisted: false, id: null };
      const owner = await db.select({ id: artists.id }).from(artists).where(eq(artists.ownerId, ctx.user.id)).limit(1);
      if (!owner[0]) throw new TRPCError({ code: "BAD_REQUEST", message: "Crie seu perfil de artista antes de criar um evento." });
      const result = await db.insert(events).values({ ...input, artistId: owner[0].id, eventDate: new Date(input.eventDate) });
      const followers = await db.select({ userId: follows.followerId }).from(follows).where(eq(follows.artistId, owner[0].id));
      if (followers.length) await db.insert(notifications).values(followers.map(follower => ({ userId: follower.userId, kind: "event" as const, title: "Novo show na sua cena", body: `${input.name} foi adicionado à agenda.`, href: `/eventos/${Number(result[0].insertId)}` })));
      return { persisted: true, id: Number(result[0].insertId) };
    }),

    createTrack: protectedProcedure.input(z.object({ title: z.string().trim().min(1).max(180), album: z.string().max(180).optional(), genre: z.string().max(80).optional(), city: z.string().trim().min(1).max(120), description: z.string().max(1000).optional(), releaseType: z.enum(["single", "ep", "album", "demo", "live", "split", "compilation"]).default("single"), visibility: z.enum(["public", "private"]).default("public"), releaseDate: z.string().datetime().nullable().optional(), creditsNote: z.string().max(1500).optional(), lyrics: z.string().max(20000).optional(), coverUrl: z.string().trim().min(1).max(2048).optional(), audioUrl: z.string().trim().min(1).max(2048), durationSeconds: z.number().int().nonnegative().optional(), rightsDeclared: z.literal(true) })).mutation(async ({ ctx, input }) => {
      if (ctx.user.accountType !== "artist" && ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN", message: "Apenas artistas podem enviar faixas." });
      const ownedAudioPrefix = `/manus-storage/cena/${ctx.user.id}/audio/`;
      const ownedCoverPrefix = `/manus-storage/cena/${ctx.user.id}/image/`;
      if (!input.audioUrl.startsWith(ownedAudioPrefix) || (input.coverUrl && !input.coverUrl.startsWith(ownedCoverPrefix))) throw new TRPCError({ code: "BAD_REQUEST", message: "Os arquivos precisam ser enviados pelo fluxo oficial da Cena." });
      const db = await getDb();
      if (!db) return { persisted: false, id: null };
      const owner = await db.select({ id: artists.id }).from(artists).where(eq(artists.ownerId, ctx.user.id)).limit(1);
      if (!owner[0]) throw new TRPCError({ code: "BAD_REQUEST", message: "Crie seu perfil de artista antes de enviar uma faixa." });
      const result = await db.insert(tracks).values({ ...input, artistId: owner[0].id, releaseDate: input.releaseDate ? new Date(input.releaseDate) : null, rightsDeclaredAt: new Date() });
      const followers = await db.select({ userId: follows.followerId }).from(follows).where(eq(follows.artistId, owner[0].id));
      if (followers.length) await db.insert(notifications).values(followers.map(follower => ({ userId: follower.userId, kind: "release" as const, title: "Tem som novo na sua cena", body: `${input.title} acabou de chegar.`, href: `/faixas/${Number(result[0].insertId)}` })));
      return { persisted: true, id: Number(result[0].insertId) };
    }),
    reportContent: protectedProcedure.input(z.object({ targetType: z.enum(["track", "artist", "event", "collective"]), targetId: z.number().int().positive(), reason: z.string().trim().min(2).max(120), details: z.string().trim().max(1000).optional() })).mutation(async ({ ctx, input }) => {
      const id = await createModerationReport({ reporterId: ctx.user.id, ...input });
      return { reported: Boolean(id), id };
    }),
  }),
});

export type AppRouter = typeof appRouter;
