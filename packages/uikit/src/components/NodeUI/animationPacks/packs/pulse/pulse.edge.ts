import * as ease from "d3-ease";
import type { Transition } from "motion/react";
import { tightBounceOut } from "../../../FlowEdge/tightBounceOut";
import type { PacketEdgeChannel } from "../../types";

const PACKET_LENGTH = 30;
const PACKET_THICKNESS = 3;

const flowTransition: Transition = {
  duration: 2.5,
  repeat: Number.POSITIVE_INFINITY,
  ease: ease.easePoly.exponent(5.2),
};

const BOUNCE_AMP = 0.45;
const errorTransition: Transition = {
  duration: 1.6,
  repeat: Number.POSITIVE_INFINITY,
  repeatDelay: 1.0,
  times: [0, 0.7, 1],
  ease: [tightBounceOut(BOUNCE_AMP), ease.easeLinear],
};

const seatTransition: Transition = {
  duration: 1.1,
  ease: ease.easeCubicInOut,
};

const pendingTransition: Transition = {
  duration: 1.5,
  repeat: Number.POSITIVE_INFINITY,
  repeatType: "mirror",
  ease: ease.easePoly.exponent(2),
};

export const pulseEdge: PacketEdgeChannel = {
  kind: "packet",
  packet: { length: PACKET_LENGTH, thickness: PACKET_THICKNESS },
  offsetKeyframes: {
    active: ["0%", "100%"],
    error: ["0%", "62%", "62%"],
    wired: ["0%", "100%"],
  },
  opacityKeyframes: {
    active: [0, 1, 1, 0],
    error: [1, 1, 0],
    wired: [0, 0.9, 0.9, 0],
  },
  transition: {
    active: flowTransition,
    error: errorTransition,
    wired: seatTransition,
  },
  packetColorClass: {
    active: "text-socket-flow",
    error: "text-socket-error",
    wired: "text-socket-wired",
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
  pendingOpacity: { from: 0.28, to: 0.86 },
  pendingTransition,
};
