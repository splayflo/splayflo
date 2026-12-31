import type { MediaRef } from "@/assets/types";
import { readInventoryImageAlpha } from "./readInventoryImageAlpha";
import type { InputInventory } from "./types";
import { withInventoryImageAlpha } from "./withInventoryImageAlpha";

export async function readInventoryImageFacts(
  inventory: InputInventory,
  resolveSource: (ref: MediaRef) => Promise<Blob | null>
): Promise<InputInventory> {
  return withInventoryImageAlpha(
    inventory,
    await readInventoryImageAlpha(inventory, resolveSource)
  );
}
