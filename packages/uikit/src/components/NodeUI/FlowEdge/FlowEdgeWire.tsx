import { BaseEdge } from "@xyflow/react";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import {
  type NodeSocketModality,
  wireColorClass,
} from "@/components/NodeUI/NodeSocket/NodeSocket.tokens";
import { useMotionReduced } from "@/motion";
import { cn } from "@/utils/cn";
import { edgeStillFrame } from "../animationPacks/edgeStillFrame";
import { isAnimatedState } from "../animationPacks/isAnimatedState";
import { useAnimationPack } from "../animationPacks/useAnimationPack";
import { GlowEdgeLayer } from "../GlowEdgeLayer";
import { EdgeDeleteButton } from "./EdgeDeleteButton";
import type { FlowEdgeState } from "./FlowEdge.types";
import { WIRE_HALO_CLASS, WIRE_STROKE_CLASS } from "./wire.constants";

type FlowEdgeWireProps = {
  id: string;
  state: FlowEdgeState;
  /** The drawn path: a bezier in curved mode, a rounded polyline in orthogonal. */
  edgePath: string;
  /** Where the delete button sits — the middle of the wire, however it was drawn. */
  labelX: number;
  labelY: number;
  /** Box the glow pack masks its spotlight to, in flow coordinates. */
  maskBounds: { x: number; y: number; width: number; height: number };
  sliceMarked?: boolean;
  /** Router fallback marker. Never true for a curved wire — nothing can fail. */
  degraded?: boolean;
  /** A selected wire shows its delete button without hover — touch has none. */
  selected?: boolean;
  /** False hides the delete button: the canvas is read-only in this tab. */
  deletable?: boolean;
  /** Tints the wire with its source socket's hue; unset stays neutral. */
  socket?: NodeSocketModality;
};

/**
 * Everything a wire paints, given a path and where its middle is: halo, stroke,
 * glow, travelling packet, delete button.
 *
 * The two edge styles differ only in how that geometry is obtained — a bezier
 * from the edge's own endpoints, or a solved polyline from `$edgeRoutes`. Both
 * feed this one component, so an animation pack, a state colour or a hover
 * behaviour is written once and cannot drift between styles.
 */
