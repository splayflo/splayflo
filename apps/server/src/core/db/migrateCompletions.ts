import type { Database } from "bun:sqlite";

export function migrateCompletions(sqlite: Database): void {
  sqlite.run(`
    CREATE TABLE IF NOT EXISTS completions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP NOT NULL,
      provider TEXT NOT NULL,
      model TEXT NOT NULL,
      prompt TEXT NOT NULL,
      system_prompt TEXT,
      response TEXT NOT NULL,
      status TEXT DEFAULT 'ok' NOT NULL,
      error TEXT,
      tokens_prompt INTEGER,
      tokens_completion INTEGER,
      tokens_total INTEGER,
      cost REAL,
      latency_ms INTEGER,
      tags TEXT,
      notes TEXT,
      rating INTEGER
    )
  `);

  const columns = new Set(
    sqlite
      .query<{ name: string }, []>("PRAGMA table_info(completions)")
      .all()
      .map((column) => column.name)
  );
  if (!columns.has("status")) {
    sqlite.run(
      "ALTER TABLE completions ADD COLUMN status TEXT DEFAULT 'ok' NOT NULL"
    );
  }
  if (!columns.has("error")) {
    sqlite.run("ALTER TABLE completions ADD COLUMN error TEXT");
  }
}
