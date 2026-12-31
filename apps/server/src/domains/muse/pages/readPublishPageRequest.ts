import { isCanvasId } from "@splayflo/sync";
import {
  PAGE_CONVENTIONS,
  PAGE_NAME_MAX_CHARS,
  type PublishPageRequest,
} from "@splayflo/wire";
import { isMediaHash } from "@/domains/muse/media/isMediaHash";
import { isRecord, isString } from "@/types/typeguards";

/**
 * A publish body read by hand, so a bad one is the route's single 400 and
 * never Elysia's 422: two media hashes, a known convention, a name of 1 to
 * `PAGE_NAME_MAX_CHARS` characters and a canvas id a document can have. Only
 * the five fields are kept. Anything else is undefined.
 */
export function readPublishPageRequest(
  body: unknown
): PublishPageRequest | undefined {
  if (!isRecord(body)) {
    return;
  }
  const { pictureHash, depthHash, convention, name, canvasId } = body;
  if (
    !(
      isString(pictureHash) &&
      isMediaHash(pictureHash) &&
      isString(depthHash) &&
      isMediaHash(depthHash) &&
      isString(name) &&
      name.length > 0 &&
      name.length <= PAGE_NAME_MAX_CHARS &&
      isString(canvasId) &&
      isCanvasId(canvasId)
    )
  ) {
    return;
  }
  const known = PAGE_CONVENTIONS.find((value) => value === convention);
  if (known === undefined) {
    return;
  }
  return { pictureHash, depthHash, convention: known, name, canvasId };
}
