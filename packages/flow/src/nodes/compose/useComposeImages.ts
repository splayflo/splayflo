import type { CompositionImage } from "@splayflo/uikit";
import * as React from "react";
import type { FlowStorage } from "@/storage/types";
import type { ComposeInput } from "./types";

/**
 * The editor's images (spec, "Images for the editor and the render"): while
 * it is open, each input's file as an object URL with its MediaRef's size.
 * Until a file is read, and when it is missing, the layer has no source and
 * the editor draws its placeholder. A URL is revoked once its asset leaves
 * the inputs, when the editor closes, and on unmount.
 */
export function useComposeImages(
  inputs: readonly ComposeInput[],
  open: boolean,
  get: FlowStorage["media"]["get"]
): CompositionImage[] {
  const held = React.useRef(new Map<string, string>());
  const [urls, setUrls] = React.useState<ReadonlyMap<string, string>>(
    () => new Map()
  );
  const wanted = open
    ? [
        ...new Set(
          inputs.flatMap((input) => (input.image ? [input.image.assetId] : []))
        ),
      ]
        .sort()
        .join("\n")
    : "";

  React.useEffect(() => {
    const ids = wanted === "" ? [] : wanted.split("\n");
    const keep = new Set(ids);
    for (const [assetId, url] of held.current) {
      if (!keep.has(assetId)) {
        URL.revokeObjectURL(url);
        held.current.delete(assetId);
      }
    }
    setUrls(new Map(held.current));
    let current = true;
    for (const assetId of ids) {
      if (held.current.has(assetId)) {
        continue;
      }
      // A file that cannot be read stays a placeholder the editor labels.
      get(assetId)
        .then((blob) => {
          if (!(current && blob) || held.current.has(assetId)) {
            return;
          }
          held.current.set(assetId, URL.createObjectURL(blob));
          setUrls(new Map(held.current));
        })
        .catch(() => undefined);
    }
    return () => {
      current = false;
    };
  }, [wanted, get]);

  React.useEffect(
    () => () => {
      for (const url of held.current.values()) {
        URL.revokeObjectURL(url);
      }
      held.current.clear();
    },
    []
  );

  return React.useMemo(
    () =>
      inputs.map((input) => {
        const url = input.image ? urls.get(input.image.assetId) : undefined;
        return url && input.image
          ? {
              id: input.edgeId,
              label: input.label,
              source: {
                url,
                width: input.image.width,
                height: input.image.height,
              },
            }
          : { id: input.edgeId, label: input.label };
      }),
    [inputs, urls]
  );
}
