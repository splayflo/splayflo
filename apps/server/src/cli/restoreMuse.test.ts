import { afterEach, beforeEach, expect, test } from "bun:test";
import { existsSync, linkSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { createMuseTestDatabase } from "@/core/db/testing/createMuseTestDatabase";
import { createChatTurnStore } from "@/domains/muse/agentAccess/createChatTurnStore";
import { createGenerationStore } from "@/domains/muse/generation/createGenerationStore";
import { restoreMuse } from "./restoreMuse";

const owner = { personId: "owner", world: "studio" };
const original = crypto.randomUUID();
const stale = crypto.randomUUID();
let fixture: ReturnType<typeof createMuseTestDatabase>;

beforeEach(() => {
  fixture = createMuseTestDatabase();
  const { sqlite } = fixture;
  sqlite.run(`INSERT INTO users (id, name, email, role, created_at, updated_at)
    VALUES ('owner', 'Artist', 'artist@muse.invalid', 'user', 1, 1)`);
  sqlite.run(`INSERT INTO accounts (id, user_id, account_id, provider_id, password, created_at, updated_at)
    VALUES ('login', 'owner', 'owner', 'credential', 'fixture-only', 1, 1)`);
  sqlite.run(
    "INSERT INTO allowed_emails (email, addedAt) VALUES ('artist@muse.invalid', 1)"
  );
  sqlite.run("INSERT INTO sync_store VALUES (?, 1, 1)", [original]);
});

afterEach(() => fixture.cleanup());

function command(path: string, ...args: string[]) {
  const result = Bun.spawnSync({
    cmd: [
      process.execPath,
      "--no-install",
      join(import.meta.dir, "restoreMuse.ts"),
      ...args,
    ],
    cwd: dirname(fixture.path),
    env: { DATABASE_PATH: path, LLM_PROVIDER: "mock" },
    stdout: "pipe",
    stderr: "pipe",
    timeout: 10_000,
  });
  return {
    code: result.exitCode,
    stdout: result.stdout.toString(),
    stderr: result.stderr.toString(),
  };
}

function identity() {
  return fixture.sqlite
    .query("SELECT * FROM sync_store ORDER BY storeId")
    .all();
}

function seedWork() {
  const { db, sqlite } = fixture;
  const store = createGenerationStore(sqlite, Date.now);
  store.accept({
    ...owner,
    batchId: "batch",
    target: {
      canvasId: "canvas",
      nodeId: "text",
      kind: "text",
      incarnation: { client: 1, clock: 0 },
    },
    digest: "fixture",
    schemaVersion: 1,
    protocol: 1,
    startedAt: 1,
    timeZone: "UTC",
    runs: [
      {
        runId: "run",
        launchIndex: 0,
        submission: { mock: true },
        recipeVersion: 1,
        recipe: { mock: true },
        acceptedProvenance: { host: "mock" },
        outputDecoder: { kind: "text" },
        mock: true,
      },
    ],
    pins: [],
  });
  for (const id of [original, stale]) {
    const turns = createChatTurnStore(db, id);
    turns.claim("owner", "canvas", "chat", id, "message");
    turns.finish("owner", "canvas", "chat", id, "complete");
  }
  return store;
}

test("the command rotates a claimed store without reopening dispatch, Chat sends or agent access", () => {
  const store = seedWork();
  const { db, sqlite, path } = fixture;
  sqlite.run(
    `INSERT INTO muse_agent_connections
    (id, personId, storeId, clientId, label, connectedAt)
    VALUES ('agent', 'owner', ?, 'client', 'Label', 1)`,
    [original]
  );
  sqlite.run(`INSERT INTO usage_records
    (id, createdAt, personId, app, kind, model, host, mock, status, jobId)
    VALUES ('old', 1, 'owner', 'muse', 'stream', 'mock', 'mock', 1, 'ok', NULL)`);

  expect(command(path)).toEqual({
    code: 0,
    stdout: "Muse sync store ID rotated.\n",
    stderr: "",
  });

  const after = sqlite
    .query<{ storeId: string }, []>("SELECT storeId FROM sync_store")
    .get()?.storeId;
  if (!after) {
    throw new Error("Missing rotated identity");
  }
  expect(after).not.toBe(original);
  expect(identity()).toEqual([
    {
      storeId: after,
      createdAt: expect.any(Number),
      minimumMuseMutationProtocol: 1,
    },
  ]);
  expect(store.getBatch(owner, "batch")?.acceptedStoreId).toBe(original);
  expect(store.getRun(owner, "run")).toMatchObject({
    execution: "submission_unknown",
    recoveryDiagnostic: "store_recovered",
  });
  expect(store.claimDispatch(owner, "run", "restart")).toBe(false);
  expect(
    sqlite.query("SELECT id, storeId FROM muse_agent_connections").all()
  ).toEqual([{ id: "agent", storeId: original }]);
  expect(
    sqlite.query("SELECT id, personId, status FROM usage_records").all()
  ).toEqual([{ id: "old", personId: "owner", status: "ok" }]);
  const turns = createChatTurnStore(db, after);
  expect(turns.latest("owner", "canvas", "chat", "message")).toMatchObject({
    turnId: original,
    state: "complete",
  });
  expect(turns.claim("owner", "canvas", "chat", "new", "message")).toBe(false);
  expect(
    createChatTurnStore(db, stale).latest("owner", "canvas", "chat", "message")
  ).toMatchObject({ turnId: stale, state: "complete" });
  expect(
    createChatTurnStore(db, original).latest(
      "owner",
      "canvas",
      "chat",
      "message"
    )
  ).toBeUndefined();
});

test("interrupted text usage keeps its owner and job without claiming a second call", () => {
  const store = seedWork();
  const { path, sqlite } = fixture;
  expect(store.claimDispatch(owner, "run", "original-boot")).toBe(true);
  sqlite.run(`INSERT INTO usage_records
    (id, createdAt, personId, app, kind, model, host, mock, status, jobId)
    VALUES ('active', 1, 'owner', 'muse', 'stream', 'mock', 'mock', 1, 'running', 'run')`);

  expect(restoreMuse({ DATABASE_PATH: path })).toBeNull();

  expect(store.getRun(owner, "run")?.execution).toBe("result_unknown");
  expect(store.claimDispatch(owner, "run", "restart")).toBe(false);
  expect(
    sqlite.query("SELECT id, personId, status, jobId FROM usage_records").all()
  ).toEqual([
    { id: "active", personId: "owner", status: "unknown", jobId: "run" },
  ]);
});

test("a late Chat write failure rolls back rotation and quarantine, redacts the error and allows recovery", () => {
  const store = seedWork();
  const { path, sqlite } = fixture;
  const before = identity();
  sqlite.run(`CREATE TRIGGER refused BEFORE UPDATE ON muse_chat_turns
    BEGIN SELECT RAISE(ABORT, 'sensitive fixture value'); END`);
  const result = command(path);
  expect(result.code).toBe(1);
  expect(result.stdout).toBe("");
  expect(result.stderr).toContain("Restore failed");
  expect(result.stderr).not.toContain("sensitive fixture value");
  expect(result.stderr).not.toContain(path);
  expect(identity()).toEqual(before);
  expect(store.getBatch(owner, "batch")).toMatchObject({
    phase: "queued",
    revision: 1,
  });
  expect(store.getRun(owner, "run")).toMatchObject({
    execution: "waiting",
    recoveryDiagnostic: null,
  });
  sqlite.run("DROP TRIGGER refused");
  expect(restoreMuse({ DATABASE_PATH: path })).toBeNull();
  expect(identity()).not.toEqual(before);
});

test("wrong arguments, a creation flag, implicit or missing paths cannot open or create a store", () => {
  const { path } = fixture;
  const before = identity();
  const bad = command(path, "sensitive argument");
  expect(bad.code).toBe(2);
  expect(bad.stderr).not.toContain("sensitive argument");
  expect(
    restoreMuse({ DATABASE_PATH: path, SPLAYFLO_NEW_DATABASE: "1" })
  ).toContain("unset");
  for (const input of [undefined, "", "  ", "sqlite.db", ":memory:"]) {
    expect(restoreMuse({ DATABASE_PATH: input })).toContain("absolute");
  }
  const missing = `${path}.missing`;
  expect(restoreMuse({ DATABASE_PATH: missing })).toBeTruthy();
  expect(existsSync(missing)).toBe(false);
  expect(identity()).toEqual(before);
});

test("rejects empty or malformed files and hard links to the original", () => {
  const path = `${fixture.path}.invalid`;
  for (const contents of ["", "not a database"]) {
    writeFileSync(path, contents);
    expect(restoreMuse({ DATABASE_PATH: path })).toBeTruthy();
    expect(readFileSync(path, "utf8")).toBe(contents);
  }
  const source = `${path}.backup`;
  const copy = `${path}.link`;
  fixture.sqlite.run("VACUUM INTO ?", [source]);
  const before = readFileSync(source);
  linkSync(source, copy);
  expect(restoreMuse({ DATABASE_PATH: copy })).toContain("separate");
  expect(readFileSync(source).equals(before)).toBe(true);
});

test("refuses even a stale owner row and never clears the server lock", () => {
  const { path, sqlite } = fixture;
  const before = identity();
  sqlite.run("INSERT INTO video_store_owner VALUES (1, 'private', ?, 1)", [
    process.pid,
  ]);
  expect(command(path).code).toBe(1);
  sqlite.run("UPDATE video_store_owner SET pid = 0");
  expect(restoreMuse({ DATABASE_PATH: path })).toContain("clean shutdown");
  expect(sqlite.query("SELECT pid FROM video_store_owner").get()).toEqual({
    pid: 0,
  });
  expect(identity()).toEqual(before);
});

test.each([
  "DELETE FROM sync_store",
  "INSERT INTO sync_store VALUES ('extra', 1, 1)",
  "UPDATE sync_store SET storeId = 'malformed'",
  "UPDATE sync_store SET createdAt = -1",
  "UPDATE sync_store SET minimumMuseMutationProtocol = 0",
  "UPDATE sync_store SET minimumMuseMutationProtocol = 2",
  "DELETE FROM accounts",
  "UPDATE users SET banned = 1",
  "DELETE FROM allowed_emails",
  "UPDATE users SET role = 'admin'",
  "DELETE FROM __drizzle_migrations WHERE created_at = (SELECT max(created_at) FROM __drizzle_migrations)",
  "UPDATE __drizzle_migrations SET hash = 'mismatched'",
  "DROP TABLE sync_docs",
  "ALTER TABLE sync_docs RENAME COLUMN lastSeq TO unknown",
  "INSERT INTO muse_chat_turns VALUES ('absent','store','node','canvas','turn','message','running')",
])("refuses unready or inconsistent storage without migrating or repairing it (%s)", (change) => {
  const { path, sqlite } = fixture;
  sqlite.run("PRAGMA foreign_keys = OFF");
  sqlite.run(change);
  const before = sqlite.serialize();
  expect(restoreMuse({ DATABASE_PATH: path })).toBeTruthy();
  expect(sqlite.serialize().equals(before)).toBe(true);
});
