import type { Connection } from "@xyflow/react";
import { futureEdgeId } from "@/components/NodeUI/FlowEdge/futureEdgeId";
import { $socketZoneGesture, $socketZoneSettling } from "./state";

export function finishSocketZone(
  connected: boolean,
  connection?: Connection
): void {
  const gesture = $socketZoneGesture.get();
  if (gesture?.phase !== "drag") {
    return;
  }
  const release =
    connected && connection && gesture.target
      ? ({
          edgeId: futureEdgeId(connection),
          side:
            gesture.target.nodeId === connection.source ? "source" : "target",
        } satisfies { edgeId: string; side: "source" | "target" })
      : undefined;
  if (release) {
    $socketZoneSettling.set({
      ...$socketZoneSettling.get(),
      [release.edgeId]: { side: release.side, point: gesture.tip },
    });
  }
  $socketZoneGesture.set({
    ...gesture,
    release,
    phase: connected ? "release" : "cancel",
  });
}
