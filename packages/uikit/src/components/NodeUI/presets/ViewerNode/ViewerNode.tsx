import { AnimatePresence } from "motion/react";
import * as React from "react";
import { ExpandBlock } from "@/components/ExpandBlock";
import type { ImageComparisonProps } from "@/components/ImageComparison";
import { MediaMetadata } from "@/components/NodeUI/presets/MediaMetadata";
import { MEDIA_NODE_PREVIEW_MAX_PX } from "@/components/NodeUI/presets/MediaNode/MediaNode.tokens";
import { Maximize2 } from "@/icons";
import { cn } from "@/utils/cn";
import { Badge } from "../../../Badge";
import type { NodeNamingProps, NodeState } from "../../Node";
import { Node } from "../../Node";
import {
  NODE_BODY_PAD_X_CLASS,
  NODE_SHELL_PAD_Y_CLASS,
} from "../../Node/Node.tokens";
import { useHoverResizer } from "../useHoverResizer/useHoverResizer";
import {
  ViewerCarousel,
  type ViewerCarouselNavigation,
} from "../ViewerCarousel";
import { notPassedNotice } from "../ViewerCarousel/notPassedNotice";
import type { ViewerCollectionSlide } from "../ViewerCarousel/ViewerCarousel.types";
import { ViewerTabs } from "../ViewerTabs";
import { VIEWER_MEDIA_MAX_HEIGHT_PX } from "./constants";
import { resolveViewerRenderer } from "./renderers/registry";
import { isViewerMediaRef } from "./utils/isViewerMediaRef";
import { viewerCardSizeForContent } from "./utils/viewerCardSizeForContent";
import { viewerCardSizeForMedia } from "./utils/viewerCardSizeForMedia";
import { ViewerActions } from "./ViewerActions";
import { ViewerComparisonImage } from "./ViewerComparisonImage";
import {
  ViewerMediaSizeContext,
  type ViewerMediaSizeReporter,
} from "./ViewerMediaSizeContext";
import type { ViewerNodeSize } from "./ViewerNode.types";
import { ViewerOverlay } from "./ViewerOverlay";
import { ViewerPreviewContext } from "./ViewerPreviewContext";
import { ViewerSkeleton } from "./ViewerSkeleton";
import { ViewerStateContext } from "./ViewerStateContext";

export type ViewerNodeProps = {
  comparison?: {
    active: boolean;
    onActiveChange: (active: boolean) => void;
    image: ImageComparisonProps | null;
  };
  title: string;
  naming?: NodeNamingProps;
  datatype: string | null;
  value: unknown;
  state?: NodeState;
  /** Forwarded to the underlying `Node` — springs the lift shadow during drag. */
  lifted?: boolean;
  resizable?: boolean;
  /** Fires when the user finishes resizing the card by hand. */
  onSizeChange?: (size: ViewerNodeSize) => void;
  /**
   * Cursor mode: the card size that shows media which just loaded, whole and
   * within the viewer's limits. The owner decides whether the card takes it.
   */
  onMediaCardSize?: (size: ViewerNodeSize) => void;
  expanded?: boolean;
  onExpandedChange?: (expanded: boolean) => void;
  emptyHint?: string;
  hint?: string;
  /** App-wired header actions (e.g. a close/delete button) rendered after maximize. */
  headerActions?: React.ReactNode;
  /**
   * Gallery mode: makes a version the source's current one. The collection
   * offers it in its own index, beside the check that marks the current one.
   */
  onSelectVersion?: (key: string) => void;
  selectingVersion?: boolean;
  /** Gallery mode: the whole collection, newest first. */
  slides?: readonly ViewerCollectionSlide[];
  /**
   * The node passes the source's selected version on to something wired
   * downstream. Gallery mode then says so while another slide is on show.
   */
  passesSelected?: boolean;
  currentKey?: string | null;
  onCurrentKeyChange?: (key: string) => void;
  onRequestPayloads?: (keys: readonly string[]) => void;
  onRequestThumbs?: (keys: readonly string[]) => void;
  /** Cursor-mode content supplied by the flow layer for one live run. */
  streamSlot?: React.ReactNode;
  /** Gallery-mode content supplied by the flow layer for a streaming slide. */
  renderStreamingSlide?: (runId: string) => React.ReactNode;
  /** Keep the current key while a live batch changes saved slides. */
  holdCurrent?: boolean;
  /**
   * Cursor mode: the source is producing media. A skeleton replaces `value`
   * until the owner clears this; a known `aspect` sizes the card as the result
   * would.
   */
  pending?: { aspect?: ViewerNodeSize };
  children?: React.ReactNode;
  className?: string;
};

