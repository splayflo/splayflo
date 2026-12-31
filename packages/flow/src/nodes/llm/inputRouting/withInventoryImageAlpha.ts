import type { InputInventory } from "./types";

/** The inventory with each picture's alpha, read by value key, in its facts. */
export function withInventoryImageAlpha(
  inventory: InputInventory,
  alpha: ReadonlyMap<string, boolean>
): InputInventory {
  return {
    ...inventory,
    connections: inventory.connections.map((row) => ({
      ...row,
      values: row.values.map((value) =>
        value.imageFacts && alpha.has(value.valueKey)
          ? {
              ...value,
              imageFacts: {
                ...value.imageFacts,
                alpha: alpha.get(value.valueKey),
              },
            }
          : value
      ),
    })),
  };
}
