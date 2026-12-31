import * as React from "react";
import type { CanvasLease } from "./types";

const CanvasLeaseContext = React.createContext<CanvasLease | null>(null);

/** Hands the open canvas's lease to everything inside the editor. */
export function CanvasLeaseProvider({
  lease,
  children,
}: {
  lease: CanvasLease;
  children: React.ReactNode;
}) {
  return (
    <CanvasLeaseContext.Provider value={lease}>
      {children}
    </CanvasLeaseContext.Provider>
  );
}

export function useCanvasLease(): CanvasLease {
  const lease = React.useContext(CanvasLeaseContext);
  if (lease === null) {
    throw new Error("useCanvasLease must be used inside <CanvasLeaseProvider>");
  }
  return lease;
}

/**
 * The open canvas's lease, or null for code that also runs outside an editor
 * (Storybook, a node rendered on its own in a test).
 */
export function useOptionalCanvasLease(): CanvasLease | null {
  return React.useContext(CanvasLeaseContext);
}
