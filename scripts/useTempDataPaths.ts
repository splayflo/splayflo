// Preloaded before every test file (see bunfig.toml), after the isolation
// guard.
//
// Points the server's database and media directory at a fresh temporary
// directory for this test process, before any test file is loaded. Importing
// `apps/server/src/core/db` opens the database and runs boot SQL at import
// time. Set the temporary paths before any server imports to keep test data
// separate from a running installation.
//
// The values are overwritten whatever the shell set: a test may never reach
// the live paths. A test that checks the default paths unsets them for its
// own duration.
import { afterAll } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dir = mkdtempSync(join(tmpdir(), "splayflo-test-"));
process.env.DATABASE_PATH = join(dir, "sqlite.db");
process.env.MUSE_MEDIA_DIR = join(dir, "muse-media");

// `bun test --parallel` runs each file in its own process, and a hook
// registered in a preload runs once that file's tests are done. A
// `process.on("exit")` handler never ran in those worker processes.
afterAll(() => {
  rmSync(dir, { recursive: true, force: true });
});
