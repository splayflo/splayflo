import { isRecord, isString } from "@/types/typeguards";
import { FAL_ERROR_MAX_CHARS } from "./constants";

/** The payload of a data: URL; its media type and encoding stay. */
const DATA_URL_PAYLOAD =
  /(data:[\w.+-]+\/[\w.+-]+(?:;[\w=.+-]+)*;base64,)[A-Za-z0-9+/=]+/g;

/** A run of base64 too long to be words. */
const BASE64_RUN = /[A-Za-z0-9+/=]{100,}/g;

function bound(text: string): string {
  const clean = text
    .replace(DATA_URL_PAYLOAD, "$1…")
    .replace(BASE64_RUN, "…")
    .replace(/\s+/g, " ")
    .trim();
  return clean.length <= FAL_ERROR_MAX_CHARS
    ? clean
    : `${clean.slice(0, FAL_ERROR_MAX_CHARS - 1)}…`;
}

/** One model error: `field: msg (type)`, its `loc` without the leading "body". */
function describeEntry(entry: unknown): string | undefined {
  if (!(isRecord(entry) && isString(entry.msg))) {
    return undefined;
  }
  const field = Array.isArray(entry.loc)
    ? entry.loc
        .filter((part, index) => !(index === 0 && part === "body"))
        .filter((part) => isString(part) || typeof part === "number")
        .join(".")
    : "";
  const type = isString(entry.type) ? ` (${entry.type})` : "";
  return `${field === "" ? "" : `${field}: `}${entry.msg}${type}`;
}

/**
 * The reason in a fal error body, for a person to read: a model error's
 * `detail` array (each `msg` with its field and `type`) or a request error's
 * `detail` string with its `error_type` (fal.ai/docs/model-apis/errors,
 * /request-errors). A model error's `input` echoes the request, base64 images
 * included, so nothing else of a JSON body is ever kept; plain text is kept.
 * Images are cut out and the reason is bounded. Undefined when there is none.
 */
export function describeFalError(body: string): string | undefined {
  const text = body.trim();
  if (text === "") {
    return undefined;
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return bound(text);
  }
  const detail = isRecord(parsed) ? parsed.detail : parsed;
  if (isString(detail)) {
    const type =
      isRecord(parsed) && isString(parsed.error_type)
        ? ` (${parsed.error_type})`
        : "";
    return bound(`${detail}${type}`);
  }
  if (!Array.isArray(detail)) {
    return undefined;
  }
  const reasons = detail.flatMap((entry) => {
    const described = describeEntry(entry);
    return described === undefined ? [] : [described];
  });
  return reasons.length === 0 ? undefined : bound(reasons.join("; "));
}
