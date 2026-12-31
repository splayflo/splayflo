import type { SyncHandle } from "@splayflo/flow";
import { USE_THIS_SERVER_FAILED_TEXT } from "./constants";

/**
 * "Use this server" (sync spec §1): the copy takes the server's world and
 * resets into it. A switch that fails is logged and said with `say`; once
 * it lands, the status's world is `ok` and the notice goes by itself.
 */
export function switchToServerWorld(
  sync: Pick<SyncHandle, "useServerWorld">,
  say: (text: string) => void
): void {
  sync.useServerWorld().catch((error: unknown) => {
    console.warn("muse: Use this server failed", error);
    say(USE_THIS_SERVER_FAILED_TEXT);
  });
}
