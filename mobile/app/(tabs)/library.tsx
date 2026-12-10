import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, View } from "react-native";
import { useEffect, useState } from "react";
import { Screen } from "@/components/Screen";
import { TrackCard } from "@/components/TrackCard";
import { theme } from "@/components/theme";
import { useLocalLibrary } from "@/hooks/LocalLibrary";
import { useCenaAudio } from "@/hooks/CenaAudio";
import { useCenaAuth } from "@/hooks/CenaAuth";
import { clearHistory, getHistory, type CenaHistoryItem } from "@/lib/cena-api";

export default function LibraryScreen() {
  const library = useLocalLibrary();
  const audio = useCenaAudio();
  const auth = useCenaAuth();
  const [history, setHistory] = useState<CenaHistoryItem[]>([]);
  useEffect(() => { if (!auth.token) { setHistory([]); return; } void getHistory(auth.token).then(setHistory).catch(() => setHistory([])); }, [auth.token]);
  const removeHistory = () => { if (!auth.token) return; Alert.alert("Apagar histórico?", "Essa ação remove o histórico privado da sua conta.", [{ text: "Cancelar", style: "cancel" }, { text: "Apagar", style: "destructive", onPress: () => void clearHistory(auth.token!).then(() => setHistory([])) }]); };
  return (
    <Screen>
      <View style={styles.header}><Text style={styles.eyebrow}>SUA BIBLIOTECA</Text><Text style={styles.title}>Seu canto.</Text><Text style={styles.subtitle}>Sem login, as faixas ficam só neste aparelho. Com sua conta, faixas do catálogo sincronizam entre dispositivos.</Text></View>
      <View style={styles.privateCard}><Text style={styles.privateTitle}>Privada por padrão</Text><Text style={styles.privateBody}>Faixas salvas não aparecem no perfil público. Para remover uma faixa, toque no losango ao lado dela.</Text></View>
      {!library.ready && <View style={styles.loading}><ActivityIndicator color={theme.primary} /><Text style={styles.subtitle}>Abrindo biblioteca…</Text></View>}
      {library.ready && library.tracks.length === 0 && <View style={styles.empty}><Text style={styles.emptyTitle}>Ainda está vazia.</Text><Text style={styles.subtitle}>Salve uma faixa em Descobrir para encontrá-la aqui.</Text></View>}
      {library.tracks.map(track => <TrackCard key={`${track.id}-${track.artistId}-${track._demo ? "demo" : "real"}`} track={track} queue={library.tracks} isDemo={Boolean(track._demo)} />)}
      {auth.token && <View style={styles.history}><View style={styles.historyHead}><View><Text style={styles.privateTitle}>Histórico privado</Text><Text style={styles.caption}>Só sua conta vê estas faixas.</Text></View>{history.length > 0 && <Pressable onPress={removeHistory}><Text style={styles.link}>APAGAR</Text></Pressable>}</View>{history.length ? history.slice(0, 20).map(item => <View key={`${item.trackId}-${String(item.playedAt)}`} style={styles.historyRow}><View style={styles.flex}><Text style={styles.itemTitle}>{item.title}</Text><Text style={styles.caption}>{item.artist} · {new Date(item.playedAt).toLocaleDateString("pt-BR")}</Text></View></View>) : <Text style={styles.caption}>Seu histórico começa quando você ouvir uma faixa por tempo suficiente.</Text>}</View>}
      {audio.currentTrack && <Pressable onPress={audio.clearPlayer} style={styles.clearPlayer}><Text style={styles.clearText}>Parar reprodução</Text></Pressable>}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { gap: 8 },
  eyebrow: { color: theme.soft, fontSize: 10, fontWeight: "900", letterSpacing: 1.4 },
  title: { color: theme.text, fontSize: 31, fontWeight: "900", letterSpacing: -0.7 },
  subtitle: { color: theme.muted, fontSize: 12, lineHeight: 18 },
  privateCard: { padding: 14, gap: 5, borderRadius: 15, borderWidth: 1, borderColor: "rgba(242,56,90,0.32)", backgroundColor: "rgba(242,56,90,0.10)" },
  privateTitle: { color: theme.primary, fontSize: 12, fontWeight: "900" },
  privateBody: { color: theme.text, fontSize: 11, lineHeight: 16 },
  loading: { flexDirection: "row", alignItems: "center", gap: 10 },
  empty: { padding: 18, gap: 8, backgroundColor: theme.surface, borderRadius: 16 },
  emptyTitle: { color: theme.text, fontSize: 17, fontWeight: "900" },
  clearPlayer: { alignSelf: "flex-start", borderWidth: 1, borderColor: theme.line, paddingVertical: 10, paddingHorizontal: 13, borderRadius: 12 },
  clearText: { color: theme.muted, fontSize: 11, fontWeight: "800" },
  history: { gap: 10, padding: 14, borderRadius: 15, backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.line },
  historyHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  historyRow: { paddingVertical: 8, borderTopWidth: 1, borderTopColor: theme.line },
  itemTitle: { color: theme.text, fontSize: 13, fontWeight: "800" },
  caption: { color: theme.muted, fontSize: 10, lineHeight: 15 },
  link: { color: theme.primary, fontSize: 10, fontWeight: "900", letterSpacing: 1 },
  flex: { flex: 1 },
});
