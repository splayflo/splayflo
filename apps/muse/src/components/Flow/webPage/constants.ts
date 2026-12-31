import { PAGE_ID_PATTERN } from "@splayflo/wire";
import { DEFAULT_DEPTH_PREVIEW_SETTINGS } from "@/components/Flow/depthPreview/constants";
import type { EnsurePageMediaResult, PublishPageFailure } from "./types";

/** Deadlines for requests made by the Web Page node. */
export const WEB_PAGE_DEADLINES = {
  /** `PUT /api/muse/pages/:id`: no reply within 15 s. */
  publishMs: 15_000,
  /** `DELETE /api/muse/pages/:id`: no reply within 15 s. */
  unpublishMs: 15_000,
} satisfies Record<string, number>;

/** A page id as the server takes it. */
export const PAGE_ID_REGEX = new RegExp(PAGE_ID_PATTERN);

/** The encoding a new Web Page starts on, as Depth Preview's. */
export const WEB_PAGE_DEFAULT_CONVENTION =
  DEFAULT_DEPTH_PREVIEW_SETTINGS.convention;

/** The data keys a person's edit changes, undoable as Depth Preview's. */
export const WEB_PAGE_UNDOABLE_KEYS = [
  "convention",
] satisfies readonly string[];

/** The data key holding the page's record. */
export const WEB_PAGE_DATA_KEY = "page";

/** What a delete asks before it takes a live page down. */
export const WEB_PAGE_TAKEDOWN_QUESTION = "Delete it and take its page down?";

/** What a delete shows while it takes the page down. */
export const WEB_PAGE_TAKEDOWN_PROGRESS = "Taking the page down…";

/** The status line's words for a publish that did not go through. */
export const WEB_PAGE_FAILURE_WORDS = {
  taken: "This link belongs to another account",
  media_missing:
    "The server is missing the picture or depth map. Publish again.",
  invalid: "The server refused this page",
  failed: "Publishing didn't work. Try again.",
  "not-on-device": "The picture or depth map is not on this device",
  refused: "The server refused the picture or depth map",
  unpublish: "Unpublishing didn't work. Try again.",
  unpublishNotRecorded:
    "The page is down, but this card couldn't record it. Press Unpublish again.",
} satisfies Record<
  | PublishPageFailure
  | Exclude<EnsurePageMediaResult, "ok">
  | "unpublish"
  | "unpublishNotRecorded",
  string
>;

/** The help line a new card carries. */
export const WEB_PAGE_HELP_TEXT =
  "Publish a picture and its depth map as a page anyone with the link can open.";
