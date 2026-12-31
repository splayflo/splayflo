import type { Vec2 } from "@/components/NodeUI/SocketGravity/SocketGravity.types";

export type ZoneTarget = { nodeId: string; handleId: string; home: Vec2 };
export type ZoneGesture = {
  id: number;
  from?: { nodeId: string; handleId: string; isSource: boolean };
  release?: { edgeId: string; side: "source" | "target" };
  tip: Vec2;
  target: ZoneTarget | null;
  phase: "drag" | "release" | "cancel";
};
