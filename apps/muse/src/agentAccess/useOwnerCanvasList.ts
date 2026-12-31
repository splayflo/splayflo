import { parseDocId } from "@splayflo/sync";
import { useCallback, useEffect, useRef, useState } from "react";
import { museEventStream } from "@/events/museEventStream";
import type { AgentOutcome } from "./types";

/** Re-read on activation, reconnect, or a scoped notification. */
export function useOwnerCanvasList<T>({
  canvasId,
  active,
  read,
  onResult,
}: {
  canvasId: string;
  active: boolean;
  read: (signal: AbortSignal) => Promise<AgentOutcome<T>>;
  onResult?: (answer: AgentOutcome<T>) => void;
}) {
  const [result, setResult] = useState<AgentOutcome<T> | null>(null);
  const requestRefresh = useRef<(() => void) | null>(null);
  const refresh = useCallback(() => requestRefresh.current?.(), []);
  useEffect(() => {
    if (!active) {
      return;
    }
    const lifetime = new AbortController();
    let running = false;
    let queued = false;
    const pull = async () => {
      if (running) {
        queued = true;
        return;
      }
      running = true;
      try {
        do {
          queued = false;
          // A notification during a read asks for a fresh read without
          // discarding this snapshot, which may establish the activity baseline.
          const answer = await read(lifetime.signal).catch(
            (): AgentOutcome<T> => ({ kind: "ambiguous" })
          );
          if (!lifetime.signal.aborted) {
            setResult(answer);
            onResult?.(answer);
          }
        } while (queued && !lifetime.signal.aborted);
      } finally {
        running = false;
      }
    };
    requestRefresh.current = pull;
    pull();
    const stop = museEventStream.listen((event) => {
      if (event.type === "open") {
        pull();
        return;
      }
      if (event.type === "lost") {
        return;
      }
      const doc = parseDocId(event.docId);
      if (doc !== null && doc.kind !== "list" && doc.canvasId === canvasId) {
        pull();
      }
    });
    const refocus = () => {
      if (document.visibilityState === "visible") {
        pull();
      }
    };
    document.addEventListener("visibilitychange", refocus);
    return () => {
      requestRefresh.current = null;
      lifetime.abort();
      stop();
      document.removeEventListener("visibilitychange", refocus);
    };
  }, [active, canvasId, onResult, read]);
  return { result, refresh };
}
