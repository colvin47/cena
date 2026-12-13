import { sceneGenres } from "@shared/scene-seed";
import { createHash } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { artists, events, follows, notifications, tracks } from "../drizzle/schema";
import { addTrackToPlaylist, cancelArtistEvent, createArtistProfile, createCustomNotification, addCollectiveMember, createCollective, createModerationReport, createPlaylist, hideReportedContent, acceptCollectiveInvite, acceptPendingCollectiveInvite, createCollectiveInvite, declineCollectiveInvite, getCollectivePermission, listAuditLogs, listCollectiveMembers, listPendingCollectiveInvites, previewCollectiveInvite, listModerationReports, listUserCollectives, removeCollectiveMember, updateCollectiveMember, updateModerationReport, writeAuditLog, findArtists, findTracks, getArtistByOwnerId, getArtistCatalog, getArtistStats, getDb, getEventDetail, getPublicArtistDetail, getTrackDetail, getUserLibrary, listArtistEvents, listEvents, listNotifications, markNotificationsRead, recordTrackPlay, setAccountType, takedownTrack, toggleEventInterest, toggleFollow, toggleSavedTrack, updateArtistEvent, updateArtistProfile, getListenerProfile, updateListenerProfile, deleteArtistEvent, updateTrackCredits, findPopularTracks, updateArtistTrack, deleteArtistTrack, consumeNativeAuthTicket } from "./db";
import { deleteUserAccount } from "./db";
import { getSessionCookieOptions } from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import { protectedProcedure, publicProcedure, router } from "./_core/trpc";
import { invokeLLM } from "./_core/llm";
import { canAudit, canBroadcast, canModerate } from "./permissions";
import { parseExternalTrackUrl } from "@shared/track-source";
import { distanceKm, municipalitiesWithin, resolveMunicipality, resolvePlaceScope, type Municipality, type PlaceScope } from "./municipality-index";
import { assessArtistProfile } from "./artist-profile-completeness";
import { bandCookieOptions, bandSessionCookieName, loginBandAccount, registerBandAccount, resetBandPasswordWithKey, revokeBandSession, rotateBandRecoveryKey } from "./band-auth";
import { parse as parseCookieHeader } from "cookie";
import { sdk } from "./_core/sdk";
import { confirmBandEmailVerification, sendBandEmailVerification } from "./email-verification";

const discoveryInput = z.object({
  city: z.string().trim().max(120).default(""),
  genre: z.string().trim().max(80).default("Tudo"),
  search: z.string().trim().max(120).default(""),
});

function foldSearch(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
}

function municipalityFilter(scope: PlaceScope) {
  const labels = new Set<string>();
  const center = scope.center;
  const selectedCodes = new Set(scope.municipalityCodes);
  for (const code of selectedCodes) {
    const municipality = resolveMunicipality(code);
    if (municipality) labels.add(`${municipality.name}, ${municipality.uf}`);
  }
  return { codes: [...selectedCodes], labels: [...labels], center };
}

function orderByDistance<T extends { municipalityCode?: string | null; city?: string | null }>(items: T[], origin: Municipality | null) {
  if (!origin) return items;
  return [...items].sort((a, b) => {
    const position = (item: T) => {
      const resolved = item.municipalityCode ? resolveMunicipality(item.municipalityCode) : item.city ? resolveMunicipality(item.city) : null;
      return resolved ? distanceKm(origin, resolved) : Number.POSITIVE_INFINITY;
    };
    return position(a) - position(b);
  });
}

function publicDiscoveryEmpty(input: z.infer<typeof discoveryInput>, source: "empty" | "unavailable") {
  return { tracks: [], artists: [], events: [], source, city: input.city, genres: sceneGenres, playlists: [], activity: [], fallbackKind: "none" as const, scopeLabel: input.city || "Brasil", radiusKm: null };
}

