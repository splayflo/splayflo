import * as React from "react";
import { AudioPlayer } from "@/components/AudioPlayer/AudioPlayer";
import { ViewerPreviewContext } from "@/components/NodeUI/presets/ViewerNode/ViewerPreviewContext";
import { cn } from "@/utils/cn";
import { VIEWER_MEDIA_MAX_HEIGHT_CLASS } from "../constants";
import { isViewerMediaRef } from "../utils/isViewerMediaRef";
import { useViewerDensity } from "../ViewerDensityContext";
import { ViewerMediaSizeContext } from "../ViewerMediaSizeContext";
import type { ViewerRendererProps } from "../ViewerNode.types";

// The element hugs its own content: `w-full` plus `object-contain` letterboxes
// the media inside a wider box, and `rounded-*` clips that box, not the pixels
// — so a square image in a wide pane kept square corners. `w-auto`/`h-auto`
// under the max caps makes the box the media, so the radius lands on it.
export function MediaRenderer({
  value,
  videoControls = true,
}: ViewerRendererProps & { videoControls?: boolean }) {
  const fullBleed = React.useContext(ViewerPreviewContext);
  const density = useViewerDensity();
  const reportSize = React.useContext(ViewerMediaSizeContext);
  const paneRef = React.useRef<HTMLDivElement>(null);
  // "fit": the carousel track is already a fixed-height pane and clips what
  // overflows it, so the media has to scale to the pane rather than to a
  // standalone cap.
  let mediaHeight = VIEWER_MEDIA_MAX_HEIGHT_CLASS;
  if (density === "expanded") {
    mediaHeight = "max-h-[75vh]";
  } else if (density === "fit") {
    mediaHeight = "max-h-full";
  }
  const inCard = density === "node";
  const audioSource =
    isViewerMediaRef(value) && value.kind === "audio" ? value.src : undefined;
  React.useEffect(() => {
    const pane = paneRef.current;
    if (!(inCard && audioSource && pane && reportSize)) {
      return;
    }
    const report = () => {
      // CSS layout pixels do not carry canvas zoom or integer scroll-size
      // rounding. Audio controls keep their scale instead of fitting like a picture.
      const style = getComputedStyle(pane);
      const width = Number.parseFloat(style.width);
      const height = Number.parseFloat(style.height);
      if (width > 0 && height > 0) {
        reportSize({ width, height }, pane, "content");
      }
    };
    report();
    if (typeof ResizeObserver === "undefined") {
      return;
    }
    const observer = new ResizeObserver(report);
    observer.observe(pane);
    return () => observer.disconnect();
  }, [audioSource, inCard, reportSize]);

  if (!isViewerMediaRef(value)) {
    return (
      <p className="text-muted-foreground text-xs">
        Media payload is unavailable.
      </p>
    );
  }

  if (value.kind === "audio") {
    return (
      <div className="w-full" data-slot="viewer-audio-pane" ref={paneRef}>
        <AudioPlayer
          key={`${value.src}:${value.name ?? ""}`}
          name={value.name}
          src={value.src}
        />
      </div>
    );
  }

  // Natural pixels, not the rendered box: the box is already scaled down to
  // whatever card it loaded into.
  const report = (width: number, height: number) => {
    const pane = paneRef.current;
    if (!(reportSize && pane) || width <= 0 || height <= 0) {
      return;
    }
    reportSize({ width, height }, pane);
  };

  const frameClass = cn(
    "mx-auto h-auto w-auto max-w-full object-contain",
    fullBleed
      ? ["max-h-full", inCard && "rounded-b-node"]
      : ["rounded-media", mediaHeight]
  );
  const media =
    value.kind === "image" ? (
      // biome-ignore lint/a11y/noNoninteractiveElementInteractions: Image load is not a user interaction.
      <img
        alt={value.name ?? "Media"}
        className={frameClass}
        height={value.height}
        onLoad={(event) =>
          report(
            event.currentTarget.naturalWidth,
            event.currentTarget.naturalHeight
          )
        }
        src={value.src}
        width={value.width}
      />
    ) : (
      // biome-ignore lint/a11y/useMediaCaption: Viewer media has no caption source. An empty track advertises unavailable captions.
      <video
        aria-label={value.name ?? "Video"}
        className={frameClass}
        controls={videoControls}
        onLoadedMetadata={(event) =>
          report(
            event.currentTarget.videoWidth,
            event.currentTarget.videoHeight
          )
        }
        playsInline
        poster={typeof value.poster === "string" ? value.poster : undefined}
        preload="metadata"
        src={value.src}
      />
    );

  if (!inCard) {
    return media;
  }

  // The pane fills the content region, so the media height cap's `100%` is the
  // space the card has left and the media centers in a card that grew for
  // earlier, larger output.
  return (
    <div
      className="relative flex h-full items-center justify-center"
      data-slot="viewer-media-pane"
      ref={paneRef}
    >
      {media}
    </div>
  );
}
