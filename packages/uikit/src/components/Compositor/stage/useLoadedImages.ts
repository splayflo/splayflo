import * as React from "react";
import { loadCompositionImage } from "@/components/Compositor/render/loadCompositionImage";
import type { CompositionImage } from "@/components/Compositor/types";

/** Image id → decoded element, only for each image's current source URL. */
export function useLoadedImages(
  images: readonly CompositionImage[],
  load: (url: string) => Promise<HTMLImageElement> = loadCompositionImage
): ReadonlyMap<string, HTMLImageElement> {
  const [byUrl, setByUrl] = React.useState<
    ReadonlyMap<string, HTMLImageElement>
  >(new Map());
  const requested = React.useRef(new Set<string>());
  const urls = images
    .flatMap((image) => (image.source ? [image.source.url] : []))
    .join("\n");

  React.useEffect(() => {
    for (const url of urls.split("\n")) {
      if (url === "" || requested.current.has(url)) {
        continue;
      }
      requested.current.add(url);
      load(url).then(
        (element) =>
          setByUrl((previous) => new Map(previous).set(url, element)),
        () => undefined
      );
    }
  }, [urls, load]);

  return React.useMemo(() => {
    const byId = new Map<string, HTMLImageElement>();
    for (const image of images) {
      const element = image.source ? byUrl.get(image.source.url) : undefined;
      if (element) {
        byId.set(image.id, element);
      }
    }
    return byId;
  }, [images, byUrl]);
}
