import { existsSync } from "node:fs";
import { isAbsolute, join, resolve } from "node:path";
import { resolveApplicationDataRoot } from "./resolveApplicationDataRoot";

export type ResolveDatabasePathOptions = {
  env?: string | undefined;
  root?: string;
  exists?: (path: string) => boolean;
  warn?: (message: string) => void;
};

/**
 * One canonical absolute path shared by the runtime and drizzle.config.ts.
 * A near-empty decoy at the repo root is logged once, never silently opened.
 */
export function resolveDatabasePath(
  options: ResolveDatabasePathOptions = {}
): string {
  const root = options.root ?? resolveApplicationDataRoot();
  const exists = options.exists ?? existsSync;
  const warn = options.warn ?? ((message: string) => console.warn(message));
  const configured = options.env ?? process.env.DATABASE_PATH;

  const resolved =
    configured === undefined || configured === ""
      ? join(root, "sqlite.db")
      : isAbsolute(configured)
        ? configured
        : join(root, configured);

  const decoy = resolve(root, "..", "sqlite.db");
  if (decoy !== resolved && exists(decoy)) {
    warn(
      `server: ignoring a second database at ${decoy}; the live database is ${resolved}`
    );
  }
  return resolved;
}
