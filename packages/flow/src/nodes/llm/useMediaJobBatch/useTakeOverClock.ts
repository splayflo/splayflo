import * as React from "react";
import {
  TAKE_OVER_AFTER_MS,
  TAKE_OVER_TICK_MS,
} from "@/nodes/llm/video/constants";
import type { SyncHandle } from "@/storage/synced/types";

/** What the take-over clock watches: another device's batch, as its driver last wrote it. */
export type TakeOverWatch = {
  batchId: string;
  deviceId: string | undefined;
  drivenAt: number | undefined;
};

/**
 * Whether Take over is due (sync spec §10): this device has seen `watched`
 * keep its batch, driver and `drivenAt` for `TAKE_OVER_AFTER_MS` of its own
 * clock, counting only time while `sync`'s stream was caught up (open, and
 * not lost since its catch-up), so two devices' clocks are never compared.
 * Any change to the three starts the wait again; so does a remount. The time
 * is counted in ticks of at most `TAKE_OVER_TICK_MS`, each counting no more
 * than its own length: a device that slept counts at most one tick of the
 * sleep, though its stream reads caught up until it notices the loss. With
 * no stream (the local kind, `sync` null) or nothing watched, it is never
 * due. `now` is the clock (`Date.now` when undefined).
 */
export function useTakeOverClock(
  watched: TakeOverWatch | null,
  sync: SyncHandle | null,
  now: (() => number) | undefined
): boolean {
  const key =
    watched === null
      ? null
      : JSON.stringify([
          watched.batchId,
          watched.deviceId ?? null,
          watched.drivenAt ?? null,
        ]);
  const [dueFor, setDueFor] = React.useState<string | null>(null);
  const nowRef = React.useRef(now);
  nowRef.current = now;

  React.useEffect(() => {
    if (key === null || sync === null) {
      return;
    }
    const clock = () =>
      nowRef.current === undefined ? Date.now() : nowRef.current();
    let quiet = 0;
    let tick: {
      from: number;
      length: number;
      timer: ReturnType<typeof setTimeout>;
    } | null = null;
    // Ends the tick under way, counting at most its own length.
    const count = () => {
      if (tick === null) {
        return;
      }
      clearTimeout(tick.timer);
      quiet += Math.min(Math.max(0, clock() - tick.from), tick.length);
      tick = null;
      if (quiet >= TAKE_OVER_AFTER_MS) {
        setDueFor(key);
      }
    };
    const start = () => {
      const length = Math.min(TAKE_OVER_TICK_MS, TAKE_OVER_AFTER_MS - quiet);
      tick = {
        from: clock(),
        length,
        timer: setTimeout(() => {
          count();
          if (quiet < TAKE_OVER_AFTER_MS) {
            start();
          }
        }, length),
      };
    };
    const unsubscribe = sync.$status.subscribe((status) => {
      if (!status.caughtUp) {
        count();
        return;
      }
      if (tick === null && quiet < TAKE_OVER_AFTER_MS) {
        start();
      }
    });
    return () => {
      unsubscribe();
      if (tick !== null) {
        clearTimeout(tick.timer);
      }
    };
  }, [key, sync]);

  return key !== null && dueFor === key;
}
