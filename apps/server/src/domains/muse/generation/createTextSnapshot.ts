import type {
  GenerationTextEvent,
  GenerationTextSnapshot,
} from "@splayflo/wire";

export const TEXT_COALESCE_MS = 100;
export const TEXT_DELTA_MAX_BYTES = 16 * 1024;
export const TEXT_RUN_MAX_BYTES = 4 * 1024 * 1024;
const ACTIVE_TEXT_MAX_BYTES = 64 * 1024 * 1024;

type Channel = GenerationTextEvent["channel"];
type TextIdentity = Pick<GenerationTextSnapshot, "batchId" | "runId">;
type TextPublisher = (personId: string, event: GenerationTextEvent) => void;

/** Only emitted prefixes belong to a snapshot's sequence. Pending bytes
 * arrive as later deltas without making a joining observer flush the stream. */
export function createTextSnapshot(publish: TextPublisher) {
  const epoch = crypto.randomUUID();
  const active = new Map<
    string,
    { personId: string; view: GenerationTextSnapshot }
  >();
  let reservedBytes = 0;

  return {
    epoch,
    read(personId: string, identity: TextIdentity) {
      const entry = active.get(identity.runId);
      return entry?.personId === personId &&
        entry.view.batchId === identity.batchId
        ? { ...entry.view }
        : null;
    },
    begin(personId: string, identity: TextIdentity) {
      if (active.has(identity.runId)) {
        throw new Error("Text snapshot already active");
      }
      const view: GenerationTextSnapshot = {
        ...identity,
        epoch,
        sequence: 0,
        execution: "executing",
        text: "",
        reasoning: "",
      };
      active.set(identity.runId, { personId, view });
      let timer: ReturnType<typeof setTimeout> | undefined;
      const pending = { text: "", reasoning: "" };
      let pendingBytes = 0;
      let runBytes = 0;
      let closed = false;

      function flush() {
        clearTimeout(timer);
        timer = undefined;
        for (const channel of ["text", "reasoning"] satisfies Channel[]) {
          const delta = pending[channel];
          if (!delta) {
            continue;
          }
          pending[channel] = "";
          const offset = view[channel].length;
          view[channel] += delta;
          view.sequence += 1;
          publish(personId, {
            ...identity,
            epoch,
            sequence: view.sequence,
            channel,
            offset,
            delta,
          });
        }
        pendingBytes = 0;
      }

      function queue(channel: Channel, delta: string, bytes: number) {
        if (pendingBytes + bytes > TEXT_DELTA_MAX_BYTES) {
          flush();
        }
        pending[channel] += delta;
        pendingBytes += bytes;
        if (pendingBytes === TEXT_DELTA_MAX_BYTES) {
          flush();
        } else {
          timer ??= setTimeout(flush, TEXT_COALESCE_MS);
        }
      }

      return {
        flush() {
          if (!closed) {
            flush();
          }
        },
        append(channel: Channel, delta: string): boolean {
          const bytes = Buffer.byteLength(delta);
          if (
            closed ||
            runBytes + bytes > TEXT_RUN_MAX_BYTES ||
            reservedBytes + bytes > ACTIVE_TEXT_MAX_BYTES
          ) {
            return false;
          }
          if (!delta) {
            return true;
          }
          runBytes += bytes;
          reservedBytes += bytes;
          if (bytes <= TEXT_DELTA_MAX_BYTES) {
            queue(channel, delta, bytes);
          } else {
            // Split at Unicode code points and keep offsets in UTF-16 units,
            // matching the strings that observers append in JavaScript.
            let fragment = "";
            let fragmentBytes = 0;
            for (const character of delta) {
              const size = Buffer.byteLength(character);
              if (fragmentBytes + size > TEXT_DELTA_MAX_BYTES) {
                queue(channel, fragment, fragmentBytes);
                fragment = "";
                fragmentBytes = 0;
              }
              fragment += character;
              fragmentBytes += size;
            }
            if (fragment) {
              queue(channel, fragment, fragmentBytes);
            }
          }
          return true;
        },
        close(flushPending: boolean) {
          if (closed) {
            return;
          }
          closed = true;
          try {
            if (flushPending) {
              flush();
            }
          } finally {
            clearTimeout(timer);
            active.delete(identity.runId);
            reservedBytes -= runBytes;
            pending.text = "";
            pending.reasoning = "";
            view.text = "";
            view.reasoning = "";
          }
        },
      };
    },
  };
}

export type TextSnapshots = ReturnType<typeof createTextSnapshot>;
