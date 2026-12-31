import type { NodeSocketState } from "@splayflo/uikit";

/**
 * Map a row's run/wire status to the transient socket state that drives motion.
 *
 * Scope (this pass): only `active` and `wired` are produced — `pending`/`error`
 * are reserved. Running wins over wired: a socket on a running node blooms even
 * if it also carries a wire.
 */
export function socketStateForRow({
  isRunning,
  isWired,
}: {
  isRunning: boolean;
  isWired: boolean;
}): NodeSocketState {
  if (isRunning) {
    return "active";
  }
  if (isWired) {
    return "wired";
  }
  return "idle";
}
