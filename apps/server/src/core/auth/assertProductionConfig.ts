import { isLocalOrigin } from "@/utils/isLocalOrigin";
import { isMuseWorldName } from "@/utils/isMuseWorldName";
import type { AuthEnv } from "./readAuthEnv";

/** The entry's origin as a browser sends it, or "" for something that is not a URL. */
function originOf(entry: string): string {
  try {
    return new URL(entry).origin;
  } catch {
    return "";
  }
}

/**
 * Production refuses to start without its secret and its URL, with the
 * development identity on, with an `ALLOWED_ORIGINS` entry that is local or
 * is not exactly an origin (a missing scheme, a path, a trailing slash), or
 * without a world's name in `MUSE_WORLD`. Every problem is named in one
 * error, so a single failed start shows them all. Outside production nothing
 * is required: callers run it on every boot. `allowedOrigins` is
 * `readAllowedOrigins`' answer, unset is fine; `museWorld` is `MUSE_WORLD`
 * as the environment holds it.
 */
export function assertProductionConfig(
  env: AuthEnv,
  allowedOrigins: readonly string[] | undefined,
  museWorld: string | undefined
): void {
  if (!env.production) {
    return;
  }
  const problems: string[] = [];
  if (env.secret === undefined) {
    problems.push("BETTER_AUTH_SECRET is not set");
  }
  if (env.baseURL === undefined) {
    problems.push("BETTER_AUTH_URL is not set");
  }
  if (env.devIdentity) {
    problems.push(
      "SPLAYFLO_DEV_IDENTITY is set: the development identity never runs in production"
    );
  }
  for (const entry of allowedOrigins ?? []) {
    if (isLocalOrigin(entry)) {
      problems.push(
        `ALLOWED_ORIGINS entry ${entry} is local: production never answers a page on this machine or the local network`
      );
    } else if (originOf(entry) !== entry) {
      problems.push(
        `ALLOWED_ORIGINS entry ${entry} is not an origin: write it as scheme://host[:port], with no path or trailing slash`
      );
    }
  }
  if (museWorld === undefined || museWorld.trim() === "") {
    problems.push(
      "MUSE_WORLD is not set: a deployed server names its world (production, rehearsal, dev)"
    );
  } else if (!isMuseWorldName(museWorld)) {
    problems.push(
      `MUSE_WORLD ${museWorld} is not a world name: 1 to 64 characters of a-z, 0-9 and -`
    );
  }
  if (problems.length > 0) {
    throw new Error(`production configuration refused: ${problems.join("; ")}`);
  }
}
