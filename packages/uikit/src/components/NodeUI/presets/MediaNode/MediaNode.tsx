import * as React from "react";
import { MediaMetadata } from "@/components/NodeUI/presets/MediaMetadata";
import { FileAudio, FileImage, FileVideo } from "@/icons";
import { clipboardMediaFiles } from "@/utils/clipboardMediaFiles";
import { cn } from "@/utils/cn";
import { Button } from "../../../Button";
import { Node } from "../../Node";
import { useHoverResizer } from "../useHoverResizer/useHoverResizer";
import { AudioSourcePlayer } from "./AudioSourcePlayer";

import {
  MEDIA_NODE_HEADER_PX,
  MEDIA_NODE_IMAGE_MIN_PX,
  MEDIA_NODE_PREVIEW_MAX_CLASS,
  MEDIA_NODE_PREVIEW_MAX_PX,
  MEDIA_NODE_RESIZE_MAX_HEIGHT_CLASS,
  MEDIA_NODE_RESIZE_MAX_HEIGHT_PX,
  MEDIA_NODE_RESIZE_MAX_WIDTH_CLASS,
  MEDIA_NODE_RESIZE_MAX_WIDTH_PX,
  MEDIA_NODE_RESIZE_MIN_HEIGHT_CLASS,
  MEDIA_NODE_RESIZE_MIN_HEIGHT_PX,
  MEDIA_NODE_RESIZE_MIN_WIDTH_CLASS,
  MEDIA_NODE_RESIZE_MIN_WIDTH_PX,
  MEDIA_NODE_WIDTH_CLASS,
  MEDIA_NODE_WIDTH_PX,
  MEDIA_NODE_ZONE_MIN_CLASS,
  MEDIA_NODE_ZONE_MIN_PX,
} from "./MediaNode.tokens";
import type { MediaNodeKind, MediaNodeProps } from "./MediaNode.types";

import { MediaResizeCorners } from "./MediaResizeCorners";

const PHASE_LABELS: Record<string, string> = {
  empty: "Empty",
  loading: "Storing",
  ready: "Ready",
  error: "Error",
};

const KIND_ICONS = {
  audio: FileAudio,
  image: FileImage,
  video: FileVideo,
} satisfies Record<MediaNodeKind, React.ComponentType<{ className?: string }>>;

const KIND_ARTICLES: Record<MediaNodeKind, string> = {
  audio: "an",
  image: "an",
  video: "a",
};

