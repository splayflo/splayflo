import { getNodeKind } from "@/utils/getNodeKind";
import type {
  GroupMemberNodeInput,
  OutputDefinitions,
} from "@/utils/groupWireTypes/groupWireTypes";

/**
 * The outputs a card actually draws: its definition's outputs that React Flow
 * has measured on it, in definition order. A media definition lists image,
 * audio and video outputs, but a card draws only the one for its media kind,
 * and a group wire must never start from a socket that is not on screen.
 */
export function renderedOutputs(
  node: Pick<GroupMemberNodeInput, "data" | "internals">,
  definitions: OutputDefinitions
): string[] {
  const kind = getNodeKind(node);
  const definition = kind === undefined ? undefined : definitions.get(kind);
  if (!definition) {
    return [];
  }
  const measured = new Set<string>();
  for (const handle of node.internals.handleBounds?.source ?? []) {
    if (typeof handle.id === "string") {
      measured.add(handle.id);
    }
  }
  return definition.outputs.filter((id) => measured.has(id));
}
