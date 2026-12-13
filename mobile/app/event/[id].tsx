import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Screen } from "@/components/Screen";
import { theme } from "@/components/theme";
import { getEventDetail } from "@/lib/cena-api";
import { openExternalUrl, safeExternalUrl } from "@/lib/external-links";
import type { SceneEvent } from "@/lib/types";

function dateLabel(event: SceneEvent) {
  const raw = event.isoDate || event.eventDate;
  if (!raw) return [event.day, event.month, event.time].filter(Boolean).join(" · ") || "Data a confirmar";
  const date = new Date(raw);
  return Number.isNaN(date.getTime()) ? "Data a confirmar" : `${date.toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "long", year: "numeric" })}${event.time ? ` · ${event.time}` : ""}`;
}

export default function EventDetailScreen() {
  const params = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const idText = Array.isArray(params.id) ? params.id[0] : params.id;
  const eventId = Number(idText);
  const [event, setEvent] = useState<SceneEvent | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [linkError, setLinkError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    if (!Number.isSafeInteger(eventId) || eventId <= 0) {
      setEvent(null); setError("Este evento não tem um identificador válido."); setLoading(false);
      return () => { active = false; };
    }
    setLoading(true); setEvent(null); setError(null);
    void getEventDetail(eventId).then(value => {
      if (active) setEvent(value);
    }).catch(reason => {
      if (active) setError(reason instanceof Error ? reason.message : "Não foi possível carregar este evento.");
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [eventId]);

  const openTicketSite = async () => {
    setLinkError(null);
    if (!await openExternalUrl(event?.ticketUrl)) setLinkError("O destino externo não está disponível ou não usa HTTP(S).");
  };
  const ticketUrl = safeExternalUrl(event?.ticketUrl);

  return (
    <Screen>
      <Pressable onPress={() => router.canGoBack() ? router.back() : router.replace("/(tabs)")} style={styles.back} accessibilityRole="button"><Text style={styles.backText}>‹  Voltar</Text></Pressable>
      {loading && <View style={styles.loading}><ActivityIndicator color={theme.lime} /><Text style={styles.body}>Carregando evento…</Text></View>}
      {!loading && error && <View style={styles.error}><Text style={styles.title}>Não foi possível abrir</Text><Text style={styles.body}>{error}</Text></View>}
      {!loading && !error && !event && <View style={styles.empty}><Text style={styles.title}>Evento não encontrado</Text><Text style={styles.body}>O evento pode ter sido removido, ocultado ou não estar mais disponível.</Text></View>}
      {event && <>
        <View style={styles.header}>
          <Text style={styles.eyebrow}>AGENDA CENA</Text>
          <Text style={styles.title}>{event.title}</Text>
          <Text style={styles.date}>{dateLabel(event)}</Text>
          <Text style={styles.body}>{event.place || "Local a confirmar"} · {event.city || "Cidade a confirmar"}</Text>
          {event.artist && <Pressable disabled={!event.handle} onPress={() => event.handle && router.push(`/artist/${encodeURIComponent(event.handle.replace(/^@/, ""))}` as never)} accessibilityRole="button"><Text style={styles.artist}>Por {event.artist}</Text></Pressable>}
        </View>
        {event.canceledAt && <View style={styles.cancelled}><Text style={styles.cancelledTitle}>Evento cancelado</Text><Text style={styles.body}>{event.cancelReason || "Consulte a organização para mais informações."}</Text></View>}
        {event.description && <View style={styles.description}><Text style={styles.sectionTitle}>Sobre</Text><Text style={styles.body}>{event.description}</Text></View>}
        <View style={styles.infoGrid}>
          {event.accessibility && <View style={styles.infoCard}><Text style={styles.infoLabel}>ACESSIBILIDADE</Text><Text style={styles.infoValue}>{event.accessibility}</Text></View>}
          {event.ageRating && <View style={styles.infoCard}><Text style={styles.infoLabel}>CLASSIFICAÇÃO</Text><Text style={styles.infoValue}>{event.ageRating}</Text></View>}
          {event.safeSpace && <View style={styles.infoCard}><Text style={styles.infoLabel}>CUIDADO COLETIVO</Text><Text style={styles.infoValue}>Espaço seguro informado pelo produtor</Text></View>}
        </View>
        {event.program && <View style={styles.description}><Text style={styles.sectionTitle}>Programação</Text><Text style={styles.body}>{event.program}</Text></View>}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>{event.admissionType === "free" ? "Entrada gratuita" : "Ingressos e informações"}</Text>
          <Text style={styles.body}>{event.canceledAt ? "Confirme atualizações diretamente com a organização." : "O CENA não vende nem reserva ingressos. Valores e disponibilidade são informados pela organização no destino externo."}</Text>
          {ticketUrl ? <Pressable style={styles.cta} onPress={openTicketSite} accessibilityRole="button"><Text style={styles.ctaText}>Abrir informações externas</Text></Pressable> : <Text style={styles.body}>A organização ainda não informou um link externo.</Text>}
          {linkError && <Text style={styles.linkError}>{linkError}</Text>}
        </View>
      </>}
    </Screen>
  );
}

const styles = StyleSheet.create({
  back: { alignSelf: "flex-start", minHeight: 38, justifyContent: "center", paddingRight: 12 },
  backText: { color: theme.lime, fontSize: 13, fontWeight: "800" },
  header: { gap: 9, paddingTop: 8 },
  eyebrow: { color: theme.coral, fontSize: 9, fontWeight: "900", letterSpacing: 1.5 },
  title: { color: theme.text, fontSize: 27, lineHeight: 32, fontWeight: "900", letterSpacing: -0.7 },
  date: { color: theme.lavender, fontSize: 12, fontWeight: "800", textTransform: "capitalize" },
  artist: { color: theme.lime, fontSize: 12, fontWeight: "800" },
  body: { color: theme.muted, fontSize: 12, lineHeight: 18 },
  loading: { flexDirection: "row", gap: 10, alignItems: "center", paddingVertical: 14 },
  error: { padding: 15, borderRadius: 15, backgroundColor: theme.surface, gap: 7 },
  empty: { padding: 16, borderRadius: 15, backgroundColor: theme.surface, gap: 7 },
  description: { padding: 14, borderRadius: 14, backgroundColor: theme.surface, gap: 7 },
  section: { gap: 9 },
  sectionTitle: { color: theme.text, fontSize: 17, fontWeight: "900" },
  infoGrid: { gap: 8 },
  infoCard: { padding: 12, borderRadius: 12, backgroundColor: theme.surfaceRaised, gap: 5 },
  infoLabel: { color: theme.lavender, fontSize: 8, fontWeight: "900", letterSpacing: 1 },
  infoValue: { color: theme.text, fontSize: 11 },
  cancelled: { padding: 13, borderLeftWidth: 3, borderLeftColor: theme.coral, backgroundColor: "rgba(255,118,95,0.1)", gap: 5 },
  cancelledTitle: { color: theme.coral, fontSize: 12, fontWeight: "900" },
  cta: { minHeight: 45, borderRadius: 13, backgroundColor: theme.lime, alignItems: "center", justifyContent: "center", paddingHorizontal: 14 },
  ctaText: { color: theme.background, fontSize: 12, fontWeight: "900" },
  linkError: { color: theme.coral, fontSize: 10 },
});
