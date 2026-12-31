import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/DropdownMenu";
import { Node } from "@/components/NodeUI/Node";
import {
  DEPTH_LIGHT_GIF_FPS,
  DEPTH_LIGHT_GIF_LONG_SIDE_PX,
} from "@/components/NodeUI/presets/DepthLight/constants";
import type { DepthLightMoment } from "@/components/NodeUI/presets/DepthLight/DepthLight.types";
import { ChevronDown, Download, Square } from "@/icons";
import type { DepthLightDownload } from "./useDepthLightDownload";

type DepthLightDownloadMenuProps = {
  disabled: boolean;
  moment: DepthLightMoment;
  mp4Enabled: boolean;
  files: DepthLightDownload;
  onMp4: () => void;
};

/** Download ▾: a full-size PNG of the shown keyframe, the rendered MP4, or a small GIF the card makes. */
export function DepthLightDownloadMenu({
  disabled,
  moment,
  mp4Enabled,
  files,
  onMp4,
}: DepthLightDownloadMenuProps) {
  if (files.running) {
    const { kind, done, total } = files.running;
    return (
      <span className="flex items-center gap-1">
        <span
          aria-live="polite"
          className="text-meta text-muted-foreground tabular-nums"
        >
          {kind === "gif"
            ? `GIF ${Math.round((done / Math.max(1, total)) * 100)}%`
            : "PNG…"}
        </span>
        <Node.Action
          aria-label="Stop download"
          onClick={files.stop}
          shape="icon"
          title="Stop download"
        >
          <Square aria-hidden />
        </Node.Action>
      </span>
    );
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Node.Action disabled={disabled} shape="text">
          <Download aria-hidden />
          Download
          <ChevronDown aria-hidden />
        </Node.Action>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        <DropdownMenuItem onSelect={() => files.startPng(moment)}>
          {`PNG · ${moment === "start" ? "Start" : "End"}, full size`}
        </DropdownMenuItem>
        <DropdownMenuItem disabled={!mp4Enabled} onSelect={onMp4}>
          MP4
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={files.startGif}>
          {`GIF (${DEPTH_LIGHT_GIF_LONG_SIDE_PX} px, ${DEPTH_LIGHT_GIF_FPS} fps)`}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
