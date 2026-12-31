import * as React from "react";
import { CANVAS_UPDATING } from "@/editor/createLeavePreparation";
import { useFlowLeavePreparation } from "@/editor/FlowPersistenceContext";
import {
  type NodeRunner,
  registerNodeRunner,
  unregisterNodeRunner,
} from "../../stores/flowNodeRunners";

export function useRegisterNodeRunner(
  nodeId: string,
  runner: NodeRunner
): void {
  const preparation = useFlowLeavePreparation();
  React.useLayoutEffect(() => {
    registerNodeRunner(
      nodeId,
      preparation === null
        ? runner
        : async () => {
            if (preparation.isBlocked()) {
              return { ok: false, error: CANVAS_UPDATING };
            }
            return runner();
          }
    );
    return () => {
      unregisterNodeRunner(nodeId);
    };
  }, [nodeId, preparation, runner]);
}
