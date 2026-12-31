import * as React from "react";
import { STALE_RELOAD_FAILED_MESSAGE } from "@/editor/constants";
import { useFlowStorage } from "@/storage/FlowStorageContext";
import type { CanvasLease } from "@/storage/types";

type UseEditorLeaseArgs = {
  canvasId: string;
  /** The fingerprint the editor mounted with; read once, when the lease is taken. */
  fingerprint: string;
  /** Runs once per lease that turns stale; the route reloads the canvas. */
  onStale?: () => void | Promise<void>;
  /** Shows a reload that failed. */
  notify?: (message: string) => void;
};

/**
 * Takes the editor's lease on its canvas in a passive effect, never during
 * render, and releases it in that effect's cleanup. Only a new canvas id
 * takes a new lease: the fingerprint is read through a ref, so a loader
 * re-run never re-leases (the route remounts the editor for that). Returns
 * null until the lease for this canvas exists.
 *
 * The effect that takes a lease also watches it, and only it. A lease turns
 * `stale` once, and every re-run of the effect (StrictMode, Fast Refresh)
 * takes a new lease, so `onStale` runs once per lease without a guard. A
 * reload that throws or rejects is logged and shown through `notify`.
 */
export function useEditorLease({
  canvasId,
  fingerprint,
  onStale,
  notify,
}: UseEditorLeaseArgs): CanvasLease | null {
  const storage = useFlowStorage();
  const fingerprintRef = React.useRef(fingerprint);
  fingerprintRef.current = fingerprint;
  const onStaleRef = React.useRef(onStale);
  onStaleRef.current = onStale;
  const notifyRef = React.useRef(notify);
  notifyRef.current = notify;
  const [lease, setLease] = React.useState<CanvasLease | null>(null);

  // `storage` is one object per app; the canvas id is the real dependency.
  React.useEffect(() => {
    const next = storage.canvases.lease(canvasId, fingerprintRef.current);
    setLease(next);
    const report = (error: unknown) => {
      console.error("flow: the stale canvas could not be reloaded", error);
      notifyRef.current?.(STALE_RELOAD_FAILED_MESSAGE);
    };
    const unbind = next.status.subscribe((status) => {
      if (status !== "stale") {
        return;
      }
      try {
        Promise.resolve(onStaleRef.current?.()).catch(report);
      } catch (error) {
        report(error);
      }
    });
    return () => {
      unbind();
      next.release();
      setLease((current) => (current === next ? null : current));
    };
  }, [canvasId, storage]);

  return lease !== null && lease.canvasId === canvasId ? lease : null;
}
