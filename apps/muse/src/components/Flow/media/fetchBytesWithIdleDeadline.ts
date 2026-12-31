/** The response and bytes read, or why the body stopped arriving. */
export type BytesReply =
  | { ok: true; response: Response; bytes: Uint8Array<ArrayBuffer> }
  | { ok: false; error: string };

type FetchBytesWithIdleDeadlineArgs = {
  fetchFn: (url: string, init?: RequestInit) => Promise<Response>;
  url: string;
  /** Sent with the request, such as the tab's person. */
  requestHeaders?: Record<string, string>;
  /** Longest wait for the headers, or between two body chunks. */
  idleMs: number;
  signal?: AbortSignal;
  /** Return a protected request's 401 without waiting for its body. */
  unauthorizedAtHeaders?: boolean;
};

function joinChunks(chunks: readonly Uint8Array[]): Uint8Array<ArrayBuffer> {
  const length = chunks.reduce((sum, chunk) => sum + chunk.byteLength, 0);
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

/**
 * Downloads a body chunk by chunk. The deadline restarts with the headers and
 * with every chunk, so a large file that keeps arriving is never cut off; one
 * that stops arriving for `idleMs` gives up and cancels the download.
 */
export async function fetchBytesWithIdleDeadline({
  fetchFn,
  url,
  requestHeaders,
  idleMs,
  signal,
  unauthorizedAtHeaders = false,
}: FetchBytesWithIdleDeadlineArgs): Promise<BytesReply> {
  const controller = new AbortController();
  const stalledError = `No data for ${idleMs / 1000} s`;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let stall: (error: string) => void = () => undefined;
  const stalled = new Promise<{ stalled: string }>((resolve) => {
    stall = (error) => resolve({ stalled: error });
  });
  const restart = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      controller.abort();
      stall(stalledError);
    }, idleMs);
  };
  const onAbort = () => {
    controller.abort();
    stall("Stopped");
  };
  if (signal?.aborted) {
    return { ok: false, error: "Stopped" };
  }
  signal?.addEventListener("abort", onAbort, { once: true });
  restart();

  try {
    const headers = await Promise.race([
      fetchFn(url, {
        signal: controller.signal,
        ...(requestHeaders === undefined ? {} : { headers: requestHeaders }),
      }).then(
        (response) => ({ response }),
        (cause: unknown) => ({
          stalled: cause instanceof Error ? cause.message : "Network error",
        })
      ),
      stalled,
    ]);
    if ("stalled" in headers) {
      return { ok: false, error: headers.stalled };
    }
    const { response } = headers;
    if (unauthorizedAtHeaders && response.status === 401) {
      controller.abort();
      return { ok: true, response, bytes: new Uint8Array(0) };
    }
    const body = response.body;
    if (body === null) {
      return { ok: true, response, bytes: new Uint8Array(0) };
    }
    const reader = body.getReader();
    const chunks: Uint8Array[] = [];
    while (true) {
      restart();
      const next = await Promise.race([
        reader.read().then(
          (chunk) => ({ chunk }),
          (cause: unknown) => ({
            stalled: cause instanceof Error ? cause.message : "Network error",
          })
        ),
        stalled,
      ]);
      if ("stalled" in next) {
        reader.cancel().catch(() => undefined);
        return { ok: false, error: next.stalled };
      }
      if (next.chunk.done) {
        return { ok: true, response, bytes: joinChunks(chunks) };
      }
      chunks.push(next.chunk.value);
    }
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", onAbort);
  }
}
