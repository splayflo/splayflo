import { expect, test } from "bun:test";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, sep } from "node:path";
import { checkBuiltApps } from "./checkBuiltApps";
import { editorNotices, sharedNotices } from "./collectNotices";

function put(root: string, path: string, value: string) {
  const file = join(root, path);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, value);
}

function withBuild(check: (root: string) => void) {
  const root = mkdtempSync(join(tmpdir(), "app outputs-"));
  try {
    put(root, "LICENSE", "Terms");
    put(root, "NOTICE", "Credits");
    const dependency = { name: "example", version: "1.0.0", identifier: "MIT" };
    for (const app of ["page", "muse", "server"]) {
      const dist = `apps/${app}/dist`;
      put(root, `${dist}/LICENSE`, "Terms");
      put(root, `${dist}/NOTICE`, "Credits");
      for (const { source, target } of sharedNotices) {
        put(root, source, target);
        put(root, `${dist}/${target}`, target);
      }
      let entries: unknown[] = [];
      if (app === "muse") {
        entries = [{ ...dependency, text: "MIT terms" }];
      } else if (app === "server") {
        entries = [
          {
            ...dependency,
            notices: [{ file: "LICENSE", text: "MIT terms" }],
            bundles: ["muse.js"],
          },
        ];
      }
      put(root, `${dist}/THIRD_PARTY_LICENSES.json`, JSON.stringify(entries));
      put(root, `${dist}/UPSTREAM_NOTICES.json`, "[]\n");
    }
    for (const { source, target } of editorNotices) {
      put(root, source, target);
      put(root, `apps/muse/dist/${target}`, target);
    }
    const font = "fonts/google-sans-flex-LICENSE.txt";
    put(root, `packages/uikit/public/${font}`, font);
    put(root, `apps/muse/dist/${font}`, font);
    put(root, "apps/muse/dist/index.html", "<title>Muse</title>");
    put(root, "apps/page/dist/index.html", "<title>Page</title>");
    put(root, "apps/server/dist/muse.js", "// ../../node_modules/example/");
    put(root, "apps/server/dist/measureTimedMedia.worker.js", "// worker");
    for (const file of ["sample.mp4", "model-small.glb", "tripo-p2-quad.fbx"]) {
      put(
        root,
        `apps/server/src/core/llm/adapters/mock/fixtures/${file}`,
        file
      );
      put(root, `apps/server/dist/fixtures/${file}`, file);
    }
    check(root);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

test("permits an empty Page inventory and checks both application and package notices", () => {
  withBuild((root) => {
    checkBuiltApps(root);
    const license = "apps/page/dist/LICENSE";
    put(root, license, "Wrong terms");
    expect(() => checkBuiltApps(root)).toThrow(license);
    put(root, license, "Terms");
    const notice = "apps/muse/dist/NOTICE";
    put(root, notice, "");
    expect(() => checkBuiltApps(root)).toThrow(notice);
    put(root, notice, "Credits");
    const report = "apps/server/dist/THIRD_PARTY_LICENSES.json";
    put(root, report, "[]");
    expect(() => checkBuiltApps(root)).toThrow(report);
    put(root, report, "{}");
    expect(() => checkBuiltApps(root)).toThrow(report);
  });
});

test("rejects embedded dependency paths and changed mock data, and accepts a repaired build", () => {
  withBuild((root) => {
    const path = join(root, "node_modules", "example") + sep;
    for (const file of ["muse.js", "measureTimedMedia.worker.js"]) {
      const bundle = `apps/server/dist/${file}`;
      put(root, bundle, `const location = "${path}";`);
      expect(() => checkBuiltApps(root)).toThrow(bundle);
      put(root, bundle, "// portable");
    }
    const model = "apps/server/dist/fixtures/model-small.glb";
    put(root, model, "different");
    expect(() => checkBuiltApps(root)).toThrow(model);
    put(root, model, "model-small.glb");
    checkBuiltApps(root);
  });
});

test("reports each version missing a declaration or notice, including the viewer", () => {
  withBuild((root) => {
    expect(checkBuiltApps(root)).toEqual([]);
    const base = { name: "shared", version: "1.0.0", identifier: "MIT" };
    put(
      root,
      "apps/muse/dist/THIRD_PARTY_LICENSES.json",
      JSON.stringify([
        base,
        { ...base, version: "1.1.0", text: " \n" },
        { ...base, version: "2.0.0", text: "full terms" },
      ])
    );
    put(
      root,
      "apps/page/dist/THIRD_PARTY_LICENSES.json",
      JSON.stringify([{ name: "viewer", version: "1.0.0", text: "terms only" }])
    );
    put(
      root,
      "apps/server/dist/THIRD_PARTY_LICENSES.json",
      JSON.stringify([
        { ...base, identifier: null, notices: [], bundles: ["muse.js"] },
        {
          ...base,
          version: "1.1.0",
          notices: [],
          bundles: ["measureTimedMedia.worker.js"],
        },
      ])
    );
    expect(checkBuiltApps(root)).toEqual([
      "muse shared@1.0.0 (text)",
      "muse shared@1.1.0 (text)",
      "page viewer@1.0.0 (identifier)",
      "server shared@1.0.0 (identifier, text)",
      "server shared@1.1.0 (text)",
    ]);
  });
});

test("rejects malformed entries with the report path and affected row", () => {
  withBuild((root) => {
    const file = "apps/muse/dist/THIRD_PARTY_LICENSES.json";
    const valid = {
      name: "example",
      version: "1",
      identifier: "MIT",
      text: "terms",
    };
    for (const entry of [
      null,
      { ...valid, name: " " },
      { ...valid, version: 1 },
      { ...valid, identifier: {} },
      { ...valid, text: [] },
    ]) {
      put(root, file, JSON.stringify([valid, entry]));
      expect(() => checkBuiltApps(root)).toThrow(`${file} entry 2`);
    }
    put(root, file, "[");
    expect(() => checkBuiltApps(root)).toThrow(file);
    put(root, file, JSON.stringify([valid]));
    const server = "apps/server/dist/THIRD_PARTY_LICENSES.json";
    const record = {
      name: "server",
      version: "1",
      notices: [],
      bundles: ["muse.js"],
    };
    for (const entry of [
      valid,
      { ...record, bundles: [] },
      { ...record, bundles: [""] },
      { ...record, notices: "missing" },
      { ...record, notices: [null] },
      { ...record, notices: [{ file: "", text: "terms" }] },
      { ...record, notices: [{ file: "LICENSE", text: "  " }] },
    ]) {
      put(root, server, JSON.stringify([entry]));
      expect(() => checkBuiltApps(root)).toThrow(`${server} entry 1`);
    }
    put(
      root,
      server,
      JSON.stringify([
        {
          ...record,
          identifier: "MIT",
          notices: [{ file: "LICENSE", text: "terms" }],
        },
      ])
    );
    expect(checkBuiltApps(root)).toEqual([]);
  });
});

test("rejects a stale set of supplemental credits even when the report has no gaps", () => {
  withBuild((root) => {
    const file = "apps/page/dist/UPSTREAM_NOTICES.json";
    put(root, file, '[{"name":"old"}]\n');
    expect(() => checkBuiltApps(root)).toThrow(file);
    put(root, file, "[]\n");
    expect(checkBuiltApps(root)).toEqual([]);
  });
});

test("rejects a damaged palette notice in any distribution even without package entries", () => {
  withBuild((root) => {
    for (const app of ["page", "server", "muse"]) {
      const path = "notices/Spectral/ColorBrewer.txt";
      const file = `apps/${app}/dist/${path}`;
      put(root, file, "older version");
      expect(() => checkBuiltApps(root)).toThrow(file);
      put(root, file, path);
    }
    expect(checkBuiltApps(root)).toEqual([]);
  });
});

test("checks supplemental editor credits and the separate consent font notice", () => {
  withBuild((root) => {
    for (const relative of [
      "notices/@jsquash/webp/codec/LICENSE.codec.md",
      "notices/DepthLight/Codrops.txt",
      "notices/ColorNames/CC0-1.0.txt",
      "fonts/google-sans-flex-LICENSE.txt",
    ]) {
      const file = `apps/muse/dist/${relative}`;
      put(root, file, "incomplete");
      expect(() => checkBuiltApps(root)).toThrow(file);
      put(root, file, relative);
    }
    expect(checkBuiltApps(root)).toEqual([]);
  });
});

test("notice command fails on unknown options and enforces completeness only on request", () => {
  withBuild((root) => {
    for (const script of [
      "checkBuiltApps.ts",
      "collectNotices.ts",
      "readPackageNotices.ts",
      "upstreamNotices.ts",
    ]) {
      put(
        root,
        `scripts/${script}`,
        readFileSync(join(import.meta.dir, script), "utf8")
      );
    }
    function run(...args: string[]) {
      const result = Bun.spawnSync({
        cmd: [
          process.execPath,
          "--no-install",
          "scripts/checkBuiltApps.ts",
          ...args,
        ],
        cwd: root,
        stdout: "pipe",
        stderr: "pipe",
      });
      return { code: result.exitCode, warning: result.stderr.toString() };
    }
    expect(run("--require-notices")).toEqual({ code: 0, warning: "" });
    const typo = run("--require-notice");
    expect(typo.code).not.toBe(0);
    expect(typo.warning).toContain("--require-notices");

    put(
      root,
      "apps/muse/dist/THIRD_PARTY_LICENSES.json",
      '[{"name":"pending","version":"2.0.0","identifier":"MIT"}]'
    );
    const development = run();
    expect(development.code).toBe(0);
    expect(development.warning).toContain("muse pending@2.0.0 (text)");
    expect(run("--require-notices")).toEqual({
      code: 1,
      warning: development.warning,
    });
  });
});
