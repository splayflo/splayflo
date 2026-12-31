import { isChatPromptSourceHandle } from "@/nodes/chat/isChatPromptSourceHandle";
import { SELECT_ITEM_PREFIX, SELECT_OUT } from "@/nodes/sequences/constants";
import type { FlowRegistry } from "./types";

/**
 * The datatype a source socket carries right now: what the socket shows and
 * what its wires are tinted with. A handle with a dynamic resolver answers
 * from the node's live data alone, so a reduce or coalesce holding nothing
 * carries nothing. Wire validation (`createDatatypeConnectionValidator`)
 * deliberately falls back to the static datatype instead, so an empty reduce
 * can still be wired to what it will feed.
 */
export function resolveOutputDatatype(
  registry: Pick<
    FlowRegistry<Record<string, unknown>>,
    "handleDatatypes" | "dynamicOutputDatatypes"
  >,
  sourceHandle: string | null | undefined,
  sourceData: Record<string, unknown> | undefined
): string | undefined {
  if (!sourceHandle) {
    return undefined;
  }
  const dynamic = registry.dynamicOutputDatatypes[sourceHandle];
  if (dynamic) {
    return sourceData ? dynamic(sourceData) : undefined;
  }
  if (
    registry.handleDatatypes[SELECT_OUT] &&
    sourceHandle.startsWith(SELECT_ITEM_PREFIX) &&
    sourceHandle.length > SELECT_ITEM_PREFIX.length
  ) {
    return "image";
  }
  return (
    registry.handleDatatypes[sourceHandle] ??
    (isChatPromptSourceHandle(sourceHandle) ? "markdown" : undefined)
  );
}
