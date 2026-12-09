import { and, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import { artists, moderationReports, notifications, tracks, users } from "../drizzle/schema";
import { listModerationQueue, resolveModerationReport } from "../server/db";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL ausente");
const db = drizzle(url);

async function main() {
  const suffix = Date.now().toString().slice(-6);
  const openId = `test-moderation-${suffix}`;

  const user = await db.insert(users).values({ openId, name: "Pessoa de teste", accountType: "artist" });
  const reporter = await db.insert(users).values({ openId: `${openId}-reporter`, name: "Quem reportou" });

  const artist = await db.insert(artists).values({ ownerId: Number(user[0].insertId), name: `Banda Teste ${suffix}`, handle: `@teste${suffix}`, city: "Porto Alegre, RS" });
  const track = await db.insert(tracks).values({ artistId: Number(artist[0].insertId), title: `Faixa Teste ${suffix}`, city: "Porto Alegre, RS", genre: "Punk", audioUrl: "/manus-storage/teste.mp3", rightsDeclared: true });
  const report = await db.insert(moderationReports).values({ reporterId: Number(reporter[0].insertId), targetType: "track", targetId: Number(track[0].insertId), reason: "Teste automatizado", details: "Verificação do fluxo de moderação" });

  const queue = await listModerationQueue();
  const found = queue.find((item: { id: number }) => item.id === Number(report[0].insertId));
  console.log("fila contém o reporte:", Boolean(found), "| rótulo:", found?.targetLabel);

  const hidden = await resolveModerationReport({ reportId: Number(report[0].insertId), reviewerId: Number(user[0].insertId), action: "hide", note: "Teste automatizado" });
  console.log("resolução:", JSON.stringify(hidden));

  const [trackRow] = await db.select().from(tracks).where(eq(tracks.id, Number(track[0].insertId))).limit(1);
  const [reportRow] = await db.select().from(moderationReports).where(eq(moderationReports.id, Number(report[0].insertId))).limit(1);
  const notifs = await db.select().from(notifications).where(eq(notifications.kind, "moderation"));
  const reporterNotified = notifs.some((item: { userId: number; title: string }) => item.userId === Number(reporter[0].insertId) && item.title.includes("atendido"));
  const ownerNotified = notifs.some((item: { userId: number; title: string }) => item.userId === Number(user[0].insertId) && item.title.includes("retirado"));

  console.log("faixa bloqueada:", trackRow.moderationStatus === "takedown");
  console.log("reporte resolvido:", reportRow.status === "resolved", "| ação:", reportRow.action);
  console.log("quem reportou avisado:", reporterNotified);
  console.log("artista avisado:", ownerNotified);

  const ok = Boolean(found) && trackRow.moderationStatus === "takedown" && reportRow.status === "resolved" && reporterNotified && ownerNotified;
  console.log(ok ? "RESULTADO: OK" : "RESULTADO: FALHOU");

  // limpeza dos dados de teste (o artista em cascata remove a faixa)
  await db.delete(notifications).where(and(eq(notifications.kind, "moderation"), eq(notifications.userId, Number(reporter[0].insertId))));
  await db.delete(moderationReports).where(eq(moderationReports.id, Number(report[0].insertId)));
  await db.delete(artists).where(eq(artists.id, Number(artist[0].insertId)));
  await db.delete(users).where(eq(users.openId, openId));
  await db.delete(users).where(eq(users.openId, `${openId}-reporter`));
  console.log("dados de teste removidos");

  process.exit(ok ? 0 : 1);
}

main().catch(error => {
  console.error("ERRO", error);
  process.exit(1);
});
