import * as React from "react";
import { MediaMetadata } from "@/components/NodeUI/presets/MediaMetadata";
import {
  MEDIA_NODE_PREVIEW_MAX_CLASS,
  MEDIA_NODE_WIDTH_CLASS,
} from "@/components/NodeUI/presets/MediaNode/MediaNode.tokens";
import { ImagePlus } from "@/icons";
import { cn } from "@/utils/cn";
import { Button } from "../../../Button";
import { Node } from "../../Node";
import type { ImageNodeProps } from "./ImageNode.types";

const PHASE_FALLBACK_LABEL: Record<string, string> = {
  empty: "Empty",
  loading: "Storing",
  ready: "Image",
  error: "Error",
};

export function ImageNode({
  title,
  naming,
  phase,
  onFiles,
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
}: ImageNodeProps) {
  const inputRef = React.useRef<HTMLInputElement>(null);
  const [dragActive, setDragActive] = React.useState(false);

  const emitFiles = React.useCallback(
    (list: ArrayLike<File> | null | undefined) => {
      const files = list ? Array.from(list) : [];
      if (files.length > 0) {
        onFiles(files);
      }
    },
    [onFiles]
  );

  const ready = phase === "ready" && src && meta;
  const openPicker = () => inputRef.current?.click();

  return (
    <Node
      className={cn(MEDIA_NODE_WIDTH_CLASS, className)}
      lifted={lifted}
      state={state}
    >
      <Node.Header>
        <Node.Status
          hint={hint}
          label={statusLabel ?? PHASE_FALLBACK_LABEL[phase] ?? phase}
        />
        {naming ? <Node.Title {...naming} /> : <Node.Title>{title}</Node.Title>}
        <Node.HeaderActions>{headerActions}</Node.HeaderActions>
      </Node.Header>

      <Node.Section className={cn("nodrag nopan", ready && "relative pt-0")}>
        {/* biome-ignore lint/a11y/useSemanticElements: drop target with nested buttons — not a single button */}
        <div
          className={cn(
            "flex min-h-32 w-full flex-col items-center justify-center gap-2 rounded-md border border-border border-dashed p-3 text-center",
            ready &&
              "relative -mx-4 -mb-3 min-h-24 w-auto self-stretch rounded-none border-0 p-0",
            dragActive && "border-primary bg-primary/5",
            dragActive && ready && "outline outline-primary -outline-offset-2"
          )}
          data-slot="image-dropzone"
          onDragLeave={() => setDragActive(false)}
          onDragOver={(event) => {
            event.preventDefault();
            setDragActive(true);
          }}
          onDrop={(event) => {
            event.preventDefault();
            setDragActive(false);
            emitFiles(event.dataTransfer?.files);
          }}
          onPaste={(event) => emitFiles(event.clipboardData?.files)}
          role="button"
          tabIndex={-1}
        >
          {phase === "empty" && (
            <>
              <p className="text-muted-foreground text-xs">
                Drop an image here
              </p>
              <Button onClick={openPicker} size="sm" variant="outline">
                <ImagePlus aria-hidden className="size-4" />
                Pick image
              </Button>
            </>
          )}

          {phase === "loading" && (
            <p className="text-muted-foreground text-xs">Storing image…</p>
          )}

          {ready && (
            <img
              alt={meta.name}
              className={cn(
                "w-full rounded-b-node object-contain",
                MEDIA_NODE_PREVIEW_MAX_CLASS
              )}
              height={meta.height}
              src={src}
              width={meta.width}
            />
          )}

          {phase === "error" && (
            <>
              <p className="text-destructive text-xs">
                {errorMessage ?? "Something went wrong"}
              </p>
              <Button onClick={openPicker} size="sm" variant="outline">
                <ImagePlus aria-hidden className="size-4" />
                Pick image
              </Button>
            </>
          )}
        </div>

        <input
          accept="image/*"
          aria-label="Pick image file"
          className="hidden"
          onChange={(event) => {
            emitFiles(event.target.files);
            event.target.value = "";
          }}
          ref={inputRef}
          type="file"
        />

        <Node.ConnectionOverlay
          active={Boolean(ready)}
          details={meta && <MediaMetadata kind="image" meta={meta} />}
          edge="top"
          outputValue={meta?.name}
        >
          {children}
        </Node.ConnectionOverlay>
      </Node.Section>
    </Node>
  );
}
