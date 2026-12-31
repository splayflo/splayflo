import type { SocketChannel } from "../../types";

export const pulseSocket: SocketChannel = {
  stateClass: {
    idle: "",
    active: "animate-socket-bloom",
    pending: "animate-pending-fade",
    error: "animate-socket-reject",
    wired: "animate-socket-seat",
    // "Available" = a steady invitation glow ("land an edge here"), distinct
    // from `active` (running). A calmer, slower steady pulse than bloom.
    available: "animate-socket-available",
  },
};
