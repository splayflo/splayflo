import { useStore as useNanoStore } from "@nanostores/react";
import {
  $edgeRoutes,
  RADIUS,
  roundedPath,
  useEdgeStyle,
} from "@splayflo/uikit";
import { getBezierPath, Position, useStore } from "@xyflow/react";
import {
  type ChatPromptConnection,
  collectChatPromptConnections,
} from "@/nodes/chat/collectChatPromptConnections";

const ORTHOGONAL = "orthogonal";

function sameConnections(
  a: ChatPromptConnection[],
  b: ChatPromptConnection[]
): boolean {
  return (
    a.length === b.length &&
    a.every((link, index) => {
      const other = b[index];
      return (
        other !== undefined &&
        link.id === other.id &&
        link.label === other.label &&
        link.targetNodeId === other.targetNodeId &&
        link.source.x === other.source.x &&
        link.source.y === other.source.y &&
        link.target.x === other.target.x &&
        link.target.y === other.target.y
      );
    })
  );
}

/** A pointer-transparent projection; these paths never enter the edge store. */
export function ChatPromptEdges({
  textEditorKind,
}: {
  textEditorKind: string;
}) {
  const links = useStore(
    (state) => collectChatPromptConnections(state.nodeLookup, textEditorKind),
    sameConnections
  );
  const routes = useNanoStore($edgeRoutes);
  const edgeStyle = useEdgeStyle();
  return (
    <svg className="pointer-events-none absolute top-0 left-0 size-px overflow-visible">
      <title>Chat prompt connections</title>
      {links.map((link) => {
        const route = routes[link.id];
        const d =
          edgeStyle === ORTHOGONAL
            ? route
              ? roundedPath(route.points, RADIUS)
              : null
            : getBezierPath({
                sourceX: link.source.x,
                sourceY: link.source.y,
                sourcePosition: Position.Right,
                targetX: link.target.x,
                targetY: link.target.y,
                targetPosition: Position.Left,
              })[0];
        return d ? (
          // biome-ignore lint/a11y/noInteractiveElementToNoninteractiveRole: The SVG is pointer-transparent; each labeled group describes a passive connection.
          <g aria-label={link.label} key={link.id} role="img">
            <path
              className="fill-none stroke-2 stroke-muted-foreground/70 [stroke-dasharray:5_4]"
              d={d}
              data-slot="chat-prompt-edge"
            />
          </g>
        ) : null;
      })}
    </svg>
  );
}
