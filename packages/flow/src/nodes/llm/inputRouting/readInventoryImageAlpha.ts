import { readImageAlpha } from "@splayflo/models/contracts/media/readImageAlpha";
import type { MediaRef } from "@/assets/types";
import type { InputInventory } from "./types";

/**
 * Whether each included picture has an alpha channel, read from its stored
 * bytes, by value key. A picture that cannot be read is left out: unknown
 * alpha stays blocking for a contract that requires it.
 */
export async function readInventoryImageAlpha(
  inventory: InputInventory,
  resolveSource: (ref: MediaRef) => Promise<Blob | null>
): Promise<Map<string, boolean>> {
  const alpha = new Map<string, boolean>();
  const includedKeys = new Set(
    inventory.connections
      .filter((row) => row.intent.kind !== "excluded")
      .flatMap((row) => row.values.map((value) => value.valueKey))
  );
  for (const [key, ref] of inventory.images) {
    if (!includedKeys.has(key)) {
      continue;
    }
    try {
      const blob = await resolveSource(ref);
      if (!blob) {
        continue;
      }
      alpha.set(
        key,
        readImageAlpha(new Uint8Array(await blob.arrayBuffer()), ref.mime)
      );
    } catch {
      /* Unknown alpha remains blocking for contracts that require it. */
    }
  }
  return alpha;
}
