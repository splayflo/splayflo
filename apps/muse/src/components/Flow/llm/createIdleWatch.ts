import { CONNECTION_LOST_ERROR } from "@/components/Flow/media/constants";

export type IdleWatch = {
  /** Aborts once `idleMs` passes in silence. Hand it to `fetch`. */
  signal: AbortSignal;
  /**
   * Passes the response body through. Every chunk restarts the countdown, a
   * server keep-alive line like any other, so an answer that keeps arriving
   * is never cut off. When the countdown runs out, the body fails with
   * "Connection lost".
   */
  watch(body: ReadableStream<Uint8Array>): ReadableStream<Uint8Array>;
  /** Ends the countdown for a request that settled some other way. */
  stop(): void;
};

/**
 * One countdown for a streamed request. It starts when it is created, so it
 * also covers the upload and the wait for the response headers.
 */
export function createIdleWatch(idleMs: number): IdleWatch {
  const lost = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const stop = () => {
    clearTimeout(timer);
  };
  const restart = () => {
    stop();
    timer = setTimeout(() => lost.abort(), idleMs);
  };
  restart();

  return {
    signal: lost.signal,
    stop,
    watch(body) {
      const reader = body.getReader();
      return new ReadableStream<Uint8Array>({
        start(controller) {
          const fail = () => {
            controller.error(new Error(CONNECTION_LOST_ERROR));
          };
          if (lost.signal.aborted) {
            fail();
            return;
          }
          lost.signal.addEventListener("abort", fail, { once: true });
        },
        async pull(controller) {
          try {
            const { value, done } = await reader.read();
            if (lost.signal.aborted) {
              // `fail` has already ended this stream with "Connection lost".
              return;
            }
            if (done) {
              stop();
              controller.close();
              return;
            }
            restart();
            controller.enqueue(value);
          } catch (error) {
            stop();
            // Aborting the request errors the body too; the stream already
            // carries "Connection lost", which is the error the run must show.
            if (!lost.signal.aborted) {
              throw error;
            }
          }
        },
        cancel(reason) {
          stop();
          return reader.cancel(reason);
        },
      });
    },
  };
}
