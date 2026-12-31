import { useStore } from "@nanostores/react";
import { atom, type ReadableAtom } from "nanostores";
import { useOptionalCanvasLease } from "./CanvasLeaseContext";
import type { LeaseStatus } from "./types";

/** What a hook reads when no editor provides a lease (Storybook, isolated node tests). */
const NO_LEASE: ReadableAtom<LeaseStatus | "none"> = atom<LeaseStatus | "none">(
  "none"
);

/** The editor's lease status, or "none" outside an editor. */
export function useLeaseStatus(): LeaseStatus | "none" {
  const lease = useOptionalCanvasLease();
  return useStore(lease === null ? NO_LEASE : lease.status);
}
