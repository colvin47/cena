import { resolveMunicipality } from "./municipality-index";

export type ArtistCompletenessProfile = {
  name?: string | null;
  city?: string | null;
  contactEmail?: string | null;
  members?: string | null;
  distributionConsentAt?: Date | string | null;
  authorshipDeclarationAt?: Date | string | null;
};

export function assessArtistProfile(profile: ArtistCompletenessProfile) {
  const missing: string[] = [];
  if (!profile.name?.trim() || profile.name.trim().length < 2) missing.push("nome artístico");
  if (!profile.city?.trim() || !resolveMunicipality(profile.city)) missing.push("município válido com UF");
  if (!profile.contactEmail?.trim() || !/^\S+@\S+\.\S+$/.test(profile.contactEmail.trim())) missing.push("e-mail de contato");
  if (!profile.members?.trim()) missing.push("integrantes");
  if (!profile.distributionConsentAt) missing.push("autorização de divulgação e distribuição");
  if (!profile.authorshipDeclarationAt) missing.push("declaração de autoria");
  return { complete: missing.length === 0, missing };
}
