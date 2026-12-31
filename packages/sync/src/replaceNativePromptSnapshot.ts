import * as Y from "yjs";
import type {
  NativePromptChild,
  NativePromptSnapshot,
} from "./nativePromptSnapshotTypes";

function createChild(child: NativePromptChild): Y.XmlText | Y.XmlElement {
  if (child.type === "text") {
    const text = new Y.XmlText();
    text.applyDelta(child.delta);
    return text;
  }
  const element = new Y.XmlElement(child.name);
  // Yjs permits numeric schema attributes even though its XML default is string.
  const attributes: Y.XmlElement<
    Record<string, string | number | boolean | null>
  > = element;
  for (const [key, value] of Object.entries(child.attributes)) {
    attributes.setAttribute(key, value);
  }
  element.insert(0, child.children.map(createChild));
  return element;
}

/** One owner-approved replacement, inside the caller's guarded transaction. */
export function replaceNativePromptSnapshot(
  fragment: Y.XmlFragment,
  snapshot: NativePromptSnapshot
): void {
  if (fragment.length > 0) {
    fragment.delete(0, fragment.length);
  }
  fragment.insert(0, snapshot.map(createChild));
}