export const VIEWER_MIN_WIDTH = 256;
export const VIEWER_MIN_HEIGHT = 160;
// Leave room between the connection line and the native playback controls.
const VISUAL_MIN_HEIGHT = 224;
// A strip gallery also needs a thumbnail row below the stage.
export const VIEWER_GALLERY_MIN_HEIGHT = 320;
export const VIEWER_MAX_WIDTH = 720;
export const VIEWER_MAX_HEIGHT = 640;
/** Browsers lay boxes out in 1/64px steps. */
const LAYOUT_UNITS_PER_PX = 64;

function ViewerFallback({
  datatype,
  value,
}: {
  datatype: string;
  value: unknown;
}) {
  return (
    <div className="space-y-2" data-slot="viewer-fallback">
      <Badge colorScheme="warning" size="sm" variant="subtle">
        {`No renderer registered for "${datatype}"`}
      </Badge>
      <pre className="wrap-break-word whitespace-pre-wrap font-mono text-muted-foreground text-xs">
        {String(value)}
      </pre>
    </div>
  );
}

/** Memoized: renderers can be expensive (markdown parsing, media decoding) and
 * the owning node re-renders on unrelated canvas updates. */
export const ViewerContent = React.memo(function ViewerContent({
  datatype,
  value,
}: {
  datatype: string;
  value: unknown;
}) {
  const renderer = resolveViewerRenderer(datatype);

  if (!renderer) {
    return <ViewerFallback datatype={datatype} value={value} />;
  }

  const Renderer = renderer.Component;

  return <Renderer value={value} />;
});

export function ViewerHint({ children }: { children: React.ReactNode }) {
  return <p className="text-muted-foreground text-xs">{children}</p>;
}

