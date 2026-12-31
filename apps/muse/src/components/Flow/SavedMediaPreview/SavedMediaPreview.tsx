import type { FlowStorage, MediaRef } from "@splayflo/flow";
import { ViewerHint, ViewerOverlay } from "@splayflo/uikit";
import { AnimatePresence, useIsPresent } from "motion/react";
import * as React from "react";
import {
  createMuseResolveCollectionItemPayload,
  type ResolvedCollectionPayload,
} from "@/components/Flow/llm/museResolveCollectionItemPayload";

type PreviewProps = {
  /** The existing-only media lookup from the admitted saved copy. */
  loadAsset: FlowStorage["media"]["get"];
  signal: AbortSignal;
  onClose: () => void;
};

type PreviewMedia = Exclude<MediaRef, { kind: "model" }>;

function SavedMediaDialog({
  loadAsset,
  media,
  onClose,
  signal,
}: PreviewProps & { media: PreviewMedia }) {
  const present = useIsPresent();
  const presentRef = React.useRef(present);
  presentRef.current = present;
  const [loaded, setLoaded] = React.useState<{
    media: PreviewMedia;
    result: ResolvedCollectionPayload;
  } | null>(null);
  const result = loaded?.media === media ? loaded.result : null;

  React.useEffect(() => {
    const request = new AbortController();
    const scope = AbortSignal.any([request.signal, signal]);
    let release: (() => void) | undefined;
    const dispose = () => {
      request.abort();
      release?.();
      release = undefined;
    };
    signal.addEventListener("abort", dispose, { once: true });
    const resolve = createMuseResolveCollectionItemPayload(loadAsset);
    resolve({ payload: media }, scope)
      .then((resolved) => {
        if (scope.aborted || !presentRef.current) {
          resolved.release?.();
          return;
        }
        release = resolved.release;
        setLoaded({ media, result: resolved });
      })
      .catch(() => {
        if (!scope.aborted && presentRef.current) {
          setLoaded({ media, result: { value: undefined } });
        }
      });
    return () => {
      signal.removeEventListener("abort", dispose);
      dispose();
    };
  }, [loadAsset, media, signal]);

  const value = result?.value;
  return (
    <ViewerOverlay
      content={
        value === undefined ? (
          <ViewerHint>
            {result === null
              ? "Loading saved media…"
              : "This file is unavailable on this device."}
          </ViewerHint>
        ) : undefined
      }
      datatype={media.kind}
      onClose={onClose}
      title={media.name}
      value={value}
    />
  );
}

export function SavedMediaPreview({
  media,
  ...props
}: PreviewProps & { media: MediaRef | null }) {
  const { signal } = props;
  const subscribe = React.useCallback(
    (notify: () => void) => {
      signal.addEventListener("abort", notify, { once: true });
      return () => signal.removeEventListener("abort", notify);
    },
    [signal]
  );
  const isAborted = React.useCallback(() => signal.aborted, [signal]);
  const masked = React.useSyncExternalStore(subscribe, isAborted, isAborted);

  if (masked) {
    return null;
  }
  return (
    <AnimatePresence>
      {media !== null && media.kind !== "model" ? (
        <SavedMediaDialog
          {...props}
          key={`${media.assetId}:${media.name}`}
          media={media}
        />
      ) : null}
    </AnimatePresence>
  );
}
