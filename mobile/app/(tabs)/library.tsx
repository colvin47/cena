import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { Screen } from "@/components/Screen";
import { TrackCard } from "@/components/TrackCard";
import { theme } from "@/components/theme";
import { useLocalLibrary } from "@/hooks/LocalLibrary";
import { useCenaAudio } from "@/hooks/CenaAudio";

export default function LibraryScreen() {
  const library = useLocalLibrary();
  const audio = useCenaAudio();
  return (
    <Screen>
      <View style={styles.header}><Text style={styles.eyebrow}>SEUS SALVOS</Text><Text style={styles.title}>Seu canto.</Text><Text style={styles.subtitle}>Sem login, os salvos ficam neste aparelho. Com uma conta conectada, eles são sincronizados com sua biblioteca privada.</Text></View>
      <View style={styles.privateCard}><Text style={styles.privateTitle}>Biblioteca privada</Text><Text style={styles.privateBody}>Os favoritos não aparecem no perfil público. Se estiver offline, o CENA mantém a cópia local e tenta sincronizar novamente quando a conexão voltar.</Text></View>
      {library.loading && <View style={styles.loading}><ActivityIndicator color={theme.lime} /><Text style={styles.subtitle}>Abrindo sua caixa de sons…</Text></View>}
      {library.error && <View style={styles.empty}><Text style={styles.emptyTitle}>Seus salvos continuam protegidos.</Text><Text style={styles.subtitle}>{library.error}</Text><Pressable onPress={library.retry}><Text style={styles.retry}>Tentar abrir de novo</Text></Pressable></View>}
      {library.saveError && <View style={styles.empty}><Text style={styles.subtitle}>{library.saveError}</Text><Pressable disabled={library.saving} onPress={() => void library.retrySave()}><Text style={styles.retry}>{library.saving ? "Salvando…" : "Tentar salvar de novo"}</Text></Pressable></View>}
      {library.ready && library.tracks.length === 0 && <View style={styles.empty}><Text style={styles.emptyTitle}>Seu cantinho ainda está vazio.</Text><Text style={styles.subtitle}>Salve uma faixa em Descobrir para montar sua seleção neste aparelho.</Text></View>}
      {library.tracks.map(track => <TrackCard key={`${track.id}-${track.artistId}-${track._demo ? "demo" : "real"}`} track={track} queue={library.tracks} isDemo={Boolean(track._demo)} />)}
      {audio.currentTrack && <Pressable onPress={audio.clearPlayer} style={styles.clearPlayer}><Text style={styles.clearText}>Parar reprodução</Text></Pressable>}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { gap: 8 },
  eyebrow: { color: theme.lavender, fontSize: 10, fontWeight: "900", letterSpacing: 1.4 },
  title: { color: theme.text, fontSize: 31, fontWeight: "900", letterSpacing: -0.7 },
  subtitle: { color: theme.muted, fontSize: 12, lineHeight: 18 },
  privateCard: { padding: 14, gap: 5, borderRadius: 15, borderWidth: 1, borderColor: "rgba(242,56,90,0.32)", backgroundColor: "rgba(242,56,90,0.10)" },
  privateTitle: { color: theme.lime, fontSize: 12, fontWeight: "900" },
  privateBody: { color: theme.text, fontSize: 11, lineHeight: 16 },
  loading: { flexDirection: "row", alignItems: "center", gap: 10 },
  empty: { padding: 18, gap: 8, backgroundColor: theme.surface, borderRadius: 16 },
  emptyTitle: { color: theme.text, fontSize: 17, fontWeight: "900" },
  clearPlayer: { alignSelf: "flex-start", borderWidth: 1, borderColor: theme.line, paddingVertical: 10, paddingHorizontal: 13, borderRadius: 12 },
  clearText: { color: theme.muted, fontSize: 11, fontWeight: "800" },
  retry: { color: theme.lime, fontSize: 12, fontWeight: "800", marginTop: 8 },
});
