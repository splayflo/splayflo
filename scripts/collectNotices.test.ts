import { expect, test } from "bun:test";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { collectNotices } from "./collectNotices";

const paletteFiles = ["ColorBrewer.txt", "Matplotlib.txt", "Apache-2.0.txt"];

function withCheckout(check: (root: string) => void) {
  const root = mkdtempSync(join(tmpdir(), "app-notices-"));
  try {
    writeFileSync(join(root, "NOTICE"), "Source credits\r\n");
    mkdirSync(join(root, "licenses"));
    for (const file of paletteFiles) {
      writeFileSync(join(root, "licenses", file), `Colors for ${file}\n`);
    }
    check(root);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

function inventory(root: string, app: string) {
  const dist = join(root, "apps", app, "dist");
  mkdirSync(dist, { recursive: true });
  const entries =
    app === "page"
      ? []
      : [
          {
            name: "example",
            version: "1",
            identifier: "MIT",
            text: "Terms",
            bundles: ["app.js"],
            notices: [{ file: "LICENSE", text: "Terms" }],
          },
        ];
  writeFileSync(
    join(dist, "THIRD_PARTY_LICENSES.json"),
    JSON.stringify(entries)
  );
}

const terms = "Copyright © Example\r\nAll terms here.\r\n";

test("source credits identify the installed Mediabunny release and preserve its own header", () => {
  const checkout = join(import.meta.dir, "..");
  const source = readFileSync(join(checkout, "NOTICE"), "utf8");
  const media = join(checkout, "node_modules/mediabunny");
  const header = readFileSync(join(media, "src/index.ts"), "utf8").match(
    /^\/\*![\s\S]*?\*\//
  )?.[0];
  if (!header) {
    throw new Error("Review the installed Mediabunny source header");
  }
  const pkg: unknown = JSON.parse(
    readFileSync(join(media, "package.json"), "utf8")
  );
  if (
    !pkg ||
    typeof pkg !== "object" ||
    !("version" in pkg) ||
    typeof pkg.version !== "string"
  ) {
    throw new Error("Missing Mediabunny version");
  }
  expect(source).toContain(`mediabunny@${pkg.version}`);
  expect(source).toContain(header);
});

test("the viewer and server build independently without editor packages", () => {
  withCheckout((root) => {
    writeFileSync(join(root, "LICENSE"), terms);
    for (const app of ["page", "server"]) {
      inventory(root, app);
      expect(collectNotices(root, app)).toEqual([]);
      expect(
        readFileSync(
          join(root, "apps", app, "dist/UPSTREAM_NOTICES.json"),
          "utf8"
        )
      ).toBe("[]\n");
      const output = join(root, "apps", app, "dist");
      expect(readFileSync(join(output, "LICENSE"), "utf8")).toBe(terms);
      expect(readFileSync(join(output, "NOTICE"), "utf8")).toBe(
        "Source credits\r\n"
      );
      for (const file of paletteFiles) {
        expect(
          readFileSync(join(output, "notices", "Spectral", file), "utf8")
        ).toBe(`Colors for ${file}\n`);
      }
      expect(existsSync(join(output, "notices", "DepthLight"))).toBe(false);
      expect(existsSync(join(output, "notices", "ColorNames"))).toBe(false);
    }
    expect(existsSync(join(root, "apps/muse"))).toBe(false);
  });
});

test("rejects unknown builds and missing or blank license text, then accepts a repair", () => {
  withCheckout((root) => {
    expect(() => collectNotices(root, "another")).toThrow(
      "Unknown build target"
    );
    expect(() => collectNotices(root, "page")).toThrow("LICENSE");
    writeFileSync(join(root, "LICENSE"), " \n");
    expect(() => collectNotices(root, "page")).toThrow("Empty license");
    const path = join(root, "apps/page/dist/LICENSE");
    expect(existsSync(path)).toBe(false);
    writeFileSync(join(root, "LICENSE"), terms);
    inventory(root, "page");
    collectNotices(root, "page");
    expect(readFileSync(path, "utf8")).toBe(terms);
  });
});

test("the editor keeps separate original package, codec and data credits", () => {
  withCheckout((root) => {
    writeFileSync(join(root, "LICENSE"), terms);
    const packages = [
      "yjs/LICENSE",
      "@jsquash/webp/LICENSE",
      "@jsquash/webp/codec/LICENSE.codec.md",
      "@tiptap/pm/LICENSE",
      "@tiptap/pm/THIRD_PARTY_LICENSES.md",
      "@fontsource-variable/google-sans-code/LICENSE",
      "@fontsource-variable/google-sans-flex/LICENSE",
      "@radix-ui/colors/LICENSE",
      "culori/LICENSE",
      "tailwindcss/LICENSE",
    ];
    for (const file of packages) {
      const path = join(root, "node_modules", file);
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, `Notice for ${file}\n`);
    }
    writeFileSync(join(root, "licenses/Codrops.txt"), "");
    expect(() => collectNotices(root, "muse")).toThrow("Codrops.txt");
    writeFileSync(join(root, "licenses/Codrops.txt"), "Demo credits\n");
    writeFileSync(join(root, "licenses/CC0-1.0.txt"), "Color data terms\n");
    inventory(root, "muse");
    collectNotices(root, "muse");
    const output = join(root, "apps/muse/dist");
    expect(
      readFileSync(join(output, "notices/DepthLight/Codrops.txt"), "utf8")
    ).toBe("Demo credits\n");
    expect(
      readFileSync(join(output, "notices/ColorNames/CC0-1.0.txt"), "utf8")
    ).toBe("Color data terms\n");
    for (const file of paletteFiles) {
      expect(readFileSync(join(output, "notices/Spectral", file), "utf8")).toBe(
        `Colors for ${file}\n`
      );
    }
    expect(readFileSync(join(output, "LICENSE"), "utf8")).toBe(terms);
    expect(readFileSync(join(output, "NOTICE"), "utf8")).toBe(
      "Source credits\r\n"
    );
    for (const file of packages) {
      expect(readFileSync(join(output, "notices", file), "utf8")).toBe(
        `Notice for ${file}\n`
      );
    }
  });
});
