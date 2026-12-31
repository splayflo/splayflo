import { isRecord } from "@splayflo/flow";
import { PAGE_CONVENTIONS } from "@splayflo/wire";
import {
  PAGE_ID_REGEX,
  WEB_PAGE_DATA_KEY,
} from "@/components/Flow/webPage/constants";
import type { WebPageLive, WebPageRead } from "@/components/Flow/webPage/types";

/**
 * A Web Page's `data.page`: nothing stored is none; a version 1 record with
 * a page id and a well-formed or null `live` is a page; anything else is
 * unreadable, which the node never overwrites.
 */
export function readWebPageData(data: Record<string, unknown>): WebPageRead {
  const page = data[WEB_PAGE_DATA_KEY];
  if (page === undefined) {
    return { kind: "none" };
  }
  if (
    !(
      isRecord(page) &&
      page.version === 1 &&
      typeof page.pageId === "string" &&
      PAGE_ID_REGEX.test(page.pageId) &&
      "live" in page
    )
  ) {
    return { kind: "unreadable" };
  }
  if (page.live === null) {
    return {
      kind: "page",
      page: { version: 1, pageId: page.pageId, live: null },
    };
  }
  const live = readLive(page.live);
  return live === null
    ? { kind: "unreadable" }
    : { kind: "page", page: { version: 1, pageId: page.pageId, live } };
}

function readLive(value: unknown): WebPageLive | null {
  if (
    !(
      isRecord(value) &&
      typeof value.pictureHash === "string" &&
      typeof value.depthHash === "string" &&
      typeof value.publishedAt === "string"
    )
  ) {
    return null;
  }
  const convention = PAGE_CONVENTIONS.find((item) => item === value.convention);
  if (convention === undefined) {
    return null;
  }
  return {
    pictureHash: value.pictureHash,
    depthHash: value.depthHash,
    convention,
    publishedAt: value.publishedAt,
  };
}
