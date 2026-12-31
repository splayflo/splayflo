import { close, fsync, open } from "node:fs";
import { promisify } from "node:util";

const openAsync = promisify(open);
const fsyncAsync = promisify(fsync);
const closeAsync = promisify(close);

/**
 * Flushes a file, or a folder's entries, to disk. A rename is durable only
 * once the folder holding the new name is flushed too.
 */
export async function fsyncPath(path: string): Promise<void> {
  const handle = await openAsync(path, "r");
  try {
    await fsyncAsync(handle);
  } finally {
    await closeAsync(handle);
  }
}
