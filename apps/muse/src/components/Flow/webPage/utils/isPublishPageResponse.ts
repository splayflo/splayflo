import { isRecord } from "@splayflo/flow";
import type { PublishPageResponse } from "@splayflo/wire";

/** The 200 answer to a page `PUT`: when the page went live. */
export function isPublishPageResponse(
  value: unknown
): value is PublishPageResponse {
  return isRecord(value) && typeof value.publishedAt === "string";
}
