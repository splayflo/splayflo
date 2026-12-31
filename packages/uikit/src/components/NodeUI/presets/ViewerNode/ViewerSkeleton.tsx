import * as React from "react";
import { cn } from "@/utils/cn";
import { Skeleton } from "../../Skeleton";
import {
  VIEWER_SKELETON_MAX_HEIGHT_CLASS,
  VIEWER_SKELETON_SHORT_SIDE_PX,
} from "./constants";
import { ViewerMediaSizeContext } from "./ViewerMediaSizeContext";
import type { ViewerNodeSize } from "./ViewerNode.types";
import { ViewerPreviewContext } from "./ViewerPreviewContext";

/**
 * Stands in for media a run is still producing. A known `aspect` takes the
 * box a loaded image of that shape would take — the same caps as
 * `MediaRenderer` — and is reported to the card fit as that media, so the
 * card takes the result's size before the result exists. With no `aspect`
 * it fills the pane and the card keeps its size.
 */
export function ViewerSkeleton({ aspect }: { aspect?: ViewerNodeSize }) {
  const fullBleed = React.useContext(ViewerPreviewContext);
  const reportSize = React.useContext(ViewerMediaSizeContext);
  const paneRef = React.useRef<HTMLDivElement>(null);
  // Numbers, not the object: the owner rebuilds `aspect` whenever the source
  // node's data changes, and a new report restarts the card's move.
  const aspectWidth = aspect?.width;
  const aspectHeight = aspect?.height;
  const media = React.useMemo(() => {
    if (!(aspectWidth && aspectHeight)) {
      return undefined;
    }
    const scale =
      VIEWER_SKELETON_SHORT_SIDE_PX / Math.min(aspectWidth, aspectHeight);
    return {
      width: Math.round(aspectWidth * scale),
      height: Math.round(aspectHeight * scale),
    };
  }, [aspectHeight, aspectWidth]);

  React.useEffect(() => {
    const pane = paneRef.current;
    if (!(reportSize && pane && media)) {
      return;
    }
    reportSize(media, pane);
  }, [media, reportSize]);

  return (
    <div
      // A size container, so the sizer below caps itself against the pane
      // through the box that wraps it, as a loaded image caps against it.
      className="flex h-full items-center justify-center [container-type:size]"
      data-slot="viewer-media-pane"
      ref={paneRef}
    >
      {media ? (
        <output className="relative flex" data-slot="viewer-skeleton">
          <span className="sr-only">Generating…</span>
          {/* A blank picture of the expected size: as a replaced element it
              keeps its ratio under both caps, and the box takes its size. */}
          <img
            alt=""
            aria-hidden="true"
            className={cn(
              "invisible h-auto w-auto max-w-[100cqw]",
              fullBleed ? "max-h-[100cqh]" : VIEWER_SKELETON_MAX_HEIGHT_CLASS
            )}
            height={media.height}
            src={`data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='${media.width}' height='${media.height}'/%3E`}
            width={media.width}
          />
          <Skeleton className="absolute inset-0" />
        </output>
      ) : (
        <output className="relative size-full" data-slot="viewer-skeleton">
          <span className="sr-only">Generating…</span>
          <Skeleton className="size-full" />
        </output>
      )}
    </div>
  );
}
