import { useStore as useNanoStore } from "@nanostores/react";
import { GroupSocket, groupSocketPoint, NodeFrame } from "@splayflo/uikit";
import { useReactFlow, useStore } from "@xyflow/react";
import * as React from "react";
import { useCanvasWriterStatus } from "@/editor/FlowPersistenceContext";
import { useFlowRegistry } from "@/registry/FlowRegistryContext";
import { $flowMediaImports } from "@/stores/flowMediaImports";
import { frameHasRenderedOutput } from "@/utils/frameHasRenderedOutput/frameHasRenderedOutput";
import { frameMemberBoxes } from "@/utils/frameMemberBoxes/frameMemberBoxes";
import { sameFrameMemberBoxes } from "@/utils/frameMemberBoxes/sameFrameMemberBoxes";
import { nodeSize } from "@/utils/nodeSize/nodeSize";
import { refitFrame } from "@/utils/refitFrame/refitFrame";
import { ungroupFrame } from "@/utils/ungroupFrame/ungroupFrame";
import { useGroupWireDrag } from "@/utils/useGroupWireDrag/useGroupWireDrag";
import { useNodeName } from "@/utils/useNodeName/useNodeName";

export type GroupNodeProps = {
  id: string;
  data: Record<string, unknown>;
  selected: boolean;
};

/**
 * Binds `NodeFrame` to React Flow. Ungroup and delete are resolved here rather
 * than in the editor so the band's buttons and the keyboard path share one
 * implementation.
 */
export function GroupNode({ id, data, selected }: GroupNodeProps) {
  const reactFlow = useReactFlow();
  const naming = useNodeName(id, "group", data).titleProps;
  const registry = useFlowRegistry();
  const importing = useNanoStore($flowMediaImports);
  const writerStatus = useCanvasWriterStatus();
  const hasOutput = useStore((state) =>
    frameHasRenderedOutput({
      nodes: state.nodeLookup.values(),
      frameId: id,
      definitions: registry.definitions,
      importing,
    })
  );
  const box = useStore(
    (state) => {
      const node = state.nodeLookup.get(id);
      if (!node) {
        return { x: 0, y: 0, width: 0, height: 0 };
      }
      return { ...node.internals.positionAbsolute, ...nodeSize(node) };
    },
    (a, b) =>
      a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height
  );
  const drag = useGroupWireDrag({
    originNodeId: id,
    origin: groupSocketPoint(box),
  });
  // The frame is the box around its members, so it watches them: who they are
  // and what shape they are in. Subscribed, not read from `getNodes()` — that
  // is a snapshot taken during render, so deleting a member left the count
  // frozen until something else re-rendered the frame.
  //
  // `sameFrameMemberBoxes` reports every mid-gesture reading as unchanged, so
  // this does not re-render the frame on each animation frame of a member
  // drag; only the settled reading at the end of one gets through.
  const members = useStore(
    (state) => frameMemberBoxes(state.nodeLookup.values(), id),
    sameFrameMemberBoxes
  );
  const memberCount = members.boxes.length;

  // The frame hugs its members: whenever they settle — one joined or left,
  // moved, grew, or shrank — it refits in every direction, so it never keeps
  // slack a member left behind. The first reading counts too, so a frame
  // loaded with slack in it hugs on sight.
  //
  // Nothing while a gesture is live. React Flow sets `dragging` and `resizing`
  // itself, so the frame settles once per gesture instead of chasing a corner,
  // and a member dragged toward the way out has an edge that stands still to
  // cross.
  //
  // This is the only thing that resizes a frame from its contents. A member
  // changes shape for more reasons than a drag — a resize handle, a picture
  // loading into a card that hugs it — and watching boxes rather than gestures
  // covers every one of them, for every node kind, without the kinds knowing.
  React.useEffect(() => {
    if (members.busy) {
      return;
    }
    reactFlow.setNodes((nodes) => refitFrame(nodes, id));
  }, [members, id, reactFlow]);

  return (
    <NodeFrame
      dropActive={data.dropActive === true}
      kind={naming.kind}
      memberCount={memberCount}
      name={naming.name}
      naming={naming}
      onDelete={() => reactFlow.deleteElements({ nodes: [{ id }] })}
      onUngroup={() => {
        ungroupFrame(reactFlow, id);
      }}
      selected={selected}
      socket={
        hasOutput ? (
          <GroupSocket
            interactive={writerStatus === "owner"}
            onPointerDown={drag.onPointerDown}
            socketRef={drag.socketRef}
            state={drag.active ? "active" : "idle"}
          />
        ) : null
      }
    />
  );
}
