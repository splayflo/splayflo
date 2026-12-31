import { useState } from "react";
import { NodeAction } from "@/components/NodeUI/Node/NodeAction";
import { formatBytes } from "@/components/NodeUI/presets/ImageNode/formatBytes";
import { formatDuration } from "@/components/NodeUI/presets/MediaNode/formatDuration";
import type {
  MediaNodeKind,
  MediaNodeMeta,
} from "@/components/NodeUI/presets/MediaNode/MediaNode.types";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/Tooltip";
import { Info } from "@/icons";
import { cn } from "@/utils/cn";

export function MediaMetadata({
  format,
  kind,
  meta,
}: {
  format?: string;
  kind: MediaNodeKind | "model";
  meta: Partial<MediaNodeMeta>;
}) {
  const [open, setOpen] = useState(false);
  const { width, height, size, durationMs } = meta;
  const name = typeof meta.name === "string" ? meta.name : undefined;
  const stats = [
    format,
    typeof width === "number" && typeof height === "number"
      ? `${width}×${height}`
      : undefined,
    kind === "video" && typeof durationMs === "number"
      ? formatDuration(durationMs)
      : undefined,
    typeof size === "number" ? formatBytes(size) : undefined,
  ]
    .filter(Boolean)
    .join(" · ");
  const summary = [name, stats].filter(Boolean).join(" · ");

  if (kind !== "audio") {
    return (
      <TooltipProvider>
        <Tooltip onOpenChange={setOpen} open={open && Boolean(summary)}>
          <TooltipTrigger asChild>
            <NodeAction
              aria-description={summary || undefined}
              aria-hidden={!summary}
              aria-label="File details"
              className={cn(
                "transition-[opacity,background-color,color]",
                summary
                  ? "group-hover/node:pointer-events-auto group-has-[:focus-visible]/node:pointer-events-auto"
                  : "pointer-events-none disabled:opacity-0"
              )}
              data-slot={summary ? "media-metadata" : "pending-details"}
              disabled={!summary}
              onClick={() => setOpen(true)}
            >
              <Info />
            </NodeAction>
          </TooltipTrigger>
          <TooltipContent className="wrap-anywhere max-w-72" side="bottom">
            {name && <div>{name}</div>}
            {stats && <div className="text-muted-foreground">{stats}</div>}
          </TooltipContent>
        </Tooltip>
      </TooltipProvider>
    );
  }
  if (!summary) {
    return null;
  }
  return (
    <p
      className="flex min-w-0 gap-1 whitespace-nowrap text-meta text-muted-foreground"
      data-slot="media-metadata"
      title={summary}
    >
      {name && (
        <span className="min-w-0 truncate" data-slot="media-meta-name">
          {name}
        </span>
      )}
      {stats && (
        <span className="shrink-0" data-slot="media-meta-stats">
          {name && "· "}
          {stats}
        </span>
      )}
    </p>
  );
}
