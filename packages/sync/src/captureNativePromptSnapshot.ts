import * as Y from "yjs";
import { isNativePromptSnapshot } from "./isNativePromptSnapshot";
import { NATIVE_PROMPT_LIMITS } from "./nativePromptSnapshotConstants";
import type { NativePromptSnapshot } from "./nativePromptSnapshotTypes";

export function captureNativePromptSnapshot(
  fragment: Y.XmlFragment
): NativePromptSnapshot | null {
  let remaining = NATIVE_PROMPT_LIMITS.nodes;
  function capture(value: unknown, depth: number): unknown {
    remaining -= 1;
    if (remaining < 0 || depth > NATIVE_PROMPT_LIMITS.nesting) {
      return null;
    }
    if (value instanceof Y.XmlText) {
      return { type: "text", delta: value.toDelta() };
    }
    return value instanceof Y.XmlElement
      ? {
          type: "element",
          name: value.nodeName,
          attributes: value.getAttributes(),
          children: value.toArray().map((child) => capture(child, depth + 1)),
        }
      : null;
  }
  const value = fragment.toArray().map((child) => capture(child, 0));
  return isNativePromptSnapshot(value) ? structuredClone(value) : null;
}