export function ViewerNode({
  title,
  naming,
  datatype,
  value,
  state = "idle",
  lifted = false,
  resizable = false,
  onSizeChange,
  onMediaCardSize,
  expanded,
  onExpandedChange,
  emptyHint = "Wire an output to view it.",
  headerActions,
  onSelectVersion,
  selectingVersion,
  slides,
  passesSelected = false,
  currentKey,
  onCurrentKeyChange,
  onRequestPayloads,
  onRequestThumbs,
  hint,
  streamSlot,
  renderStreamingSlide,
  holdCurrent = false,
  pending,
  children,
  className,
  comparison,
}: ViewerNodeProps) {
  const [internalExpanded, setInternalExpanded] = React.useState(false);
  const isExpanded = expanded ?? internalExpanded;
  const setExpanded = React.useCallback(
    (next: boolean) => {
      setInternalExpanded(next);
      onExpandedChange?.(next);
    },
    [onExpandedChange]
  );
  const [stateBag] = React.useState(() => new Map<string, unknown>());
  const collectionNavigation = React.useRef<ViewerCarouselNavigation | null>(
    null
  );
  const cardElement = React.useRef<HTMLElement | null>(null);
  const contentRegion = React.useRef<HTMLDivElement | null>(null);
  const onMediaCardSizeRef = React.useRef(onMediaCardSize);
  onMediaCardSizeRef.current = onMediaCardSize;
  const visual = datatype === "image" || datatype === "video";
  // Stable, so a new owner callback does not re-render every media element.
  const reportMediaSize = React.useCallback<ViewerMediaSizeReporter>(
    (media, pane, sizing) => {
      const card = cardElement.current;
      const onSize = onMediaCardSizeRef.current;
      if (!(card && onSize)) {
        return;
      }
      if (sizing === "content") {
        const region = contentRegion.current;
        if (!region) {
          return;
        }
        const cardStyle = getComputedStyle(card);
        const regionStyle = getComputedStyle(region);
        const width = Number.parseFloat(cardStyle.width);
        const chromeHeight =
          Number.parseFloat(cardStyle.height) -
          Number.parseFloat(regionStyle.height) +
          Number.parseFloat(regionStyle.paddingTop) +
          Number.parseFloat(regionStyle.paddingBottom);
        if (width > 0 && Number.isFinite(chromeHeight)) {
          onSize(
            viewerCardSizeForContent({
              width,
              contentHeight: media.height,
              chromeHeight,
              minHeight: VIEWER_MIN_HEIGHT,
              maxHeight: VIEWER_MAX_HEIGHT,
            })
          );
        }
        return;
      }
      // Measured, not summed from tokens: header, input row, and region inset
      // all change with naming, hints, and wired rows. Rects keep the
      // sub-pixel rows that `clientHeight` rounds away, but they carry the
      // canvas zoom; the card's own layout size divides it back out. Dividing
      // leaves float noise (32.0000001) that rounding the card up turns into a
      // whole extra pixel, so snap to the 1/64px grid layout itself uses.
      const cardRect = card.getBoundingClientRect();
      const paneRect = pane.getBoundingClientRect();
      const zoom = cardRect.height / card.offsetHeight;
      const unzoom = (screenPx: number) =>
        Math.round((screenPx / zoom) * LAYOUT_UNITS_PER_PX) /
        LAYOUT_UNITS_PER_PX;
      onSize(
        viewerCardSizeForMedia({
          media,
          chrome: {
            width: unzoom(cardRect.width - paneRect.width),
            height: unzoom(cardRect.height - paneRect.height),
          },
          mediaMaxHeight: visual
            ? MEDIA_NODE_PREVIEW_MAX_PX
            : VIEWER_MEDIA_MAX_HEIGHT_PX,
          min: {
            width: VIEWER_MIN_WIDTH,
            height: visual ? VISUAL_MIN_HEIGHT : VIEWER_MIN_HEIGHT,
          },
          max: { width: VIEWER_MAX_WIDTH, height: VIEWER_MAX_HEIGHT },
        })
      );
    },
    [visual]
  );

  const galleryMode = slides !== undefined && slides.length > 0;
  const showPending = pending !== undefined && !galleryMode;
  const currentSlide = galleryMode
    ? (slides.find((slide) => slide.key === currentKey) ?? slides[0])
    : undefined;
  // In gallery mode every value-driven affordance reads the current slide.
  const activeDatatype = galleryMode
    ? (currentSlide?.datatype ?? null)
    : datatype;
  const activeValue =
    galleryMode && currentSlide?.status === "streaming"
      ? undefined
      : galleryMode
        ? currentSlide?.value
        : showPending
          ? undefined
          : value;
  const media =
    (!galleryMode || currentSlide?.status === "ready") &&
    isViewerMediaRef(activeValue) &&
    activeValue.kind === activeDatatype
      ? activeValue
      : undefined;
  const frameKind =
    activeDatatype === "image" || activeDatatype === "video"
      ? activeDatatype
      : null;
  const fullBleed =
    frameKind !== null &&
    !comparison?.active &&
    !isExpanded &&
    (showPending || galleryMode || Boolean(media));
  const overlayInput = fullBleed && !comparison;
  const fileDetails =
    fullBleed && frameKind ? (
      <MediaMetadata kind={frameKind} meta={media ?? {}} />
    ) : null;
  const notice =
    galleryMode && passesSelected
      ? notPassedNotice(slides, currentSlide)
      : undefined;
  const overlayTitle = naming?.name?.trim() || naming?.kind || title;
  const indexLayout = galleryMode
    ? (resolveViewerRenderer(slides[0].datatype)?.indexLayout ?? "tabs")
    : "tabs";
  const renderComparison = () =>
    comparison?.active && comparison.image ? (
      <ViewerComparisonImage {...comparison.image} />
    ) : null;
  const renderSlide = (slide: ViewerCollectionSlide) =>
    slide.status === "streaming" && renderStreamingSlide ? (
      renderStreamingSlide(slide.key)
    ) : comparison?.active && slide.key === currentSlide?.key ? (
      renderComparison()
    ) : (
      <ViewerContent datatype={slide.datatype} value={slide.value} />
    );
  const collection = galleryMode ? (
    indexLayout === "strip" ? (
      <ViewerCarousel
        currentKey={currentSlide?.key ?? null}
        holdCurrent={holdCurrent}
        navigationRef={collectionNavigation}
        notice={notice}
        noticeAbove={comparison?.active}
        onCurrentKeyChange={onCurrentKeyChange}
        onRequestPayloads={onRequestPayloads}
        onRequestThumbs={onRequestThumbs}
        onSelectVersion={onSelectVersion}
        renderSlide={renderSlide}
        selectingVersion={selectingVersion}
        slides={slides}
      />
    ) : (
      <ViewerTabs
        currentKey={currentSlide?.key ?? null}
        navigationRef={collectionNavigation}
        notice={notice}
        onCurrentKeyChange={onCurrentKeyChange}
        onRequestPayloads={onRequestPayloads}
        onRequestThumbs={onRequestThumbs}
        onSelectVersion={onSelectVersion}
        renderSlide={renderSlide}
        selectingVersion={selectingVersion}
        slides={slides}
      />
    )
  ) : null;
  let content: React.ReactNode;

  if (galleryMode) {
    content = collection;
  } else if (comparison?.active && comparison.image && !showPending) {
    content = (
      <ViewerMediaSizeContext.Provider value={reportMediaSize}>
        {renderComparison()}
      </ViewerMediaSizeContext.Provider>
    );
  } else if (datatype === null) {
    content = <ViewerHint>{emptyHint}</ViewerHint>;
  } else if (showPending) {
    content = (
      <ViewerMediaSizeContext.Provider value={reportMediaSize}>
        <ViewerSkeleton aspect={pending.aspect} />
      </ViewerMediaSizeContext.Provider>
    );
  } else if (value === undefined) {
    content = streamSlot ?? <ViewerHint>Waiting for output…</ViewerHint>;
  } else {
    content = (
      <ViewerMediaSizeContext.Provider value={reportMediaSize}>
        <ViewerContent datatype={datatype} value={value} />
      </ViewerMediaSizeContext.Provider>
    );
  }

  const minHeight =
    galleryMode && indexLayout === "strip"
      ? VIEWER_GALLERY_MIN_HEIGHT
      : overlayInput
        ? VISUAL_MIN_HEIGHT
        : VIEWER_MIN_HEIGHT;
  const { resizer, cardRef } = useHoverResizer({
    maxHeight: VIEWER_MAX_HEIGHT,
    maxWidth: VIEWER_MAX_WIDTH,
    minHeight,
    minWidth: VIEWER_MIN_WIDTH,
    onSizeChange,
    resizable,
  });
  const setCardRef = React.useCallback(
    (element: HTMLElement | null) => {
      cardElement.current = element;
      cardRef(element);
    },
    [cardRef]
  );

  return (
    <ViewerStateContext.Provider value={stateBag}>
      <Node
        className={cn(
          "flex h-full max-h-160 min-h-40 w-full min-w-64 max-w-180 flex-col",
          className
        )}
        lifted={lifted}
        ref={setCardRef}
        state={state}
      >
        {resizer}
        <Node.Header>
          <Node.Status hint={hint} />
          {naming ? (
            <Node.Title {...naming} />
          ) : (
            <Node.Title>{title}</Node.Title>
          )}
          <Node.HeaderActions>
            <Node.Action
              aria-label="Expand viewer"
              disabled={activeDatatype === null}
              onClick={() => setExpanded(!isExpanded)}
            >
              <Maximize2 />
            </Node.Action>
            <ViewerActions datatype={activeDatatype} value={activeValue} />
            {headerActions}
          </Node.HeaderActions>
        </Node.Header>
        <Node.ConnectionOverlay active={overlayInput} details={fileDetails}>
          {children}
        </Node.ConnectionOverlay>
        <AnimatePresence initial={false}>
          {comparison ? (
            <ExpandBlock key="comparison-mode">
              <Node.Section className="pt-0">
                <div className="flex gap-2">
                  <Node.Action
                    aria-pressed={!comparison.active}
                    onClick={() => comparison.onActiveChange(false)}
                    shape="text"
                  >
                    Result
                  </Node.Action>
                  <Node.Action
                    aria-pressed={comparison.active}
                    onClick={() => comparison.onActiveChange(true)}
                    shape="text"
                  >
                    Compare
                  </Node.Action>
                  {fileDetails}
                </div>
              </Node.Section>
            </ExpandBlock>
          ) : null}
        </AnimatePresence>
        <div
          // A gallery sizes itself to this region, so the region has to be a
          // flex parent: the node card is auto-height until it is resized, so
          // a percentage height inside it resolves against nothing and the
          // index strip is laid out past the card's max height. Body content
          // that is not a gallery keeps scrolling instead of being squeezed.
          className={cn(
            "nowheel min-h-0 flex-1 overflow-y-auto",
            (galleryMode || comparison?.active) && "flex flex-col",
            fullBleed && !galleryMode
              ? "rounded-b-node"
              : [NODE_SHELL_PAD_Y_CLASS, NODE_BODY_PAD_X_CLASS],
            fullBleed && galleryMode && "pt-0"
          )}
          data-slot="viewer-content-region"
          ref={contentRegion}
        >
          {isExpanded && activeDatatype !== null ? (
            <ViewerHint>Showing in fullscreen.</ViewerHint>
          ) : (
            <ViewerPreviewContext.Provider value={fullBleed}>
              {content}
            </ViewerPreviewContext.Provider>
          )}
        </div>
      </Node>
      <AnimatePresence>
        {isExpanded && activeDatatype !== null ? (
          <ViewerOverlay
            collection={collection}
            content={
              !galleryMode && comparison?.active
                ? renderComparison()
                : undefined
            }
            controls={
              comparison ? (
                <div className="flex gap-2">
                  <Node.Action
                    aria-pressed={!comparison.active}
                    onClick={() => comparison.onActiveChange(false)}
                    shape="text"
                  >
                    Result
                  </Node.Action>
                  <Node.Action
                    aria-pressed={comparison.active}
                    onClick={() => comparison.onActiveChange(true)}
                    shape="text"
                  >
                    Compare
                  </Node.Action>
                </div>
              ) : undefined
            }
            datatype={activeDatatype}
            key="viewer-overlay"
            onClose={() => setExpanded(false)}
            onNext={() => collectionNavigation.current?.next()}
            onPrevious={() => collectionNavigation.current?.prev()}
            title={overlayTitle}
            value={activeValue}
          />
        ) : null}
      </AnimatePresence>
    </ViewerStateContext.Provider>
  );
}
