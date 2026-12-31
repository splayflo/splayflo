import type { SyncDeps } from "@/domains/muse/sync/types";

/** The first bytes of every stream: the tab catches up once it reads them, and checks the world they name (spec §1). */
export function encodeOpenEvent(
  open: Pick<SyncDeps, "world" | "storeId" | "generation">
): string {
  const { world, storeId, generation } = open;
  return `event: open\ndata: ${JSON.stringify({ world, storeId, generation })}\n\n`;
}
