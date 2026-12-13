import AsyncStorage from "@react-native-async-storage/async-storage";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Track } from "@/lib/types";
import { getMobileSessionToken, getTrackDetail, mutateTrpc, queryTrpc } from "@/lib/cena-api";

const STORAGE_KEY = "cena.local-library.v1";
type LocalLibraryValue = {
  tracks: Track[];
  ready: boolean;
  loading: boolean;
  saving: boolean;
  error: string | null;
  saveError: string | null;
  retry: () => void;
  retrySave: () => Promise<boolean>;
  isSaved: (track: Track) => boolean;
  toggleSaved: (track: Track) => Promise<boolean>;
};
const LocalLibraryContext = createContext<LocalLibraryValue | null>(null);
function isTrack(value: unknown): value is Track {
  if (!value || typeof value !== "object") return false;
  const track = value as Partial<Track>;
  return Number.isSafeInteger(track.id) && Number.isSafeInteger(track.artistId) && typeof track.title === "string" && typeof track.artist === "string";
}
function sameTrack(a: Track, b: Track) { return a.id === b.id && a.artistId === b.artistId && Boolean(a._demo) === Boolean(b._demo); }

export function LocalLibraryProvider({ children }: { children: ReactNode }) {
  const [tracks, setTracks] = useState<Track[]>([]);
  const [ready, setReady] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [syncAttempt, setSyncAttempt] = useState(0);
  const pendingTracks = useRef<Track[] | null>(null);
  const busyRef = useRef(false);

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    setError(null);
    void AsyncStorage.getItem(STORAGE_KEY).then(raw => {
      if (!mounted) return;
      let stored: Track[] = [];
      if (raw) {
        let parsed: unknown;
        try { parsed = JSON.parse(raw); }
        catch { setError("A biblioteca salva está ilegível. Seus dados não foram substituídos; tente ler novamente."); setLoading(false); setReady(false); return; }
        if (!Array.isArray(parsed)) { setError("O formato da biblioteca não é reconhecido. Seus dados foram preservados."); setLoading(false); setReady(false); return; }
        stored = parsed.filter(isTrack);
        if (stored.length !== parsed.length) { setError("Há itens inválidos na biblioteca salva. Os dados originais foram preservados e nenhuma gravação será permitida."); setLoading(false); setReady(false); return; }
      }
      setTracks(stored);
      setReady(true);
      setLoading(false);
    }).catch(() => {
      if (!mounted) return;
      setError("Não foi possível ler a biblioteca deste aparelho. Nenhuma lista vazia será gravada sobre os dados salvos.");
      setLoading(false);
      setReady(false);
    });
    return () => { mounted = false; };
  }, [loadAttempt]);

  useEffect(() => {
    if (!ready) return;
    let mounted = true;
    void (async () => {
      try {
        const token = await getMobileSessionToken();
        if (!token) return;
        const remote = await queryTrpc<{ savedTrackIds?: number[] } | null>("library", {}, token);
        const ids = Array.from(new Set((remote?.savedTrackIds || []).filter(id => Number.isSafeInteger(id))));
        const remoteTracks = (await Promise.all(ids.map(id => getTrackDetail(id)))).filter((track): track is Track => Boolean(track));
        if (mounted) { setTracks(remoteTracks); await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(remoteTracks)); }
      } catch {
        // A falha de rede não apaga a biblioteca local nem impede o uso offline.
      }
    })();
    return () => { mounted = false; };
  }, [ready, syncAttempt]);

  const persist = useCallback(async (next: Track[]) => {
    if (!ready || busyRef.current) return false;
    busyRef.current = true;
    setSaving(true);
    setSaveError(null);
    try {
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      setTracks(next);
      pendingTracks.current = null;
      return true;
    } catch {
      pendingTracks.current = next;
      setSaveError("Não foi possível salvar a biblioteca neste aparelho. Seus itens atuais permanecem na tela; tente salvar novamente.");
      return false;
    } finally {
      busyRef.current = false;
      setSaving(false);
    }
  }, [ready]);

  const retrySave = useCallback(async () => {
    if (!pendingTracks.current) return true;
    return persist(pendingTracks.current);
  }, [persist]);

  const isSaved = useCallback((track: Track) => tracks.some(item => sameTrack(item, track)), [tracks]);
  const toggleSaved = useCallback(async (track: Track) => {
    if (!ready || busyRef.current) return false;
    const next = tracks.some(item => sameTrack(item, track))
      ? tracks.filter(item => !sameTrack(item, track))
      : [track, ...tracks];
    const persisted = await persist(next);
    if (!persisted) return false;
    try {
      const token = await getMobileSessionToken();
      if (token) await mutateTrpc("saveTrack", { trackId: track.id }, token);
    } catch {
      setSaveError("Salvo neste aparelho. Não foi possível sincronizar com sua conta agora; tente novamente conectado.");
    }
    return true;
  }, [persist, ready, tracks]);
  const retry = useCallback(() => { setLoadAttempt(value => value + 1); setSyncAttempt(value => value + 1); }, []);
  const value = useMemo(() => ({ tracks, ready, loading, saving, error, saveError, retry, retrySave, isSaved, toggleSaved }), [tracks, ready, loading, saving, error, saveError, retry, retrySave, isSaved, toggleSaved]);
  return <LocalLibraryContext.Provider value={value}>{children}</LocalLibraryContext.Provider>;
}

export function useLocalLibrary() {
  const value = useContext(LocalLibraryContext);
  if (!value) throw new Error("useLocalLibrary precisa estar dentro de LocalLibraryProvider.");
  return value;
}
