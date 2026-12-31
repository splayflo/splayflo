import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { readPackageNotices } from "./readPackageNotices";

// The palette data is part of the local source, outside the package inventories.
export const sharedNotices = [
  "Apache-2.0.txt",
  "ColorBrewer.txt",
  "Matplotlib.txt",
].map((file) => ({
  source: join("licenses", file),
  target: join("notices", "Spectral", file),
}));

export const editorNotices = [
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
]
  .map((name) => ({
    source: join("node_modules", name),
    target: join("notices", name),
  }))
  .concat([
    {
      source: "licenses/Codrops.txt",
      target: "notices/DepthLight/Codrops.txt",
    },
    {
      source: "licenses/CC0-1.0.txt",
      target: "notices/ColorNames/CC0-1.0.txt",
    },
  ]);

export function collectNotices(root: string, app: string) {
  if (app !== "muse" && app !== "page" && app !== "server") {
    throw new Error(`Unknown build target: ${app}`);
  }
  const output = join(root, "apps", app, "dist");
  function copy(source: string, target: string) {
    const bytes = readFileSync(join(root, source));
    if (!bytes.toString("utf8").trim()) {
      throw new Error(`Empty license or notice: ${source}`);
    }
    const file = join(output, target);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, bytes);
  }

  copy("LICENSE", "LICENSE");
  copy("NOTICE", "NOTICE");
  for (const { source, target } of sharedNotices) {
    copy(source, target);
  }
  if (app === "muse") {
    for (const { source, target } of editorNotices) {
      copy(source, target);
    }
  }
  const { gaps, supplement } = readPackageNotices(root, app);
  writeFileSync(join(output, "UPSTREAM_NOTICES.json"), supplement);
  return gaps;
}

if (import.meta.main) {
  const gaps = collectNotices(
    resolve(import.meta.dir, ".."),
    Bun.argv[2] ?? "muse"
  );
  for (const gap of gaps) {
    console.warn(`Missing package credits: ${gap}`);
  }
}
