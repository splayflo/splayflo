import { join } from "node:path";

/**
 * `<dir>/<first two hex digits>/<hash>.media`. The shard folders keep any one
 * folder small, and the `.media` ending is what the hourly media copy
 * includes, at any depth.
 */
export function storePathFor(dir: string, hash: string): string {
  return join(dir, hash.slice(0, 2), `${hash}.media`);
}
