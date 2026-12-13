import AsyncStorage from "@react-native-async-storage/async-storage";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

const CITY_KEY = "cena.local-city.v1";
type CityContextValue = {
  city: string;
  setCity: (value: string) => Promise<boolean>;
  ready: boolean;
  error: string | null;
  retry: () => void;
};
const CityContext = createContext<CityContextValue | null>(null);

export function LocalCityProvider({ children }: { children: ReactNode }) {
  const [city, setCityState] = useState("");
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let mounted = true;
    setReady(false);
    setError(null);
    void AsyncStorage.getItem(CITY_KEY).then(value => {
      if (!mounted) return;
      setCityState(value?.trim() ?? "");
      setReady(true);
    }).catch(() => {
      if (!mounted) return;
      setError("Não foi possível ler a cidade salva neste aparelho.");
      setReady(false);
    });
    return () => { mounted = false; };
  }, [attempt]);

  const setCity = useCallback(async (value: string) => {
    const normalized = value.trim();
    try {
      if (normalized) await AsyncStorage.setItem(CITY_KEY, normalized);
      else await AsyncStorage.removeItem(CITY_KEY);
      setCityState(normalized);
      setError(null);
      return true;
    } catch {
      setError("Não foi possível salvar a cidade neste aparelho. Tente novamente.");
      return false;
    }
  }, []);
  const retry = useCallback(() => setAttempt(current => current + 1), []);
  const value = useMemo(() => ({ city, setCity, ready, error, retry }), [city, setCity, ready, error, retry]);
  return <CityContext.Provider value={value}>{children}</CityContext.Provider>;
}

export function useLocalCity() {
  const value = useContext(CityContext);
  if (!value) throw new Error("useLocalCity precisa estar dentro de LocalCityProvider.");
  return value;
}
