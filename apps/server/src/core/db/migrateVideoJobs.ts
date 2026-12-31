import type { Database } from "bun:sqlite";

export function migrateVideoJobs(sqlite: Database): void {
  sqlite.run(`
    CREATE TABLE IF NOT EXISTS video_jobs (
      id                      TEXT PRIMARY KEY,
      provider                TEXT NOT NULL,
      upstreamJobId           TEXT,
      model                   TEXT,
      status                  TEXT NOT NULL,
      artifactStatus          TEXT NOT NULL DEFAULT 'pending',
      error                   TEXT,
      artifactPath            TEXT,
      byteLength              INTEGER,
      mediaType               TEXT,
      capacityHeldUntil       INTEGER,
      bootToken               TEXT NOT NULL,
      materializerToken       TEXT,
      tempPath                TEXT,
      candidateMediaType      TEXT,
      materializationAttempts INTEGER NOT NULL DEFAULT 0,
      nextMaterializationAt   INTEGER,
      createdAt               INTEGER NOT NULL,
      updatedAt               INTEGER NOT NULL,
      expiresAt               INTEGER,
      modality                TEXT NOT NULL DEFAULT 'video',
      warnings                TEXT,  -- JSON array of { feature, details? }
      ownerId                 TEXT,
      app                     TEXT,
      dispatchedAt            INTEGER,
      costUsd                 REAL,
      hostRequestId           TEXT,
      acceptedProvenance       TEXT,
      dispatchContract         TEXT
    )
  `);

  // A database created by an earlier release lacks the later columns.
  // ALTER TABLE has no IF NOT EXISTS, so each is added only when PRAGMA
  // table_info does not list it. Existing rows are video, with no owner and
  // no usage fields.
  const columns = new Set(
    sqlite
      .query<{ name: string }, []>("PRAGMA table_info(video_jobs)")
      .all()
      .map((column) => column.name)
  );
  if (!columns.has("modality")) {
    sqlite.run(
      "ALTER TABLE video_jobs ADD COLUMN modality TEXT NOT NULL DEFAULT 'video'"
    );
  }
  if (!columns.has("warnings")) {
    sqlite.run("ALTER TABLE video_jobs ADD COLUMN warnings TEXT");
  }
  if (!columns.has("ownerId")) {
    sqlite.run("ALTER TABLE video_jobs ADD COLUMN ownerId TEXT");
  }
  if (!columns.has("app")) {
    sqlite.run("ALTER TABLE video_jobs ADD COLUMN app TEXT");
  }
  if (!columns.has("dispatchedAt")) {
    sqlite.run("ALTER TABLE video_jobs ADD COLUMN dispatchedAt INTEGER");
  }
  if (!columns.has("costUsd")) {
    sqlite.run("ALTER TABLE video_jobs ADD COLUMN costUsd REAL");
  }
  if (!columns.has("hostRequestId")) {
    sqlite.run("ALTER TABLE video_jobs ADD COLUMN hostRequestId TEXT");
  }

  for (const name of ["acceptedProvenance", "dispatchContract"]) {
    if (!columns.has(name)) {
      sqlite.run(`ALTER TABLE video_jobs ADD COLUMN ${name} TEXT`);
    }
  }

  sqlite.run(`
    CREATE UNIQUE INDEX IF NOT EXISTS video_jobs_upstream
      ON video_jobs (provider, upstreamJobId)
      WHERE upstreamJobId IS NOT NULL
  `);

  // Capacity is counted per kind (claimVideoJob). The old index is dropped by
  // name: creating the new one alone would leave it on every existing database.
  sqlite.run("DROP INDEX IF EXISTS video_jobs_capacity");
  sqlite.run(
    "CREATE INDEX IF NOT EXISTS video_jobs_capacity_by_modality ON video_jobs (modality, capacityHeldUntil)"
  );
  sqlite.run(
    "CREATE INDEX IF NOT EXISTS video_jobs_expiry ON video_jobs (expiresAt)"
  );
  sqlite.run(
    "CREATE INDEX IF NOT EXISTS video_jobs_boot ON video_jobs (bootToken)"
  );

  sqlite.run(`
    CREATE TABLE IF NOT EXISTS job_intents (
      jobId     TEXT PRIMARY KEY,
      state     TEXT NOT NULL,
      createdAt INTEGER NOT NULL
    )
  `);
}
