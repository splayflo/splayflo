import { readFileSync } from "node:fs";
import { join, resolve, sep } from "node:path";
import { editorNotices, sharedNotices } from "./collectNotices";
import { readPackageNotices } from "./readPackageNotices";

function bytes(root: string, file: string) {
  const data = readFileSync(join(root, file));
  if (!data.length) {
    throw new Error(`Empty build input or output: ${file}`);
  }
  return data;
}

/** Check the outputs of the three app builds in a fresh checkout. */
export function checkBuiltApps(root: string) {
  function same(source: string, copy: string) {
    if (!bytes(root, source).equals(bytes(root, copy))) {
      throw new Error(`${copy} differs from ${source}`);
    }
  }

  const gaps: string[] = [];
  for (const app of ["muse", "page", "server"]) {
    const dist = `apps/${app}/dist`;
    same("LICENSE", `${dist}/LICENSE`);
    same("NOTICE", `${dist}/NOTICE`);
    for (const { source, target } of sharedNotices) {
      same(source, `${dist}/${target}`);
    }
    const { gaps: missing, supplement } = readPackageNotices(root, app);
    const file = `${dist}/UPSTREAM_NOTICES.json`;
    if (!bytes(root, file).equals(Buffer.from(supplement))) {
      throw new Error(
        `${file} differs from the reviewed notices for this inventory`
      );
    }
    gaps.push(...missing);
    if (app !== "server") {
      bytes(root, `${dist}/index.html`);
    }
  }

  for (const { source, target } of editorNotices) {
    same(source, `apps/muse/dist/${target}`);
  }
  const font = "fonts/google-sans-flex-LICENSE.txt";
  same(`packages/uikit/public/${font}`, `apps/muse/dist/${font}`);

  const modules = join(root, "node_modules") + sep;
  for (const name of ["muse.js", "measureTimedMedia.worker.js"]) {
    const file = `apps/server/dist/${name}`;
    if (bytes(root, file).includes(modules)) {
      throw new Error(
        `${file} includes an absolute path to this checkout’s dependencies`
      );
    }
  }

  for (const name of ["sample.mp4", "model-small.glb", "tripo-p2-quad.fbx"]) {
    same(
      `apps/server/src/core/llm/adapters/mock/fixtures/${name}`,
      `apps/server/dist/fixtures/${name}`
    );
  }
  return gaps;
}

if (import.meta.main) {
  const args = Bun.argv.slice(2);
  if (args.length > 1 || (args.length && args[0] !== "--require-notices")) {
    throw new Error("Usage: bun scripts/checkBuiltApps.ts [--require-notices]");
  }
  const gaps = checkBuiltApps(resolve(import.meta.dir, ".."));
  if (gaps.length) {
    console.warn("Review missing package credits before distribution");
    for (const gap of gaps) {
      console.warn(gap);
    }
    if (args.includes("--require-notices")) {
      process.exitCode = 1;
    }
  }
}
