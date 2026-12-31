import * as ease from "d3-ease";
import type { Transition } from "motion/react";
import type { GlowEdgeChannel } from "../../types";

const SPOTLIGHT_RADIUS = 60;
const STROKE_WIDTH = 2;

const activeTransition: Transition = {
  duration: 2,
  repeat: Number.POSITIVE_INFINITY,
  ease: ease.easeSinInOut,
};

const errorTransition: Transition = {
  duration: 2,
  repeat: Number.POSITIVE_INFINITY,
  repeatDelay: 1.2,
  ease: ease.easeCubicOut,
};

const seatTransition: Transition = {
  duration: 1.4,
  ease: ease.easeSinInOut,
};

const pendingTransition: Transition = {
  duration: 2.6,
  repeat: Number.POSITIVE_INFINITY,
  repeatType: "mirror",
  ease: ease.easeSinInOut,
};

export const shimmerEdge: GlowEdgeChannel = {
  kind: "glow",
  spotlight: { radius: SPOTLIGHT_RADIUS, strokeWidth: STROKE_WIDTH },
  offsetKeyframes: {
    active: ["0%", "100%"],
    error: ["0%", "60%"],
    wired: ["0%", "100%"],
  },
  opacityKeyframes: {
    active: [0, 0.5, 0.5, 0],
    error: [0, 0.55, 0],
    wired: [0, 0.5, 0.5, 0],
  },
  transition: {
    active: activeTransition,
    error: errorTransition,
    wired: seatTransition,
  },
  colorClass: {
    idle: "",
    active: "text-socket-flow",
    pending: "text-socket-pending",
    error: "text-socket-error",
    wired: "text-socket-wired",
    // Edges have no "available" concept; mirror idle to satisfy the union.
    available: "",
  },
  pendingOpacity: { from: 0.15, to: 0.45 },
  pendingTransition,
};
