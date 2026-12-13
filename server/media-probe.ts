import { spawn } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { UploadKind } from "../shared/upload-validation";

const MAX_CONCURRENT_PROBES = 2;
const PROBE_TIMEOUT_MS = 12_000;
let activeProbes = 0;

function run(command: string, args: string[], timeoutMs = PROBE_TIMEOUT_MS): Promise<{ code: number; stdout: string; timedOut: boolean }> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: ["ignore", "pipe", "ignore"] });
    let stdout = "";
    let timedOut = false;
    const timer = setTimeout(() => { timedOut = true; child.kill("SIGKILL"); }, timeoutMs);
    child.stdout.setEncoding("utf8");
    child.stdout.on("data", (chunk: string) => { stdout += chunk.slice(0, Math.max(0, 32_000 - stdout.length)); });
    child.once("error", error => { clearTimeout(timer); reject(error); });
    child.once("close", code => { clearTimeout(timer); resolve({ code: code ?? -1, stdout, timedOut }); });
  });
}

export async function probeUploadedMedia(kind: UploadKind, fileName: string, bytes: Uint8Array): Promise<{ valid: boolean; durationSeconds?: number }> {
  if (activeProbes >= MAX_CONCURRENT_PROBES) return { valid: false };
  activeProbes += 1;
  let dir: string | undefined;
  try {
    dir = await mkdtemp(join(tmpdir(), "cena-upload-"));
    const extension = fileName.split(".").pop()?.toLowerCase() || "bin";
    const file = join(dir, `upload.${extension}`);
    await writeFile(file, bytes, { flag: "wx", mode: 0o600 });
    if (kind === "audio") {
      const result = await run("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-show_entries", "stream=codec_type,codec_name", "-of", "json", file]);
      if (result.code !== 0 || result.timedOut) return { valid: false };
      const decoded = await run("ffmpeg", ["-v", "error", "-xerror", "-i", file, "-f", "null", "-"]);
      if (decoded.code !== 0 || decoded.timedOut) return { valid: false };
      const parsed = JSON.parse(result.stdout) as { format?: { duration?: string }; streams?: Array<{ codec_type?: string; codec_name?: string }> };
      const seconds = Number(parsed.format?.duration);
      const stream = parsed.streams?.find(item => item.codec_type === "audio");
      const supported = extension === "mp3" ? ["mp3"] : extension === "wav" ? ["pcm_s16le", "pcm_s24le", "pcm_s32le", "pcm_f32le", "pcm_u8"] : extension === "m4a" ? ["aac", "alac"] : ["vorbis", "opus", "flac"];
      return { valid: Boolean(stream && supported.includes(stream.codec_name || "") && Number.isFinite(seconds) && seconds > 0 && seconds <= 3600), durationSeconds: Number.isFinite(seconds) ? Math.ceil(seconds) : undefined };
    }
    const probe = await run("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=codec_type", "-of", "json", file]);
    if (probe.code !== 0 || probe.timedOut || !JSON.parse(probe.stdout).streams?.some((stream: { codec_type?: string }) => stream.codec_type === "video")) return { valid: false };
    const result = await run("ffmpeg", ["-v", "error", "-xerror", "-i", file, "-map", "0:v:0", "-frames:v", "1", "-f", "null", "-"]);
    return { valid: result.code === 0 && !result.timedOut };
  } catch {
    return { valid: false };
  } finally {
    activeProbes -= 1;
    if (dir) await rm(dir, { recursive: true, force: true }).catch(() => undefined);
  }
}
