import { atom } from "nanostores";

/**
 * The canvases this tab has closed in place to delete them. A canvas's
 * editor renders nothing while its id is here: it unmounts, which saves its
 * last edit, and releases its lease, so the canvas's session can close and
 * the canvas can be removed with nothing opened in its place. A removed
 * canvas stays here, since its id is never used again; a cancelled delete
 * reopens it.
 */
export const $flowClosedCanvases = atom<ReadonlySet<string>>(new Set());

export function closeFlowCanvas(canvasId: string): void {
  const closed = $flowClosedCanvases.get();
  if (!closed.has(canvasId)) {
    $flowClosedCanvases.set(new Set([...closed, canvasId]));
  }
}

export function reopenFlowCanvas(canvasId: string): void {
  const closed = $flowClosedCanvases.get();
  if (closed.has(canvasId)) {
    const next = new Set(closed);
    next.delete(canvasId);
    $flowClosedCanvases.set(next);
  }
}
