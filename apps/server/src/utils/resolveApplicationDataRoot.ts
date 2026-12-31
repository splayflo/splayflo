import { basename, dirname } from "node:path";

/**
 * The `apps/server` package directory, derived from this file's own location
 * rather than the cwd. `bun run dev:server` runs from `apps/server` while other
 * entry points run from the repo root; deriving from the module keeps both
 * pointing at one database and one media directory.
 */
export function resolveApplicationDataRoot(
  directory = import.meta.dir
): string {
  // Bun's bundle puts every module in apps/server/dist, one level closer
  // to the package root than the source module in apps/server/src/utils.
  return basename(directory) === "dist"
    ? dirname(directory)
    : dirname(dirname(directory));
}
