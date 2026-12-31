import * as React from "react";
import { useOptionalCanvasLease } from "@/storage/CanvasLeaseContext";
import type { HistoryKind, HistoryRecordOf, Read } from "@/storage/types";
import { useLeaseSettled } from "@/storage/useLeaseSettled";

/** Loads the stored record without applying its selection to the graph. */
export function useSavedNodeHistory<K extends HistoryKind>(
  kind: K,
  nodeId: string
): Read<HistoryRecordOf<K>> | null {
  const lease = useOptionalCanvasLease();
  const settled = useLeaseSettled();
  const [result, setResult] = React.useState<Read<HistoryRecordOf<K>> | null>(
    null
  );
  React.useEffect(() => {
    if (!(lease && settled)) {
      return;
    }
    let active = true;
    lease.histories
      .hydrate(kind, nodeId)
      .then((read) => {
        if (active) {
          setResult(read);
        }
      })
      .catch(() => {
        if (active) {
          setResult({ kind: "unreadable", reason: "Could not load history." });
        }
      });
    return () => {
      active = false;
    };
  }, [kind, lease, nodeId, settled]);
  return result;
}
