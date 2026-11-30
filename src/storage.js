import { DatabaseSync } from "node:sqlite";

export function createSQLiteStateStore(filename, namespace) {
  if (!/^[a-z][a-z0-9_-]*$/i.test(namespace)) throw new Error("Invalid SQLite namespace");
  const database = new DatabaseSync(filename);
  database.exec(`
    CREATE TABLE IF NOT EXISTS bcn_pulse_state (
      namespace TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )
  `);
  const read = database.prepare("SELECT value FROM bcn_pulse_state WHERE namespace = ?");
  const write = database.prepare(`
    INSERT INTO bcn_pulse_state(namespace, value, updated_at) VALUES (?, ?, ?)
    ON CONFLICT(namespace) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
  `);
  return {
    load() {
      const row = read.get(namespace);
      return row ? JSON.parse(row.value) : null;
    },
    save(value) {
      write.run(namespace, JSON.stringify(value), new Date().toISOString());
    },
    close() {
      database.close();
    }
  };
}
