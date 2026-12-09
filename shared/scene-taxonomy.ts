export const sceneGenres = [
  "Tudo", "MPB", "Pop", "Rock", "Indie", "Alternative", "Punk", "Hardcore", "Metal", "Emo", "Post-rock", "Post-hardcore", "Rap", "Hip hop", "Trap", "Grime", "Drill", "R&B", "Soul", "Funk", "Funk carioca", "Reggae", "Dub", "Samba", "Pagode", "Forró", "Baião", "Sertanejo", "Brega", "Axé", "Maracatu", "Frevo", "Choro", "Jazz", "Blues", "Gospel", "Eletrônica", "House", "Techno", "Trance", "Drum and bass", "Breakbeat", "Ambient", "Experimental", "Lo-fi", "Beatmaker", "Instrumental", "Clássica", "World music", "Trilha sonora", "Outro",
] as const;

export type SceneGenre = typeof sceneGenres[number];

export const profileLabels = {
  solo: "artista solo",
  band: "banda",
  mc: "MC",
  producer: "produtor",
  dj: "DJ",
  collective: "coletivo",
  label: "selo / gravadora",
  venue: "casa de show / venue",
  bar: "bar",
  zine: "zine / mídia independente",
  cultural_space: "espaço cultural",
  festival: "festival / feira",
  media: "mídia / divulgador",
  record_store: "loja de discos",
  organizer: "produtor / organizador",
  other: "outro projeto da cena",
} as const;

export type SceneProfileType = keyof typeof profileLabels;
