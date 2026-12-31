import type { MediaRef } from "@splayflo/flow";

/**
 * The value shape ViewerNode renders for a stored asset. A model file is never
 * shown as media: it has no viewer value.
 */
export function museMediaRefToViewerValue(
  ref: MediaRef,
  src: string,
  poster?: string
): unknown {
  if (ref.kind === "model") {
    return undefined;
  }
  if (ref.kind === "image") {
    return {
      kind: ref.kind,
      src,
      mime: ref.mime,
      name: ref.name,
      width: ref.width,
      height: ref.height,
      size: ref.size,
    };
  }
  if (ref.kind === "audio") {
    return {
      kind: ref.kind,
      src,
      mime: ref.mime,
      name: ref.name,
      durationMs: ref.durationMs,
      size: ref.size,
    };
  }
  return {
    kind: ref.kind,
    src,
    ...(poster === undefined ? {} : { poster }),
    mime: ref.mime,
    name: ref.name,
    width: ref.width,
    height: ref.height,
    durationMs: ref.durationMs,
    size: ref.size,
  };
}
