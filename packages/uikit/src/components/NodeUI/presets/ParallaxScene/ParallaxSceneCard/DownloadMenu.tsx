import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/DropdownMenu";
import { Node } from "@/components/NodeUI/Node";
import { ChevronDown, Download } from "@/icons";

type DownloadMenuProps = {
  disabled: boolean;
  mp4Enabled: boolean;
  /** A GIF being encoded: frames done of all. */
  gifProgress?: { done: number; total: number } | null;
  onMp4: () => void;
  onGif?: () => void;
};

/** Offers the rendered MP4 and, on cards with a GIF encoder, a GIF. */
export function DownloadMenu({
  disabled,
  mp4Enabled,
  gifProgress,
  onMp4,
  onGif,
}: DownloadMenuProps) {
  if (gifProgress) {
    return (
      <span
        aria-live="polite"
        className="text-meta text-muted-foreground tabular-nums"
      >
        {`GIF ${Math.round((gifProgress.done / Math.max(1, gifProgress.total)) * 100)}%`}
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
        <DropdownMenuItem disabled={!mp4Enabled} onSelect={onMp4}>
          MP4
        </DropdownMenuItem>
        {onGif && (
          <DropdownMenuItem onSelect={onGif}>
            GIF (480 px, 20 fps)
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
