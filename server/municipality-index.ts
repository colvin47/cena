import records from "./data/ibge-municipalities.json";

export type Municipality = {
  code: string;
  name: string;
  uf: string;
  state: string;
  regionCode: string;
  region: string;
  immediateRegionCode: string;
  immediateRegion: string;
  intermediateRegionCode: string;
  intermediateRegion: string;
  longitude: number;
  latitude: number;
};

export type PlaceScope = {
  kind: "municipality" | "state" | "region" | "immediateRegion" | "intermediateRegion";
  label: string;
  municipalityCodes: string[];
  center: { latitude: number; longitude: number } | null;
};

export const municipalities = records as Municipality[];
const byCode = new Map(municipalities.map(item => [item.code, item]));
const fold = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR").replace(/[^a-z0-9]+/g, " ").trim();

function uniqueByCode(values: Municipality[]) {
  return [...new Map(values.map(value => [value.code, value])).values()];
}

export function normalizePlaceText(value: string) {
  return fold(value);
}

export function municipalityForCode(code: string | null | undefined) {
  return code ? byCode.get(code) ?? null : null;
}

/** Resolve a full municipality label or a unique bare municipality name. */
export function resolveMunicipality(value: string): Municipality | null {
  const input = value.trim();
  if (!input) return null;
  if (/^\d{7}$/.test(input)) return byCode.get(input) ?? null;
  const separator = input.lastIndexOf(",");
  const candidateName = fold(separator < 0 ? input : input.slice(0, separator));
  const candidateUf = separator < 0 ? "" : fold(input.slice(separator + 1));
  let matches = municipalities.filter(item => fold(item.name) === candidateName && (!candidateUf || fold(item.uf) === candidateUf || fold(item.state) === candidateUf));
  matches = uniqueByCode(matches);
  return matches.length === 1 ? matches[0] : null;
}

function centroid(items: Municipality[]) {
  if (!items.length) return null;
  const latitude = items.reduce((sum, item) => sum + item.latitude, 0) / items.length;
  const longitude = items.reduce((sum, item) => sum + item.longitude, 0) / items.length;
  return { latitude, longitude };
}

/** Match user-entered geography to an official scope; returns null for ambiguous names. */
export function resolvePlaceScope(value: string): PlaceScope | null {
  const query = fold(value);
  if (!query) return null;
  const exactMunicipality = resolveMunicipality(value);
  if (exactMunicipality) return {
    kind: "municipality",
    label: `${exactMunicipality.name}, ${exactMunicipality.uf}`,
    municipalityCodes: [exactMunicipality.code],
    center: { latitude: exactMunicipality.latitude, longitude: exactMunicipality.longitude },
  };

  const stateRows = uniqueByCode(municipalities.filter(item => fold(item.state) === query || fold(item.uf) === query));
  if (stateRows.length) return { kind: "state", label: `${stateRows[0].state} (${stateRows[0].uf})`, municipalityCodes: stateRows.map(item => item.code), center: centroid(stateRows) };
  const regionRows = uniqueByCode(municipalities.filter(item => fold(item.region) === query));
  if (regionRows.length) return { kind: "region", label: regionRows[0].region, municipalityCodes: regionRows.map(item => item.code), center: centroid(regionRows) };
  const immediateRows = uniqueByCode(municipalities.filter(item => fold(item.immediateRegion) === query));
  if (immediateRows.length && new Set(immediateRows.map(item => item.immediateRegionCode)).size === 1) return { kind: "immediateRegion", label: immediateRows[0].immediateRegion, municipalityCodes: immediateRows.map(item => item.code), center: centroid(immediateRows) };
  const intermediateRows = uniqueByCode(municipalities.filter(item => fold(item.intermediateRegion) === query));
  if (intermediateRows.length && new Set(intermediateRows.map(item => item.intermediateRegionCode)).size === 1) return { kind: "intermediateRegion", label: intermediateRows[0].intermediateRegion, municipalityCodes: intermediateRows.map(item => item.code), center: centroid(intermediateRows) };
  return null;
}

export function distanceKm(a: { latitude: number; longitude: number }, b: { latitude: number; longitude: number }) {
  const radians = (degrees: number) => degrees * Math.PI / 180;
  const dLat = radians(b.latitude - a.latitude);
  const dLon = radians(b.longitude - a.longitude);
  const lat1 = radians(a.latitude);
  const lat2 = radians(b.latitude);
  const chord = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 6371.0088 * 2 * Math.atan2(Math.sqrt(chord), Math.sqrt(Math.max(0, 1 - chord)));
}

/** Return official municipalities inside an approximate great-circle radius, nearest first. */
export function municipalitiesWithin(origin: { latitude: number; longitude: number }, radiusKm: number) {
  if (!Number.isFinite(radiusKm) || radiusKm < 0) return [];
  return municipalities
    .map(item => ({ item, distanceKm: distanceKm(origin, item) }))
    .filter(entry => entry.distanceKm <= radiusKm)
    .sort((a, b) => a.distanceKm - b.distanceKm);
}

export function municipalityDistance(codeOrCity: string | null | undefined, origin: Municipality | null) {
  if (!origin || !codeOrCity) return null;
  const target = municipalityForCode(codeOrCity) ?? resolveMunicipality(codeOrCity);
  return target ? distanceKm(origin, target) : null;
}

export function distanceBand(km: number | null) {
  if (km === null || !Number.isFinite(km)) return "fora da área georreferenciada";
  if (km < 1) return "na sua cidade";
  if (km <= 50) return `a ${Math.round(km)} km`;
  if (km <= 100) return "até 100 km";
  if (km <= 200) return "até 200 km";
  if (km <= 500) return "até 500 km";
  return "em outras regiões do Brasil";
}
