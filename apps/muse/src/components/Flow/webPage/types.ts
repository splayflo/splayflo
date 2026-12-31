import type { DepthConvention } from "@splayflo/uikit";
import type { FetchFn, SessionPort } from "@/session/types";

/** What is behind the link now, as the server last confirmed it. */
export type WebPageLive = {
  pictureHash: string;
  depthHash: string;
  convention: DepthConvention;
  publishedAt: string;
};

/** `data.page`: synced, never undoable, stripped on copy and import. */
export type WebPagePublished = {
  version: 1;
  /** 16 random bytes as base64url, 22 characters, minted before the first request. */
  pageId: string;
  /** Null until the first publish succeeds, and again after Unpublish. */
  live: WebPageLive | null;
};

/** `data.page` as read: none stored, a page, or a shape this build cannot read. */
export type WebPageRead =
  | { kind: "none" }
  | { kind: "page"; page: WebPagePublished }
  | { kind: "unreadable" };

/** Why a `PUT` did not publish. */
export type PublishPageFailure =
  | "taken"
  | "media_missing"
  | "invalid"
  | "failed";

export type PublishPageResult =
  | { ok: true; publishedAt: string }
  | { ok: false; reason: PublishPageFailure };

/** Whether the server holds both files once `ensurePageMedia` is done. */
export type EnsurePageMediaResult =
  | "ok"
  | "not-on-device"
  | "refused"
  | "failed";

/** The page requests' seams: the global `fetch` and `museSession` by default. */
export type PageRequestDeps = {
  fetchFn?: FetchFn;
  session?: SessionPort;
  /**
   * Ends a wait for sign-in, and stops a request that has not left yet. A
   * request already sent is never cut off: whether it landed would be unknown.
   */
  signal?: AbortSignal;
};
