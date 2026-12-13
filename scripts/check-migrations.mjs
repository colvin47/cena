import { readFile, readdir } from "node:fs/promises";
import path from "node:path";

const root = path.resolve(new URL("..", import.meta.url).pathname);
const drizzleDir = path.join(root, "drizzle");
const journalPath = path.join(drizzleDir, "meta", "_journal.json");
const journal = JSON.parse(await readFile(journalPath, "utf8"));
const canonicalTags = new Set((journal.entries ?? []).map(entry => entry.tag));
const files = (await readdir(drizzleDir)).filter(file => /^\d{4}_.+\.sql$/.test(file));
const byNumber = new Map();
for (const file of files) {
  const match = /^(\d{4})_(.+)\.sql$/.exec(file);
  if (!match) continue;
  const [, number] = match;
  const list = byNumber.get(number) ?? [];
  list.push(file);
  byNumber.set(number, list);
}
const duplicateNumbers = [...byNumber.entries()].filter(([, names]) => names.length > 1);
const missingJournalFiles = [...canonicalTags].filter(tag => !files.includes(`${tag}.sql`));
const orphanFiles = files.filter(file => !canonicalTags.has(file.slice(0, -4)));

console.log(`Entradas canônicas no journal: ${canonicalTags.size}`);
console.log(`Arquivos SQL numerados: ${files.length}`);
if (duplicateNumbers.length) {
  console.warn("Numerações duplicadas — não aplicar migrations por glob:");
  for (const [number, names] of duplicateNumbers) console.warn(`  ${number}: ${names.join(", ")}`);
}
if (missingJournalFiles.length) console.warn(`Entradas do journal sem SQL correspondente: ${missingJournalFiles.join(", ")}`);
if (orphanFiles.length) console.warn(`SQLs fora do journal; revisar antes de migrar: ${orphanFiles.join(", ")}`);
if (duplicateNumbers.length || missingJournalFiles.length) process.exitCode = 1;
