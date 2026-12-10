import AsyncStorage from "@react-native-async-storage/async-storage";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { Track } from "@/lib/types";
import { getLibrary, setSavedTrack } from "@/lib/cena-api";
import { useCenaAuth } from "@/hooks/CenaAuth";

const STORAGE_KEY = "cena.local-library.v1";
const PENDING_KEY = "cena.local-library.pending.v1";

type PendingOperation = { trackId: number; saved: boolean };

type LocalLibraryValue = {
  tracks: Track[];
  ready: boolean;
  isSaved: (track: Track) => boolean;
  toggleSaved: (track: Track) => void;
};

const LocalLibraryContext = createContext<LocalLibraryValue | null>(null);

function isTrack(value: unknown): value is Track {
  if (!value || typeof value !== "object") return false;
  const track = value as Partial<Track>;
  return Number.isSafeInteger(track.id) && Number.isSafeInteger(track.artistId) && typeof track.title === "string" && typeof track.artist === "string";
}

function sameTrack(a: Track, b: Track) {
  return a.id === b.id && a.artistId === b.artistId && Boolean(a._demo) === Boolean(b._demo);
}

export function LocalLibraryProvider({ children }: { children: ReactNode }) {
  const auth = useCenaAuth();
  const [tracks, setTracks] = useState<Track[]>([]);
  const [pending, setPending] = useState<PendingOperation[]>([]);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let mounted = true;
    void Promise.all([AsyncStorage.getItem(STORAGE_KEY), AsyncStorage.getItem(PENDING_KEY)]).then(([raw, pendingRaw]) => {
      if (!mounted) return;
      if (raw) {
        try {
          const parsed: unknown = JSON.parse(raw);
          if (Array.isArray(parsed)) setTracks(parsed.filter(isTrack));
        } catch {
          setTracks([]);
        }
      }
      if (pendingRaw) {
        try {
          const parsed: unknown = JSON.parse(pendingRaw);
          if (Array.isArray(parsed)) setPending(parsed.filter(item => item && Number.isSafeInteger(item.trackId) && typeof item.saved === "boolean"));
        } catch { setPending([]); }
      }
      setReady(true);
    }).catch(() => {
      if (mounted) setReady(true);
    });
    return () => { mounted = false; };
  }, []);

  useEffect(() => {
    if (!ready) return;
    void AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(tracks)).catch(() => undefined);
  }, [ready, tracks]);

  useEffect(() => {
    if (ready) void AsyncStorage.setItem(PENDING_KEY, JSON.stringify(pending)).catch(() => undefined);
  }, [pending, ready]);

  useEffect(() => {
    if (!ready || !auth.token || pending.length === 0) return;
    let cancelled = false;
    const sync = async () => {
      for (const operation of pending) {
        try {
          await setSavedTrack(auth.token!, operation.trackId, operation.saved);
          if (cancelled) return;
          setPending(current => current.filter(item => !(item.trackId === operation.trackId && item.saved === operation.saved)));
        } catch {
          return;
        }
      }
    };
    void sync();
    return () => { cancelled = true; };
  }, [auth.token, pending, ready]);

  useEffect(() => {
    if (!ready || !auth.token) return;
    let mounted = true;
    void getLibrary(auth.token).then(library => {
      if (!mounted) return;
      const remoteIds = new Set(library.savedTrackIds);
      const remoteTracks = library.savedTracks.filter(track => isTrack(track)).map(track => ({ ...track, _demo: false }));
      setTracks(current => {
        const merged = [...remoteTracks, ...current.filter(track => track._demo || !remoteIds.has(track.id))];
        return merged.filter((track, index, all) => all.findIndex(candidate => sameTrack(candidate, track)) === index);
      });
      setPending(current => {
        const queued = new Map(current.map(operation => [operation.trackId, operation]));
        tracks.filter(track => !track._demo && !remoteIds.has(track.id)).forEach(track => queued.set(track.id, { trackId: track.id, saved: true }));
        return [...queued.values()];
      });
    }).catch(() => undefined);
    return () => { mounted = false; };
  }, [auth.token, ready]);

  const isSaved = useCallback((track: Track) => tracks.some(item => sameTrack(item, track)), [tracks]);
  const toggleSaved = useCallback((track: Track) => {
    const saved = tracks.some(item => sameTrack(item, track));
    setTracks(current => saved ? current.filter(item => !sameTrack(item, track)) : [track, ...current]);
    if (auth.token && !track._demo) setPending(current => [...current.filter(item => item.trackId !== track.id), { trackId: track.id, saved: !saved }]);
  }, [auth.token, tracks]);

  const value = useMemo(() => ({ tracks, ready, isSaved, toggleSaved }), [isSaved, ready, tracks, toggleSaved]);
  return <LocalLibraryContext.Provider value={value}>{children}</LocalLibraryContext.Provider>;
}

export function useLocalLibrary() {
  const value = useContext(LocalLibraryContext);
  if (!value) throw new Error("useLocalLibrary precisa estar dentro de LocalLibraryProvider.");
  return value;
}
