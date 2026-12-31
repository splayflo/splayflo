// packages/flow/src/storage/useLeaseSettled.ts
import { useLeaseStatus } from "./useLeaseStatus";

/**
 * Whether the editor's lease has left `opening`. Hooks that read storage
 * when they mount wait for it, so a normal open reads once, with the status
 * it will keep. Without a lease there is nothing to wait for.
 */
export function useLeaseSettled(): boolean {
  return useLeaseStatus() !== "opening";
}
