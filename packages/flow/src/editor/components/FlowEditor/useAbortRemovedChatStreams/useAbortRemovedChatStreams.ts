import { useStore as useNanoStore } from "@nanostores/react";
import { useStore } from "@xyflow/react";
import * as React from "react";
import {
  $flowChatStreams,
  abortFlowChatStream,
} from "@/stores/flowChatStreams";

/**
 * Aborts the reply of a chat whose node left the store, however it left: a
 * delete, an undo of its creation, another device's delete arriving by sync.
 * No stop mark, so nothing is stored and its message reads "No reply".
 */
export function useAbortRemovedChatStreams(): void {
  const streams = useNanoStore($flowChatStreams);
  // One string, so the selector compares by value.
  const gone = useStore((state) =>
    [...streams.keys()]
      .filter((nodeId) => !state.nodeLookup.has(nodeId))
      .join("\n")
  );
  React.useEffect(() => {
    for (const nodeId of gone === "" ? [] : gone.split("\n")) {
      abortFlowChatStream(nodeId);
    }
  }, [gone]);
}