export function FlowEdgeWire({
  id,
  state,
  edgePath,
  labelX,
  labelY,
  maskBounds,
  sliceMarked,
  degraded,
  selected,
  deletable,
  socket,
}: FlowEdgeWireProps) {
  const { edge } = useAnimationPack();
  const [hovered, setHovered] = useState(false);
  const showDelete = deletable !== false && (hovered || selected === true);
  const safeId = id.replace(/[^A-Za-z0-9_-]/g, "-");
  const gradientId = `flow-wave-gradient-${safeId}`;
  const isPacketState = isAnimatedState(state) || state === "pending";
  const packetEdge = edge.kind === "packet" ? edge : null;
  // Under reduce motion a packet loop rests on its still frame and never
  // reaches motion: skipping it would jump to the last keyframe, faded out.
  const reduced = useMotionReduced();
  const packetStill =
    reduced && packetEdge && isPacketState
      ? edgeStillFrame(packetEdge, isAnimatedState(state) ? state : "pending")
      : null;

  return (
    <g
      className={socket ? wireColorClass(socket) : undefined}
      data-edge-state={state}
      // React Flow gives every edge its own positioned <svg>, so this attribute
      // is what canvas CSS lifts on hover. Without the lift, a wire crossing
      // this one paints over its delete button and the button cannot be hit.
      data-hovered={showDelete ? "true" : undefined}
      data-slot="wave-edge"
      // Mouse only. A finger enters on press and leaves on lift, so a
      // hover-revealed button appeared under it and took the same tap: a touch
      // on a wire's middle deleted the wire. A tap selects the wire instead.
      onPointerEnter={(event) => {
        if (event.pointerType === "mouse") {
          setHovered(true);
        }
      }}
      onPointerLeave={(event) => {
        if (event.pointerType === "mouse") {
          setHovered(false);
        }
      }}
    >
      {isPacketState && packetEdge ? (
        <defs>
          <linearGradient
            className={packetEdge.colorClass[state]}
            data-slot="wave-edge-gradient"
            id={gradientId}
          >
            <stop offset="0%" stopColor="currentColor" stopOpacity="0" />
            <stop offset="50%" stopColor="currentColor" stopOpacity="1" />
            <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
          </linearGradient>
        </defs>
      ) : null}
      <path className={WIRE_HALO_CLASS} d={edgePath} data-slot="wire-halo" />
      <BaseEdge
        className={cn(
          WIRE_STROKE_CLASS,
          // Marked, not coloured. A degraded route is a router failure, not a
          // user error, and painting it red turns a cosmetic fallback into an
          // alarm on a canvas that is working fine.
          degraded && "edge-degraded",
          sliceMarked
            ? "stroke-destructive! opacity-40"
            : "opacity-[var(--wire-opacity,0.6)]"
        )}
        path={edgePath}
      />
      {edge.kind === "glow" ? (
        <GlowEdgeLayer
          edge={edge}
          idSuffix={safeId}
          maskBounds={maskBounds}
          path={edgePath}
          state={state}
        />
      ) : null}
      {packetStill && packetEdge ? (
        <rect
          className={cn(
            "pointer-events-none",
            isAnimatedState(state)
              ? packetEdge.packetColorClass[state]
              : "text-socket-pending"
          )}
          data-slot={
            isAnimatedState(state) ? "wave-edge-flow" : "wave-edge-pending"
          }
          fill={`url(#${gradientId})`}
          height={packetEdge.packet.thickness}
          key={state}
          opacity={packetStill.opacity}
          rx={packetEdge.packet.thickness / 2}
          style={{
            offsetDistance: packetStill.offsetDistance,
            offsetPath: `path("${edgePath}")`,
            offsetRotate: "auto",
          }}
          width={packetEdge.packet.length}
          x={-packetEdge.packet.length / 2}
          y={-packetEdge.packet.thickness / 2}
        />
      ) : null}
      {!packetStill && isAnimatedState(state) && packetEdge ? (
        <>
          {/* offsetPath pins the segment to the wire; offsetRotate keeps it
              tangent to the path so the gradient fades along the wire.
              key={state}: packs reuse keyframe values across states, and motion
              only restarts when target values change — without a remount the
              previous state's transition (e.g. the infinite active loop) would
              keep running. */}
          <motion.rect
            animate={{
              offsetDistance: packetEdge.offsetKeyframes[state],
              opacity: packetEdge.opacityKeyframes[state],
            }}
            className={cn(
              "pointer-events-none",
              packetEdge.packetColorClass[state]
            )}
            data-slot="wave-edge-flow"
            fill={`url(#${gradientId})`}
            height={packetEdge.packet.thickness}
            initial={{ offsetDistance: "0%", opacity: 0 }}
            key={state}
            rx={packetEdge.packet.thickness / 2}
            style={{
              offsetPath: `path("${edgePath}")`,
              offsetRotate: "auto",
            }}
            transition={packetEdge.transition[state]}
            width={packetEdge.packet.length}
            x={-packetEdge.packet.length / 2}
            y={-packetEdge.packet.thickness / 2}
          />
        </>
      ) : null}
      {!packetStill && state === "pending" && packetEdge ? (
        <motion.rect
          animate={{ opacity: packetEdge.pendingOpacity.to }}
          className="pointer-events-none text-socket-pending"
          data-slot="wave-edge-pending"
          fill={`url(#${gradientId})`}
          height={packetEdge.packet.thickness}
          initial={{ opacity: packetEdge.pendingOpacity.from }}
          rx={packetEdge.packet.thickness / 2}
          style={{
            offsetDistance: "50%",
            offsetPath: `path("${edgePath}")`,
            offsetRotate: "auto",
          }}
          transition={packetEdge.pendingTransition}
          width={packetEdge.packet.length}
          x={-packetEdge.packet.length / 2}
          y={-packetEdge.packet.thickness / 2}
        />
      ) : null}
      <AnimatePresence>
        {showDelete ? (
          <EdgeDeleteButton edgeId={id} key="delete" x={labelX} y={labelY} />
        ) : null}
      </AnimatePresence>
    </g>
  );
}
