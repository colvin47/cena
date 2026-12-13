import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createHash, randomUUID } from "node:crypto";
import { createConnection, type Connection } from "mysql2/promise";
import { consumeNativeAuthTicket, createNativeAuthTicket } from "./db";
import { getDedicatedTestDatabaseUrl } from "./integration-test-guard";

const testDatabaseUrl = process.env.CENA_TEST_DATABASE_URL ? getDedicatedTestDatabaseUrl() : null;
const hasDatabase = Boolean(testDatabaseUrl);
describe.skipIf(!hasDatabase)("native OAuth tickets — MySQL integration", () => {
  let connection: Connection;
  let userId: number;

  async function createTicket(expiresAt: Date) {
    const rawTicket = randomUUID();
    const hash = createHash("sha256").update(rawTicket).digest("hex");
    await createNativeAuthTicket(userId, hash, expiresAt);
    return hash;
  }

  beforeAll(async () => {
    connection = await createConnection(testDatabaseUrl!);
    await connection.query("SELECT 1 FROM nativeAuthTickets LIMIT 1");
    const unique = randomUUID();
    const [result] = await connection.execute<any>(
      "INSERT INTO users (openId, name, email, accountType) VALUES (?, ?, ?, 'listener')",
      [`native_ticket_it_${unique}`, "Temporary OAuth Test", `native_ticket_${unique}@example.test`],
    );
    userId = Number(result.insertId);
  });

  afterAll(async () => {
    if (!connection) return;
    if (userId) {
      await connection.execute("DELETE FROM nativeAuthTickets WHERE userId = ?", [userId]);
      await connection.execute("DELETE FROM users WHERE id = ?", [userId]);
    }
    await connection.end();
  });

  it("redeems a valid ticket once and rejects a replay", async () => {
    const hash = await createTicket(new Date(Date.now() + 60_000));
    const redeemed = await consumeNativeAuthTicket(hash);
    expect(redeemed?.id).toBe(userId);
    await expect(consumeNativeAuthTicket(hash)).resolves.toBeNull();
  });

  it("rejects expired tickets", async () => {
    const hash = await createTicket(new Date(Date.now() - 60_000));
    await expect(consumeNativeAuthTicket(hash)).resolves.toBeNull();
  });

  it("allows only one winner when two requests redeem concurrently", async () => {
    const hash = await createTicket(new Date(Date.now() + 60_000));
    const results = await Promise.all([consumeNativeAuthTicket(hash), consumeNativeAuthTicket(hash)]);
    expect(results.filter(Boolean)).toHaveLength(1);
    expect(results.filter(Boolean)[0]?.id).toBe(userId);
  });
});
