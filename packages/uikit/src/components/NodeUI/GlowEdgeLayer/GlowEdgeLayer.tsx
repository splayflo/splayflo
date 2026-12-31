import { motion } from "motion/react";
import type { ReactNode } from "react";
import { useMotionReduced } from "@/motion";
import { cn } from "@/utils/cn";
import { edgeStillFrame } from "../animationPacks/edgeStillFrame";
import { isAnimatedState } from "../animationPacks/isAnimatedState";
import type { AnimationState, GlowEdgeChannel } from "../animationPacks/types";

type GlowEdgeLayerProps = {
  edge: GlowEdgeChannel;
  idSuffix: string;
  maskBounds: { x: number; y: number; width: number; height: number };
  path: string;
  state: AnimationState;
};

// Spotlight mask: a state-colored copy of the edge path is revealed by a
// soft radial-gradient circle whose center rides the path. The lit segment
// is the path itself, so it follows every bend exactly — unlike the packet
// rect, which stays rigid and chords across curves.
export function GlowEdgeLayer({
  edge,
  idSuffix,
  maskBounds,
  path,
  state,
}: GlowEdgeLayerProps): ReactNode {
  const reduced = useMotionReduced();
  if (!(isAnimatedState(state) || state === "pending")) {
    return null;
  }

  const gradientId = `glow-edge-gradient-${idSuffix}`;
  const maskId = `glow-edge-mask-${idSuffix}`;
  const offsetPath = `path("${path}")`;
  // Under reduce motion a loop rests on its still frame and never reaches
  // motion: skipping it would jump to the last keyframe, off the wire.
  const still = reduced ? edgeStillFrame(edge, state) : null;

  return (
    <>
      <defs>
        <radialGradient data-slot="glow-edge-gradient" id={gradientId}>
          <stop offset="0%" stopColor="white" />
          <stop offset="100%" stopColor="white" stopOpacity="0" />
        </radialGradient>
        {/* Explicit userSpaceOnUse bounds: the default mask region is the
            masked element's bbox ±10%, which collapses for a straight path
            and would clip the glow. */}
        <mask
          height={maskBounds.height}
          id={maskId}
          maskUnits="userSpaceOnUse"
          width={maskBounds.width}
          x={maskBounds.x}
          y={maskBounds.y}
        >
          {/* key={state}: packs reuse keyframe values across states (active and
              wired both sweep 0%→100%), and motion only restarts when target
              values change — without a remount the previous state's transition
              (e.g. the infinite active loop) would keep running. */}
          {still ? (
            <circle
              data-slot="glow-edge-spot"
              fill={`url(#${gradientId})`}
              key={state}
              opacity={still.opacity}
              r={edge.spotlight.radius}
              style={{ offsetDistance: still.offsetDistance, offsetPath }}
            />
          ) : null}
          {!still && state === "pending" ? (
            <motion.circle
              animate={{ opacity: edge.pendingOpacity.to }}
              data-slot="glow-edge-spot"
              fill={`url(#${gradientId})`}
              initial={{ opacity: edge.pendingOpacity.from }}
              key={state}
              r={edge.spotlight.radius}
              style={{ offsetDistance: "50%", offsetPath }}
              transition={edge.pendingTransition}
            />
          ) : null}
          {!still && state !== "pending" ? (
            <motion.circle
              animate={{
                offsetDistance: edge.offsetKeyframes[state],
                opacity: edge.opacityKeyframes[state],
              }}
              data-slot="glow-edge-spot"
              fill={`url(#${gradientId})`}
              initial={{ offsetDistance: "0%", opacity: 0 }}
              key={state}
              r={edge.spotlight.radius}
              style={{ offsetPath }}
              transition={edge.transition[state]}
            />
          ) : null}
        </mask>
      </defs>
      <path
        className={cn("pointer-events-none fill-none", edge.colorClass[state])}
        d={path}
        data-slot="glow-edge-stroke"
        mask={`url(#${maskId})`}
        stroke="currentColor"
        strokeLinecap="round"
        strokeWidth={edge.spotlight.strokeWidth}
      />
    </>
  );
}
