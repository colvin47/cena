export type UploadKind = "audio" | "image";

export type UploadValidationInput = {
  kind: UploadKind;
  fileName: string;
  contentType: string;
  body: Uint8Array;
  maxSize?: number;
};

export type UploadValidationResult =
  | { valid: true; mimeType: string }
  | { valid: false; reason: "extension" | "mime" | "size" | "empty" | "signature" };

const rules: Record<UploadKind, Record<string, { mimeTypes: string[] }>> = {
  audio: {
    mp3: { mimeTypes: ["audio/mpeg", "audio/mp3"] },
    wav: { mimeTypes: ["audio/wav", "audio/x-wav"] },
    m4a: { mimeTypes: ["audio/mp4"] },
    ogg: { mimeTypes: ["audio/ogg"] },
  },
  image: {
    jpg: { mimeTypes: ["image/jpeg"] },
    jpeg: { mimeTypes: ["image/jpeg"] },
    png: { mimeTypes: ["image/png"] },
    webp: { mimeTypes: ["image/webp"] },
  },
};

const defaultMaxSize: Record<UploadKind, number> = {
  audio: 50 * 1024 * 1024,
  image: 10 * 1024 * 1024,
};

export function mimeTypeForUploadName(kind: UploadKind, fileName: string): string {
  const extension = fileName.split(".").pop()?.toLowerCase() ?? "";
  return rules[kind][extension]?.mimeTypes[0] ?? "application/octet-stream";
}

function hasAscii(bytes: Uint8Array, offset: number, text: string): boolean {
  return [...text].every((char, index) => bytes[offset + index] === char.charCodeAt(0));
}

function hasMp3Frame(bytes: Uint8Array): boolean {
  const limit = Math.min(bytes.length - 3, 1024);
  for (let index = 0; index <= limit; index += 1) {
    const first = bytes[index];
    const second = bytes[index + 1];
    const third = bytes[index + 2];
    if (first !== 0xff || (second & 0xe0) !== 0xe0) continue;
    const version = (second >> 3) & 0x03;
    const layer = (second >> 1) & 0x03;
    const bitrate = (third >> 4) & 0x0f;
    const sampleRate = (third >> 2) & 0x03;
    if (version !== 0x01 && layer !== 0 && bitrate !== 0 && bitrate !== 0x0f && sampleRate !== 0x03) return true;
  }
  return false;
}

function readU32be(bytes: Uint8Array, offset: number): number {
  return bytes[offset] * 0x1000000 + (bytes[offset + 1] << 16) + (bytes[offset + 2] << 8) + bytes[offset + 3];
}

function hasWavStructure(bytes: Uint8Array): boolean {
  if (bytes.length < 44 || !hasAscii(bytes, 0, "RIFF") || !hasAscii(bytes, 8, "WAVE")) return false;
  const declaredSize = bytes[4] + (bytes[5] << 8) + (bytes[6] << 16) + (bytes[7] << 24);
  if (declaredSize < 36 || declaredSize > bytes.length - 8) return false;
  let hasFormat = false;
  let hasAudio = false;
  for (let offset = 12; offset + 8 <= bytes.length;) {
    const size = bytes[offset + 4] + (bytes[offset + 5] << 8) + (bytes[offset + 6] << 16) + (bytes[offset + 7] << 24);
    const next = offset + 8 + size + (size & 1);
    if (next > bytes.length || next < offset) return false;
    if (hasAscii(bytes, offset, "fmt ") && size >= 16) hasFormat = true;
    if (hasAscii(bytes, offset, "data") && size > 0) hasAudio = true;
    if (hasFormat && hasAudio) return true;
    offset = next;
  }
  return false;
}

function hasOggPage(bytes: Uint8Array): boolean {
  if (bytes.length < 28 || !hasAscii(bytes, 0, "OggS") || bytes[4] !== 0) return false;
  const segments = bytes[26];
  if (bytes.length < 27 + segments) return false;
  let payloadLength = 0;
  for (let index = 0; index < segments; index += 1) payloadLength += bytes[27 + index];
  return payloadLength > 0 && bytes.length >= 27 + segments + payloadLength;
}

function hasPngStructure(bytes: Uint8Array): boolean {
  if (bytes.length < 33 || ![0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((value, index) => bytes[index] === value)) return false;
  return readU32be(bytes, 8) === 13 && hasAscii(bytes, 12, "IHDR") && readU32be(bytes, 16) > 0 && readU32be(bytes, 20) > 0;
}

function signatureMatches(kind: UploadKind, extension: string, bytes: Uint8Array): boolean {
  if (kind === "audio") {
    if (extension === "mp3") return hasMp3Frame(bytes);
    if (extension === "wav") return hasWavStructure(bytes);
    if (extension === "m4a") {
      if (bytes.length < 16) return false;
      const boxSize = readU32be(bytes, 0);
      return hasAscii(bytes, 4, "ftyp") && boxSize >= 16 && boxSize <= bytes.length;
    }
    if (extension === "ogg") return hasOggPage(bytes);
    return false;
  }
  if (extension === "jpg" || extension === "jpeg") return bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff && bytes[bytes.length - 2] === 0xff && bytes[bytes.length - 1] === 0xd9;
  if (extension === "png") return hasPngStructure(bytes);
  if (extension === "webp") {
    if (bytes.length < 20 || !hasAscii(bytes, 0, "RIFF") || !hasAscii(bytes, 8, "WEBP")) return false;
    const riffSize = bytes[4] + (bytes[5] << 8) + (bytes[6] << 16) + (bytes[7] << 24);
    return riffSize >= 12 && riffSize <= bytes.length - 8;
  }
  return false;
}

export function validateUploadContent(input: UploadValidationInput): UploadValidationResult {
  const extension = input.fileName.split(".").pop()?.toLowerCase() ?? "";
  const rule = rules[input.kind][extension];
  if (!rule) return { valid: false, reason: "extension" };
  if (!input.body.byteLength) return { valid: false, reason: "empty" };
  if (input.body.byteLength > (input.maxSize ?? defaultMaxSize[input.kind])) return { valid: false, reason: "size" };

  const mimeType = input.contentType.toLowerCase().split(";", 1)[0].trim();
  if (!rule.mimeTypes.includes(mimeType)) return { valid: false, reason: "mime" };
  if (!signatureMatches(input.kind, extension, input.body)) return { valid: false, reason: "signature" };

  return { valid: true, mimeType };
}
