import { SYNC_STREAM_INLINE_MAX_BYTES } from "@splayflo/sync";
import type { Person } from "@/core/auth/types";
import type { SyncDeps } from "@/domains/muse/sync/types";
import { JOB_EVENTS_PING_MS, PING_LINE } from "./constants";
import type { EventHub } from "./createEventHub";
import { encodeGenerationEvent } from "./encodeGenerationEvent";
import { encodeOpenEvent } from "./encodeOpenEvent";
import { encodeSyncEvent } from "./encodeSyncEvent";

const encoder = new TextEncoder();

/**
 * One tab's event stream. It registers with the hub and writes `open`, naming
 * the server's world and sync store id, in the same tick, so no ring between
 * the two is lost; then a keep-alive line every `pingMs`, one `job` doorbell
 * per ring, and one sync event (`update`, `changed`, `deleted`, `removed`)
 * per change to the person's documents. It ends when the client leaves (abort
 * or cancel) or the hub closes, exactly once.
 */
export function encodeJobEvents(args: {
  hub: EventHub;
  person: Person;
  open: Pick<SyncDeps, "world" | "storeId" | "generation">;
  signal: AbortSignal;
  pingMs?: number;
  now?: () => number;
  onEnd: (
    reason: "client" | "server",
    jobEvents: number,
    durationMs: number
  ) => void;
}): ReadableStream<Uint8Array> {
  const now = args.now ?? (() => performance.now());
  const startedAt = now();
  let open = true;
  let jobEvents = 0;
  let ping: ReturnType<typeof setInterval> | undefined;
  let unregister: (() => void) | null = null;

  const end = (reason: "client" | "server"): boolean => {
    if (!open) {
      return false;
    }
    open = false;
    clearInterval(ping);
    unregister?.();
    args.signal.removeEventListener("abort", onAbort);
    args.onEnd(reason, jobEvents, Math.round(now() - startedAt));
    return true;
  };
  const onAbort = (): void => {
    end("client");
  };

  return new ReadableStream<Uint8Array>(
    {
      start(controller) {
        const drop = () => {
          if (end("server")) {
            controller.error(new Error("Muse observer must reconnect"));
          }
        };
        const write = (text: string, largeSyncFrame = false): void => {
          if (!open) {
            return;
          }
          try {
            const bytes = encoder.encode(text);
            const desired = controller.desiredSize;
            if (
              desired !== null &&
              bytes.byteLength > desired &&
              !(largeSyncFrame && desired === SYNC_STREAM_INLINE_MAX_BYTES)
            ) {
              drop();
              return;
            }
            controller.enqueue(bytes);
          } catch {
            // The runtime refused the write: the stream is gone. Ending it here
            // clears the ping timer, whose next write would otherwise throw
            // from the timer's callback and end the process.
            end("client");
          }
        };
        unregister = args.hub.add({
          person: args.person,
          send: (jobId) => {
            jobEvents += 1;
            write(`event: job\ndata: ${JSON.stringify({ jobId })}\n\n`);
          },
          sync: (event) => {
            write(encodeSyncEvent(event), true);
          },
          agentActivity(event) {
            if (event.storeId === args.open.storeId) {
              write(
                `event: agent_activity\ndata: ${JSON.stringify(event)}\n\n`
              );
            }
          },
          generation(event) {
            const text = encodeGenerationEvent(event);
            if (text === null) {
              drop();
            } else {
              write(text);
            }
          },
          // The hub calls this on shutdown with no guard of its own, so it must
          // not throw: a stream the client already left is not closed twice,
          // and a close the runtime got to first is not an error.
          close: () => {
            if (!end("server")) {
              return;
            }
            try {
              controller.close();
            } catch {
              // The runtime closed the stream first; there is nothing left to end.
            }
          },
        });
        if (unregister === null) {
          open = false;
          controller.close();
          return;
        }
        write(encodeOpenEvent(args.open));
        if (!open) {
          return;
        }
        ping = setInterval(
          () => write(PING_LINE),
          args.pingMs ?? JOB_EVENTS_PING_MS
        );
        if (args.signal.aborted) {
          end("client");
          return;
        }
        args.signal.addEventListener("abort", onAbort, { once: true });
      },
      cancel() {
        end("client");
      },
    },
    {
      highWaterMark: SYNC_STREAM_INLINE_MAX_BYTES,
      size: (chunk) => chunk?.byteLength ?? 0,
    }
  );
}
