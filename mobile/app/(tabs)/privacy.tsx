import { Pressable, StyleSheet, Text, View } from "react-native";
import { Screen } from "@/components/Screen";
import { theme } from "@/components/theme";
import { CENA_API_BASE_URL } from "@/lib/cena-api";
import { openExternalUrl } from "@/lib/external-links";

const items = [
  { title: "Perfil de ouvinte é privado", body: "Nome, telefone, cidade, interesses e sexo/gênero opcional são enviados apenas a rotas autenticadas e não compõem um perfil público. O catálogo continua disponível sem preencher esses dados." },
  { title: "Cidade escolhida por você", body: "A cidade é digitada manualmente e guardada neste aparelho. O app não solicita GPS nem localização em segundo plano." },
  { title: "Busca anônima", body: "Ao buscar catálogo, o app envia a cidade e os filtros ao endpoint público do CENA. Não envia ID de usuário, lista de favoritos ou histórico de reprodução." },
  { title: "Biblioteca no aparelho", body: "Faixas salvas são mantidas no armazenamento local do app e não são sincronizadas com sua conta CENA nem compartilhadas. A transferência ou restauração dos dados do aparelho depende das configurações do sistema Android." },
  { title: "Upload só para artista", body: "A conta artística pode enviar áudio e capa pelo estúdio. O servidor valida conteúdo e tamanho, aplica quota e guarda áudio em storage privado. O app não grava áudio nem acessa o microfone." },
  { title: "Sessão nativa protegida", body: "A sessão de artista é guardada no SecureStore do aparelho; a senha não é armazenada. Se você escolher lembrar, o app guarda somente o e-mail e a sessão pode durar até 30 dias." },
  { title: "Compras fora do app", body: "Ingressos e merchandise são apenas informativos. Links externos podem abrir o site do artista ou produtor; CENA não recebe pagamento ou reserva." },
];

export default function PrivacyScreen() {
  return (
    <Screen>
      <View style={styles.header}><Text style={styles.eyebrow}>CONTROLE É PARTE DA ESCUTA</Text><Text style={styles.title}>Sua escuta é sua.</Text><Text style={styles.subtitle}>Sem perfil público de ouvinte. Você usa o catálogo sem entregar sua biblioteca.</Text></View>
      {items.map(item => <View key={item.title} style={styles.item}><Text style={styles.itemTitle}>{item.title}</Text><Text style={styles.body}>{item.body}</Text></View>)}
      <View style={styles.endpoint}><Text style={styles.endpointLabel}>ORIGEM DO CATÁLOGO</Text><Text style={styles.endpointValue} selectable>{CENA_API_BASE_URL || "Não configurada — o catálogo ficará indisponível até definir a origem HTTPS pública."}</Text></View>
      <View style={styles.accountCard}>
        <Text style={styles.itemTitle}>Conta de artista ou banda</Text>
        <Text style={styles.body}>O acesso à conta e o estúdio estão na aba Conta. Para abrir o site, use o endereço HTTPS da API configurada.</Text>
        <Pressable accessibilityRole="link" disabled={!CENA_API_BASE_URL} onPress={() => void openExternalUrl(CENA_API_BASE_URL)} style={[styles.accountButton, !CENA_API_BASE_URL && styles.disabled]}>
          <Text style={styles.accountButtonText}>{CENA_API_BASE_URL ? "Abrir o site do CENA" : "Site indisponível: configure a API HTTPS"}</Text>
        </Pressable>
      </View>
      <Text style={styles.footer}>Para alterar a origem da API, configure EXPO_PUBLIC_CENA_API_BASE_URL no perfil que importar este projeto.</Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { gap: 8, marginBottom: 2 },
  eyebrow: { color: theme.coral, fontSize: 9, fontWeight: "900", letterSpacing: 1.2 },
  title: { color: theme.text, fontSize: 29, fontWeight: "900", letterSpacing: -0.7 },
  subtitle: { color: theme.muted, fontSize: 12, lineHeight: 18 },
  item: { padding: 14, gap: 5, borderRadius: 14, borderWidth: 1, borderColor: theme.line, backgroundColor: theme.surface },
  itemTitle: { color: theme.lime, fontSize: 12, fontWeight: "900" },
  body: { color: theme.text, fontSize: 11, lineHeight: 17 },
  endpoint: { padding: 13, gap: 6, borderRadius: 13, backgroundColor: theme.surfaceRaised },
  endpointLabel: { color: theme.lavender, fontSize: 8, fontWeight: "900", letterSpacing: 1 },
  endpointValue: { color: theme.text, fontSize: 10 },
  accountCard: { padding: 14, gap: 8, borderRadius: 14, borderWidth: 1, borderColor: "rgba(242,56,90,0.32)", backgroundColor: "rgba(242,56,90,0.10)" },
  accountButton: { alignSelf: "flex-start", paddingHorizontal: 13, paddingVertical: 10, borderRadius: 11, backgroundColor: theme.coral },
  accountButtonText: { color: theme.background, fontSize: 11, fontWeight: "900" },
  disabled: { opacity: 0.5 },
  footer: { color: theme.muted, fontSize: 10, lineHeight: 15, textAlign: "center" },
});
