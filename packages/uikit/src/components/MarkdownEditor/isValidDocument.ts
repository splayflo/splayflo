import type { Node } from "@tiptap/pm/model";

/** `check()` as a test: ProseMirror throws on content its schema rejects. */
export function isValidDocument(doc: Node): boolean {
  try {
    doc.check();
    return true;
  } catch {
    return false;
  }
}
