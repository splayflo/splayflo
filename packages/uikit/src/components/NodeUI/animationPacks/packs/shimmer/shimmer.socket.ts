import type { SocketChannel } from "../../types";

export const shimmerSocket: SocketChannel = {
  stateClass: {
    idle: "",
    active: "animate-socket-glow",
    pending: "animate-pending-fade-soft",
    error: "animate-socket-reject-soft",
    wired: "animate-socket-seat-soft",
    available: "animate-socket-available-soft",
  },
};
