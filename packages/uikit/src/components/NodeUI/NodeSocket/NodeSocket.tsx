import { cn } from "@/utils/cn";
import { useAnimationPack } from "../animationPacks/useAnimationPack";
import { getShapeGeometry } from "./NodeSocket.shapes";
import {
  NODE_SOCKET_ART_PX,
  type NodeSocketModality,
  type NodeSocketSide,
  type NodeSocketState,
  socketColorClasses,
} from "./NodeSocket.tokens";
import { SocketWedges } from "./SocketWedges";

export type NodeSocketProps = NodeSocketModality & {
  side: NodeSocketSide;
  /** Requirement state. Filled = required (still needs a value); hollow = optional. */
  required?: boolean;
  /** Socket accepts multiple connections; renders the stretched variant. */
  multi?: boolean;
  /** Transient state. idle = static; active/pending/error/wired = motion cues. */
  state?: NodeSocketState;
  className?: string;
};

/**
 * Outline weight in viewBox units (24-unit space → 2.4px at the rendered
 * 18px). Shared with the wedge mask, which insets by exactly this much to
 * build the hollow ring without growing the socket's footprint.
 */
const STROKE_WIDTH = 3.2;

export function NodeSocket(props: NodeSocketProps) {
  const {
    shape,
    subtype,
    side,
    required = false,
    multi = false,
    state = "idle",
    className,
  } = props;

  const { socket } = useAnimationPack();
  const stateClass = socket.stateClass[state];
  const geometry = getShapeGeometry(shape, multi);
  const colour = socketColorClasses(shape, subtype);
  const mirrored = geometry.asymmetric && side === "left";
  // A polymorphic input accepts every modality, so its socket carries every
  // modality's colour — six flat wedges, one per hexagon side — instead of
  // claiming a single hue. Every other socket paints one flat fill.
  const wedged = shape === "hexagon" && subtype === "polymorphic";

  // Visual pixel footprint stays 18px wide. Height tracks the viewport ratio,
  // so the multi variant grows along the card edge only.
  const pixelWidth = NODE_SOCKET_ART_PX;
  const pixelHeight = (geometry.height / geometry.width) * pixelWidth;

  return (
    <svg
      aria-label={`${subtype} ${shape} ${multi ? "multi socket" : "socket"}`}
      className={cn(
        "pointer-events-none inline-block overflow-visible align-middle",
        // Stroke is always present so filled and hollow share one footprint;
        // requirement only toggles the fill. Wedged sockets paint their own
        // per-side fills instead, so the shared paint is left off entirely.
        !wedged && (required ? colour.fill : "fill-transparent"),
        !wedged && colour.stroke,
        // Sets `color` so the glow keyframes' `currentColor` matches the socket
        // hue (in both themes) instead of inheriting the surrounding grey text.
        colour.text,
        // State glow rides the host <svg> (an HTML element), not an inner <g>.
        // A CSS filter on an inner SVG node is clipped to that node's filter
        // region (a rectangle), so the drop-shadow would read as a square box
        // halo. On the HTML host the filter follows the rendered alpha and hugs
        // the actual shape. The keyframes are glow-only (no opacity/brightness)
        // so the opaque backing disc keeps hiding the card border.
        stateClass,
        mirrored ? "transform-[scaleX(-1)]" : "",
        className
      )}
      data-mirrored={mirrored ? "true" : "false"}
      data-multi={multi ? "true" : "false"}
      data-required={required ? "true" : "false"}
      data-shape={shape}
      data-side={side}
      data-slot="node-socket"
      data-state={state}
      data-subtype={subtype}
      height={pixelHeight}
      role="img"
      strokeWidth={STROKE_WIDTH}
      viewBox={`0 0 ${geometry.width} ${geometry.height}`}
      width={pixelWidth}
    >
      {/* Hollow sockets straddle the card edge; an opaque disc behind the ring
          hides the card border line that would otherwise show through the
          transparent center. It paints `--node-surface-opaque` — the card's
          own rendered colour flattened — not `--color-card`, which the card
          never paints. Required sockets already paint a body. */}
      {required ? null : (
        <g
          className="fill-node-surface-opaque stroke-none group-data-[surface=solid]/node:fill-surface-overlay"
          data-slot="node-socket-backing"
        >
          {geometry.body}
        </g>
      )}
      {wedged ? (
        <SocketWedges
          geometry={geometry}
          multi={multi}
          required={required}
          strokeWidth={STROKE_WIDTH}
        />
      ) : (
        <g data-slot="node-socket-base">{geometry.body}</g>
      )}
    </svg>
  );
}
