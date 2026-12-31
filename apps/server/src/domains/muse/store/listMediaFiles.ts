import { readdir } from "node:fs/promises";
import { join } from "node:path";

/**
 * The job files at the top of `dir` (`MUSE_MEDIA_DIR`): regular files only.
 * Boot recovery unlinks each one no job row names, so a folder in it (the
 * media store's `store/`) must never be listed.
 */
export async function listMediaFiles(dir: string): Promise<string[]> {
  try {
    const entries = await readdir(dir, { withFileTypes: true });
    return entries
      .filter((entry) => entry.isFile())
      .map((entry) => join(dir, entry.name));
  } catch {
    return [];
  }
}
