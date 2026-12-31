import type { MediaRef } from "@/assets/types";
import type { InputInventory } from "@/nodes/llm/inputRouting/types";

/**
 * The inventory with each framed picture in its plain one's place, and its
 * facts (type, size, dimensions, opaque) where the model's limits read them.
 */
export function withFramedReferences(
  inventory: InputInventory,
  framed: ReadonlyMap<string, MediaRef>
): InputInventory {
  const images = new Map(inventory.images);
  for (const [valueKey, ref] of framed) {
    images.set(valueKey, ref);
  }
  return {
    ...inventory,
    images,
    connections: inventory.connections.map((row) => ({
      ...row,
      values: row.values.map((value) => {
        const ref = framed.get(value.valueKey);
        return ref?.kind === "image"
          ? {
              ...value,
              imageFacts: {
                mime: ref.mime,
                bytes: ref.size,
                width: ref.width,
                height: ref.height,
                alpha: false,
              },
            }
          : value;
      }),
    })),
  };
}
