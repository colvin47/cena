const mysql = require("mysql2/promise");

(async () => {
  const url = process.env.DATABASE_URL || process.env.DRIZZLE_DATABASE_URL;
  if (!url) {
    console.error("No DATABASE_URL");
    process.exit(1);
  }
  const conn = await mysql.createConnection(url);
  const [tables] = await conn.query("SHOW TABLES");
  console.log("TABLES:", JSON.stringify(tables));
  try {
    const [mig] = await conn.query("SELECT * FROM __drizzle_migrations");
    console.log("MIGRATIONS:", JSON.stringify(mig));
  } catch (e) {
    console.log("MIGRATIONS: none");
  }
  await conn.end();
})().catch((e) => {
  console.error("ERR", e.message);
  process.exit(1);
});
