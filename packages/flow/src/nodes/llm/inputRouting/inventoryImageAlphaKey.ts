import type { InputInventory } from "./types";

/**
 * What `readInventoryImageAlpha` reads, as one string: each included picture's
 * value key with its file. It changes when a picture is wired, unwired,
 * excluded or replaced, and not when only a wire's keyframe time does, so the
 * pictures are read again only when the pictures change.
 */
export function inventoryImageAlphaKey(inventory: InputInventory): string {
  const includedKeys = new Set(
    inventory.connections
      .filter((row) => row.intent.kind !== "excluded")
      .flatMap((row) => row.values.map((value) => value.valueKey))
  );
  return JSON.stringify(
    [...inventory.images]
      .filter(([key]) => includedKeys.has(key))
      .map(([key, ref]) => [key, ref.assetId, ref.mime])
  );
}
