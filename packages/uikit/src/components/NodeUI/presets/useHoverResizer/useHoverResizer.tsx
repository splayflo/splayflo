import {
  type ControlLinePosition,
  NodeResizeControl,
  NodeResizer,
  ResizeControlVariant,
} from "@xyflow/react";
import * as React from "react";
import { NODE_RESIZE_CONTROL_LAYER_CLASS } from "../../Node/Node.tokens";

type Size = { width: number; height: number };

const edges: ControlLinePosition[] = ["top", "bottom", "left", "right"];

type UseHoverResizerArgs = {
  /** Whether this node may be resized at all. */
  resizable: boolean;
  minWidth: number;
  minHeight: number;
  maxWidth: number;
  maxHeight: number;
  renderCorners?: (
    onResize: () => void,
    onEnd: (size: Size) => void
  ) => React.ReactNode;
  onSizeChange?: (size: Size) => void;
};

type UseHoverResizerResult = {
  resizing: boolean;
  /** Render as the first child of the node card. */
  resizer: React.ReactNode;
  /** Put on the node card, so the hook can find the wrapper that holds both. */
  cardRef: (node: HTMLElement | null) => void;
};

/**
 * React Flow's resize controls, mounted only while the pointer is on the node.
 *
 * Left always-on, every resizable node on the canvas carries eight controls,
 * and the four corner handles each hold a store subscription for `autoScale` —
 * so every zoom step re-renders four controls per node, forever, whether or not
 * anything is being resized. Hover-gating makes that cost follow the pointer
 * instead of the canvas size. Selection would be the other candidate, but
 * selection has no visible treatment here, so the controls would appear with no
 * indication of why.
 *
 * Hover is watched on React Flow's node wrapper, not on the card. The halo
 * reaches beyond the card, so moving the pointer from the halo onto the card
 * leaves the halo — gate on the card and the handles disappear exactly as you
 * reach for them, which makes the node unresizable. The wrapper is the one
 * element that contains both.
 *
 * The wrapper alone is still not enough: a resize is normally approached from
 * beyond the node, and the wrapper ends at the node's edge, so the controls only ever
 * appeared once the pointer was already inside. The halo is a band just beyond
 * that edge which mounts them on approach. It costs nothing in the steady
 * state — mounted controls already cover that band and already swallow pointer
 * events in it — and it sits behind the card, so only the band is exposed.
 *
 * Every control is centred on the card's edge, so half of it lies over the
 * card, and the card's edge is also where the sockets sit. All three therefore
 * compete for the same pixels, and the order that a press has to find is:
 * socket seat, then control, then card. The card root is `isolate`, so a
 * socket can never outrank a sibling of the card — the controls have to be
 * inside the card for the order to be expressible at all. They are, and the
 * three layers then read `NODE_RESIZE_CONTROL_LAYER` under
 * `NODE_SOCKET_SEAT_LAYER`, over the card's own content.
 *
 * An earlier build mounted them beside the card and lifted them over it. Every
 * socket on every resizable node went dead: a press meant to pull a wire
 * started a resize instead.
 *
 * The halo keeps its `-z-10` and so stays behind the card's glass.
 *
 * `resizing` covers the rest of the gesture, which drags the pointer off both.
 *
 * Both the handler and the element are memoised — `NodeResizer` is not itself
 * memoised and rebuilds its style objects on every render, so a stable handler
 * alone would still re-render all eight children.
 */
export function useHoverResizer({
  resizable,
  minWidth,
  minHeight,
  maxWidth,
  maxHeight,
  onSizeChange,
  renderCorners,
}: UseHoverResizerArgs): UseHoverResizerResult {
  const [hovered, setHovered] = React.useState(false);
  const [resizing, setResizing] = React.useState(false);

  const onSizeChangeRef = React.useRef(onSizeChange);
  onSizeChangeRef.current = onSizeChange;

  // A press without movement fires onResizeStart but never onResizeEnd.
  // Only switch the card to its pinned layout once dimensions actually change.
  const handleResize = React.useCallback(() => {
    setResizing(true);
  }, []);

  const finish = React.useCallback((params: Size) => {
    setResizing(false);
    onSizeChangeRef.current?.({
      width: params.width,
      height: params.height,
    });
  }, []);

  const handleResizeEnd = React.useCallback(
    (_event: unknown, params: Size) => finish(params),
    [finish]
  );

  const [card, setCard] = React.useState<HTMLElement | null>(null);

  React.useEffect(() => {
    const wrapper = card?.closest(".react-flow__node");

    if (!wrapper) {
      return;
    }

    // `pointerover`/`pointerout` bubble; `pointerenter`/`pointerleave` do not.
    // That is the whole difference here: the halo, the card and the eight
    // controls are all descendants of the wrapper, so with bubbling events the
    // pointer moving between them never reads as leaving. With enter/leave it
    // did — mounting a control under the pointer counted as leaving the halo,
    // which unmounted it, which put the pointer back on the halo. The handles
    // flickered and could not be grabbed.
    const over = () => setHovered(true);
    const out = (event: Event) => {
      const to = event instanceof PointerEvent ? event.relatedTarget : null;

      if (to instanceof globalThis.Node && wrapper.contains(to)) {
        return;
      }

      setHovered(false);
    };

    wrapper.addEventListener("pointerover", over);
    wrapper.addEventListener("pointerout", out);

    return () => {
      wrapper.removeEventListener("pointerover", over);
      wrapper.removeEventListener("pointerout", out);
    };
  }, [card]);

  const mounted = resizable && (hovered || resizing);

  const halo = resizable ? (
    // `nodrag` so a press in the band is not a node drag; the band is where the
    // resize controls live, and they carry the same class.
    <div
      aria-hidden
      className="nodrag absolute -inset-3 -z-10"
      data-slot="node-resize-halo"
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={() => setHovered(false)}
    />
  ) : null;

  const controls = React.useMemo(() => {
    if (!mounted) {
      return null;
    }
    const props = {
      minWidth,
      minHeight,
      maxWidth,
      maxHeight,
      onResize: handleResize,
      onResizeEnd: handleResizeEnd,
    };
    if (renderCorners) {
      return (
        <>
          {edges.map((position) => (
            <NodeResizeControl
              {...props}
              className={NODE_RESIZE_CONTROL_LAYER_CLASS}
              key={position}
              position={position}
              variant={ResizeControlVariant.Line}
            />
          ))}
          {renderCorners(handleResize, finish)}
        </>
      );
    }
    return (
      <NodeResizer
        {...props}
        handleClassName={NODE_RESIZE_CONTROL_LAYER_CLASS}
        lineClassName={NODE_RESIZE_CONTROL_LAYER_CLASS}
      />
    );
  }, [
    mounted,
    minWidth,
    minHeight,
    maxWidth,
    maxHeight,
    handleResizeEnd,
    handleResize,
    renderCorners,
    finish,
  ]);

  const resizer = (
    <>
      {halo}
      {controls}
    </>
  );

  return { resizer, resizing, cardRef: setCard };
}
