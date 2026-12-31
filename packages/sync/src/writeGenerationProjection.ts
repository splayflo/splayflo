import * as Y from "yjs";
import { isRecord } from "./isRecord";
import { isSameJson } from "./isSameJson";
import type { GenerationProjection } from "./types";

export function writeGenerationProjection(
  node: Y.Map<unknown>,
  projection: GenerationProjection | null
): void {
  const data = node.get("data");
  if (data instanceof Y.Map) {
    const current: unknown = data.get("generation");
    if (projection === null) {
      data.delete("generation");
    } else if (
      !(current instanceof Y.AbstractType) &&
      isSameJson(current, projection)
    ) {
      return;
    } else {
      data.set("generation", structuredClone(projection));
    }
    return;
  }
  const entries =
    isRecord(data) && !(data instanceof Y.AbstractType)
      ? Object.entries(data).filter(([key]) => key !== "generation")
      : [];
  if (projection !== null) {
    entries.push(["generation", structuredClone(projection)]);
  } else if (!(isRecord(data) && Object.hasOwn(data, "generation"))) {
    return;
  }
  node.set("data", new Y.Map<unknown>(entries));
}
