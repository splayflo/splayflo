import { LIST_DOC_ID, SYNC_DOC_ID_MAX } from "./constants";
import { isHistoryDocKind } from "./isHistoryDocKind";
import type { ParsedDocId } from "./types";

/** A part as `encodeURIComponent` writes it, decoded; null for any other spelling. */
function decodePart(part: string): string | null {
  if (part === "") {
    return null;
  }
  let decoded: string;
  try {
    decoded = decodeURIComponent(part);
  } catch {
    return null;
  }
  // One spelling per id: `canvas:a%2Db` and `canvas:a-b` would be two
  // documents for one canvas.
  return encodeURIComponent(decoded) === part ? decoded : null;
}

/**
 * Reads a document id: `list`, `canvas:<canvasId>`, or
 * `llm:`, `text:` or `chat:` followed by `<canvasId>:<nodeId>`, each part as `encodeURIComponent` writes
 * it, at most `SYNC_DOC_ID_MAX` characters. Anything else is null.
 */
export function parseDocId(docId: string): ParsedDocId | null {
  if (docId.length > SYNC_DOC_ID_MAX) {
    return null;
  }
  if (docId === LIST_DOC_ID) {
    return { kind: "list" };
  }
  const [prefix, ...parts] = docId.split(":");
  const decoded = parts.map(decodePart);
  const [canvasId, nodeId] = decoded;
  if (decoded.includes(null) || canvasId === undefined || canvasId === null) {
    return null;
  }
  if (prefix === "canvas" && decoded.length === 1) {
    return { kind: "canvas", canvasId };
  }
  if (
    isHistoryDocKind(prefix) &&
    decoded.length === 2 &&
    nodeId !== undefined &&
    nodeId !== null
  ) {
    return { kind: prefix, canvasId, nodeId };
  }
  return null;
}
