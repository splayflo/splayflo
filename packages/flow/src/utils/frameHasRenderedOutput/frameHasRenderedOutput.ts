import type {
  GroupMemberNodeInput,
  OutputDefinitions,
} from "@/utils/groupWireTypes/groupWireTypes";
import { renderedOutputs } from "@/utils/renderedOutputs/renderedOutputs";

/** Whether a frame's socket shows: some member draws an output and is not importing. */
export function frameHasRenderedOutput(input: {
  nodes: Iterable<GroupMemberNodeInput>;
  frameId: string;
  definitions: OutputDefinitions;
  importing: ReadonlySet<string>;
}): boolean {
  for (const node of input.nodes) {
    if (
      node.parentId === input.frameId &&
      !input.importing.has(node.id) &&
      renderedOutputs(node, input.definitions).length > 0
    ) {
      return true;
    }
  }
  return false;
}
