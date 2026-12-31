import type { InventoryConnection } from "@splayflo/models/contracts/types";
import type { InputInventory } from "@/nodes/llm/inputRouting/types";
import type { SequencePair } from "@/nodes/sequences/types";

/** Distinct input uses keep their endpoint roles even when a loop uses the same asset twice. */
export function withPairFrames(
  inventory: InputInventory,
  pair?: SequencePair
): InputInventory {
  if (!pair) {
    return inventory;
  }
  const connections = [...inventory.connections];
  const images = new Map(inventory.images);
  for (const role of ["firstFrame", "lastFrame"] as const) {
    const ref = role === "firstFrame" ? pair.first : pair.last;
    const inputKey = `pair:${role}`;
    const valueKey = `${inputKey}:0`;
    images.set(valueKey, ref);
    connections.push({
      inputKey,
      intent: { kind: "explicit", role },
      datatype: "image",
      shape: "scalar",
      materialization: "resolved",
      values: [
        {
          valueKey,
          datatype: "image",
          imageFacts: {
            mime: ref.mime,
            bytes: ref.size,
            width: ref.width,
            height: ref.height,
          },
        },
      ],
    } satisfies InventoryConnection);
  }
  return { ...inventory, connections, images };
}
