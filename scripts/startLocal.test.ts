import { expect, test } from "bun:test";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

function trial() {
  const root = mkdtempSync(join(tmpdir(), "Muse setup "));
  const scripts = join(root, "scripts");
  mkdirSync(scripts);
  mkdirSync(join(root, "apps/server"), { recursive: true });
  for (const file of ["start-local.sh", "checkLocal.ts", "startKie.ts"]) {
    copyFileSync(join(import.meta.dir, file), join(scripts, file));
  }
  const log = join(root, "commands");
  // Only the real local checks are allowed in this fixture.
  writeFileSync(
    join(root, "bun"),
    `#!/bin/sh
case "$*" in
  *scripts/checkLocal.ts*) exec "${process.execPath}" "$@" ;;
  *) exit 23 ;;
esac
`,
    { mode: 0o700 }
  );
  const shell = join(scripts, "start-local.sh");
  const env = {
    PATH: `${root}:${process.env.PATH}`,
    HOME: root,
    PORT: "3100",
    DATABASE_PATH: "other-project.db",
    LLM_PROVIDER: "external",
  };
  return {
    root,
    log,
    shell,
    env,
    run: (...args: string[]) =>
      Bun.spawnSync(["sh", shell, ...args], { cwd: root, env }),
    cleanup: () => rmSync(root, { force: true, recursive: true }),
  };
}

test("a local launch uses a frozen install and a fresh mock build, and stops on build failure", () => {
  const t = trial();
  try {
    // Record the invocation contract without installing or starting anything.
    writeFileSync(
      join(t.root, "bun"),
      `#!/bin/sh
set -eu
test "$LLM_PROVIDER" = mock && test "$PORT" = 3117 || exit 17
test -z "\${DATABASE_PATH:-}" || exit 18
echo "$*" >> commands
if [ "$*" = "--no-install run build" ] && [ -f fail ]; then exit 19; fi
`,
      { mode: 0o700 }
    );
    const start = t.run("3117");
    expect(start.exitCode).toBe(0);
    expect(start.stdout.toString()).toContain("New installation?");
    expect(start.stdout.toString()).toContain(
      "apps/server/sqlite.db.setup.txt"
    );
    expect(start.stdout.toString()).toContain(
      "Sign in at http://127.0.0.1:3117/flow"
    );
    const commands = readFileSync(t.log, "utf8").trim().split("\n");
    expect(commands[0]).toContain("scripts/checkLocal.ts start");
    expect(commands[1]).toContain("install --frozen-lockfile --ignore-scripts");
    expect(commands.slice(2)).toEqual([
      "--no-install run build",
      "--no-install run start",
    ]);
    writeFileSync(join(t.root, "fail"), "");
    expect(t.run("3117").exitCode).toBe(19);
    expect(readFileSync(t.log, "utf8").trim().split("\n").at(-1)).toBe(
      "--no-install run build"
    );
  } finally {
    t.cleanup();
  }
});

