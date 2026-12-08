import { DarkTheme, router, Stack, ThemeProvider, useSegments } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import "react-native-reanimated";
import { CenaAudioProvider } from "@/hooks/CenaAudio";
import { LocalCityProvider } from "@/hooks/LocalCity";
import { LocalLibraryProvider } from "@/hooks/LocalLibrary";
import { MiniPlayer } from "@/components/MiniPlayer";
import { theme } from "@/components/theme";
import { CenaAuthProvider } from "@/hooks/CenaAuth";

export { ErrorBoundary } from "expo-router";

export const unstable_settings = { anchor: "(tabs)" };

function SecondaryNavigation() {
  const segments = useSegments();
  if (segments[0] === "(tabs)") return null;
  return <View style={styles.navigationBar}>
    <Pressable onPress={() => router.back()} accessibilityRole="button" accessibilityLabel="Voltar"><Text style={styles.back}>‹ Voltar</Text></Pressable>
    <Pressable onPress={() => router.replace("/(tabs)/index")} accessibilityRole="button" accessibilityLabel="Ir para descobrir"><Text style={styles.brand}>CENA.</Text></Pressable>
    <View style={styles.links}>
      <Pressable onPress={() => router.replace("/(tabs)/agenda")}><Text style={styles.link}>Agenda</Text></Pressable>
      <Pressable onPress={() => router.replace("/(tabs)/account")}><Text style={styles.link}>Conta</Text></Pressable>
    </View>
  </View>;
}

export default function RootLayout() {
  const cenaTheme = {
    ...DarkTheme,
    colors: { ...DarkTheme.colors, background: theme.background, card: theme.surface, text: theme.text, border: theme.line, primary: theme.primary },
  };

  return (
    <SafeAreaProvider>
      <LocalCityProvider>
        <CenaAuthProvider>
          <LocalLibraryProvider>
            <CenaAudioProvider>
              <ThemeProvider value={cenaTheme}>
                <StatusBar style="light" />
                <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: theme.background } }}>
                  <Stack.Screen name="(tabs)" />
                  <Stack.Screen name="artist/[handle]" />
                  <Stack.Screen name="event/[id]" />
                  <Stack.Screen name="track/[id]" />
                  <Stack.Screen name="player" options={{ presentation: "modal" }} />
                  <Stack.Screen name="account" />
                <Stack.Screen name="modal" options={{ presentation: "modal" }} />
                </Stack>
                <SecondaryNavigation />
                <MiniPlayer />
              </ThemeProvider>
            </CenaAudioProvider>
          </LocalLibraryProvider>
        </CenaAuthProvider>
      </LocalCityProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  navigationBar: { position: "absolute", top: 0, left: 0, right: 0, zIndex: 10, minHeight: 48, paddingHorizontal: 16, flexDirection: "row", alignItems: "center", justifyContent: "space-between", backgroundColor: theme.surface, borderBottomWidth: 1, borderBottomColor: theme.line },
  back: { color: theme.coral, fontSize: 12, fontWeight: "900" },
  brand: { color: theme.text, fontSize: 14, fontWeight: "900", letterSpacing: 1 },
  links: { flexDirection: "row", gap: 12 },
  link: { color: theme.muted, fontSize: 11, fontWeight: "800" },
});
