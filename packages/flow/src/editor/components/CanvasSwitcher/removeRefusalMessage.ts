import type { RemoveResult } from "@/storage/types";
import {
  CANVAS_HAS_MEDIA_JOBS_MESSAGE,
  CANVAS_LIST_UNREADABLE_MESSAGE,
  CANVAS_OPEN_ELSEWHERE_MESSAGE,
  CANVAS_UNREADABLE_QUESTION,
} from "./constants";

type RemoveRefusal = Extract<RemoveResult, { removed: false }>["reason"];

/** What the person reads when `remove` refused; null when it needs no word. */
export function removeRefusalMessage(reason: RemoveRefusal): string | null {
  switch (reason) {
    case "open-elsewhere":
      return CANVAS_OPEN_ELSEWHERE_MESSAGE;
    case "has-media-jobs":
      return CANVAS_HAS_MEDIA_JOBS_MESSAGE;
    case "list-unreadable":
      return CANVAS_LIST_UNREADABLE_MESSAGE;
    case "unreadable":
      return CANVAS_UNREADABLE_QUESTION;
    case "not-found":
      // Already gone: the list is read again and no longer shows it.
      return null;
    default:
      return null;
  }
}