export const appRouter = router({
  system: systemRouter,
  nativeAuth: router({
    redeemTicket: publicProcedure.input(z.object({ ticket: z.string().trim().min(32).max(128) })).mutation(async ({ input }) => {
      const hash = createHash("sha256").update(input.ticket).digest("hex");
      const user = await consumeNativeAuthTicket(hash);
      if (!user) throw new TRPCError({ code: "UNAUTHORIZED", message: "Este link expirou ou já foi usado. Inicie o login novamente." });
      const sessionToken = await sdk.createSessionToken(user.openId, { name: user.name || "", expiresInMs: 30 * 24 * 60 * 60 * 1000 });
      return { sessionToken, user: { id: user.id, name: user.name, email: user.email, accountType: user.accountType, role: user.role } };
    }),
  }),
  auth: router({
    me: publicProcedure.query(opts => opts.ctx.user),
    registerBand: publicProcedure.input(z.object({ email: z.string().trim().email().max(320), password: z.string().min(12).max(128), rememberMe: z.boolean().default(false) })).mutation(async ({ ctx, input }) => {
      try {
        const account = await registerBandAccount(input, input.rememberMe);
        ctx.res.cookie(bandSessionCookieName(), account.token, { ...bandCookieOptions(), ...(input.rememberMe ? { maxAge: 30 * 24 * 60 * 60 * 1000 } : {}) });
        try {
          await sendBandEmailVerification(account.bandAccountId);
        } catch (error) {
          console.error("[Email verification] failed", error instanceof Error ? error.message : "UnknownError");
        }
        return { success: true, user: account.user, recoveryKey: account.recoveryKey };
      } catch (error) {
        throw new TRPCError({ code: "BAD_REQUEST", message: error instanceof Error ? error.message : "Não foi possível criar a conta." });
      }
    }),
    registerBandMobile: publicProcedure.input(z.object({ email: z.string().trim().email().max(320), password: z.string().min(12).max(128), rememberMe: z.boolean().default(false) })).mutation(async ({ input }) => {
      try {
        const account = await registerBandAccount(input, input.rememberMe);
        try {
          await sendBandEmailVerification(account.bandAccountId);
        } catch (error) {
          console.error("[Email verification] failed", error instanceof Error ? error.message : "UnknownError");
        }
        return { success: true, user: account.user, sessionToken: account.token, recoveryKey: account.recoveryKey };
      } catch (error) {
        throw new TRPCError({ code: "BAD_REQUEST", message: error instanceof Error ? error.message : "Não foi possível criar a conta." });
      }
    }),
    loginBand: publicProcedure.input(z.object({ email: z.string().trim().email().max(320), password: z.string().min(1).max(128), rememberMe: z.boolean().default(false) })).mutation(async ({ ctx, input }) => {
      try {
        const session = await loginBandAccount(input.email, input.password, input.rememberMe);
        ctx.res.cookie(bandSessionCookieName(), session.token, { ...bandCookieOptions(), ...(input.rememberMe ? { maxAge: 30 * 24 * 60 * 60 * 1000 } : {}) });
        return { success: true, user: session.user };
      } catch {
        throw new TRPCError({ code: "UNAUTHORIZED", message: "E-mail ou senha inválidos ou acesso temporariamente bloqueado." });
      }
    }),
    loginBandMobile: publicProcedure.input(z.object({ email: z.string().trim().email().max(320), password: z.string().min(1).max(128), rememberMe: z.boolean().default(false) })).mutation(async ({ input }) => {
      try {
        const session = await loginBandAccount(input.email, input.password, input.rememberMe);
        return { success: true, user: session.user, sessionToken: session.token };
      } catch {
        throw new TRPCError({ code: "UNAUTHORIZED", message: "E-mail ou senha inválidos ou acesso temporariamente bloqueado." });
      }
    }),
    resetBandPassword: publicProcedure.input(z.object({ email: z.string().trim().email().max(320), recoveryKey: z.string().min(30).max(80), newPassword: z.string().min(12).max(128) })).mutation(async ({ input }) => {
      try { return await resetBandPasswordWithKey(input.email, input.recoveryKey, input.newPassword); }
      catch { throw new TRPCError({ code: "UNAUTHORIZED", message: "E-mail ou chave de recuperação inválidos ou acesso temporariamente bloqueado." }); }
    }),
    confirmBandEmail: publicProcedure.input(z.object({ token: z.string().trim().min(32).max(128) })).mutation(async ({ input }) => {
      const result = await confirmBandEmailVerification(input.token);
      if (!result.verified) throw new TRPCError({ code: result.reason === "DATABASE_UNAVAILABLE" ? "INTERNAL_SERVER_ERROR" : "BAD_REQUEST", message: result.reason === "DATABASE_UNAVAILABLE" ? "Não foi possível confirmar o e-mail agora." : "Este token é inválido, expirou ou já foi usado." });
      return { verified: true as const };
    }),
    rotateBandRecoveryKey: protectedProcedure.mutation(async ({ ctx }) => {
      try { return { recoveryKey: await rotateBandRecoveryKey(ctx.user.id) }; }
      catch { throw new TRPCError({ code: "FORBIDDEN", message: "Apenas uma conta de banda pode renovar sua chave." }); }
    }),
    logoutBand: publicProcedure.mutation(async ({ ctx }) => {
      const raw = parseCookieHeader(ctx.req.headers.cookie ?? "")[bandSessionCookieName()];
      await revokeBandSession(raw);
      ctx.res.clearCookie(bandSessionCookieName(), { ...bandCookieOptions(), maxAge: 0 });
      return { success: true } as const;
    }),
    logoutBandMobile: publicProcedure.mutation(async ({ ctx }) => {
      const token = ctx.req.headers.authorization?.startsWith("Bearer ") ? ctx.req.headers.authorization.slice(7) : undefined;
      await revokeBandSession(token);
      return { success: true } as const;
    }),
    logout: publicProcedure.mutation(({ ctx }) => {
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie("webdev_app_session", { ...cookieOptions, maxAge: -1 });
      const raw = parseCookieHeader(ctx.req.headers.cookie ?? "")[bandSessionCookieName()];
      void revokeBandSession(raw);
      ctx.res.clearCookie(bandSessionCookieName(), { ...bandCookieOptions(), maxAge: 0 });
      return { success: true } as const;
    }),
    deleteAccount: protectedProcedure.input(z.object({ confirmation: z.literal("EXCLUIR") })).mutation(async ({ ctx }) => {
      await deleteUserAccount(ctx.user.id);
      // Storage deletion is not guaranteed by the platform runtime; media may remain orphaned.
      const mediaCleanup = "not_confirmed_orphan_possible" as const;
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie("webdev_app_session", { ...cookieOptions, maxAge: -1 });
      return { success: true, mediaCleanup } as const;
    }),
  }),

  scene: router({
    discovery: publicProcedure.input(discoveryInput).query(async ({ input }) => {
      const db = await getDb();
      if (!db) return publicDiscoveryEmpty(input, "unavailable");

      // A divergência entre o schema do banco e o deployment não pode quebrar a
      // Home pública. O estado `unavailable` é consumível pelo site e pelo app,
      // enquanto o erro completo fica somente no log do servidor para diagnóstico.
      try {

      const typedScope = input.search ? resolvePlaceScope(input.search) : null;
      const query = input.search && !typedScope ? input.search : "";
      const selectedCity = !input.search && input.genre === "Tudo" ? input.city : "";
      const origin = selectedCity ? resolveMunicipality(selectedCity) : null;
      const requestedScope = typedScope ?? (selectedCity ? resolvePlaceScope(selectedCity) : null);
      const runQuery = async (scope?: PlaceScope | null) => {
        const filter = scope ? municipalityFilter(scope) : undefined;
        const [tracksResult, artistsResult, eventsResult] = await Promise.all([
          findTracks(query, input.genre, filter ? "" : selectedCity, filter),
          findArtists(query, filter ? "" : selectedCity, filter),
          listEvents(filter ? "" : selectedCity, query, filter),
        ]);
        return {
          tracks: orderByDistance(tracksResult, origin),
          artists: orderByDistance(artistsResult, origin),
          events: orderByDistance(eventsResult, origin),
        };
      };

      let result = await runQuery(requestedScope);
      let fallbackKind: "none" | "nearby" | "new_releases" | "most_heard" = "none";
      let radiusKm: number | null = null;
      let scopeLabel = requestedScope?.label || (query ? "Brasil" : selectedCity || "Brasil");

      if (!input.search && origin && input.genre === "Tudo" && !result.tracks.length && !result.artists.length && !result.events.length) {
        for (const radius of [50, 100, 200, 500]) {
          const nearbyMunicipalities = municipalitiesWithin(origin, radius).map(entry => entry.item);
          const nearbyScope: PlaceScope = {
            kind: "municipality",
            label: `${origin.name}, ${origin.uf} · até ${radius} km`,
            municipalityCodes: nearbyMunicipalities.map(item => item.code),
            center: { latitude: origin.latitude, longitude: origin.longitude },
          };
          const nearby = await runQuery(nearbyScope);
          if (nearby.tracks.length || nearby.artists.length || nearby.events.length) {
            result = nearby;
            fallbackKind = "nearby";
            radiusKm = radius;
            scopeLabel = nearbyScope.label;
            break;
          }
        }
        if (!result.tracks.length && !result.artists.length && !result.events.length) {
          const [recent, popular, artistsResult] = await Promise.all([findTracks(undefined, "Tudo", ""), findPopularTracks(20), findArtists()]);
          const combined = new Map<number, (typeof recent)[number] | (typeof popular)[number]>();
          [...recent, ...popular].forEach(track => combined.set(track.id, track));
          const fallbackTracks = [...combined.values()].slice(0, 40);
          result = { tracks: fallbackTracks, artists: artistsResult, events: [] };
          fallbackKind = popular.length ? "most_heard" : fallbackTracks.length ? "new_releases" : "none";
          scopeLabel = "Brasil · lançamentos e mais ouvidos";
        }
      }

      if (!result.tracks.length && !result.artists.length && !result.events.length) return { ...publicDiscoveryEmpty(input, "empty"), scopeLabel, radiusKm };
      return {
        tracks: result.tracks.map(track => ({ ...track, duration: track.duration ?? 0, releaseType: track.releaseType ?? "single", creditsNote: track.creditsNote ?? "", cover: track.cover ?? undefined, embedUrl: track.externalUrl ? parseExternalTrackUrl(track.externalUrl)?.embedUrl ?? null : null, accent: "#e53946" })),
        artists: result.artists.map(artist => ({ id: artist.id, name: artist.name, handle: artist.handle, profileType: artist.profileType ?? "solo", genre: artist.genre ?? "", bio: artist.bio ?? "", manifesto: artist.manifesto ?? "", city: artist.city, image: artist.avatarUrl ?? undefined, coverUrl: artist.coverUrl ?? undefined, accent: "#e53946", followers: "—", supportUrl: artist.supportUrl ?? undefined, pixUrl: artist.pixUrl ?? undefined, merchUrl: artist.merchUrl ?? undefined, instagramUrl: artist.instagramUrl ?? undefined, bandcampUrl: artist.bandcampUrl ?? undefined })),
        events: result.events.map(event => ({ ...event, day: event.eventDate.toLocaleDateString("pt-BR", { day: "2-digit" }), month: event.eventDate.toLocaleDateString("pt-BR", { month: "short" }).replace(".", "").toUpperCase(), time: event.eventDate.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }), isoDate: event.eventDate.toISOString(), color: "coral" as const, interest: Number(event.interest ?? 0) })),
        source: "database" as const,
        city: input.city,
        genres: sceneGenres,
        playlists: [],
        activity: [],
        fallbackKind,
        scopeLabel,
        radiusKm,
      };
      } catch (error) {
        console.error("[scene.discovery] catalog query failed", error instanceof Error ? error.message : "UnknownError");
        return publicDiscoveryEmpty(input, "unavailable");
      }
    }),

    setAccountType: protectedProcedure.input(z.object({ accountType: z.enum(["listener", "artist"]) })).mutation(async ({ ctx, input }) => {
      const updated = await setAccountType(ctx.user.id, input.accountType);
      return { accountType: input.accountType, persisted: updated };
    }),
    listenerProfile: protectedProcedure.query(({ ctx }) => getListenerProfile(ctx.user.id)),
    updateListenerProfile: protectedProcedure.input(z.object({ city: z.string().trim().min(2).max(120), fullName: z.string().trim().min(2).max(160).optional(), phone: z.string().trim().max(40).optional(), interests: z.array(z.string().trim().min(1).max(80)).max(20).optional(), sexGender: z.string().trim().max(80).optional(), favoriteGenres: z.string().trim().max(255).optional(), publicBio: z.string().trim().max(500).optional() })).mutation(async ({ ctx, input }) => {
      const municipality = resolveMunicipality(input.city);
      if (!municipality) throw new TRPCError({ code: "BAD_REQUEST", message: "Escolha um município válido com UF, como Campinas, SP." });
      const interests = input.interests ?? (input.favoriteGenres || "").split(",").map(value => value.trim()).filter(Boolean).slice(0, 20);
      const persisted = await updateListenerProfile(ctx.user.id, { fullName: input.fullName || ctx.user.name?.trim() || "Ouvinte", phone: input.phone || "", city: `${municipality.name}, ${municipality.uf}`, municipalityCode: municipality.code, interests, sexGender: input.sexGender });
      return { persisted };
    }),

    library: protectedProcedure.query(({ ctx }) => getUserLibrary(ctx.user.id)),
    notifications: protectedProcedure.query(({ ctx }) => listNotifications(ctx.user.id)),
    markNotificationsRead: protectedProcedure.mutation(({ ctx }) => markNotificationsRead(ctx.user.id)),
    createCustomNotification: protectedProcedure.input(z.object({ title: z.string().trim().min(3).max(220), body: z.string().trim().min(3).max(1000), href: z.string().trim().max(255).optional() })).mutation(async ({ ctx, input }) => {
      if (!canBroadcast(ctx.user)) throw new TRPCError({ code: "FORBIDDEN", message: "Sua função não permite enviar avisos." });
      return createCustomNotification(input);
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

    myArtistProfile: protectedProcedure.query(async ({ ctx }) => (await getArtistByOwnerId(ctx.user.id)) ?? null),
    myArtistProfileReadiness: protectedProcedure.query(async ({ ctx }) => {
      const profile = await getArtistByOwnerId(ctx.user.id);
      if (!profile) return { complete: false, missing: ["ficha artística"] };
      return assessArtistProfile(profile);
    }),
    artistStats: protectedProcedure.query(({ ctx }) => getArtistStats(ctx.user.id)),
    artistCatalog: protectedProcedure.query(({ ctx }) => getArtistCatalog(ctx.user.id)),
    myEvents: protectedProcedure.query(({ ctx }) => listArtistEvents(ctx.user.id)),
    updateTrackCredits: protectedProcedure.input(z.object({ trackId: z.number().int().positive(), credits: z.array(z.object({ name: z.string().trim().min(1).max(160), role: z.string().trim().min(1).max(100) })).max(30) })).mutation(async ({ ctx, input }) => {
      if (ctx.user.accountType !== "artist" && ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN", message: "Apenas artistas podem editar créditos." });
      const updated = await updateTrackCredits(ctx.user.id, input.trackId, input.credits);
      if (updated === null) throw new TRPCError({ code: "NOT_FOUND", message: "Faixa não encontrada no seu catálogo." });
      if (!updated) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Não foi possível salvar os créditos." });
      return { persisted: true, count: input.credits.length };
    }),
    artistDetail: publicProcedure.input(z.object({ handle: z.string().trim().min(2).max(81).regex(/^@?[a-zA-Z0-9_]{2,80}$/) })).query(({ input }) => getPublicArtistDetail(input.handle)),
    trackDetail: publicProcedure.input(z.object({ id: z.number().int().positive() })).query(({ input }) => getTrackDetail(input.id)),
    eventDetail: publicProcedure.input(z.object({ id: z.number().int().positive() })).query(({ input }) => getEventDetail(input.id)),

    createArtistProfile: protectedProcedure.input(z.object({ name: z.string().trim().min(2).max(160), handle: z.string().trim().min(2).max(80).regex(/^@?[a-zA-Z0-9_]+$/), city: z.string().trim().min(2).max(120), contactEmail: z.string().trim().email().max(320), members: z.string().trim().min(2).max(2000), distributionConsentAccepted: z.literal(true), authorshipDeclared: z.literal(true), profileType: z.enum(["solo", "band", "mc", "producer", "dj", "collective", "label", "venue"]).default("band"), genre: z.string().trim().max(80).optional(), bio: z.string().trim().max(1000).optional(), manifesto: z.string().trim().max(1500).optional(), avatarUrl: z.string().url().max(2048).optional(), coverUrl: z.string().url().max(2048).optional(), supportUrl: z.string().url().max(2048).optional(), pixUrl: z.string().trim().max(255).optional(), merchUrl: z.string().url().max(2048).optional(), instagramUrl: z.string().url().max(2048).optional(), bandcampUrl: z.string().url().max(2048).optional() })).mutation(async ({ ctx, input }) => {
      if (ctx.user.accountType !== "artist" && ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN", message: "Ative o perfil de artista antes de continuar." });
      const handle = input.handle.startsWith("@") ? input.handle : `@${input.handle}`;
      try {
        const profile = await createArtistProfile(ctx.user.id, { ...input, handle });
        if (!profile) return { persisted: false, profile: null };
        return { persisted: true, profile };
      } catch (error) {
        if (String(error).toLowerCase().includes("duplicate")) throw new TRPCError({ code: "CONFLICT", message: "Esse @ já está em uso. Escolha outro." });
        throw error;
      }
    }),

    updateArtistProfile: protectedProcedure.input(z.object({ name: z.string().trim().min(2).max(160).optional(), handle: z.string().trim().min(2).max(80).regex(/^@?[a-zA-Z0-9_]+$/).optional(), city: z.string().trim().min(2).max(120).optional(), contactEmail: z.string().trim().email().max(320).optional(), members: z.string().trim().min(2).max(2000).optional(), profileType: z.enum(["solo", "band", "mc", "producer", "dj", "collective", "label", "venue"]).optional(), genre: z.string().trim().max(80).optional(), bio: z.string().trim().max(1000).optional(), manifesto: z.string().trim().max(1500).optional(), avatarUrl: z.union([z.string().url().max(2048), z.null()]).optional(), coverUrl: z.union([z.string().url().max(2048), z.null()]).optional(), instagramUrl: z.string().url().max(2048).optional(), bandcampUrl: z.string().url().max(2048).optional(), supportUrl: z.string().url().max(2048).optional(), pixUrl: z.string().trim().max(255).optional(), merchUrl: z.string().url().max(2048).optional() }).refine(input => Object.keys(input).length > 0, "Informe ao menos um campo para atualizar.")).mutation(async ({ ctx, input }) => {
      if (ctx.user.accountType !== "artist" && ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN", message: "Ative o perfil de artista antes de editar." });
      const handle = input.handle ? (input.handle.startsWith("@") ? input.handle : `@${input.handle}`) : undefined;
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
      if (result.missing) throw new TRPCError({ code: "NOT_FOUND", message: "Essa faixa não está disponível para salvar." });
      return result;
    }),
    takedownTrack: protectedProcedure.input(z.object({ trackId: z.number().int().positive(), reason: z.string().trim().max(500).optional() })).mutation(async ({ ctx, input }) => {
      if (ctx.user.accountType !== "artist" && ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN", message: "Apenas artistas podem remover suas faixas." });
      const removed = await takedownTrack(ctx.user.id, input.trackId, input.reason);
      if (!removed) throw new TRPCError({ code: "NOT_FOUND", message: "Faixa não encontrada ou já removida." });
      return { removed: true };
    }),
    updateTrack: protectedProcedure.input(z.object({ id: z.number().int().positive(), title: z.string().trim().min(1).max(180), album: z.string().max(180).optional(), genre: z.string().max(80).optional(), description: z.string().max(1000).optional(), creditsNote: z.string().max(1500).optional(), releaseType: z.enum(["single", "ep", "album", "demo", "live", "split", "compilation"]).optional(), visibility: z.enum(["public", "private"]).optional() })).mutation(async ({ ctx, input }) => {
      if (ctx.user.accountType !== "artist" && ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN", message: "Apenas artistas podem editar faixas." });
      const { id, ...fields } = input;
      const updated = await updateArtistTrack(ctx.user.id, id, fields);
      if (!updated) throw new TRPCError({ code: "NOT_FOUND", message: "Faixa não encontrada neste perfil artístico." });
      return { updated: true };
    }),
    deleteTrack: protectedProcedure.input(z.object({ trackId: z.number().int().positive(), confirmation: z.literal("EXCLUIR") })).mutation(async ({ ctx, input }) => {
      if (ctx.user.accountType !== "artist" && ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN", message: "Apenas artistas podem excluir faixas do próprio catálogo." });
      const deleted = await deleteArtistTrack(ctx.user.id, input.trackId);
      if (!deleted) throw new TRPCError({ code: "NOT_FOUND", message: "Faixa não encontrada neste perfil artístico." });
      await writeAuditLog({ actorId: ctx.user.id, action: "track.deleted", targetType: "track", targetId: input.trackId, metadata: { storageBytesMayRemain: true } });
      return { deleted: true, storageBytesMayRemain: true } as const;
    }),
    recordPlay: publicProcedure.input(z.object({ trackId: z.number().int().positive() })).mutation(async ({ ctx, input }) => ({ recorded: await recordTrackPlay(input.trackId, ctx.user?.id) })),

    requestUpload: protectedProcedure.input(z.object({ kind: z.enum(["audio", "image"]), fileName: z.string().trim().min(1).max(180), contentType: z.string().trim().min(1).max(120), size: z.number().int().positive() })).mutation(async ({ ctx }) => {
      if (ctx.user.accountType !== "artist" && ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN", message: "Apenas artistas podem enviar arquivos." });
      throw new TRPCError({ code: "BAD_REQUEST", message: "O envio direto por URL está desativado para impedir arquivos com extensão e MIME falsos. Use o envio autenticado do CENA, que verifica o conteúdo do arquivo." });
    }),

    cleanupUpload: protectedProcedure.input(z.object({ paths: z.array(z.string().trim().min(1).max(2048)).max(14) })).mutation(async ({ ctx }) => {
      if (ctx.user.accountType !== "artist" && ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN", message: "Apenas artistas podem solicitar limpeza de uploads." });
      // The runtime's v1/storage/delete endpoint is undocumented; do not claim or attempt physical deletion.
      return { attempted: 0, removed: 0, deletionAvailable: false, orphanPossible: true } as const;
    }),
    createPlaylist: protectedProcedure.input(z.object({ name: z.string().trim().min(1).max(160), collaborative: z.boolean().default(false) })).mutation(async ({ ctx, input }) => {
      const id = await createPlaylist(ctx.user.id, input.name, input.collaborative);
      return { id, name: input.name, collaborative: input.collaborative, persisted: id !== null };
    }),

    addTrackToPlaylist: protectedProcedure.input(z.object({ playlistId: z.number().int().positive(), trackId: z.number().int().positive() })).mutation(async ({ ctx, input }) => {
      const result = await addTrackToPlaylist(ctx.user.id, input.playlistId, input.trackId);
      if (result.reason === "FORBIDDEN") throw new TRPCError({ code: "FORBIDDEN", message: "Essa playlist não está aberta para colaboração." });
      if (result.reason === "NOT_FOUND" || result.reason === "TRACK_NOT_FOUND") throw new TRPCError({ code: "NOT_FOUND", message: "Playlist ou faixa não encontrada." });
      return result;
    }),

    updateEvent: protectedProcedure.input(z.object({ id: z.number().int().positive(), name: z.string().trim().min(1).max(180), venue: z.string().trim().min(1).max(180), city: z.string().trim().min(1).max(120), eventDate: z.string().datetime(), eventType: z.enum(["show", "battle", "cypher", "cultural_round", "diy_festival", "occupation", "zine_fair", "workshop", "listening_party", "release"]).default("show"), admissionType: z.enum(["ticket", "free", "contribution"]).default("ticket"), description: z.string().max(500).optional(), program: z.string().max(1000).optional(), accessibility: z.string().max(500).optional(), safeSpace: z.boolean().default(false), ageRating: z.string().max(40).optional(), ticketUrl: z.string().url().optional() })).mutation(async ({ ctx, input }) => {
      if (ctx.user.accountType !== "artist" && ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN", message: "Apenas artistas podem editar eventos." });
      const artistProfile = await getArtistByOwnerId(ctx.user.id);
      if (!artistProfile) throw new TRPCError({ code: "BAD_REQUEST", message: "Crie seu perfil artístico antes de editar um evento." });
      const completeness = assessArtistProfile(artistProfile);
      if (!completeness.complete) throw new TRPCError({ code: "PRECONDITION_FAILED", message: `Antes de editar um evento, complete o perfil do projeto: ${completeness.missing.join(", ")}.` });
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
    createEvent: protectedProcedure.input(z.object({ name: z.string().trim().min(1).max(180), venue: z.string().trim().min(1).max(180), city: z.string().trim().min(1).max(120), eventDate: z.string().datetime(), collectiveId: z.number().int().positive().optional(), eventType: z.enum(["show", "battle", "cypher", "cultural_round", "diy_festival", "occupation", "zine_fair", "workshop", "listening_party", "release"]).default("show"), admissionType: z.enum(["ticket", "free", "contribution"]).default("ticket"), description: z.string().max(500).optional(), program: z.string().max(1000).optional(), accessibility: z.string().max(500).optional(), safeSpace: z.boolean().default(false), ageRating: z.string().max(40).optional(), ticketUrl: z.string().url().optional() })).mutation(async ({ ctx, input }) => {
      if (ctx.user.accountType !== "artist" && ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN", message: "Apenas artistas podem criar eventos." });
      if (input.collectiveId) {
        const permission = await getCollectivePermission(ctx.user.id, input.collectiveId);
        if (!permission || !["owner", "editor", "agenda"].includes(permission)) throw new TRPCError({ code: "FORBIDDEN", message: "Você não pode publicar agenda neste coletivo." });
      }
      const db = await getDb();
      if (!db) return { persisted: false, id: null };
      const owner = await db.select({ id: artists.id, city: artists.city, name: artists.name, handle: artists.handle, profileType: artists.profileType, genre: artists.genre, bio: artists.bio, manifesto: artists.manifesto }).from(artists).where(eq(artists.ownerId, ctx.user.id)).limit(1);
      if (!owner[0]) throw new TRPCError({ code: "BAD_REQUEST", message: "Crie seu perfil de artista antes de criar um evento." });
      const completeness = assessArtistProfile(owner[0]);
      if (!completeness.complete) throw new TRPCError({ code: "PRECONDITION_FAILED", message: `Antes de publicar um evento, complete o perfil do projeto: ${completeness.missing.join(", ")}.` });
      const result = await db.insert(events).values({ ...input, artistId: owner[0].id, eventDate: new Date(input.eventDate) });
      const followers = await db.select({ userId: follows.followerId }).from(follows).where(eq(follows.artistId, owner[0].id));
      if (followers.length) await db.insert(notifications).values(followers.map(follower => ({ userId: follower.userId, kind: "event" as const, title: "Novo show na sua cena", body: `${input.name} foi adicionado à agenda.`, href: `/eventos/${Number(result[0].insertId)}` })));
      return { persisted: true, id: Number(result[0].insertId) };
    }),

    createTrack: protectedProcedure.input(z.object({ title: z.string().trim().min(1).max(180), album: z.string().max(180).optional(), genre: z.string().max(80).optional(), city: z.string().trim().min(1).max(120), collectiveId: z.number().int().positive().optional(), description: z.string().max(1000).optional(), releaseType: z.enum(["single", "ep", "album", "demo", "live", "split", "compilation"]).default("single"), releaseDate: z.string().datetime().optional(), visibility: z.enum(["public", "private"]).default("public"), sourceType: z.enum(["upload", "spotify", "youtube", "bandcamp", "soundcloud"]).default("upload"), externalUrl: z.string().trim().url().max(2048).optional(), creditsNote: z.string().max(1500).optional(), idempotencyKey: z.string().trim().min(16).max(64), coverUrl: z.string().trim().min(1).max(2048).optional(), bookletPages: z.array(z.string().trim().min(1).max(2048)).max(12).optional(), audioUrl: z.string().trim().min(1).max(2048).optional(), durationSeconds: z.number().int().nonnegative().optional(), rightsDeclared: z.literal(true), aiPolicyAccepted: z.literal(true) })).mutation(async ({ ctx, input }) => {
      if (ctx.user.accountType !== "artist" && ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN", message: "Apenas artistas podem enviar faixas." });
      const externalSource = input.externalUrl ? parseExternalTrackUrl(input.externalUrl) : null;
      if (input.sourceType === "upload" && !input.audioUrl) throw new TRPCError({ code: "BAD_REQUEST", message: "Envie um áudio próprio ou escolha uma fonte externa." });
      if (input.sourceType !== "upload" && (!externalSource || externalSource.sourceType !== input.sourceType)) throw new TRPCError({ code: "BAD_REQUEST", message: "Cole um link válido do provedor escolhido." });
      const ownedAudioPrefix = `private/cena/${ctx.user.id}/audio/`;
      const ownedCoverPrefix = `/manus-storage/public/cena/${ctx.user.id}/image/`;
      if ((input.audioUrl && !input.audioUrl.startsWith(ownedAudioPrefix)) || (input.coverUrl && !input.coverUrl.startsWith(ownedCoverPrefix)) || (input.bookletPages ?? []).some(page => !page.startsWith(ownedCoverPrefix))) throw new TRPCError({ code: "BAD_REQUEST", message: "Os arquivos precisam ser enviados pelo fluxo oficial da Cena." });
      if (input.collectiveId) {
        const permission = await getCollectivePermission(ctx.user.id, input.collectiveId);
        if (!permission || !["owner", "editor"].includes(permission)) throw new TRPCError({ code: "FORBIDDEN", message: "Você não pode publicar faixas neste coletivo." });
      }
      const db = await getDb();
      if (!db) return { persisted: false, id: null };
      const owner = await db.select({ id: artists.id, city: artists.city, name: artists.name, handle: artists.handle, profileType: artists.profileType, genre: artists.genre, bio: artists.bio, manifesto: artists.manifesto }).from(artists).where(eq(artists.ownerId, ctx.user.id)).limit(1);
      if (!owner[0]) throw new TRPCError({ code: "BAD_REQUEST", message: "Crie seu perfil de artista antes de enviar uma faixa." });
      const completeness = assessArtistProfile(owner[0]);
      if (!completeness.complete) throw new TRPCError({ code: "PRECONDITION_FAILED", message: `Antes de publicar, complete o perfil do projeto: ${completeness.missing.join(", ")}.` });
      const artistCity = owner[0].city?.trim();
      if (!artistCity) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Complete a cidade do perfil artístico antes de publicar." });
      const existingByKey = await db.select({ id: tracks.id, artistId: tracks.artistId }).from(tracks).where(eq(tracks.idempotencyKey, input.idempotencyKey)).limit(1);
      if (existingByKey[0]) {
        if (existingByKey[0].artistId !== owner[0].id) throw new TRPCError({ code: "CONFLICT", message: "A chave de publicação já está vinculada a outro artista." });
        return { persisted: true, id: existingByKey[0].id, duplicate: true };
      }
      const existing = input.audioUrl ? await db.select({ id: tracks.id }).from(tracks).where(and(eq(tracks.artistId, owner[0].id), eq(tracks.audioUrl, input.audioUrl))).limit(1) : input.externalUrl ? await db.select({ id: tracks.id }).from(tracks).where(and(eq(tracks.artistId, owner[0].id), eq(tracks.externalUrl, input.externalUrl))).limit(1) : [];
      if (existing[0]) return { persisted: true, id: existing[0].id, duplicate: true };
      const { bookletPages, releaseDate, aiPolicyAccepted: _aiPolicyAccepted, ...trackInput } = input;
      const result = await db.insert(tracks).values({ ...trackInput, bookletPages: bookletPages ? JSON.stringify(bookletPages) : null, releaseDate: releaseDate ? new Date(releaseDate) : null, artistId: owner[0].id, city: artistCity, rightsDeclaredAt: new Date() });
      const followers = await db.select({ userId: follows.followerId }).from(follows).where(eq(follows.artistId, owner[0].id));
      const shouldNotify = input.visibility === "public" && (!releaseDate || new Date(releaseDate).getTime() <= Date.now());
      if (shouldNotify && followers.length) await db.insert(notifications).values(followers.map(follower => ({ userId: follower.userId, kind: "release" as const, title: "Tem som novo na sua cena", body: `${input.title} acabou de chegar.`, href: `/faixas/${Number(result[0].insertId)}` })));
      await writeAuditLog({ actorId: ctx.user.id, action: "track.published", targetType: "track", targetId: Number(result[0].insertId), metadata: { title: input.title, city: artistCity } });
      return { persisted: true, id: Number(result[0].insertId) };
    }),
    createCollective: protectedProcedure.input(z.object({ name: z.string().trim().min(2).max(160), handle: z.string().trim().min(2).max(80).regex(/^@?[a-zA-Z0-9_]+$/), type: z.enum(["collective", "label", "venue", "media", "festival"]).default("collective"), city: z.string().trim().min(2).max(120), bio: z.string().trim().max(1000).optional(), manifesto: z.string().trim().max(1500).optional(), supportUrl: z.string().url().max(2048).optional(), pixUrl: z.string().trim().max(255).optional() })).mutation(async ({ ctx, input }) => {
      return { collective: await createCollective(ctx.user.id, input) };
    }),
    myCollectives: protectedProcedure.query(async ({ ctx }) => listUserCollectives(ctx.user.id)),
    pendingCollectiveInvites: protectedProcedure.query(({ ctx }) => listPendingCollectiveInvites(ctx.user.id)),
    acceptPendingCollectiveInvite: protectedProcedure.input(z.object({ inviteId: z.number().int().positive() })).mutation(async ({ ctx, input }) => {
      const result = await acceptPendingCollectiveInvite(ctx.user.id, input.inviteId);
      if (!result.accepted && result.reason === "ARTIST_PROFILE_REQUIRED") throw new TRPCError({ code: "BAD_REQUEST", message: "Crie um perfil de artista antes de aceitar." });
      if (!result.accepted) throw new TRPCError({ code: "BAD_REQUEST", message: "Este convite não está mais disponível." });
      return result;
    }),
    declineCollectiveInvite: protectedProcedure.input(z.object({ inviteId: z.number().int().positive() })).mutation(async ({ ctx, input }) => ({ declined: await declineCollectiveInvite(ctx.user.id, input.inviteId) })),
    createCollectiveInvite: protectedProcedure.input(z.object({ collectiveId: z.number().int().positive(), permission: z.enum(["editor", "agenda", "member"]), email: z.string().email().max(320).optional() })).mutation(async ({ ctx, input }) => {
      const invite = await createCollectiveInvite(ctx.user.id, input);
      if (!invite) throw new TRPCError({ code: "FORBIDDEN", message: "Apenas o proprietário pode criar convites." });
      return invite;
    }),
    previewCollectiveInvite: protectedProcedure.input(z.object({ token: z.string().trim().min(40).max(120) })).query(({ input }) => previewCollectiveInvite(input.token)),
    acceptCollectiveInvite: protectedProcedure.input(z.object({ token: z.string().trim().min(40).max(120) })).mutation(async ({ ctx, input }) => {
      const result = await acceptCollectiveInvite(ctx.user.id, input.token);
      if (!result.accepted && result.reason === "ARTIST_PROFILE_REQUIRED") throw new TRPCError({ code: "BAD_REQUEST", message: "Crie um perfil de artista antes de aceitar o convite." });
      if (!result.accepted && result.reason === "EMAIL_REQUIRED") throw new TRPCError({ code: "BAD_REQUEST", message: "Sua conta precisa ter e-mail para aceitar este convite nominal." });
      if (!result.accepted && result.reason === "INVITE_RECIPIENT_MISMATCH") throw new TRPCError({ code: "BAD_REQUEST", message: "Este convite foi enviado para outro e-mail." });
      if (!result.accepted) throw new TRPCError({ code: "BAD_REQUEST", message: "Este convite é inválido, expirou ou já foi usado." });
      return result;
    }),
    collectiveMembers: protectedProcedure.input(z.object({ collectiveId: z.number().int().positive() })).query(async ({ ctx, input }) => listCollectiveMembers(ctx.user.id, input.collectiveId)),
    addCollectiveMember: protectedProcedure.input(z.object({ collectiveId: z.number().int().positive(), artistId: z.number().int().positive(), permission: z.enum(["editor", "agenda", "member"]), memberRole: z.string().trim().max(100).optional() })).mutation(async ({ ctx, input }) => ({ added: await addCollectiveMember(ctx.user.id, input) })),
    removeCollectiveMember: protectedProcedure.input(z.object({ collectiveId: z.number().int().positive(), artistId: z.number().int().positive() })).mutation(async ({ ctx, input }) => ({ removed: await removeCollectiveMember(ctx.user.id, input) })),
    updateCollectiveMember: protectedProcedure.input(z.object({ collectiveId: z.number().int().positive(), artistId: z.number().int().positive(), permission: z.enum(["editor", "agenda", "member"]), memberRole: z.string().trim().max(100).optional() })).mutation(async ({ ctx, input }) => ({ updated: await updateCollectiveMember(ctx.user.id, input) })),
    auditLogs: protectedProcedure.query(async ({ ctx }) => {
      if (!canAudit(ctx.user)) throw new TRPCError({ code: "FORBIDDEN", message: "Sua função não permite consultar o histórico." });
      return listAuditLogs();
    }),
    moderationReports: protectedProcedure.input(z.object({ status: z.enum(["open", "reviewed", "resolved", "rejected"]).optional() }).optional()).query(async ({ ctx, input }) => {
      if (!canModerate(ctx.user)) throw new TRPCError({ code: "FORBIDDEN", message: "Sua função não permite consultar a moderação." });
      return listModerationReports(input?.status);
    }),
    updateModerationReport: protectedProcedure.input(z.object({ id: z.number().int().positive(), status: z.enum(["open", "reviewed", "resolved", "rejected"]) })).mutation(async ({ ctx, input }) => {
      if (!canModerate(ctx.user)) throw new TRPCError({ code: "FORBIDDEN", message: "Sua função não permite atualizar a moderação." });
      const updated = await updateModerationReport(input.id, input.status);
      if (updated) await writeAuditLog({ actorId: ctx.user.id, action: `moderation.${input.status}`, targetType: "report", targetId: input.id });
      return { updated };
    }),
    hideReportedContent: protectedProcedure.input(z.object({ reportId: z.number().int().positive() })).mutation(async ({ ctx, input }) => {
      if (!canModerate(ctx.user)) throw new TRPCError({ code: "FORBIDDEN", message: "Sua função não permite ocultar conteúdo." });
      const hidden = await hideReportedContent(input.reportId);
      if (hidden) await writeAuditLog({ actorId: ctx.user.id, action: "moderation.content_hidden", targetType: "report", targetId: input.reportId });
      return { hidden };
    }),
    reportContent: protectedProcedure.input(z.object({ targetType: z.enum(["track", "artist", "event", "collective"]), targetId: z.number().int().positive(), reason: z.string().trim().min(2).max(120), details: z.string().trim().max(1000).optional() })).mutation(async ({ ctx, input }) => {
      const result = await createModerationReport({ reporterId: ctx.user.id, ...input });
      if ("rateLimited" in result && result.rateLimited) throw new TRPCError({ code: "TOO_MANY_REQUESTS", message: "Você atingiu o limite de denúncias por hora. Tente novamente mais tarde." });
      if ("duplicate" in result && result.duplicate) return { reported: false, duplicate: true as const, id: result.id };
      if (result.missing) throw new TRPCError({ code: "NOT_FOUND", message: "O conteúdo não existe ou não está disponível para denúncia." });
      return { reported: true, id: result.id };
    }),
  }),
});

export type AppRouter = typeof appRouter;
