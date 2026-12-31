import { expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { collectServerNotices } from "./collectServerNotices";

function withInstallation(check: (root: string) => void) {
  const temp = mkdtempSync(join(tmpdir(), "server-notices-"));
  try {
    check(join(temp, "node_modules", "project"));
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}

function install(
  folder: string,
  manifest: unknown,
  files: Record<string, string> = {}
) {
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, "package.json"), JSON.stringify(manifest));
  for (const [file, text] of Object.entries(files))
    writeFileSync(join(folder, file), text);
}

const included = { bytesInOutput: 12 };

test("attributes each bundle to the installed version and preserves all root notices", () => {
  withInstallation((root) => {
    const current = { name: "@scope/lib", version: "2.0.0", license: "MIT" };
    const texts = {
      "LICENSE-MIT.txt": "Original\r\n",
      "THIRD_PARTY_LICENSES.md": "More terms\n",
      "NOTICE.txt": "Credit",
      "README.md": "Not a notice",
    };
    install(join(root, "node_modules/@scope/lib"), current, texts);
    install(join(root, "apps/server/node_modules/alias"), current, texts);
    install(
      join(root, "node_modules/parent/node_modules/@scope/lib"),
      {
        name: "@scope/lib",
        version: "1.0.0",
        license: { type: "ISC" },
      },
      { LICENCE: "Earlier terms" }
    );

    const result = collectServerNotices(join(root, "apps/server"), {
      "./muse.js": {
        inputs: {
          "src/main.ts": included,
          "../../packages/flow/index.ts": included,
          "../../node_modules/@scope/lib/dist/index.js": included,
          "../../node_modules/@scope/lib/dist/extra.js": included,
          "../../node_modules/parent/node_modules/@scope/lib/index.js":
            included,
          "../../node_modules/unused/index.js": { bytesInOutput: 0 },
        },
      },
      [join(root, "dist/measure.worker.js")]: {
        inputs: {
          [join(root, "apps/server/node_modules/alias/index.js")]: included,
        },
      },
    });

    expect(result).toEqual([
      {
        name: "@scope/lib",
        version: "1.0.0",
        identifier: "ISC",
        bundles: ["muse.js"],
        notices: [{ file: "LICENCE", text: "Earlier terms" }],
      },
      {
        name: "@scope/lib",
        version: "2.0.0",
        identifier: "MIT",
        bundles: ["measure.worker.js", "muse.js"],
        notices: [
          { file: "LICENSE-MIT.txt", text: "Original\r\n" },
          { file: "NOTICE.txt", text: "Credit" },
          { file: "THIRD_PARTY_LICENSES.md", text: "More terms\n" },
        ],
      },
    ]);
  });
});

test("keeps a package with no declaration or notice visible", () => {
  withInstallation((root) => {
    install(join(root, "node_modules/unknown"), {
      name: "unknown",
      version: "0.5.0",
    });
    expect(
      collectServerNotices(root, {
        "muse.js": { inputs: { "node_modules/unknown/index.js": included } },
      })
    ).toEqual([
      {
        name: "unknown",
        version: "0.5.0",
        identifier: null,
        bundles: ["muse.js"],
        notices: [],
      },
    ]);
  });
});

test("rejects incomplete metadata, blank notices and conflicting copies of the same version", () => {
  withInstallation((root) => {
    const folder = join(root, "node_modules/lib");
    const manifest = { name: "lib", version: "1.0.0", license: "MIT" };
    const outputs = {
      "muse.js": {
        inputs: {
          "node_modules/lib/index.js": included,
          "node_modules/parent/node_modules/lib/index.js": included,
        },
      },
    };
    install(folder, { name: "lib" });
    expect(() => collectServerNotices(root, outputs)).toThrow("package.json");
    install(folder, manifest, { license: "  \n" });
    expect(() => collectServerNotices(root, outputs)).toThrow("Empty notice");
    install(folder, manifest, { license: "Terms" });
    const nested = join(root, "node_modules/parent/node_modules/lib");
    install(nested, manifest, { license: "Different terms" });
    expect(() => collectServerNotices(root, outputs)).toThrow(
      "Conflicting copies of lib@1.0.0"
    );
    install(nested, { ...manifest, license: "ISC" }, { license: "Terms" });
    expect(() => collectServerNotices(root, outputs)).toThrow(
      "Conflicting copies of lib@1.0.0"
    );
  });
});
