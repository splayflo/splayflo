import type { ImageTransitionSource } from "@splayflo/uikit";
import { useEffect, useRef, useState } from "react";
import type { FlowStorage } from "@/storage/types";
import type { ImageTransitionInput } from "./types";

/** Object URLs belong to this mounted preview, and never enter node data. */
export function useImageTransitionSources(
  images: readonly ImageTransitionInput[],
  get: FlowStorage["media"]["get"]
) {
  const wanted = [...new Set(images.map((image) => image.image.assetId))]
    .sort()
    .join("\n");
  const [state, setState] = useState<{
    key: string;
    urls: ReadonlyMap<string, string>;
    error: string | null;
  }>({ key: "", urls: new Map(), error: null });
  useEffect(() => {
    let active = true;
    const owned: string[] = [];
    const load = async () => {
      const urls = new Map<string, string>();
      for (const id of wanted ? wanted.split("\n") : []) {
        const blob = await get(id);
        if (!active) {
          return;
        }
        if (!blob) {
          throw new Error("An image is no longer stored on this device.");
        }
        const url = URL.createObjectURL(blob);
        owned.push(url);
        urls.set(id, url);
      }
      if (active) {
        setState({ key: wanted, urls, error: null });
      }
    };
    load().catch((reason) => {
      if (active) {
        setState({
          key: wanted,
          urls: new Map(),
          error:
            reason instanceof Error
              ? reason.message
              : "Could not load the images.",
        });
      }
    });
    return () => {
      active = false;
      for (const url of owned) {
        URL.revokeObjectURL(url);
      }
    };
  }, [wanted, get]);
  const next =
    state.key === wanted
      ? images.flatMap((image) => {
          const src = state.urls.get(image.image.assetId);
          return src ? [{ id: image.id, name: image.name, src }] : [];
        })
      : [];
  const stable = useRef<ImageTransitionSource[]>([]);
  if (
    next.length !== stable.current.length ||
    next.some((source, index) => {
      const previous = stable.current[index];
      return (
        !previous ||
        previous.id !== source.id ||
        previous.name !== source.name ||
        previous.src !== source.src
      );
    })
  ) {
    stable.current = next;
  }
  return {
    sources: stable.current,
    loading: images.length > 0 && state.key !== wanted,
    error: state.key === wanted ? state.error : null,
  };
}
