import type { AnimationPack } from "../../types";
import { pulseEdge } from "./pulse.edge";
import { pulseSocket } from "./pulse.socket";
import { pulseSound } from "./pulse.sound";

export const pulsePack: AnimationPack = {
  id: "pulse",
  label: "Pulse",
  description:
    "The default traveling-wave language: a luminous packet sweeps source→target, sockets bloom on the crest.",
  edge: pulseEdge,
  socket: pulseSocket,
  sound: pulseSound,
};
