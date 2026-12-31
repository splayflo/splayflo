import type { CatalogFetch } from "@/core/llm/types";
import { describeFetchError } from "./describeFetchError";
import type { FalLog } from "./types";

/**
 * Logs every fal HTTP call with its duration and sizes, and every thrown
 * transport error with its name and code. The duration of a streamed reply
 * covers the time to its headers.
 */
export function createLoggedFalFetch(
  fetchFn: CatalogFetch,
  log: FalLog
): CatalogFetch {
  return async (input, init) => {
    const method = init?.method ?? "GET";
    const url = input instanceof Request ? input.url : String(input);
    const requestBytes =
      typeof init?.body === "string" ? init.body.length : undefined;
    const startedAt = process.hrtime.bigint();
    let response: Response;
    try {
      response = await fetchFn(input, init);
    } catch (cause) {
      log({
        level: "ERROR",
        method,
        url,
        message: "call threw",
        startedAt,
        status: 0,
        context: {
          ...(requestBytes === undefined ? {} : { requestBytes }),
          ...describeFetchError(cause),
        },
      });
      throw cause;
    }
    const responseBytes = response.headers.get("content-length");
    log({
      level: response.ok ? "INFO" : "WARNING",
      method,
      url,
      message: "call",
      startedAt,
      status: response.status,
      context: {
        ...(requestBytes === undefined ? {} : { requestBytes }),
        ...(responseBytes === null
          ? {}
          : { responseBytes: Number(responseBytes) }),
      },
    });
    return response;
  };
}
