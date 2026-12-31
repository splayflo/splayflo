import { SELECT_ITEM_PREFIX } from "@/nodes/sequences/constants";

/** The projected version ID identifies the pick independently of its position. */
export function selectItemHandle(versionId: string): string {
  return SELECT_ITEM_PREFIX + encodeURIComponent(versionId);
}
