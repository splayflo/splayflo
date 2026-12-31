import { chatHistoryKey } from "@/chatHistory/chatHistoryKey";
import { llmHistoryKey } from "@/llmHistory/llmHistoryKey";
import { textEditorHistoryKey } from "@/textEditorHistory/textEditorHistoryKey";

const HISTORY_KEY_SHAPE = /^canvas:([^:]*):node:(.*)$/;

/**
 * The canvas and node a history record's key names, the inverse of
 * `llmHistoryKey`, `textEditorHistoryKey` and `chatHistoryKey`. Null for a key of any other
 * shape, one whose encoding is malformed, or one those builders would not
 * write: the cleanup pass deletes an orphan through them, so an owner that
 * does not rebuild its key would delete nothing while the pass counted the
 * record, and its media, as gone.
 */
export function parseHistoryKey(
  key: string
): { canvasId: string; nodeId: string } | null {
  const match = HISTORY_KEY_SHAPE.exec(key);
  if (match === null) {
    return null;
  }
  let owner: { canvasId: string; nodeId: string };
  try {
    owner = {
      canvasId: decodeURIComponent(match[1] ?? ""),
      nodeId: decodeURIComponent(match[2] ?? ""),
    };
  } catch {
    return null;
  }
  const rebuilt = [llmHistoryKey, textEditorHistoryKey, chatHistoryKey].some(
    (build) => build(owner.canvasId, owner.nodeId) === key
  );
  return rebuilt ? owner : null;
}
