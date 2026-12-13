/**
 * Testes de integração são opt-in e só podem apontar para um banco dedicado.
 * Nunca reutilizar DATABASE_URL de runtime/produção ou storage compartilhado.
 */
export function getDedicatedTestDatabaseUrl() {
  const url = process.env.CENA_TEST_DATABASE_URL?.trim();
  if (!url) return null;
  const parsed = new URL(url);
  if (!/^mysql(?:\+mysql2)?:$/.test(parsed.protocol)) throw new Error("CENA_TEST_DATABASE_URL deve usar MySQL.");
  const database = parsed.pathname.replace(/^\//, "");
  if (!database || /prod|production|staging|shared|main/i.test(database)) throw new Error("CENA_TEST_DATABASE_URL deve apontar para um banco dedicado de testes.");
  if (url === process.env.DATABASE_URL) throw new Error("Testes de integração não podem reutilizar DATABASE_URL.");
  return url;
}
