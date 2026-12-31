import { expect, test } from "bun:test";
import {
  copyFileSync,
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { collectNotices } from "./collectNotices";
import { readPackageNotices } from "./readPackageNotices";

function withInventory(run: (root: string) => void) {
  const root = mkdtempSync(join(tmpdir(), "upstream-terms-"));
  const source = join(import.meta.dir, "..");
  try {
    for (const name of ["LICENSE", "NOTICE", "bun.lock"]) {
      copyFileSync(join(source, name), join(root, name));
    }
    cpSync(join(source, "licenses"), join(root, "licenses"), {
      recursive: true,
    });
    run(root);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

function report(root: string, app: string, entries: unknown[]) {
  const dist = join(root, "apps", app, "dist");
  mkdirSync(dist, { recursive: true });
  writeFileSync(
    join(dist, "THIRD_PARTY_LICENSES.json"),
    JSON.stringify(entries)
  );
  return dist;
}

const mcp = {
  name: "mcp-lite",
  version: "0.10.0",
  identifier: null,
  notices: [],
  bundles: ["muse.js"],
};

test("ships Fiberplane's release terms beside the untouched server report and leaves new versions unresolved", () => {
  withInventory((root) => {
    const rows = [mcp, { ...mcp, version: "0.10.1" }];
    const dist = report(root, "server", rows);
    expect(collectNotices(root, "server")).toEqual([
      "server mcp-lite@0.10.1 (identifier, text)",
    ]);
    expect(readFileSync(join(dist, "THIRD_PARTY_LICENSES.json"), "utf8")).toBe(
      JSON.stringify(rows)
    );
    const output: unknown = JSON.parse(
      readFileSync(join(dist, "UPSTREAM_NOTICES.json"), "utf8")
    );
    expect(output).toEqual([
      {
        name: "mcp-lite",
        version: "0.10.0",
        identifier: "MIT",
        release:
          "https://github.com/fiberplane/mcp-lite/blob/80cac3d5c696eb950247eb4ac4f9c2a04dfd2b72/packages/core/package.json",
        note: expect.stringContaining("omits the license"),
        notices: [
          {
            source:
              "https://github.com/fiberplane/mcp-lite/blob/80cac3d5c696eb950247eb4ac4f9c2a04dfd2b72/LICENSE",
            text: expect.stringContaining("Copyright (c) 2025 Fiberplane"),
          },
        ],
      },
    ]);
  });
});

test("includes Vercel's attribution plus the full Apache terms and distinguishes later MIT notices", () => {
  withInventory((root) => {
    report(root, "server", [
      {
        ...mcp,
        name: "@ai-sdk/provider-utils",
        version: "4.0.20",
        identifier: "Apache-2.0",
      },
      {
        ...mcp,
        name: "@better-auth/utils",
        version: "0.4.2",
        identifier: "MIT",
      },
      {
        ...mcp,
        name: "@better-auth/utils",
        version: "0.5.0",
        identifier: "MIT",
      },
    ]);
    const { gaps, supplement } = readPackageNotices(root, "server");
    expect(gaps).toEqual([]);
    expect(JSON.parse(supplement)).toMatchObject([
      {
        name: "@ai-sdk/provider-utils",
        version: "4.0.20",
        release: expect.stringContaining(
          "/4c1613ac8ff9f638da3a25fa6a1aa40362eb0e7c/"
        ),
        note: expect.stringContaining(
          "release tag. The npm record omits the Git revision"
        ),
        notices: [
          { text: expect.stringContaining("Copyright 2023 Vercel, Inc.") },
          { text: expect.stringContaining("END OF TERMS AND CONDITIONS") },
        ],
      },
      ...[
        ["0.4.2", "b20329a32d78f1f9bcc088bbd6f982b28c4192f1"],
        ["0.5.0", "f03c1c76aff7bfa3f4de4af47b112315c770a0d1"],
      ].map(([version, revision]) => ({
        name: "@better-auth/utils",
        version,
        release: expect.stringContaining(`/${revision}/`),
        note: expect.stringContaining("added the license file later"),
        notices: [
          {
            source: expect.stringContaining(
              "/ef522888b7b2ff77ca13f0afb476dfae8f297862/"
            ),
            text: expect.stringContaining("Bereket Engida"),
          },
        ],
      })),
    ]);
  });
});

test("keeps the editor's MIT credit specific to the named packages and release", () => {
  withInventory((root) => {
    const pkg = {
      name: "embla-carousel",
      version: "8.6.0",
      identifier: "MIT",
    };
    report(root, "muse", [
      pkg,
      { ...pkg, name: "embla-carousel-other" },
      { ...pkg, version: "8.6.1" },
      { ...pkg, name: "embla-carousel-react" },
    ]);
    const { gaps, supplement } = readPackageNotices(root, "muse");
    expect(gaps).toEqual([
      "muse embla-carousel-other@8.6.0 (text)",
      "muse embla-carousel@8.6.1 (text)",
    ]);
    const notices = [{ text: expect.stringContaining("David Jerleke") }];
    expect(JSON.parse(supplement)).toMatchObject([
      { name: "embla-carousel", notices },
      { name: "embla-carousel-react", notices },
    ]);
  });
});

test("requires the reviewed declarations and rejects missing, changed and conflicting resolutions or altered terms", () => {
  withInventory((root) => {
    report(root, "server", [{ ...mcp, identifier: "ISC" }]);
    expect(() => readPackageNotices(root, "server")).toThrow(
      "declaration changed"
    );
    report(root, "muse", [{ name: "embla-carousel-react", version: "8.6.0" }]);
    expect(() => readPackageNotices(root, "muse")).toThrow(
      "declaration changed"
    );
    report(root, "server", [mcp]);
    const lock = join(root, "bun.lock");
    const original = readFileSync(lock, "utf8");
    const wrong = ["mcp-lite@0.10.0", "", {}, "different"];
    const pinned = [
      "mcp-lite@0.10.0",
      "",
      {},
      "sha512-ts1PgXO5+MER3W77YjYUMqngF45l6eyh2V4Vc0O4S+oKU55ghvd3Q+/XpA4kqtMISqI9v5s1E8pChDICudxwXQ==",
    ];
    for (const content of [
      {},
      { packages: {} },
      { packages: { direct: wrong } },
      { packages: { direct: pinned, other: wrong } },
    ]) {
      writeFileSync(lock, JSON.stringify(content));
      expect(() => readPackageNotices(root, "server")).toThrow("bun.lock");
    }
    writeFileSync(lock, original);
    const file = join(root, "licenses/mcp-lite.txt");
    const data = readFileSync(file);
    writeFileSync(file, "MIT License");
    expect(() => collectNotices(root, "server")).toThrow(
      "licenses/mcp-lite.txt"
    );
    writeFileSync(file, data);
    expect(collectNotices(root, "server")).toEqual([]);
  });
});
