import { isFlowCanvasIndex } from "@/canvases/isFlowCanvasIndex";
import type { FlowCanvasIndex } from "@/canvases/types";
import type { Read } from "@/storage/types";
import { errorText } from "@/utils/errorText";
import { FLOW_CANVAS_INDEX_KEY } from "./constants";

/**
 * The stored canvas list. Absent when none is stored; unreadable when its
 * text cannot be read, does not parse, or is not a list. Nothing writes over
 * an unreadable list (D12).
 */
export function readCanvasIndex(storage: Storage): Read<FlowCanvasIndex> {
  let raw: string | null;
  try {
    raw = storage.getItem(FLOW_CANVAS_INDEX_KEY);
  } catch (error) {
    return {
      kind: "unreadable",
      reason: `the canvas list could not be read: ${errorText(error)}`,
    };
  }
  if (raw === null) {
    return { kind: "absent" };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    return {
      kind: "unreadable",
      reason: `the canvas list is not valid JSON: ${errorText(error)}`,
    };
  }
  return isFlowCanvasIndex(parsed)
    ? { kind: "present", value: parsed }
    : {
        kind: "unreadable",
        reason: "the canvas list does not have the shape of a canvas list",
      };
}
