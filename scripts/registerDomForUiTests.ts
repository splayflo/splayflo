// Preloaded before every test file (see bunfig.toml), after the isolation
// guard.
//
// happy-dom replaces Bun's Request, Response, FormData, Blob and File with its
// browser implementations. Code that runs in a browser is tested under it;
// code that runs on Bun must not be, or its tests exercise a parser the
// production server never uses. For example, Bun 1.4 infers a multipart
// file type from its name. For a file named "blob" the result can differ
// from happy-dom, which keeps the submitted Content-Type.
//
// The guard makes every run `--parallel`, which evaluates the preloads afresh
// for each test file with `Bun.main` set to that file, so the choice here is
// made per file. A workspace missing from this list gets Bun's own globals: a
// browser test placed there fails loudly on `document is not defined` rather
// than a server test passing quietly against the wrong runtime.
import { relative } from "node:path";

export const BROWSER_WORKSPACES = [
  "apps/muse",
  "apps/page",
  "packages/depth-scene",
  "packages/flow",
  "packages/uikit",
];

const testFile = relative(`${import.meta.dir}/..`, Bun.main);

if (BROWSER_WORKSPACES.some((dir) => testFile.startsWith(`${dir}/`))) {
  await import("./happydom");
}
