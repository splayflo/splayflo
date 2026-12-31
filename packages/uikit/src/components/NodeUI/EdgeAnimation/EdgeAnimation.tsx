import { motion } from "motion/react";
import { useId } from "react";
import { cn } from "@/utils/cn";
import { isAnimatedState } from "../animationPacks/isAnimatedState";
import type { AnimatedState, AnimationPack } from "../animationPacks/types";
import { useAnimationPack } from "../animationPacks/useAnimationPack";
import { GlowEdgeLayer } from "../GlowEdgeLayer";

type EdgeAnimationProps = {
  status: AnimatedState | "pending";
  width?: number;
  height?: number;
  pack?: AnimationPack;
};

export function EdgeAnimation({
  status,
  width = 360,
  height = 72,
  pack,
}: EdgeAnimationProps) {
  const contextPack = useAnimationPack();
  const { edge } = pack ?? contextPack;
  const instanceId = useId();
  const centerY = height / 2;
  const startX = 20;
  const endX = width - 20;
  const linePath = `M ${startX} ${centerY} L ${endX} ${centerY}`;
  const packetEdge = edge.kind === "packet" ? edge : null;
  const gradientId = `edge-anim-gradient-${status}`;

  return (
    <svg
      aria-label={`${status} edge animation`}
      height={height}
      role="img"
      viewBox={`0 0 ${width} ${height}`}
      width={width}
    >
      <path
        className="stroke-border opacity-60"
        d={linePath}
        fill="none"
        strokeWidth={2}
      />
      {edge.kind === "glow" ? (
        <GlowEdgeLayer
          edge={edge}
          idSuffix={`anim-${status}-${instanceId}`}
          maskBounds={{ x: 0, y: 0, width, height }}
          path={linePath}
          state={status}
        />
      ) : null}
      {packetEdge ? (
        <>
          <defs>
            <linearGradient
              className={packetEdge.colorClass[status]}
              id={gradientId}
            >
              <stop offset="0%" stopColor="currentColor" stopOpacity="0" />
              <stop offset="50%" stopColor="currentColor" stopOpacity="1" />
              <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
            </linearGradient>
          </defs>
          {/* key={status}: packs reuse keyframe values across states, and
              motion only restarts when target values change — without a
              remount the previous status's transition would keep running. */}
          {isAnimatedState(status) ? (
            <motion.rect
              animate={{
                offsetDistance: packetEdge.offsetKeyframes[status],
                opacity: packetEdge.opacityKeyframes[status],
              }}
              className={cn(
                "pointer-events-none",
                packetEdge.packetColorClass[status]
              )}
              fill={`url(#${gradientId})`}
              height={packetEdge.packet.thickness}
              initial={{ offsetDistance: "0%", opacity: 0 }}
              key={status}
              rx={packetEdge.packet.thickness / 2}
              style={{
                offsetPath: `path("${linePath}")`,
                offsetRotate: "auto",
              }}
              transition={packetEdge.transition[status]}
              width={packetEdge.packet.length}
              x={-packetEdge.packet.length / 2}
              y={-packetEdge.packet.thickness / 2}
            />
          ) : (
            <motion.rect
              animate={{ opacity: packetEdge.pendingOpacity.to }}
              className="pointer-events-none text-socket-pending"
              fill={`url(#${gradientId})`}
              height={packetEdge.packet.thickness}
              initial={{ opacity: packetEdge.pendingOpacity.from }}
              key={status}
              rx={packetEdge.packet.thickness / 2}
              style={{
                offsetDistance: "50%",
                offsetPath: `path("${linePath}")`,
                offsetRotate: "auto",
              }}
              transition={packetEdge.pendingTransition}
              width={packetEdge.packet.length}
              x={-packetEdge.packet.length / 2}
              y={-packetEdge.packet.thickness / 2}
            />
          )}
        </>
      ) : null}
    </svg>
  );
}
