import type { CanvasLease } from "@/storage/types";

export type FlowLeavePreparation = {
  readonly canvasId: string;
  /** Use a bounded attempt signal. Success holds the editor until abort or lease loss. */
  prepare: (signal: AbortSignal) => Promise<void>;
  /** Checks the captured lease after a successful prepare. Call prepare to retry. */
  isCurrent: () => boolean;
};

export type FinishCanvasActivity = (failure?: Error) => void;

export const CANVAS_UPDATING = "Wait for the canvas update or cancel it.";

type Attempt = {
  end: (reason?: unknown) => void;
  failure?: Error;
};

/** One mounted editor owns its draft savers, transient work, and input fence. */
export function createLeavePreparation(
  lease: CanvasLease,
  flush: (signal: AbortSignal, writer: boolean) => Promise<void>
) {
  const drafts = new Set<(signal: AbortSignal) => Promise<void>>();
  const work = new Map<Promise<void>, string>();
  const listeners = new Set<() => void>();
  let mounted = false;
  let closed = false;
  let heldWriter = lease.status.get() === "owner";
  let attempt: Attempt | null = null;
  let interrupted = false;

  const isCurrent = () => {
    const status = lease.status.get();
    return (
      mounted &&
      !interrupted &&
      (status === "owner" || (status === "reader" && !heldWriter))
    );
  };

  const prepare = async (signal: AbortSignal) => {
    signal.throwIfAborted();
    if (!mounted || attempt !== null) {
      throw new Error(
        "This canvas is already preparing or has closed. Try again."
      );
    }
    const status = lease.status.get();
    if (status === "reader" && heldWriter) {
      throw new Error(
        "This canvas lost editing access. Recover the writer before updating."
      );
    }
    if (status !== "owner" && status !== "reader") {
      throw new Error(
        "Wait for this canvas to finish opening, then try again."
      );
    }

    const controller = new AbortController();
    const wait = Promise.withResolvers<never>();
    let pending = "the canvas";
    const current: Attempt = {
      end: (reason) => {
        if (attempt !== current) {
          return;
        }
        attempt = null;
        interrupted = true;
        unlisten();
        signal.removeEventListener("abort", abort);
        controller.abort(reason);
        wait.reject(controller.signal.reason);
        for (const listener of listeners) {
          listener();
        }
      },
    };
    const abort = () =>
      current.end(
        signal.reason instanceof DOMException &&
          signal.reason.name === "TimeoutError"
          ? new Error(
              `Still waiting for ${pending}. Let it finish, then try again.`
            )
          : signal.reason
      );
    const unlisten = lease.status.listen((next) => {
      if (next !== status) {
        current.end(
          new Error(
            "This canvas changed access while saving. Try again once it opens."
          )
        );
      }
    });
    interrupted = false;
    attempt = current;
    signal.addEventListener("abort", abort, { once: true });
    for (const listener of listeners) {
      listener();
    }

    const check = () => {
      controller.signal.throwIfAborted();
      if (current.failure !== undefined) {
        throw current.failure;
      }
    };
    const drain = async () => {
      while (work.size > 0) {
        check();
        pending = Array.from(new Set(work.values())).join(", ");
        await Promise.all(work.keys());
      }
      check();
    };

    try {
      await Promise.race([
        wait.promise,
        (async () => {
          await drain();
          check();
          if (status === "owner") {
            pending = "editor drafts to save";
            await Promise.all(
              Array.from(drafts, (save) => save(controller.signal))
            );
            await drain();
          }
          pending = "the last local write";
          await flush(controller.signal, status === "owner");
          check();
        })(),
      ]);
    } catch (error) {
      current.end(error);
      throw error;
    }
  };

  return {
    handle: {
      canvasId: lease.canvasId,
      prepare,
      isCurrent,
    } satisfies FlowLeavePreparation,
    mount() {
      mounted = true;
      closed = false;
      interrupted = false;
      heldWriter ||= lease.status.get() === "owner";
      const unlisten = lease.status.listen((status) => {
        heldWriter ||= status === "owner";
      });
      return () => {
        mounted = false;
        closed = true;
        unlisten();
        attempt?.end(new Error("This canvas closed while saving."));
      };
    },
    isBlocked: () => attempt !== null,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    registerDraft(save: (signal: AbortSignal) => Promise<void>) {
      drafts.add(save);
      return () => {
        drafts.delete(save);
      };
    },
    begin(label: string): FinishCanvasActivity | null {
      if (closed || attempt !== null || lease.status.get() !== "owner") {
        return null;
      }
      const done = Promise.withResolvers<void>();
      work.set(done.promise, label);
      return (failure) => {
        if (!work.delete(done.promise)) {
          return;
        }
        if (failure !== undefined && attempt !== null) {
          attempt.failure ??= failure;
        }
        done.resolve();
      };
    },
  };
}
