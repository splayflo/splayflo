import { expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

test("nested installations can use their own environment but never the parent project's", () => {
  const parent = mkdtempSync(join(tmpdir(), "muse-env-"));
  const workspace = join(parent, "workspace");
  const server = join(workspace, "apps/server");
  try {
    mkdirSync(server, { recursive: true });
    writeFileSync(join(workspace, "bun.lock"), "{}");
    writeFileSync(join(parent, ".env"), "DATABASE_PATH=unrelated.db");
    const read = (cwd: string) => {
      const result = Bun.spawnSync({
        cmd: [
          process.execPath,
          "--no-install",
          "-e",
          `import ${JSON.stringify(join(import.meta.dir, "env.ts"))}; console.log(process.env.DATABASE_PATH ?? "none")`,
        ],
        cwd,
        env: { PATH: process.env.PATH },
      });
      expect(result.exitCode).toBe(0);
      return result.stdout.toString().trim();
    };
    expect(read(workspace)).toBe("none");
    expect(read(server)).toBe("none");
    writeFileSync(join(workspace, ".env"), "DATABASE_PATH=mine.db");
    expect(read(server)).toBe("mine.db");
    writeFileSync(join(server, ".env"), "DATABASE_PATH=override.db");
    expect(read(server)).toBe("override.db");
  } finally {
    rmSync(parent, { recursive: true, force: true });
  }
});
