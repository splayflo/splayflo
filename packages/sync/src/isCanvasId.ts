import { canvasDocId } from "./canvasDocId";
import { parseDocId } from "./parseDocId";

/** True when `canvasId` names a document: `canvasDocId` throws on a lone surrogate, which a JSON string can hold. The version routes answer 422 `invalid_canvas_id` otherwise. */
export function isCanvasId(canvasId: string): boolean {
  try {
    return parseDocId(canvasDocId(canvasId)) !== null;
  } catch {
    return false;
  }
}
