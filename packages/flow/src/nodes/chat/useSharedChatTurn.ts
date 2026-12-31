import { useEffect, useState } from "react";
import type { FlowChatMessage } from "@/chatHistory/types";
import type { ChatNodeConfig, SharedChatTurn } from "./types";

/** The open panel follows new History immediately and retries of existing
 * messages while mounted. The server independently checks every submission. */
export function useSharedChatTurn(
  read: ChatNodeConfig<string>["readSharedTurn"],
  canvasId: string,
  nodeId: string,
  history: readonly FlowChatMessage[]
) {
  const [snapshot, setSnapshot] = useState<{
    canvasId: string;
    nodeId: string;
    history: readonly FlowChatMessage[];
    turn: SharedChatTurn | null;
  }>();
  useEffect(() => {
    if (!read || history.length === 0) {
      return;
    }
    const fetchTurn = read;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    async function refresh() {
      let turn: SharedChatTurn | null = null;
      try {
        turn = await fetchTurn(canvasId, nodeId, controller.signal);
      } catch {
        // A disconnected tab can still use its normal local recovery controls.
      }
      if (!controller.signal.aborted) {
        setSnapshot({ canvasId, nodeId, history, turn });
        timer = setTimeout(refresh, turn?.state === "running" ? 1000 : 5000);
      }
    }
    refresh();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [read, canvasId, nodeId, history]);
  const current =
    snapshot?.history === history &&
    snapshot.canvasId === canvasId &&
    snapshot.nodeId === nodeId;
  return {
    shared: current ? snapshot.turn : null,
    checking: Boolean(read && history.length > 0 && !current),
  };
}
