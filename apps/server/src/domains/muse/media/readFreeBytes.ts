import { statfs } from "node:fs/promises";

/** The bytes an unprivileged process may still write to `dir`'s disk: `bavail × bsize`. */
export async function readFreeBytes(dir: string): Promise<number> {
  const stats = await statfs(dir);
  return stats.bavail * stats.bsize;
}
