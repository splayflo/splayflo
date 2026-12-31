import { Check } from "@/icons";
import { cn } from "@/utils/cn";
import { Node } from "../../Node";
import { offersVersion } from "./offersVersion";
import type { ViewerCollectionSlide } from "./ViewerCarousel.types";

type VersionCheckProps = {
  slide: ViewerCollectionSlide;
  /** The slide on show: touch has no hover, so the button stays on it. */
  viewed: boolean;
  onSelectVersion?: (key: string) => void;
  selectingVersion?: boolean;
  /** Where it sits in its `group/version` host. */
  className?: string;
};

/**
 * One 18px glass square for a version in a collection index (a strip tile, a
 * tab row). A primary check marks the current version, as in the version
 * picker; a muted check button makes a hovered version current. The host
 * carries `group/version` and renders this as a sibling of its own button,
 * since a button cannot nest inside another.
 */
export function VersionCheck({
  slide,
  viewed,
  onSelectVersion,
  selectingVersion = false,
  className,
}: VersionCheckProps) {
  if (slide.isSelectedVersion === true) {
    return (
      <span
        aria-label={
          slide.takePosition !== undefined
            ? "Selected take"
            : "Selected version"
        }
        className={cn(
          "flex size-[1.125rem] items-center justify-center rounded bg-glass-bg/92 text-primary",
          className
        )}
        role="note"
      >
        <Check className="size-3" />
      </span>
    );
  }
  if (!(onSelectVersion && offersVersion(slide))) {
    return null;
  }
  return (
    <Node.Action
      aria-label="Use this version"
      className={cn(
        "bg-glass-bg/92",
        // A mouse reveals it on the hovered host. Touch has no hover, so it
        // shows on the viewed slide instead — the rule the version picker's
        // delete target follows.
        "pointer-fine:opacity-0 pointer-fine:transition-opacity pointer-fine:focus-visible:opacity-100 pointer-fine:group-hover/version:opacity-100",
        !viewed && "pointer-coarse:hidden",
        className
      )}
      disabled={selectingVersion}
      onClick={() => onSelectVersion(slide.key)}
      shape="inline"
      title="Use this version"
    >
      <Check />
    </Node.Action>
  );
}
