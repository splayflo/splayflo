import type { PageConvention } from "./types";

/** A conversation's session id: opaque, header-safe, at most 128 characters. */
export const CONVERSATION_SESSION_ID_PATTERN = "^[A-Za-z0-9_-]{1,128}$";

/** Every job route path segment carries this prefix; raw ids are never path segments. */
export const JOB_KEY_PREFIX = "j_";

/** Client-minted ids. Load-bearing: an unprefixed id is a legacy upstream id. */
export const CLIENT_VIDEO_JOB_ID_PREFIX = "vj_";

/** Client-minted image job ids; the same rule as the video prefix. */
export const CLIENT_IMAGE_JOB_ID_PREFIX = "ij_";

/** Client-minted 3D model job ids; the same rule as the video prefix. */
export const CLIENT_MODEL_JOB_ID_PREFIX = "mj_";
export const CLIENT_AUDIO_JOB_ID_PREFIX = "aj_";

/**
 * Bun's request body limit: the largest operation's request cap (RIFE/FILM,
 * 64 MiB). Each operation's own cap is `constraints.request.maxBytes`, which
 * admission enforces and the browser checks before a submit.
 */
export const MAX_REQUEST_BODY_BYTES = 64 * 1024 * 1024;

/**
 * The largest file the media store keeps (`PUT /api/muse/media/:hash`, one
 * request per file): every importable and every generated file fits. Bun's
 * outer request limit is the larger of this and `MAX_REQUEST_BODY_BYTES`,
 * which keeps meaning "the largest run request".
 */
export const MAX_STORED_MEDIA_BYTES = 100 * 1024 * 1024;

/** The most hashes one `POST /api/muse/media/missing` may ask about. */
export const MEDIA_MISSING_MAX_HASHES = 500;

/** Muse sends the id of the person its tab loaded with; the gate compares it. */
export const PERSON_HEADER = "X-Splayflo-Person";

/** 401 body code: the session belongs to someone other than `PERSON_HEADER` names. */
export const PERSON_CHANGED_CODE = "person_changed";

/** 403 body code: a mock-only account sent a request that is not mock. */
export const MOCK_ONLY_CODE = "mock_only";

/**
 * The media types the server's store keeps: the ones Muse imports (flow's
 * `SUPPORTED_MEDIA_MIMES`) and the two model files a 3D job returns, which are
 * stored but never imported. The server types a stored file by
 * its own bytes, never by a request's `Content-Type` or a provider's label.
 */
export const STORED_MEDIA_TYPES = [
  "image/png",
  "image/jpeg",
  "image/webp",
  "audio/mp4",
  "audio/mpeg",
  "audio/wav",
  "video/mp4",
  "video/webm",
  "model/gltf-binary",
  "application/vnd.autodesk.fbx",
] as const;

/**
 * How a published page's depth map reads: the three conventions Depth
 * Preview draws. The server refuses any other.
 */
export const PAGE_CONVENTIONS = [
  "marigold-spectral",
  "grayscale-near-white",
  "grayscale-near-black",
] as const satisfies readonly PageConvention[];

/** A page id: 16 random bytes as base64url, 22 characters, minted on the device. */
export const PAGE_ID_PATTERN = "^[A-Za-z0-9_-]{22}$";

/** The longest picture name a page takes for its title. */
export const PAGE_NAME_MAX_CHARS = 200;

/** Publish and unpublish: `PUT` and `DELETE` `<PAGES_PATH><id>`, signed in. */
export const PAGES_PATH = "/api/muse/pages/";

/** The open page routes: `GET <PUBLIC_PAGES_PATH><id>` and its two files under `<id>/media/<hash>`. */
export const PUBLIC_PAGES_PATH = "/api/pages/";
