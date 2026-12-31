import type { AnimationPack } from "../../types";
import { shimmerEdge } from "./shimmer.edge";
import { shimmerSocket } from "./shimmer.socket";
import { shimmerSound } from "./shimmer.sound";

export const shimmerPack: AnimationPack = {
  id: "shimmer",
  label: "Shimmer",
  description:
    "A quiet light language: a soft spotlight glides along the wire itself, sockets glow instead of blooming.",
  edge: shimmerEdge,
  socket: shimmerSocket,
  sound: shimmerSound,
};
