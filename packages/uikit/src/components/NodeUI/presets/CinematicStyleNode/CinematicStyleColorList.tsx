import type { ReactNode } from "react";
import { X } from "@/icons";
import { nameColor } from "@/utils/color";

/** One row per color: swatch, name, hex, remove. The list grows taller,
 *  never wider; the longest name fits the name column (measured 2026-10-15). */
export function CinematicStyleColorList({
  colors,
  onRemove,
  renderSwatch,
  emptyHint,
}: {
  colors: readonly string[];
  onRemove: (index: number) => void;
  /** Wraps the swatch, e.g. in a color picker trigger. */
  renderSwatch?: (swatch: ReactNode, index: number) => ReactNode;
  emptyHint: string;
}) {
  if (colors.length === 0) {
    return <p className="text-meta text-muted-foreground">{emptyHint}</p>;
  }
  return (
    <ul className="flex flex-col gap-1" data-slot="cinematic-style-colors">
      {colors.map((color, index) => {
        const name = nameColor(color);
        const swatch = (
          <svg
            aria-hidden="true"
            className="size-3.5 shrink-0 rounded-sm ring-1 ring-black/20"
            viewBox="0 0 1 1"
          >
            <rect fill={color} height={1} width={1} />
          </svg>
        );
        return (
          <li
            className="flex h-[22px] items-center gap-2"
            data-slot="cinematic-style-color"
            // biome-ignore lint/suspicious/noArrayIndexKey: two rows may share a color
            key={index}
          >
            {renderSwatch ? renderSwatch(swatch, index) : swatch}
            <span className="min-w-0 flex-1 truncate text-foreground text-xs">
              {name}
            </span>
            <span className="shrink-0 font-mono text-meta text-muted-foreground">
              {color}
            </span>
            <button
              aria-label={`Remove ${name}`}
              className="grid size-5 shrink-0 place-items-center rounded text-muted-foreground hover:text-foreground"
              onClick={() => onRemove(index)}
              type="button"
            >
              <X aria-hidden className="size-3.5" />
            </button>
          </li>
        );
      })}
    </ul>
  );
}
