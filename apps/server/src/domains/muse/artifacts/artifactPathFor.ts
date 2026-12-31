import { createHash } from "node:crypto";
import { join } from "node:path";

/**
 * `sha256(jobId).<materializerToken>.<part|media>`. Hashing is not decoration:
 * legacy ids may contain `/` and `..`, and a raw id in a path component is a
 * directory escape. The token in the name is what makes ownership a filesystem
 * property too — a stale attempt can only ever rename its own file (I5).
 */
export function artifactPathFor(
  dir: string,
  jobId: string,
  token: string,
  kind: "part" | "media"
): string {
  const hashed = createHash("sha256").update(jobId, "utf8").digest("hex");
  const safeToken = token.replaceAll(/[^A-Za-z0-9_-]/g, "");
  return join(dir, `${hashed}.${safeToken}.${kind}`);
}
