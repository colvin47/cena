import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawn } from "node:child_process";
import { probeUploadedMedia } from "./media-probe";
let dir: string;
let wav: Uint8Array;
let png: Uint8Array;
async function ffmpeg(args: string[]) {
  await new Promise<void>((resolve, reject) => {
    const child = spawn("ffmpeg", ["-v", "error", ...args]);
    child.once("error", reject);
    child.once("close", code => code === 0 ? resolve() : reject(new Error(`ffmpeg fixture failed (${code})`)));
  });
}
beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), "cena-media-test-"));
  const audioFile = join(dir, "tone.wav");
  const imageFile = join(dir, "frame.png");
  await ffmpeg(["-f", "lavfi", "-i", "sine=frequency=440:duration=0.25", "-ac", "1", "-ar", "44100", "-y", audioFile]);
  await ffmpeg(["-f", "lavfi", "-i", "color=c=red:s=16x16:d=0.1", "-frames:v", "1", "-y", imageFile]);
  wav = await readFile(audioFile);
  png = await readFile(imageFile);
});
afterAll(async () => { await rm(dir, { recursive: true, force: true }); });
describe("probeUploadedMedia isolated lightweight fixtures", () => {
  it("accepts a completely decoded supported WAV", async () => { await expect(probeUploadedMedia("audio", "fixture.wav", wav)).resolves.toMatchObject({ valid: true }); });
  it("rejects truncated audio", async () => { await expect(probeUploadedMedia("audio", "broken.wav", wav.slice(0, 48))).resolves.toMatchObject({ valid: false }); });
  it("accepts a valid image stream", async () => { await expect(probeUploadedMedia("image", "cover.png", png)).resolves.toMatchObject({ valid: true }); });
  it("rejects an invalid image stream", async () => { await expect(probeUploadedMedia("image", "fake.png", new Uint8Array([137,80,78,71,0,0,0,0]))).resolves.toMatchObject({ valid: false }); });
  it("honors the lightweight payload size cap at the upload-validation boundary", async () => {
    const { validateUploadContent } = await import("../shared/upload-validation");
    expect(validateUploadContent({ kind: "image", fileName: "large.png", contentType: "image/png", body: png, maxSize: png.byteLength - 1 })).toMatchObject({ valid: false, reason: "size" });
  });
});
