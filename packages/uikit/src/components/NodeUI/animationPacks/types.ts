import type { Transition } from "motion/react";

export type AnimationState =
  | "idle"
  | "active"
  | "pending"
  | "error"
  | "wired"
  | "available";
export type AnimatedState = "active" | "error" | "wired";
export type SoundCue = "connect" | "reject" | "complete";

type EdgeChannelCommon = {
  offsetKeyframes: Record<AnimatedState, string[]>;
  opacityKeyframes: Record<AnimatedState, number[]>;
  transition: Record<AnimatedState, Transition>;
  colorClass: Record<AnimationState, string>;
  pendingOpacity: { from: number; to: number };
  pendingTransition: Transition;
};

export type PacketEdgeChannel = EdgeChannelCommon & {
  kind: "packet";
  packet: { length: number; thickness: number };
  packetColorClass: Record<AnimatedState, string>;
};

export type GlowEdgeChannel = EdgeChannelCommon & {
  kind: "glow";
  spotlight: { radius: number; strokeWidth: number };
};

export type EdgeChannel = PacketEdgeChannel | GlowEdgeChannel;

export type SocketChannel = {
  stateClass: Record<AnimationState, string>;
};

export type SoundChannel = {
  renderCue: (ctx: AudioContext, cue: SoundCue) => void;
};

export type AnimationPack = {
  id: string;
  label: string;
  description: string;
  edge: EdgeChannel;
  socket: SocketChannel;
  sound: SoundChannel;
};
