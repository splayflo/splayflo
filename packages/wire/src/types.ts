import type { STORED_MEDIA_TYPES } from "./constants";

/** The kinds of durable media job. The id prefix and the store's `modality` column both carry it. */
export type JobModality = "image" | "video" | "audio" | "model";

/** GET /api/me */
export type MeResponse = {
  id: string;
  email: string;
  name: string;
  role: "admin" | "user";
  /** True only for the development identity (local `bun run dev`). */
  development: boolean;
};

/** One of the seven types the media store keeps. */
export type StoredMediaType = (typeof STORED_MEDIA_TYPES)[number];

/** POST /api/muse/media/missing: 1 to `MEDIA_MISSING_MAX_HASHES` distinct SHA-256 hashes, 64 lowercase hex. */
export type MediaMissingRequest = { hashes: string[] };

/**
 * The asked hashes, in the order asked, that the server holds no readable
 * copy of for the asker: every hash they may not read, and every one they may
 * whose file is not readable. It never says whether someone else holds one.
 */
export type MediaMissingResponse = { missing: string[] };

/** PUT /api/muse/media/:hash, 200: the file is stored, new or already there. */
export type MediaUploadResponse = { hash: string };

/** Every refusal the media routes write. */
export type MediaErrorResponse = {
  code:
    | "invalid_request"
    | "hash_mismatch"
    | "payload_too_large"
    | "unsupported_media_type"
    | "insufficient_storage"
    | "forbidden"
    | "not_found";
  error: string;
};

/** How a published page's depth map reads (`PAGE_CONVENTIONS`). */
export type PageConvention =
  | "marigold-spectral"
  | "grayscale-near-white"
  | "grayscale-near-black";

/**
 * PUT /api/muse/pages/:id: the page's two files by SHA-256 (64 lowercase
 * hex, held by the person), its convention, the picture's name (1 to
 * `PAGE_NAME_MAX_CHARS` characters) and the canvas it was published from.
 */
export type PublishPageRequest = {
  pictureHash: string;
  depthHash: string;
  convention: PageConvention;
  name: string;
  canvasId: string;
};

/** PUT /api/muse/pages/:id, 200: when the page went live, an ISO time. */
export type PublishPageResponse = { publishedAt: string };

/** GET /api/pages/:id, open: the page, its two files as paths under the page. */
export type PageResponse = {
  name: string;
  convention: PageConvention;
  picture: string;
  depth: string;
};

/** Every refusal code the page routes write. */
export type PageErrorCode =
  | "invalid_request"
  | "taken"
  | "media_missing"
  | "not_found";

/** Every refusal the page routes write. */
export type PageErrorResponse = { code: PageErrorCode; error: string };
