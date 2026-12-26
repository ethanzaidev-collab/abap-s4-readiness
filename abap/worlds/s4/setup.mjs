import { SQLiteDatabaseClient } from "@abaplint/database-sqlite";

// A model of what the public SAP documentation says about SAP S/4HANA, small
// enough to be read in one go. docs/s4-like-world.md names the source of each
// behaviour. It does not run on SAP HANA and proves nothing about a real system.

/** The old formats, worked out from MATDOC. */
const REDIRECTED = {
  mkpf: "SELECT DISTINCT mandt, mblnr, mjahr, budat FROM matdoc",
  mseg: "SELECT mandt, mblnr, mjahr, zeile, bwart, matnr, werks, shkzg, menge, meins, sgtxt FROM matdoc",
};
const SOURCE = new RegExp(`\\b(FROM|JOIN) "(${Object.keys(REDIRECTED).join("|")})"`, "gi");
const redirect = (sql) => sql.replace(SOURCE, (_, word, table) => `${word} "redirect_${table.toLowerCase()}"`);

/**
 * Without ORDER BY the order is undefined, so nobody may notice a change of it.
 * The pragma below turns the rows around; this pulls neighbours apart as well.
 */
const mixed = (rows) => [...rows.filter((_, i) => i % 2 === 0), ...rows.filter((_, i) => i % 2 === 1)];

/**
 * SELECT in ABAP SQL is redirected. INSERT, UPDATE and DELETE go to the table
 * itself, and so do database views and native SQL, which never pass here.
 */
class S4LikeClient extends SQLiteDatabaseClient {
  async select(options) {
    const { rows } = await super.select({ ...options, select: redirect(options.select) });
    return { rows: / ORDER BY /i.test(options.select) ? rows : mixed(rows) };
  }
  async openCursor(options) {
    return super.openCursor({ ...options, select: redirect(options.select) });
  }
}

export async function setup(abap, schemas, insert) {
  const client = new S4LikeClient();
  abap.context.databaseConnections["DEFAULT"] = client;
  await client.connect();
  await client.execute(schemas.sqlite);
  for (const [table, select] of Object.entries(REDIRECTED)) {
    await client.execute(`CREATE VIEW redirect_${table} AS ${select}`);
  }
  await client.execute(insert);
  await client.execute("PRAGMA reverse_unordered_selects = ON");
}
