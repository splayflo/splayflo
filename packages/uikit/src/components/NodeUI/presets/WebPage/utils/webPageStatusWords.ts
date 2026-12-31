import { WEB_PAGE_WORDS } from "@/components/NodeUI/presets/WebPage/constants";
import type { WebPageStatus } from "@/components/NodeUI/presets/WebPage/WebPageCard.types";
import { formatPublishedAt } from "./formatPublishedAt";

/** The page section's one status line for a status, read at `now`. */
export function webPageStatusWords(status: WebPageStatus, now: Date): string {
  switch (status.kind) {
    case "unpublished":
      return WEB_PAGE_WORDS.unpublished;
    case "publishing":
      return WEB_PAGE_WORDS.publishing;
    case "unpublishing":
      return WEB_PAGE_WORDS.unpublishing;
    case "published":
      return status.changed
        ? WEB_PAGE_WORDS.changed
        : formatPublishedAt(status.publishedAt, now);
    case "failed":
      return status.reason;
    case "unreadable":
      return WEB_PAGE_WORDS.unreadable;
    default:
      return status satisfies never;
  }
}
