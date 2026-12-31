import type { ViewerPayloadResolution } from "./resolveViewerPayloadResolution";

/**
 * Returns the previous resolution when the freshly computed one carries an
 * identical sync payload, so an unrelated upstream node-data edit does not
 * hand the viewer a new object to render.
 */
export function stabilizeViewerResolution(
  previous: ViewerPayloadResolution | null,
  next: ViewerPayloadResolution
): ViewerPayloadResolution {
  if (
    previous?.kind === "sync" &&
    next.kind === "sync" &&
    Object.is(previous.value, next.value)
  ) {
    return previous;
  }
  return next;
}