test("Kie requires an explicit launch and passes only its key to the server", () => {
  const t = trial();
  try {
    const missing = t.run("--kie", "3117");
    expect(missing.exitCode).toBe(1);
    expect(missing.stderr.toString()).toContain("KIE_API_KEY");
    expect(existsSync(t.log)).toBe(false);
    Object.assign(t.env, { KIE_API_KEY: "  " });
    expect(t.run("--kie").exitCode).toBe(1);
    // Launch a stand-in server. No install or provider operation is performed.
    mkdirSync(join(t.root, "apps/server/src"));
    writeFileSync(
      join(t.root, "apps/server/src/muse.ts"),
      `
const {PORT,LLM_PROVIDER,KIE_API_KEY,AI_GATEWAY_API_KEY,FAL_KEY,MUSE_NAME_TEXT_MODEL,DATABASE_PATH}=process.env;
if(PORT !== "3117" || LLM_PROVIDER !== "kie" || KIE_API_KEY !== "local-fixture") process.exit(21);
if(AI_GATEWAY_API_KEY || FAL_KEY || MUSE_NAME_TEXT_MODEL || DATABASE_PATH) process.exit(22);
await Bun.write("launched", "ready");
`
    );
    writeFileSync(
      join(t.root, "bun"),
      `#!/bin/sh
set -eu
case "$*" in
  *local-fixture*) exit 12 ;;
  *scripts/startKie.ts*) exec "${process.execPath}" "$@" ;;
esac
test -z "\${KIE_API_KEY:-}" && test -z "\${FAL_KEY:-}" || exit 13
test "$LLM_PROVIDER" = mock && test "$PORT" = 3117 || exit 14
echo "$*" >> commands
`,
      { mode: 0o700 }
    );
    Object.assign(t.env, {
      KIE_API_KEY: " local-fixture ",
      FAL_KEY: "unused",
      AI_GATEWAY_API_KEY: "unused",
      MUSE_NAME_TEXT_MODEL: "unused",
    });
    const plain = t.run("3117");
    expect(plain.exitCode).toBe(0);
    expect(existsSync(join(t.root, "launched"))).toBe(false);
    const live = t.run("--kie", "3117");
    expect(live.exitCode).toBe(0);
    expect(live.stdout.toString()).toContain("may cost");
    expect(live.stdout.toString() + live.stderr.toString()).not.toContain(
      "local-fixture"
    );
    expect(readFileSync(join(t.root, "launched"), "utf8")).toBe("ready");
    expect(readFileSync(t.log, "utf8").trim().split("\n").slice(-3)).toEqual([
      "--no-env-file --no-install scripts/checkLocal.ts start",
      "install --frozen-lockfile --ignore-scripts --prefer-offline",
      "--no-install run build",
    ]);
  } finally {
    t.cleanup();
  }
});

test("existing settings and invalid ports stop setup before any install", () => {
  const t = trial();
  try {
    const file = join(t.root, "apps/server/.env.local");
    writeFileSync(file, "KEEP=1\n");
    const result = t.run();
    expect(result.exitCode).toBe(1);
    expect(result.stderr.toString()).toContain("fresh checkout");
    expect(readFileSync(file, "utf8")).toBe("KEEP=1\n");
    for (const port of ["", "0", "3101x", "65536", "0030"]) {
      const bad = t.run("--check", port);
      expect(bad.exitCode).toBe(1);
      expect(bad.stderr.toString()).toContain("port number");
    }
    expect(existsSync(join(t.root, "node_modules"))).toBe(false);
  } finally {
    t.cleanup();
  }
});

test("an occupied port is left alone and readiness requires both the API and editor", async () => {
  const t = trial();
  let api = false;
  const html = '<!doctype html><script id="muse-shell-launch"></script>';
  let editor = "<title>SplayFlo Muse</title>";
  const server = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    fetch(request) {
      if (new URL(request.url).pathname === "/api/muse/health") {
        return Response.json({ domain: api ? "muse" : "other", status: "ok" });
      }
      return new Response(editor, { headers: { "Content-Type": "text/html" } });
    },
  });
  const port = String(server.port);
  const check = () =>
    Bun.spawn(["sh", t.shell, "--check", port], {
      env: t.env,
      cwd: t.root,
      stdout: "pipe",
      stderr: "pipe",
    });
  try {
    const start = t.run(port);
    expect(start.exitCode).toBe(1);
    expect(start.stderr.toString()).toContain("Cannot use");
    expect(existsSync(join(t.root, "node_modules"))).toBe(false);
    expect(await check().exited).toBe(1);
    api = true;
    expect(await check().exited).toBe(1);
    const dist = join(t.root, "apps/muse/dist");
    mkdirSync(dist, { recursive: true });
    writeFileSync(join(dist, "index.html"), html);
    expect(await check().exited).toBe(1);
    editor = html;
    const returning = check();
    expect(await returning.exited).toBe(0);
    expect(await new Response(returning.stdout).text()).toContain(
      `Sign in at http://127.0.0.1:${port}/flow`
    );

    const setup = "apps/server/sqlite.db.setup.txt";
    writeFileSync(join(t.root, setup), "example only");
    const first = check();
    expect(await first.exited).toBe(0);
    const guidance = await new Response(first.stdout).text();
    expect(guidance).toContain(setup);
    expect(guidance).toContain("30 minutes");
    expect(guidance).not.toContain("example only");
    expect(guidance).not.toContain("/flow");
  } finally {
    await server.stop(true);
    t.cleanup();
  }
});
