import type { ViewerCollectionSlide } from "@splayflo/uikit";
import type { CollectionItem } from "@/collections/types";
import type { LlmRunStreamStatus } from "@/stores/flowLlmRunStreams";

/** What createViewerNode caches per key once a payload has been requested. */
export type ResolvedSlide = {
  value: unknown;
  assetId?: string;
  /** Supplied by the app resolver; frees whatever `value` holds open. */
  release?: () => void;
};

/** What createViewerNode caches per key once an index preview has been requested. */
export type ResolvedThumb = {
  thumbSrc?: string;
  heading?: string;
  release?: () => void;
};

/** `v3 · 1 Aug 2026, 10:00`, or the timestamp alone for an unnumbered source. */
function hoverTitleFor(item: CollectionItem): string {
  const timestamp = new Date(item.createdAt).toLocaleString();
  return item.versionNumber === undefined
    ? timestamp
    : `v${item.versionNumber} · ${timestamp}`;
}

/** `v12 · Gemini 3 Pro Image · <date and time>[ · mock]`, for LLM histories. */
function tooltipFor(item: CollectionItem): string | undefined {
  if (item.capturePosition !== undefined) {
    return `${hoverTitleFor(item)} · Capture Frame · ${item.capturePosition.toFixed(3)} s in video`;
  }
  if (item.modelName === undefined) {
    return undefined;
  }
  return [
    item.versionNumber === undefined ? undefined : `v${item.versionNumber}`,
    item.takePosition === undefined ? undefined : `Take ${item.takePosition}`,
    item.modelName,
    new Date(item.createdAt).toLocaleString(),
    item.mock === true ? "mock" : undefined,
  ]
    .filter((part): part is string => part !== undefined)
    .join(" · ");
}

/**
 * Payload readiness only — the index representation is resolved separately and
 * must not wait on it.
 *
 * Keyed on map membership rather than value inspection: the failure path stores
 * `{ value: undefined }` deliberately, so a key that failed to resolve has to
 * stay distinguishable from one that was never requested.
 */
function statusFor(
  key: string,
  payloads: ReadonlyMap<string, ResolvedSlide>
): ViewerCollectionSlide["status"] {
  if (!payloads.has(key)) {
    return "pending";
  }
  return payloads.get(key)?.value === undefined ? "missing" : "ready";
}

function isLlmRunStreamStatus(value: unknown): value is LlmRunStreamStatus {
  return (
    value === "streaming" ||
    value === "done" ||
    value === "failed" ||
    value === "aborted"
  );
}

function liveStatusFor(item: CollectionItem): ViewerCollectionSlide["status"] {
  if (!("status" in item && isLlmRunStreamStatus(item.status))) {
    return "pending";
  }
  return item.status === "streaming" ||
    item.status === "failed" ||
    item.status === "aborted"
    ? item.status
    : "pending";
}

/**
 * Maps collection items plus whatever has been resolved so far onto slides.
 * The two caches are read independently, because payloads load for the current
 * slide only while previews load for everything scrolled into the index.
 */
export function viewerCollectionSlides(
  items: readonly CollectionItem[],
  payloads: ReadonlyMap<string, ResolvedSlide>,
  thumbs: ReadonlyMap<string, ResolvedThumb>,
  live: ReadonlySet<string> = new Set(),
  requestThumbs = true
): ViewerCollectionSlide[] {
  return items.map((item, ordinal) => {
    const takeLabel =
      item.takePosition === undefined ? undefined : `Take ${item.takePosition}`;
    const tooltip = tooltipFor(item);
    if (live.has(item.versionId)) {
      return {
        key: item.versionId,
        ordinal,
        ...(item.versionNumber === undefined
          ? {}
          : { versionNumber: item.versionNumber }),
        hoverTitle: hoverTitleFor(item),
        ...(tooltip === undefined ? {} : { tooltip }),
        datatype: item.datatype,
        status: liveStatusFor(item),
      };
    }
    const payload = payloads.get(item.versionId);
    const thumb = thumbs.get(item.versionId);
    return {
      key: item.versionId,
      ordinal,
      ...(item.versionNumber === undefined
        ? {}
        : { versionNumber: item.versionNumber }),
      hoverTitle: hoverTitleFor(item),
      ...(tooltip === undefined ? {} : { tooltip }),
      datatype: item.datatype,
      status: statusFor(item.versionId, payloads),
      // Map membership, not `thumbSrc`: a resolver that answered with nothing
      // (audio, a video with no cached poster) is done, and the strip must
      // stop shimmering for it.
      ...(!requestThumbs || thumbs.has(item.versionId)
        ? {}
        : { thumbPending: true }),
      ...(payload?.value === undefined ? {} : { value: payload.value }),
      ...(thumb?.thumbSrc === undefined ? {} : { thumbSrc: thumb.thumbSrc }),
      ...(takeLabel
        ? { heading: takeLabel, takePosition: item.takePosition }
        : thumb?.heading === undefined
          ? {}
          : { heading: thumb.heading }),
      ...(item.selected === true ? { isSelectedVersion: true } : {}),
    };
  });
}
