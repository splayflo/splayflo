import { SYNC_DB_PREFIX } from "./constants";

/**
 * A person's database: `splayflo-sync:<encoded personId>`. Encoding keeps the
 * `:` and `/` of an id out of the name, so two ids never share one.
 */
export function syncDatabaseName(personId: string): string {
  return `${SYNC_DB_PREFIX}${encodeURIComponent(personId)}`;
}