export function MediaNode({
  title,
  naming,
  kind,
  phase,
  onFiles,
  accept,
  state = "idle",
  statusLabel,
  hint,
  src,
  meta,
  errorMessage,
  lifted,
  headerActions,
  children,
  className,
  resizable = false,
  sized: pinned = false,
  onSizeChange,
}: MediaNodeProps) {
  const inputRef = React.useRef<HTMLInputElement>(null);
  const [dragActive, setDragActive] = React.useState(false);
  const Icon = KIND_ICONS[kind];
  const showsPreview = phase === "ready" && Boolean(src) && Boolean(meta);
  const audioPreview = showsPreview && kind === "audio";
  const framesPreview = showsPreview && !audioPreview;
  const headerRef = React.useRef<HTMLDivElement>(null);
  const { width = 0, height = 0 } = meta ?? {};
  const ratio = framesPreview && width > 0 && height > 0 ? width / height : 0;
  const hasRatio = ratio > 0 && Number.isFinite(ratio);
  const minPreview =
    kind === "video" ? MEDIA_NODE_ZONE_MIN_PX : MEDIA_NODE_IMAGE_MIN_PX;
  const renderCorners = React.useCallback(
    (
      onResize: () => void,
      onEnd: (size: { width: number; height: number }) => void
    ) => (
      <MediaResizeCorners
        headerRef={headerRef}
        minPreview={minPreview}
        onEnd={onEnd}
        onResize={onResize}
        ratio={ratio}
      />
    ),
    [minPreview, ratio]
  );
  const { resizer, cardRef, resizing } = useHoverResizer({
    maxHeight: MEDIA_NODE_RESIZE_MAX_HEIGHT_PX,
    maxWidth: MEDIA_NODE_RESIZE_MAX_WIDTH_PX,
    minHeight: framesPreview
      ? MEDIA_NODE_HEADER_PX + minPreview
      : MEDIA_NODE_RESIZE_MIN_HEIGHT_PX,
    minWidth: MEDIA_NODE_RESIZE_MIN_WIDTH_PX,
    onSizeChange,
    renderCorners: hasRatio ? renderCorners : undefined,
    resizable,
  });
  const sized = pinned || resizing;
  // A capped portrait should already hug the visible picture before the
  // first move. Let the native media width, not the title, size that card.
  const portraitWidth =
    !sized &&
    hasRatio &&
    ratio * MEDIA_NODE_PREVIEW_MAX_PX < MEDIA_NODE_WIDTH_PX
      ? Math.max(
          MEDIA_NODE_RESIZE_MIN_WIDTH_PX,
          Math.round(ratio * MEDIA_NODE_PREVIEW_MAX_PX)
        )
      : undefined;
  // The preview only has a height to fill once a pinned card gives the flex
  // chain above it one. While the card hugs, the cap is the whole size.
  const previewClass = cn(
    "rounded-b-node object-contain",
    sized ? "h-full max-h-full" : MEDIA_NODE_PREVIEW_MAX_CLASS,
    portraitWidth ? "max-w-none" : "w-full",
    kind === "video" ? "min-h-32" : "min-h-24"
  );

  const emitFiles = (list: ArrayLike<File> | null | undefined) => {
    const files = list ? Array.from(list) : [];
    if (files.length > 0) {
      onFiles(files);
    }
  };

  return (
    <Node
      className={cn(
        // Fill the pinned wrapper during the first drag, before the owner
        // records a manual size on release.
        sized
          ? cn(
              "flex h-full w-full flex-col",
              MEDIA_NODE_RESIZE_MIN_WIDTH_CLASS,
              !framesPreview && MEDIA_NODE_RESIZE_MIN_HEIGHT_CLASS,
              MEDIA_NODE_RESIZE_MAX_WIDTH_CLASS,
              MEDIA_NODE_RESIZE_MAX_HEIGHT_CLASS
            )
          : kind === "audio"
            ? "w-72"
            : portraitWidth
              ? "w-fit"
              : MEDIA_NODE_WIDTH_CLASS,
        className
      )}
      lifted={lifted}
      ref={cardRef}
      state={state}
    >
      {resizer}
      <Node.Header
        className={portraitWidth ? "[contain:inline-size]" : undefined}
        ref={headerRef}
      >
        <Node.Status
          hint={hint}
          label={statusLabel ?? PHASE_LABELS[phase] ?? phase}
        />
        {naming ? <Node.Title {...naming} /> : <Node.Title>{title}</Node.Title>}
        <Node.HeaderActions>{headerActions}</Node.HeaderActions>
      </Node.Header>
      <Node.Section
        className={cn(
          "nodrag nopan",
          framesPreview && "relative pt-0",
          sized && "min-h-0 flex-1"
        )}
      >
        {/* biome-ignore lint/a11y/noNoninteractiveElementInteractions: drop and paste are passive events; the section contains the actual picker control */}
        <section
          aria-label={`${kind} dropzone`}
          className={cn(
            "flex w-full flex-col items-center justify-center gap-2 rounded-md border border-border border-dashed p-3 text-center",
            MEDIA_NODE_ZONE_MIN_CLASS,
            framesPreview &&
              "-mx-4 -mb-3 min-h-0 w-auto gap-0 self-stretch rounded-none border-0 p-0",
            audioPreview && "min-h-0 gap-0 border-0 p-0 text-left",
            sized && framesPreview && "flex-1",
            dragActive && "border-primary bg-primary/5",
            dragActive &&
              showsPreview &&
              "outline outline-primary -outline-offset-2"
          )}
          data-slot="media-dropzone"
          onDragLeave={() => setDragActive(false)}
          onDragOver={(event) => {
            event.preventDefault();
            // Symmetric with onDrop below: without this, dragover bubbles to
            // ReactFlow's root handler, which hit-tests this node, gets
            // "ignore" (correct — the node owns its own drop), and sets
            // dataTransfer.dropEffect = "none". Per the HTML drag-and-drop
            // model, a dragover that ends with the operation set to "none"
            // makes the browser fire dragleave/dragend instead of drop, so
            // onDrop below would never run for a real OS drag. Do not remove.
            event.stopPropagation();
            setDragActive(true);
          }}
          onDrop={(event) => {
            event.preventDefault();
            event.stopPropagation();
            setDragActive(false);
            emitFiles(event.dataTransfer?.files);
          }}
          onPaste={(event) =>
            emitFiles(clipboardMediaFiles(event.clipboardData))
          }
        >
          {phase === "empty" ? (
            <>
              <p className="text-muted-foreground text-xs">{`Drop ${KIND_ARTICLES[kind]} ${kind} here`}</p>
              <Button
                onClick={() => inputRef.current?.click()}
                size="sm"
                variant="outline"
              >
                <Icon aria-hidden className="size-4" />
                {`Pick ${kind}`}
              </Button>
            </>
          ) : null}
          {phase === "loading" ? (
            <p className="text-muted-foreground text-xs">{`Storing ${kind}…`}</p>
          ) : null}
          {showsPreview && src && meta ? (
            <div
              className={cn(
                "relative w-full",
                audioPreview && "grid gap-2",
                sized && framesPreview && "min-h-0 flex-1"
              )}
            >
              {kind === "image" ? (
                <img
                  alt={meta.name}
                  className={previewClass}
                  height={
                    portraitWidth ? MEDIA_NODE_PREVIEW_MAX_PX : meta.height
                  }
                  src={src}
                  width={portraitWidth ?? meta.width}
                />
              ) : null}
              {kind === "video" ? (
                <video
                  className={previewClass}
                  controls
                  playsInline
                  preload="metadata"
                  src={src}
                  width={portraitWidth}
                >
                  <track
                    kind="captions"
                    label="Captions"
                    src="data:text/vtt,WEBVTT"
                    srcLang="en"
                  />
                </video>
              ) : null}
              {kind === "audio" ? (
                <AudioSourcePlayer name={meta.name} src={src} />
              ) : null}
              {audioPreview && <MediaMetadata kind="audio" meta={meta} />}
            </div>
          ) : null}
          {phase === "error" ? (
            <>
              <p className="text-destructive text-xs">
                {errorMessage ?? "Something went wrong"}
              </p>
              <Button
                onClick={() => inputRef.current?.click()}
                size="sm"
                variant="outline"
              >
                <Icon aria-hidden className="size-4" />
                {`Pick ${kind}`}
              </Button>
            </>
          ) : null}
        </section>
        <input
          accept={accept}
          aria-label={`Pick ${kind} file`}
          className="hidden"
          multiple
          onChange={(event) => {
            emitFiles(event.target.files);
            event.target.value = "";
          }}
          ref={inputRef}
          type="file"
        />
        <Node.ConnectionOverlay
          active={framesPreview}
          details={meta && <MediaMetadata kind={kind} meta={meta} />}
          edge="top"
          outputValue={meta?.name}
        >
          {children}
        </Node.ConnectionOverlay>
      </Node.Section>
    </Node>
  );
}
