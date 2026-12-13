import { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Image, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import * as Location from "expo-location";
import { useRouter } from "expo-router";
import { Screen } from "@/components/Screen";
import { TrackCard } from "@/components/TrackCard";
import { theme } from "@/components/theme";
import { absoluteMediaUrl, getDiscovery } from "@/lib/cena-api";
import type { DiscoveryResult, SceneEvent } from "@/lib/types";
import { useLocalCity } from "@/hooks/LocalCity";
import { useLocalLibrary } from "@/hooks/LocalLibrary";

function SectionTitle({ title, action }: { title: string; action?: string }) {
  return <View style={styles.sectionTitleRow}><Text style={styles.sectionTitle}>{title}</Text>{action ? <Text style={styles.sectionAction}>{action}</Text> : null}</View>;
}

function eventDate(event: SceneEvent) {
  const dateValue = event.isoDate || event.eventDate;
  if (dateValue) {
    const date = new Date(dateValue);
    if (!Number.isNaN(date.getTime())) return `${date.toLocaleDateString("pt-BR", { day: "2-digit", month: "short" })} · ${event.time || date.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}`;
  }
  return [event.day, event.month, event.time].filter(Boolean).join(" · ") || "Data a confirmar";
}

export default function DiscoverScreen() {
  const router = useRouter();
  const cityState = useLocalCity();
  const library = useLocalLibrary();
  const [cityDraft, setCityDraft] = useState(cityState.city);
  const [search, setSearch] = useState("");
  const [genre, setGenre] = useState("Tudo");
  const [result, setResult] = useState<DiscoveryResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [locating, setLocating] = useState(false);
  const [locationMessage, setLocationMessage] = useState<string | null>(null);

  useEffect(() => setCityDraft(cityState.city), [cityState.city]);

  useEffect(() => {
    if (!cityState.ready) return;
    let active = true;
    const timer = setTimeout(() => {
      setLoading(true);
      setError(null);
      setResult(null);
      // Cidade é contexto para a Home. Uma busca digitada ou por estilo não deve
      // ficar presa ao município salvo: o endpoint recebe city vazio e consulta o país.
      const localContext = !search.trim() && genre === "Tudo";
      const queryCity = localContext ? cityState.city : "";
      void getDiscovery({ city: queryCity, genre, search }).then(value => {
        if (active) setResult(value);
      }).catch(reason => {
        if (active) setError(reason instanceof Error ? reason.message : "Não foi possível carregar a descoberta.");
      }).finally(() => { if (active) setLoading(false); });
    }, 260);
    return () => { active = false; clearTimeout(timer); };
  }, [cityState.city, cityState.ready, genre, refreshKey, search]);

  const genres = useMemo(() => ["Tudo", ...(result?.genres || []).filter(value => value && value !== "Tudo")], [result?.genres]);
  const demo = result?.source === "seed";
  const saveCity = async () => {
    const saved = await cityState.setCity(cityDraft);
    if (saved) setRefreshKey(value => value + 1);
  };
  const useCurrentLocation = async () => {
    setLocating(true);
    setLocationMessage(null);
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== "granted") {
        setLocationMessage(permission.canAskAgain
          ? "Permissão não concedida. Você pode escolher a cidade manualmente ou tentar novamente."
          : "A permissão está desativada nas configurações. A cidade manual continua disponível.");
        return;
      }
      const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Low });
      const [place] = await Location.reverseGeocodeAsync({ latitude: position.coords.latitude, longitude: position.coords.longitude });
      const municipality = place?.city?.trim() || place?.subregion?.trim() || place?.district?.trim();
      if (!municipality) {
        setLocationMessage("Não conseguimos identificar o município. Você pode informá-lo manualmente.");
        return;
      }
      const resolvedCity = place?.region?.trim() ? `${municipality}, ${place.region.trim()}` : municipality;
      setCityDraft(resolvedCity);
      const saved = await cityState.setCity(resolvedCity);
      if (saved) {
        setLocationMessage(`Cidade definida como ${resolvedCity}. A localização exata não é salva.`);
        setRefreshKey(value => value + 1);
      }
    } catch {
      setLocationMessage("Não foi possível identificar a cidade pela localização. Você ainda pode escolhê-la manualmente.");
    } finally {
      setLocating(false);
    }
  };

  return (
    <Screen>
      <View style={styles.brandLine}><Text style={styles.wordmark}>CENA<Text style={styles.wordmarkDot}>.</Text></Text><Text style={styles.brandLabel}>MÚSICA DE PERTO</Text></View>
      <View style={styles.heroBlock}>
        <Text style={styles.eyebrow}>MÚSICA INDEPENDENTE, SEM FRONTEIRAS</Text>
        <Text style={styles.hero}>O som daqui.{"\n"}E de todo lugar.</Text>
        <Text style={styles.subtitle}>Comece pela sua cidade. Pesquise qualquer artista, faixa ou estilo pelo Brasil.</Text>
      </View>

      <View style={styles.quickCard}>
        <Text style={styles.quickEyebrow}>ACESSO RÁPIDO PARA TESTE</Text>
        <Text style={styles.quickTitle}>Explore o CENA sem precisar pesquisar</Text>
        <Text style={styles.quickCopy}>Use estes atalhos para conhecer as telas principais. A busca continua disponível logo abaixo.</Text>
        <View style={styles.quickGrid}>
          <Pressable style={styles.quickButton} onPress={() => router.push("/(tabs)/agenda" as never)} accessibilityRole="button">
            <Text style={styles.quickButtonTitle}>Agenda</Text>
            <Text style={styles.quickButtonCopy}>Eventos e encontros</Text>
          </Pressable>
          <Pressable style={styles.quickButton} onPress={() => router.push("/(tabs)/library" as never)} accessibilityRole="button">
            <Text style={styles.quickButtonTitle}>Salvos</Text>
            <Text style={styles.quickButtonCopy}>Biblioteca e player</Text>
          </Pressable>
          <Pressable style={styles.quickButton} onPress={() => router.push("/(tabs)/account" as never)} accessibilityRole="button">
            <Text style={styles.quickButtonTitle}>Conta</Text>
            <Text style={styles.quickButtonCopy}>Ouvinte e artista</Text>
          </Pressable>
          <Pressable style={styles.quickButton} onPress={() => { setSearch(""); setGenre("Tudo"); setRefreshKey(value => value + 1); }} accessibilityRole="button">
            <Text style={styles.quickButtonTitle}>Descobrir</Text>
            <Text style={styles.quickButtonCopy}>Amostra do catálogo</Text>
          </Pressable>
        </View>
      </View>

      <View style={styles.cityCard}>
        <Text style={styles.fieldLabel}>CIDADE PARA CONTEXTUALIZAR A DESCOBERTA · OPCIONAL</Text>
        <View style={styles.cityRow}>
          <TextInput value={cityDraft} onChangeText={setCityDraft} onSubmitEditing={() => void saveCity()} placeholder="Cidade, UF" placeholderTextColor={theme.muted} returnKeyType="search" style={styles.cityInput} accessibilityLabel="Cidade para descoberta" />
          <Pressable disabled={!cityState.ready} style={[styles.cityButton, !cityState.ready && styles.disabledButton]} onPress={() => void saveCity()} accessibilityRole="button"><Text style={styles.cityButtonText}>{cityState.ready ? "SALVAR" : "…"}</Text></Pressable>
        </View>
        {Platform.OS !== "web" ? <Pressable disabled={locating || !cityState.ready} style={[styles.locationButton, (locating || !cityState.ready) && styles.disabledButton]} onPress={() => void useCurrentLocation()} accessibilityRole="button" accessibilityLabel="Usar localização atual para encontrar a cidade">
          {locating ? <ActivityIndicator color={theme.coral} size="small" /> : null}
          <Text style={styles.locationButtonText}>{locating ? "IDENTIFICANDO CIDADE…" : "USAR MINHA LOCALIZAÇÃO ATUAL"}</Text>
        </Pressable> : null}
        {locationMessage ? <View style={styles.locationMessage}><Text style={styles.cityNote}>{locationMessage}</Text>{locationMessage.includes("configurações") && Platform.OS !== "web" ? <Pressable onPress={() => void Linking.openSettings()}><Text style={styles.retry}>Abrir configurações</Text></Pressable> : null}</View> : null}
        {cityState.error ? <View style={styles.noticeError}><Text style={styles.noticeCopy}>{cityState.error}</Text><Pressable onPress={cityState.retry}><Text style={styles.retry}>Tentar ler novamente</Text></Pressable></View> : null}
        {!cityState.city && <Text style={styles.cityNote}>Sem cidade salva, mostramos a descoberta ampla. Adicione uma cidade se quiser começar pelo que acontece por perto.</Text>}
        <Text style={styles.cityNote}>Opcional: só pedimos acesso à localização quando você toca no botão. Usamos o município para começar a descoberta por perto; coordenadas exatas não são salvas nem enviadas ao CENA.</Text>
      </View>

      <TextInput value={search} onChangeText={setSearch} placeholder="Buscar artista, faixa, gênero ou evento" placeholderTextColor={theme.muted} returnKeyType="search" style={styles.searchInput} accessibilityLabel="Buscar música independente" />
      {(search.trim() || genre !== "Tudo") && <Text style={styles.cityNote}>Busca ampla: resultados de todas as cidades.</Text>}

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.genreRow}>
        {genres.map(item => <Pressable key={item} onPress={() => setGenre(item)} style={[styles.genreChip, genre === item && styles.genreChipActive]}><Text style={[styles.genreText, genre === item && styles.genreTextActive]}>{item}</Text></Pressable>)}
      </ScrollView>

      {demo && <View style={styles.noticeDemo}><Text style={styles.noticeTitle}>AMOSTRA DE DEMONSTRAÇÃO</Text><Text style={styles.noticeCopy}>Estes itens são ilustrativos e não representam uploads ou atividade real.</Text></View>}
      {result?.source === "unavailable" && <View style={styles.noticeError}><Text style={styles.noticeTitle}>CATÁLOGO INDISPONÍVEL</Text><Text style={styles.noticeCopy}>O serviço de descoberta não respondeu. Tente novamente em instantes.</Text></View>}
      {error && <View style={styles.noticeError}><Text style={styles.noticeTitle}>NÃO FOI POSSÍVEL CONECTAR</Text><Text style={styles.noticeCopy}>{error}</Text><Pressable onPress={() => setRefreshKey(value => value + 1)}><Text style={styles.retry}>Tentar novamente</Text></Pressable></View>}
      {(library.error || library.saveError) && <View style={styles.noticeError}><Text style={styles.noticeTitle}>BIBLIOTECA LOCAL</Text><Text style={styles.noticeCopy}>{library.error || library.saveError}</Text>{library.error ? <Pressable onPress={library.retry}><Text style={styles.retry}>Tentar ler novamente</Text></Pressable> : library.saveError ? <Pressable onPress={() => void library.retrySave()}><Text style={styles.retry}>Tentar salvar novamente</Text></Pressable> : null}</View>}

      <View style={styles.section}>
        <SectionTitle title={cityState.city && !search.trim() && genre === "Tudo" ? "Faixas perto de você" : "Faixas para descobrir"} action={cityState.city && !search.trim() && genre === "Tudo" ? cityState.city : "Todas as cidades"} />
        {result?.scopeLabel && result.source !== "unavailable" ? <Text style={styles.scopeNote}>{result.fallbackKind === "nearby" ? "Ampliamos a descoberta por proximidade: " : result.fallbackKind === "most_heard" || result.fallbackKind === "new_releases" ? "Complemento nacional real: " : "Escopo da descoberta: "}{result.scopeLabel}</Text> : null}
        {loading && !result ? <View style={styles.loading}><ActivityIndicator color={theme.lime} /><Text style={styles.emptyCopy}>Procurando música perto de você…</Text></View> : null}
        {result?.tracks.map(track => <TrackCard key={`${track.id}-${track.artistId}-${track._demo ? "demo" : "real"}`} track={track} queue={result.tracks} isDemo={demo} />)}
        {!loading && result && result.tracks.length === 0 && <Text style={styles.emptyCopy}>{result.source === "empty" && cityState.city && !search.trim() && genre === "Tudo" ? `Ainda não há faixas publicadas para ${cityState.city}. A busca ampla continua disponível acima.` : "Nenhuma faixa corresponde a estes filtros. Tente outro termo ou estilo."}</Text>}
      </View>

      {!!result?.artists.length && <View style={styles.section}>
        <SectionTitle title="Artistas daqui" />
        {result.artists.map(artist => {
          const image = absoluteMediaUrl(artist.image || artist.avatarUrl);
          return <Pressable disabled={demo} key={`${artist.id}-${demo ? "demo" : "real"}`} style={styles.artistCard} onPress={() => router.push(`/artist/${encodeURIComponent(artist.handle.replace(/^@/, ""))}` as never)} accessibilityRole={demo ? undefined : "link"}>
            {image ? <Image source={{ uri: image }} style={styles.artistImage} /> : <View style={[styles.artistImage, styles.artistFallback]}><Text style={styles.artistInitial}>{artist.name.slice(0, 1).toUpperCase()}</Text></View>}
            <View style={styles.artistCopy}><Text style={styles.artistName}>{artist.name}</Text><Text style={styles.artistMeta}>{artist.city || cityState.city} · {artist.genre || "Independente"}</Text></View>
            {demo && <Text style={styles.demoTag}>AMOSTRA</Text>}
          </Pressable>;
        })}
      </View>}

      {!!result?.events.length && <View style={styles.section}>
        <SectionTitle title="Próximos encontros" />
        {result.events.map(event => <Pressable disabled={demo} key={`${event.id}-${demo ? "demo" : "real"}`} style={styles.eventCard} onPress={() => router.push(`/event/${event.id}` as never)} accessibilityRole={demo ? undefined : "link"}>
          <View style={styles.eventDate}><Text style={styles.eventDateText}>{eventDate(event)}</Text></View>
          <Text style={styles.eventName}>{event.title}</Text>
          <Text style={styles.eventMeta}>{event.place || "Local a confirmar"} · {event.city || cityState.city}</Text>
          {demo && <Text style={styles.demoTag}>AMOSTRA</Text>}
        </Pressable>)}
      </View>}

      {result?.source === "empty" && <View style={styles.emptyCard}><Text style={styles.emptyTitle}>A cena cresce com quem faz.</Text><Text style={styles.emptyCopy}>Ainda não há publicações nesta região. Volte mais tarde ou procure uma cidade próxima.</Text></View>}
      <Text style={styles.footer}>CENA · MÚSICA INDEPENDENTE, PERTO DE VOCÊ</Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  brandLine: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  wordmark: { color: theme.text, fontSize: 26, fontWeight: "900", letterSpacing: -1.2 },
  wordmarkDot: { color: theme.coral },
  brandLabel: { color: theme.lime, fontSize: 9, fontWeight: "900", letterSpacing: 1.6 },
  heroBlock: { gap: 7, paddingTop: 8 },
  eyebrow: { color: theme.coral, fontSize: 10, fontWeight: "900", letterSpacing: 1.5 },
  hero: { color: theme.text, fontSize: 34, lineHeight: 38, fontWeight: "900", letterSpacing: -1.2 },
  subtitle: { color: theme.muted, fontSize: 13, lineHeight: 19, maxWidth: 310 },
  quickCard: { gap: 8, padding: 14, borderRadius: 16, borderWidth: 1, borderColor: "rgba(242,56,90,0.35)", backgroundColor: "rgba(242,56,90,0.09)" },
  quickEyebrow: { color: theme.peach, fontSize: 9, fontWeight: "900", letterSpacing: 1.2 },
  quickTitle: { color: theme.text, fontSize: 17, fontWeight: "900" },
  quickCopy: { color: theme.muted, fontSize: 11, lineHeight: 16 },
  quickGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  quickButton: { width: "48%", minHeight: 58, padding: 10, justifyContent: "center", borderRadius: 11, backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.line },
  quickButtonTitle: { color: theme.lime, fontSize: 12, fontWeight: "900" },
  quickButtonCopy: { color: theme.muted, fontSize: 9, marginTop: 3 },
  cityCard: { backgroundColor: theme.surface, borderColor: theme.line, borderWidth: 1, borderRadius: 16, padding: 14, gap: 8 },
  fieldLabel: { color: theme.lavender, fontSize: 9, fontWeight: "900", letterSpacing: 1.1 },
  cityRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  cityInput: { flex: 1, minHeight: 42, color: theme.text, fontSize: 15, fontWeight: "700", borderBottomWidth: 1, borderBottomColor: theme.line, paddingVertical: 8 },
  cityButton: { minHeight: 40, paddingHorizontal: 15, alignItems: "center", justifyContent: "center", borderRadius: 11, backgroundColor: theme.lime },
  disabledButton: { opacity: 0.5 },
  cityButtonText: { color: theme.background, fontSize: 11, fontWeight: "900", letterSpacing: 0.8 },
  cityNote: { color: theme.muted, fontSize: 10 },
  locationButton: { minHeight: 40, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, borderWidth: 1, borderColor: theme.coral, borderRadius: 11, paddingHorizontal: 12 },
  locationButtonText: { color: theme.coral, fontSize: 10, fontWeight: "900", letterSpacing: 0.5 },
  locationMessage: { gap: 4 },
  searchInput: { minHeight: 48, backgroundColor: theme.surface, borderColor: theme.line, borderWidth: 1, borderRadius: 13, paddingHorizontal: 14, color: theme.text, fontSize: 13 },
  genreRow: { gap: 8, paddingRight: 18 },
  genreChip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 22, borderWidth: 1, borderColor: theme.line, backgroundColor: theme.surface },
  genreChipActive: { borderColor: theme.lime, backgroundColor: "rgba(242,56,90,0.14)" },
  genreText: { color: theme.muted, fontSize: 11, fontWeight: "700" },
  genreTextActive: { color: theme.lime },
  noticeDemo: { backgroundColor: "rgba(255,179,190,0.12)", borderLeftWidth: 3, borderLeftColor: theme.peach, padding: 12, gap: 4 },
  noticeError: { backgroundColor: "rgba(255,118,95,0.10)", borderLeftWidth: 3, borderLeftColor: theme.coral, padding: 12, gap: 4 },
  noticeTitle: { color: theme.peach, fontSize: 10, fontWeight: "900", letterSpacing: 1 },
  noticeCopy: { color: theme.text, fontSize: 11, lineHeight: 16 },
  retry: { color: theme.lime, fontSize: 12, fontWeight: "800", marginTop: 5 },
  section: { gap: 10 },
  sectionTitleRow: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", marginTop: 2 },
  sectionTitle: { color: theme.text, fontSize: 17, fontWeight: "900", letterSpacing: -0.3 },
  sectionAction: { color: theme.muted, fontSize: 10 },
  scopeNote: { color: theme.muted, fontSize: 10, lineHeight: 15 },
  loading: { flexDirection: "row", gap: 10, alignItems: "center", paddingVertical: 14 },
  emptyCopy: { color: theme.muted, fontSize: 12, lineHeight: 18 },
  artistCard: { flexDirection: "row", alignItems: "center", gap: 12, padding: 10, borderRadius: 14, borderWidth: 1, borderColor: theme.line, backgroundColor: theme.surface },
  artistImage: { width: 46, height: 46, borderRadius: 15, backgroundColor: theme.surfaceRaised },
  artistFallback: { alignItems: "center", justifyContent: "center" },
  artistInitial: { color: theme.lime, fontSize: 19, fontWeight: "900" },
  artistCopy: { flex: 1, gap: 4 },
  artistName: { color: theme.text, fontSize: 13, fontWeight: "800" },
  artistMeta: { color: theme.muted, fontSize: 10 },
  demoTag: { color: theme.peach, fontSize: 8, fontWeight: "900", letterSpacing: 0.8 },
  eventCard: { padding: 13, gap: 5, borderRadius: 14, borderWidth: 1, borderColor: theme.line, backgroundColor: theme.surface },
  eventDate: { alignSelf: "flex-start", paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8, backgroundColor: "rgba(166,154,255,0.12)" },
  eventDateText: { color: theme.lavender, fontSize: 9, fontWeight: "900" },
  eventName: { color: theme.text, fontSize: 14, fontWeight: "900" },
  eventMeta: { color: theme.muted, fontSize: 10 },
  emptyCard: { padding: 16, gap: 7, borderRadius: 15, backgroundColor: theme.surfaceRaised },
  emptyTitle: { color: theme.text, fontSize: 16, fontWeight: "900" },
  footer: { color: theme.muted, fontSize: 8, letterSpacing: 1.1, textAlign: "center", paddingVertical: 8 },
});
