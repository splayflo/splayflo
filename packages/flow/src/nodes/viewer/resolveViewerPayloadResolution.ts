export type ViewerPayloadResolution =
  | { kind: "sync"; value: unknown | undefined }
  | { kind: "async"; promise: Promise<unknown | undefined> }
  | { kind: "deferred"; load: (signal: AbortSignal) => Promise<unknown> };

function isPromiseLike(
  value: unknown
): value is PromiseLike<unknown | undefined> {
  return (
    typeof value === "object" &&
    value !== null &&
    "then" in value &&
    typeof value.then === "function"
  );
}

export function resolveViewerPayloadResolution(
  value: unknown | undefined | Promise<unknown | undefined>
): ViewerPayloadResolution {
  return isPromiseLike(value)
    ? { kind: "async", promise: Promise.resolve(value) }
    : { kind: "sync", value };
}
