import type { CanvasWriterStatus } from "@/editor/FlowPersistenceContext";
import { frameBoundsForSelection } from "@/utils/frameBoundsForSelection/frameBoundsForSelection";
import { getNodeKind } from "@/utils/getNodeKind";
import type {
  GroupMemberNodeInput,
  OutputDefinitions,
} from "@/utils/groupWireTypes/groupWireTypes";
import { renderedOutputs } from "@/utils/renderedOutputs/renderedOutputs";
import { shouldShowSelectionGroup } from "@/utils/shouldShowSelectionGroup/shouldShowSelectionGroup";

/** The node fields the temporary group reads. React Flow's internal nodes satisfy it. */
export type SelectionGroupNodeInput = GroupMemberNodeInput;

export type SelectionGroup = {
  memberIds: readonly string[];
  x: number;
  y: number;
  width: number;
  height: number;
  hasOutput: boolean;
};

/**
 * The temporary group for the current selection, or `null` when none shows.
 * The bounds are `frameBoundsForSelection`'s, the same box Cmd+G gives a new
 * frame, so grouping moves nothing. Every member is top-level (a selection
 * inside a frame shows no box), so `position` is already a canvas position.
 */
export function selectSelectionGroup(input: {
  nodes: Iterable<SelectionGroupNodeInput>;
  marqueeActive: boolean;
  writerStatus: CanvasWriterStatus;
  definitions: OutputDefinitions;
  importing: ReadonlySet<string>;
}): SelectionGroup | null {
  const selected: SelectionGroupNodeInput[] = [];
  for (const node of input.nodes) {
    if (node.selected === true) {
      selected.push(node);
    }
  }
  const show = shouldShowSelectionGroup({
    selected: selected.map((node) => ({
      kind: getNodeKind(node),
      parentId: node.parentId,
    })),
    marqueeActive: input.marqueeActive,
    writerStatus: input.writerStatus,
  });
  if (!show) {
    return null;
  }
  const bounds = frameBoundsForSelection(selected);
  const hasOutput = selected.some(
    (node) =>
      !input.importing.has(node.id) &&
      renderedOutputs(node, input.definitions).length > 0
  );
  return { memberIds: selected.map((node) => node.id), ...bounds, hasOutput };
}
