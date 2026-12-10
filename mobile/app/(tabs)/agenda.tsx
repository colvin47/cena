import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { Screen } from "@/components/Screen";
import { theme } from "@/components/theme";
import { getAgenda } from "@/lib/cena-api";
import type { SceneEvent } from "@/lib/types";
import { useLocalCity } from "@/hooks/LocalCity";

function formatDate(event: SceneEvent) {
  const raw = event.isoDate || event.eventDate;
  if (raw) {
    const date = new Date(raw);
    if (!Number.isNaN(date.getTime())) return `${date.toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit", month: "long" })} · ${event.time || date.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}`;
  }
  return [event.day, event.month, event.time].filter(Boolean).join(" · ") || "Data a confirmar";
}

export default function AgendaScreen() {
  const router = useRouter();
  const { city, ready } = useLocalCity();
  const [events, setEvents] = useState<SceneEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [eventType, setEventType] = useState("");

  useEffect(() => {
    if (!ready) return;
    let active = true;
    setLoading(true);
    setError(null);
    void getAgenda({ city, eventType: eventType || undefined }).then(result => {
      if (active) setEvents(result);
    }).catch(reason => {
      if (active) setError(reason instanceof Error ? reason.message : "Não foi possível carregar a agenda.");
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [city, eventType, ready]);

  return (
    <Screen>
      <View style={styles.brand}><Text style={styles.eyebrow}>CENA · AGENDA</Text><Text style={styles.title}>Onde a cena se encontra.</Text><Text style={styles.subtitle}>{city} · eventos publicados na sua região.</Text></View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}>
        {[{ label: "Todos", value: "" }, { label: "Show", value: "show" }, { label: "Batalha", value: "battle" }, { label: "Festival DIY", value: "diy_festival" }, { label: "Feira", value: "zine_fair" }, { label: "Oficina", value: "workshop" }].map(item => <Pressable key={item.value || "all"} onPress={() => setEventType(item.value)} style={[styles.filter, eventType === item.value && styles.filterActive]}><Text style={[styles.filterText, eventType === item.value && styles.filterTextActive]}>{item.label}</Text></Pressable>)}
      </ScrollView>
      {error && <View style={styles.error}><Text style={styles.errorTitle}>Não foi possível conectar</Text><Text style={styles.body}>{error}</Text></View>}
      {loading && <View style={styles.loading}><ActivityIndicator color={theme.primary} /><Text style={styles.body}>Buscando eventos…</Text></View>}
      {!loading && !error && events.length === 0 && <View style={styles.empty}><Text style={styles.emptyTitle}>Sem eventos publicados por aqui.</Text><Text style={styles.body}>Experimente outro filtro ou outra cidade na aba Descobrir.</Text></View>}
      {events.map(event => <Pressable key={event.id} style={styles.event} onPress={() => router.push(`/event/${event.id}` as never)} accessibilityRole="link">
        <Text style={styles.date}>{formatDate(event)}</Text>
        <Text style={styles.eventTitle}>{event.title}</Text>
        <Text style={styles.body}>{event.place || "Local a confirmar"} · {event.city || city}</Text>
        {event.artist && <Text style={styles.artist}>Por {event.artist}</Text>}
      </Pressable>)}
      <Text style={styles.footer}>Ingressos e disponibilidade são informativos; compra ou reserva ocorre fora do CENA.</Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  brand: { gap: 8, marginBottom: 2 },
  eyebrow: { color: theme.coral, fontSize: 10, fontWeight: "900", letterSpacing: 1.5 },
  title: { color: theme.text, fontSize: 27, lineHeight: 32, fontWeight: "900", letterSpacing: -0.8 },
  subtitle: { color: theme.muted, fontSize: 12 },
  event: { position: "relative", overflow: "hidden", padding: 15, gap: 7, borderRadius: 16, backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.line },
  date: { color: theme.soft, fontSize: 10, fontWeight: "900", letterSpacing: 0.3 },
  eventTitle: { color: theme.text, fontSize: 17, fontWeight: "900" },
  body: { color: theme.muted, fontSize: 12, lineHeight: 18 },
  artist: { color: theme.primary, fontSize: 11, fontWeight: "700" },
  demo: { padding: 12, borderLeftWidth: 3, borderLeftColor: theme.rose, backgroundColor: "rgba(255,179,190,0.12)", gap: 4 },
  demoTitle: { color: theme.rose, fontSize: 9, fontWeight: "900", letterSpacing: 1 },
  demoPill: { color: theme.rose, fontSize: 8, fontWeight: "900", letterSpacing: 1, marginTop: 4 },
  empty: { padding: 16, backgroundColor: theme.surface, borderRadius: 15, gap: 6 },
  emptyTitle: { color: theme.text, fontSize: 16, fontWeight: "900" },
  error: { padding: 14, borderLeftWidth: 3, borderLeftColor: theme.coral, backgroundColor: "rgba(255,118,95,0.1)", gap: 5 },
  errorTitle: { color: theme.coral, fontSize: 12, fontWeight: "900" },
  loading: { flexDirection: "row", gap: 10, alignItems: "center" },
  filters: { gap: 8, paddingVertical: 2, paddingRight: 18 },
  filter: { paddingHorizontal: 13, paddingVertical: 8, borderRadius: 20, borderWidth: 1, borderColor: theme.line, backgroundColor: theme.surface },
  filterActive: { borderColor: theme.primary, backgroundColor: "rgba(242,56,90,0.14)" },
  filterText: { color: theme.muted, fontSize: 10, fontWeight: "800" },
  filterTextActive: { color: theme.primary },
  footer: { color: theme.muted, fontSize: 10, lineHeight: 15, textAlign: "center", paddingTop: 4 },
});
