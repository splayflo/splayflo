import type { NodeState } from "@splayflo/uikit";
import * as React from "react";
import { clearNodeState, publishNodeState } from "../../stores/flowNodeStates";

export function usePublishNodeState(nodeId: string, state: NodeState): void {
  React.useEffect(() => {
    publishNodeState(nodeId, state);
  }, [nodeId, state]);

  React.useEffect(() => {
    return () => {
      clearNodeState(nodeId);
    };
  }, [nodeId]);
}
