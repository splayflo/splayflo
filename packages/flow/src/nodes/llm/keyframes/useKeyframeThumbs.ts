import * as React from "react";
import { loadThumbnail } from "@/assets/loadThumbnail";
import { loadCaptureAsset } from "@/nodes/captureFrame/loadCaptureAsset";
import { useFlowStorage } from "@/storage/FlowStorageContext";

const EMPTY: ReadonlyMap<string, string> = new Map();

/**
 * Asset id → object URL for still images and video posters. Each id is read
 * once. A full-size image can stand in for a missing thumbnail. A video
 * needs an actual poster. URLs are revoked when dropped and on unmount.
 */
export function useKeyframeThumbs(
  assetIds: readonly (string | undefined)[],
  captureAssetIds: readonly string[] = [],
  refresh = 0
): ReadonlyMap<string, string> {
  const { get: getMedia } = useFlowStorage().media;
  const wantedKey = [
    ...new Set(
      assetIds.filter((id): id is string => id !== undefined && id !== "")
    ),
  ]
    .sort()
    .join("\n");
  const [urls, setUrls] = React.useState(EMPTY);
  const owned = React.useRef(new Map<string, string>());
  const captureKey = [...new Set(captureAssetIds)].sort().join("\n");
  const captureReads = React.useRef(new Map<string, AbortController>());
  const loading = React.useRef(new Set<string>());
  const wanted = React.useRef(new Set<string>());
  const mounted = React.useRef(false);

  React.useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      for (const controller of captureReads.current.values()) {
        controller.abort();
      }
      for (const url of owned.current.values()) {
        URL.revokeObjectURL(url);
      }
      owned.current.clear();
    };
  }, []);

  React.useEffect(() => {
    wanted.current = new Set(wantedKey === "" ? [] : wantedKey.split("\n"));
    const captures = new Set(captureKey.split("\n"));
    for (const [id, controller] of captureReads.current) {
      if (!wanted.current.has(id)) {
        controller.abort();
      }
    }
    let dropped = false;
    for (const [id, url] of owned.current) {
      if (!wanted.current.has(id)) {
        URL.revokeObjectURL(url);
        owned.current.delete(id);
        dropped = true;
      }
    }
    if (dropped) {
      setUrls(new Map(owned.current));
    }
    for (const id of wanted.current) {
      if (owned.current.has(id) || loading.current.has(id)) {
        continue;
      }
      loading.current.add(id);
      const controller = captures.has(id) ? new AbortController() : undefined;
      if (controller) {
        captureReads.current.set(id, controller);
      }
      (controller
        ? loadCaptureAsset(getMedia, id, controller.signal)
        : getMedia(id)
      )
        .then(async (blob) => {
          if (!blob) {
            return undefined;
          }
          const video = blob.type.startsWith("video/");
          const thumb = await loadThumbnail(
            id,
            blob,
            video ? "video" : "image"
          );
          return thumb ?? (video ? undefined : blob);
        })
        .then((blob) => {
          if (!(blob && mounted.current && wanted.current.has(id))) {
            return;
          }
          owned.current.set(id, URL.createObjectURL(blob));
          setUrls(new Map(owned.current));
        })
        .catch((error: unknown) => {
          if (!controller?.signal.aborted) {
            console.warn(`flow: no thumbnail for media ${id}`, error);
          }
        })
        .finally(() => {
          loading.current.delete(id);
          captureReads.current.delete(id);
        });
    }
  }, [captureKey, getMedia, refresh, wantedKey]);

  return urls;
}
