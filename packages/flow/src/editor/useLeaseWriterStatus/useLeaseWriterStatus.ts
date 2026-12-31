import { useStore } from "@nanostores/react";
import type { CanvasWriterStatus } from "@/editor/FlowPersistenceContext";
import { useCanvasLease } from "@/storage/CanvasLeaseContext";

/**
 * The editor's writer status, read from its lease: "owner" only while the
 * lease is owner. Opening, reader and stale all read "reader", so nothing
 * that edits or saves runs before the lock answered or once the copy went
 * stale. Without Web Locks the lease is owner, so there is no "unsupported".
 */
export function useLeaseWriterStatus(): CanvasWriterStatus {
  const lease = useCanvasLease();
  const status = useStore(lease.status);
  return status === "owner" ? "owner" : "reader";
}
