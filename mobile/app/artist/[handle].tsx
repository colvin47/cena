import { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Image, Pressable, Share, StyleSheet, Text, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Screen } from "@/components/Screen";
import { TrackCard } from "@/components/TrackCard";
import { theme } from "@/components/theme";
import { absoluteMediaUrl, getArtistDetail, getCENAWebOrigin } from "@/lib/cena-api";
import { openExternalUrl, safeExternalUrl } from "@/lib/external-links";
import type { ArtistDetail } from "@/lib/types";

export default function ArtistDetailScreen() {
  const params = useLocalSearchParams<{ handle: string }>();
  const router = useRouter();
  const handleParam = Array.isArray(params.handle) ? params.handle[0] : params.handle;
  const handle = (handleParam || "").replace(/^@/, "");
  const [detail, setDetail] = useState<ArtistDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [linkError, setLinkError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    if (!/^[a-zA-Z0-9_]{2,80}$/.test(handle)) {
      setDetail(null); setError("Este perfil não possui um identificador válido."); setLoading(false);
      return () => { active = false; };
    }
    setLoading(true); setDetail(null); setError(null);
    void getArtistDetail(handle).then(value => {
      if (active) setDetail(value);
    }).catch(reason => {
      if (active) setError(reason instanceof Error ? reason.message : "Não foi possível carregar este perfil.");
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [handle]);

  const tracks = useMemo(() => detail ? detail.tracks.map(track => ({ ...track, handle: detail.artist.handle })) : [], [detail]);
  const artist = detail?.artist;

  const shareArtist = async () => {
    if (!artist) return;
    let origin: string;
    try {
      origin = getCENAWebOrigin();
    } catch (reason) {
      setLinkError(reason instanceof Error ? reason.message : "Configure a origem HTTPS pública do CENA para gerar um link compartilhável.");
      return;
    }
    setLinkError(null);
    await Share.share({ message: `${artist.name} no CENA\n${origin}/artistas/${encodeURIComponent(artist.handle.replace(/^@/, ""))}` });
  };
  const openSupport = async (url?: string | null) => {
    setLinkError(null);
    if (!await openExternalUrl(url)) setLinkError("Este destino externo não está disponível ou não usa HTTP(S).");
  };

  return (
    <Screen>
      <Pressable onPress={() => router.canGoBack() ? router.back() : router.replace("/(tabs)")} style={styles.back} accessibilityRole="button"><Text style={styles.backText}>‹  Voltar</Text></Pressable>
      {loading && <View style={styles.loading}><ActivityIndicator color={theme.lime} /><Text style={styles.body}>Carregando perfil…</Text></View>}
      {!loading && error && <View style={styles.error}><Text style={styles.title}>Não foi possível abrir</Text><Text style={styles.body}>{error}</Text></View>}
      {!loading && !error && !detail && <View style={styles.error}><Text style={styles.title}>Perfil não encontrado</Text><Text style={styles.body}>Este perfil pode ter sido ocultado, removido ou estar indisponível.</Text></View>}
      {artist && <>
        <View style={styles.profile}>
          {absoluteMediaUrl(artist.coverUrl) ? <Image source={{ uri: absoluteMediaUrl(artist.coverUrl) }} style={styles.cover} accessibilityLabel={`Capa de ${artist.name}`} /> : null}
          {absoluteMediaUrl(artist.image || artist.avatarUrl) ? <Image source={{ uri: absoluteMediaUrl(artist.image || artist.avatarUrl) }} style={styles.avatar} accessibilityLabel={`Imagem de ${artist.name}`} /> : <View style={[styles.avatar, styles.avatarFallback]}><Text style={styles.avatarText}>{artist.name.slice(0, 1).toUpperCase()}</Text></View>}
          <Text style={styles.eyebrow}>PERFIL ARTÍSTICO PÚBLICO</Text>
          <Text style={styles.title}>{artist.name}</Text>
          <Text style={styles.meta}>{artist.handle} · {artist.city || "Cidade não informada"}{artist.genre ? ` · ${artist.genre}` : ""}</Text>
          {artist.bio && <Text style={styles.body}>{artist.bio}</Text>}
          {artist.manifesto && <Text style={styles.manifesto}>“{artist.manifesto}”</Text>}
          <View style={styles.profileActions}>
            <Pressable onPress={shareArtist} style={styles.outlineButton} accessibilityRole="button"><Text style={styles.outlineText}>Compartilhar artista</Text></Pressable>
            {safeExternalUrl(artist.supportUrl || artist.pixUrl) && <Pressable onPress={() => openSupport(artist.supportUrl || artist.pixUrl)} style={styles.supportButton} accessibilityRole="button"><Text style={styles.supportText}>Apoiar fora do CENA</Text></Pressable>}
            {safeExternalUrl(artist.merchUrl) && <Pressable onPress={() => openSupport(artist.merchUrl)} style={styles.outlineButton} accessibilityRole="button"><Text style={styles.outlineText}>Ver merch externo</Text></Pressable>}
          </View>
          {linkError && <Text style={styles.linkError}>{linkError}</Text>}
        </View>

        {!!tracks.length && <View style={styles.section}><Text style={styles.sectionTitle}>Faixas</Text>{tracks.map(track => <TrackCard key={`${track.id}-${track.artistId}`} track={track} queue={tracks} />)}</View>}

        {!!detail?.events.length && <View style={styles.section}><Text style={styles.sectionTitle}>Agenda</Text>{detail.events.filter(event => !event.canceledAt).map(event => <Pressable key={event.id} onPress={() => router.push(`/event/${event.id}` as never)} style={styles.eventCard} accessibilityRole="button"><Text style={styles.eventTitle}>{event.title}</Text><Text style={styles.body}>{event.place || "Local a confirmar"} · {event.city || artist.city || ""}</Text></Pressable>)}</View>}
      </>}
    </Screen>
  );
}

const styles = StyleSheet.create({
  back: { alignSelf: "flex-start", minHeight: 38, justifyContent: "center", paddingRight: 12 },
  backText: { color: theme.lime, fontSize: 13, fontWeight: "800" },
  profile: { alignItems: "flex-start", gap: 8, paddingTop: 7 },
  cover: { width: "100%", height: 150, borderRadius: 16, backgroundColor: theme.surfaceRaised },
  avatar: { width: 90, height: 90, borderRadius: 28, backgroundColor: theme.surfaceRaised },
  avatarFallback: { alignItems: "center", justifyContent: "center" },
  avatarText: { color: theme.lime, fontSize: 36, fontWeight: "900" },
  eyebrow: { color: theme.coral, fontSize: 9, fontWeight: "900", letterSpacing: 1.4, marginTop: 6 },
  title: { color: theme.text, fontSize: 27, lineHeight: 32, fontWeight: "900", letterSpacing: -0.7 },
  meta: { color: theme.lavender, fontSize: 10, fontWeight: "800" },
  body: { color: theme.muted, fontSize: 12, lineHeight: 18 },
  manifesto: { color: theme.text, fontSize: 14, fontStyle: "italic", lineHeight: 21, marginTop: 2 },
  profileActions: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 4 },
  outlineButton: { borderWidth: 1, borderColor: theme.line, borderRadius: 12, minHeight: 40, justifyContent: "center", paddingHorizontal: 12 },
  outlineText: { color: theme.text, fontSize: 10, fontWeight: "800" },
  supportButton: { backgroundColor: theme.lime, borderRadius: 12, minHeight: 40, justifyContent: "center", paddingHorizontal: 12 },
  supportText: { color: theme.background, fontSize: 10, fontWeight: "900" },
  loading: { flexDirection: "row", gap: 10, alignItems: "center", paddingVertical: 14 },
  error: { padding: 15, borderRadius: 15, backgroundColor: theme.surface, gap: 7 },
  section: { gap: 9 },
  sectionTitle: { color: theme.text, fontSize: 17, fontWeight: "900" },
  eventCard: { padding: 13, gap: 6, borderRadius: 13, backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.line },
  eventTitle: { color: theme.text, fontSize: 13, fontWeight: "800" },
  linkError: { color: theme.coral, fontSize: 10 },
});
