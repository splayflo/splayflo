import { copyFileSync, mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { collectServerNotices } from "./collectServerNotices";

const serverRoot = resolve(import.meta.dir, "..");
process.chdir(serverRoot);
const build = await Bun.build({
  entrypoints: [
    "./src/muse.ts",
    "./src/domains/muse/generation/measureTimedMedia.worker.ts",
  ],
  target: "bun",
  naming: { entry: "[name].[ext]" },
  metafile: true,
});
if (!build.metafile) {
  throw new Error("Bun did not return server build metadata");
}
const packages = collectServerNotices(serverRoot, build.metafile.outputs);

mkdirSync("dist/fixtures", { recursive: true });
for (const output of build.outputs) {
  await Bun.write(join("dist", output.path), output);
}
for (const file of ["sample.mp4", "model-small.glb", "tripo-p2-quad.fbx"]) {
  copyFileSync(
    join("src/core/llm/adapters/mock/fixtures", file),
    join("dist/fixtures", file)
  );
}
await Bun.write(
  "dist/THIRD_PARTY_LICENSES.json",
  `${JSON.stringify(packages, null, 2)}\n`
);

console.log(
  `Cataloged ${packages.length} package versions in the server build.`
);
