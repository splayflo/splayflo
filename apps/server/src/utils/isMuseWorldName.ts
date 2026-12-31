/** A world's name: 1 to 64 characters of lowercase letters, digits and `-`. */
const WORLD_NAME = /^[a-z0-9-]{1,64}$/;

/** Whether `value` is a world's name (`MUSE_WORLD`: `production`, `rehearsal`, `dev`, `local-<id>`). */
export function isMuseWorldName(value: string): boolean {
  return WORLD_NAME.test(value);
}
