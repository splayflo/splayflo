import { useStore as useFlowStore } from "@xyflow/react";
import * as React from "react";
import { getNodeKind } from "@/utils/getNodeKind";

/** The block ids whose link names a node in the store, as one string so the selector compares by value. */
function linkedBlockIds(
  links: Readonly<Record<string, string>>,
  has: (nodeId: string) => boolean
): string {
  return JSON.stringify(
    Object.entries(links)
      .filter(([, nodeId]) => has(nodeId))
      .map(([blockId]) => blockId)
      .sort()
  );
}

function parseIds(json: string): ReadonlySet<string> {
  const parsed: unknown = JSON.parse(json);
  return new Set(
    Array.isArray(parsed)
      ? parsed.filter((id): id is string => typeof id === "string")
      : []
  );
}

/**
 * The ids of the prompt blocks whose text node is on the canvas now. A link
 * whose node was deleted, or whose creation was undone, is left out.
 */
export function useLinkedBlockIds(
  links: Readonly<Record<string, string>>,
  textEditorKind: string
): ReadonlySet<string> {
  const json = useFlowStore((state) =>
    linkedBlockIds(
      links,
      (nodeId) => getNodeKind(state.nodeLookup.get(nodeId)) === textEditorKind
    )
  );
  return React.useMemo(() => parseIds(json), [json]);
}
