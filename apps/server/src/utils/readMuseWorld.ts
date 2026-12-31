import { isMuseWorldName } from "./isMuseWorldName";

/**
 * The server's world (spec §1): `MUSE_WORLD`, required in production
 * (`assertProductionConfig` refuses a start without it). Unset or blank
 * outside production, it is `local-` and the first 8 characters of the
 * database's sync store id, so two local databases (two checkouts) are two
 * worlds. A value that is not a world's name throws.
 */
export function readMuseWorld(
  env: Record<string, string | undefined>,
  storeId: string
): string {
  const value = env.MUSE_WORLD;
  if (value === undefined || value.trim() === "") {
    return `local-${storeId.slice(0, 8)}`;
  }
  if (!isMuseWorldName(value)) {
    throw new Error(
      `MUSE_WORLD ${value} is not a world name: 1 to 64 characters of a-z, 0-9 and -`
    );
  }
  return value;
}
