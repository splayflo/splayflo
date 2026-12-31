import { useStoreApi } from "@xyflow/react";
import { useLayoutEffect, useRef } from "react";

export function useBatchHandleBounds(nodeId: string, wide: boolean) {
  const store = useStoreApi();
  const batch = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const region = batch.current;
    const node = region?.closest(".react-flow__node");
    if (
      !(region && node instanceof HTMLDivElement && wide) ||
      typeof ResizeObserver === "undefined"
    ) {
      return;
    }

    let width = node.offsetWidth;
    let height = node.offsetHeight;
    let batchHeight = region.offsetHeight;
    const observer = new ResizeObserver(() => {
      const nextWidth = node.offsetWidth;
      const nextHeight = node.offsetHeight;
      const nextBatchHeight = region.offsetHeight;
      // The outputs follow the batch in the right column. React Flow measures
      // automatically when the card resizes, but the taller left column can
      // hold the card at the same height while those sockets are still moving.
      if (
        width === nextWidth &&
        height === nextHeight &&
        batchHeight !== nextBatchHeight
      ) {
        store
          .getState()
          .updateNodeInternals(
            new Map([[nodeId, { id: nodeId, nodeElement: node, force: true }]])
          );
      }
      width = nextWidth;
      height = nextHeight;
      batchHeight = nextBatchHeight;
    });
    observer.observe(region);
    return () => observer.disconnect();
  }, [nodeId, store, wide]);

  return batch;
}
