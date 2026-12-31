import { type FansOutSourceFn, SELECT_OUT } from "@splayflo/flow";
import { REDUCE_OUT_HANDLE, VIEWER_OUT_HANDLE } from "../constants";

/**
 * Select and Reduce send each member of a collection. A plain history wire
 * still sends its selected version, and Viewer forwards the value it received.
 */
export const museFansOutSource: FansOutSourceFn = (sourceNode, sourceHandle) =>
  sourceHandle === SELECT_OUT ||
  sourceHandle === REDUCE_OUT_HANDLE ||
  (sourceHandle === VIEWER_OUT_HANDLE && Array.isArray(sourceNode.data.value));
