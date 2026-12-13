import { describe, expect, it } from "vitest";
import { mimeTypeForUploadName, validateUploadContent } from "../shared/upload-validation";

const bytes = (...values: number[]) => new Uint8Array(values);
const wav = () => bytes(0x52,0x49,0x46,0x46,40,0,0,0,0x57,0x41,0x56,0x45,0x66,0x6d,0x74,0x20,16,0,0,0,1,0,1,0,0x44,0xac,0,0,0x88,0x58,1,0,2,0,16,0,0x64,0x61,0x74,0x61,4,0,0,0,0,0,0,0);
const ogg = () => bytes(0x4f,0x67,0x67,0x53,0,2,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,1,1,0);
const png = () => bytes(0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a,0,0,0,13,0x49,0x48,0x44,0x52,0,0,0,1,0,0,0,1,8,2,0,0,0,0,0,0,0);

describe("validateUploadContent", () => {
  it("accepts supported audio signatures only with matching extension and MIME", () => {
    const mp3Frame = bytes(0xff, 0xfb, 0x90, 0x64);
    expect(validateUploadContent({ kind: "audio", fileName: "Faixa.MP3", contentType: "audio/mpeg", body: mp3Frame })).toEqual({ valid: true, mimeType: "audio/mpeg" });
    expect(validateUploadContent({ kind: "audio", fileName: "demo.wav", contentType: "audio/wav", body: wav() })).toMatchObject({ valid: true });
    expect(validateUploadContent({ kind: "audio", fileName: "album.m4a", contentType: "audio/mp4", body: bytes(0,0,0,16,0x66,0x74,0x79,0x70,0x4d,0x34,0x41,0x20,0,0,0,0) })).toMatchObject({ valid: true });
    expect(validateUploadContent({ kind: "audio", fileName: "show.ogg", contentType: "audio/ogg", body: ogg() })).toMatchObject({ valid: true });
  });

  it("accepts the supported image signatures", () => {
    expect(validateUploadContent({ kind: "image", fileName: "cover.jpg", contentType: "image/jpeg", body: bytes(0xff, 0xd8, 0xff, 0xd9) })).toMatchObject({ valid: true });
    expect(validateUploadContent({ kind: "image", fileName: "cover.png", contentType: "image/png", body: png() })).toMatchObject({ valid: true });
    expect(validateUploadContent({ kind: "image", fileName: "cover.webp", contentType: "image/webp", body: bytes(0x52,0x49,0x46,0x46,12,0,0,0,0x57,0x45,0x42,0x50,0x56,0x50,0x38,0x20,0,0,0,0) })).toMatchObject({ valid: true });
  });

  it("rejects extension, MIME, signature, empty-body and size mismatches", () => {
    expect(validateUploadContent({ kind: "audio", fileName: "file.exe", contentType: "audio/mpeg", body: bytes(0xff, 0xfb, 0x90, 0x64) })).toMatchObject({ valid: false, reason: "extension" });
    expect(validateUploadContent({ kind: "audio", fileName: "file.mp3", contentType: "image/png", body: bytes(0xff, 0xfb, 0x90, 0x64) })).toMatchObject({ valid: false, reason: "mime" });
    expect(validateUploadContent({ kind: "audio", fileName: "fake.mp3", contentType: "audio/mpeg", body: bytes(0x25, 0x50, 0x44, 0x46) })).toMatchObject({ valid: false, reason: "signature" });
    expect(validateUploadContent({ kind: "image", fileName: "empty.png", contentType: "image/png", body: new Uint8Array() })).toMatchObject({ valid: false, reason: "empty" });
    expect(validateUploadContent({ kind: "image", fileName: "large.png", contentType: "image/png", body: bytes(1, 2), maxSize: 1 })).toMatchObject({ valid: false, reason: "size" });
  });

  it("infers a supported MIME type for browsers that omit File.type", () => {
    expect(mimeTypeForUploadName("audio", "demo.wav")).toBe("audio/wav");
    expect(mimeTypeForUploadName("image", "cover.jpeg")).toBe("image/jpeg");
    expect(mimeTypeForUploadName("audio", "unknown.bin")).toBe("application/octet-stream");
  });
});
