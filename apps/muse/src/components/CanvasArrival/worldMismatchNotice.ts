import { LOCAL_WORLD_PREFIX, type SyncStatus } from "@splayflo/flow";

/**
 * §1's notice for a world mismatch: what it says, and whether it offers "Use
 * this server", which only a server in a local world does (flow's
 * `useServerWorld` refuses any other). Null while the worlds match, or
 * before a world is known.
 */
export function worldMismatchNotice(
  world: SyncStatus["world"]
): { text: string; offersUseServer: boolean } | null {
  if (world.kind !== "mismatch") {
    return null;
  }
  return {
    text: `This browser's copy belongs to ${world.copy}; this server is ${world.server}`,
    offersUseServer: world.server.startsWith(LOCAL_WORLD_PREFIX),
  };
}
