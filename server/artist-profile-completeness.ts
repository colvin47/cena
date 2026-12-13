import { resolveMunicipality } from "./municipality-index";

export type ArtistCompletenessProfile = {
  name?: string | null;
  handle?: string | null;
  profileType?: string | null;
  city?: string | null;
  genre?: string | null;
  bio?: string | null;
  manifesto?: string | null;
};

export function assessArtistProfile(profile: ArtistCompletenessProfile) {
  const missing: string[] = [];
  if (!profile.name?.trim() || profile.name.trim().length < 2) missing.push("nome artístico");
  if (!profile.handle?.replace(/^@/, "").trim().match(/^[A-Za-z0-9_]{2,80}$/)) missing.push("@ do projeto");
  if (!profile.profileType) missing.push("tipo de projeto");
  if (!profile.city?.trim() || !resolveMunicipality(profile.city)) missing.push("município válido com UF");
  if (!profile.genre?.trim() || profile.genre.trim().length < 2) missing.push("estilo musical");
  if (!profile.bio?.trim() || profile.bio.trim().length < 10) missing.push("bio do projeto");
  if (!profile.manifesto?.trim() || profile.manifesto.trim().length < 5) missing.push("público-alvo e proposta");
  return { complete: missing.length === 0, missing };
}
