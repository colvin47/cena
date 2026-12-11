import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { basename } from "node:path";

const files = execFileSync("git", ["ls-files", "-z"], { encoding: "utf8" })
  .split("\0")
  .filter(Boolean);

const ignored = [
  /^docs\/archive\//,
  /(^|\/)(test|tests|__tests__)\//,
  /\.test\.[cm]?[jt]sx?$/,
  /\.spec\.[cm]?[jt]sx?$/,
  /pnpm-lock\.yaml$/,
  /(^|\/)\.env\.example$/,
];

const checks = [
  { label: "chave privada", pattern: /-----BEGIN [A-Z ]*PRIVATE KEY-----/ },
  { label: "chave AWS", pattern: /AKIA[0-9A-Z]{16}/ },
  { label: "segredo atribuído", pattern: /(?:PASSWORD|SECRET|TOKEN|API_KEY)\s*[=:]\s*["'][^"']{16,}["']/i },
  { label: "URL MySQL com credencial", pattern: /mysql(?:2)?:\/\/[^\s"']+:[^\s"']+@/i },
];

const findings = [];
for (const file of files) {
  if (!existsSync(file)) continue;
  if (ignored.some(pattern => pattern.test(file))) continue;
  const text = readFileSync(file, "utf8");
  for (const check of checks) {
    const match = text.match(check.pattern);
    if (match) findings.push(`${file}: ${check.label}`);
  }
  if (basename(file).match(/^\.env(?:\.|$)/) && basename(file) !== ".env.example") {
    findings.push(`${file}: arquivo .env versionável`);
  }
}

if (findings.length) {
  console.error("Possíveis dados sensíveis encontrados:");
  for (const finding of findings) console.error(`- ${finding}`);
  process.exit(1);
}

console.log(`Auditoria de arquivos versionáveis aprovada (${files.length} arquivos analisados).`);
