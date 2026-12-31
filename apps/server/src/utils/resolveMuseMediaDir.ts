import { isAbsolute, join } from "node:path";
import { resolveApplicationDataRoot } from "./resolveApplicationDataRoot";

export type ResolveMuseMediaDirOptions = {
  env?: string | undefined;
  root?: string;
};

/** Video artifacts. Relative values resolve against the database's root. */
export function resolveMuseMediaDir(
  options: ResolveMuseMediaDirOptions = {}
): string {
  const root = options.root ?? resolveApplicationDataRoot();
  const configured = options.env ?? process.env.MUSE_MEDIA_DIR;
  if (configured === undefined || configured === "") {
    return join(root, ".cache/muse-media");
  }
  return isAbsolute(configured) ? configured : join(root, configured);
}
