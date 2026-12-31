import { afterEach, beforeEach, expect, test } from "bun:test";
import {
  chmodSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { localAuthFiles } from "./localAuthFiles";

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "muse-auth-files-"));
});
afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

test("each installation gets a private stable signing key and setup file", () => {
  const path = join(dir, "server.db");
  const files = localAuthFiles(path);
  const secret = files.secret();
  expect(secret).toMatch(/^[\w-]{43}$/);
  expect(localAuthFiles(path).secret()).toBe(secret);
  expect(localAuthFiles(join(dir, "other.db")).secret()).not.toBe(secret);
  files.writeSetup("first");
  files.writeSetup("replacement");
  expect(readFileSync(`${path}.setup.txt`, "utf8")).toBe("replacement\n");
  for (const suffix of [".auth-secret", ".setup.txt"]) {
    expect(
      statSync(path + suffix)
        .mode.toString(8)
        .slice(-3)
    ).toBe("600");
  }
  chmodSync(`${path}.auth-secret`, 0o644);
  expect(() => files.secret()).toThrow("private");
});

test("a malformed or linked signing key cannot silently replace the installation's secret", () => {
  const path = join(dir, "server.db");
  const file = `${path}.auth-secret`;
  writeFileSync(file, "bad", { mode: 0o600 });
  expect(() => localAuthFiles(path).secret()).toThrow();
  expect(readFileSync(file, "utf8")).toBe("bad");
  const other = join(dir, "other.db");
  localAuthFiles(other).secret();
  symlinkSync(`${other}.auth-secret`, join(dir, "link.db.auth-secret"));
  expect(() => localAuthFiles(join(dir, "link.db")).secret()).toThrow();
});
