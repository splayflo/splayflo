import { TileGroup } from "@/components/TileGroup";
import { cn } from "@/utils/cn";

export type RatioTileShape = {
  width: number;
  height: number;
};

export type RatioTileItem = {
  value: string;
  label: string;
  /** Spoken name when the visible label is terse (e.g. "Portrait 4:3" for "3:4"). */
  ariaLabel?: string;
  /** Omitted for a value with no shape of its own, such as "auto". */
  ratio?: RatioTileShape;
};

export type RatioTileGroupProps = {
  value: string;
  onValueChange: (value: string) => void;
  /** Pressing the tile already on; contract settings record it as a choice. */
  onValueReselect?: (value: string) => void;
  items: readonly RatioTileItem[];
  disabled?: boolean;
  className?: string;
};

/** Side of the square the drawn shape is fitted into, in viewBox units. */
const SHAPE_BOX = 16;
const VIEWBOX = 20;
/** An 8:1 ratio would draw a 2-unit sliver; below this it stops reading. */
const MIN_SHAPE_SIDE = 2;

function fitShape(ratio: RatioTileShape) {
  const scale = SHAPE_BOX / Math.max(ratio.width, ratio.height);
  const width = Math.max(MIN_SHAPE_SIDE, ratio.width * scale);
  const height = Math.max(MIN_SHAPE_SIDE, ratio.height * scale);
  return {
    x: (VIEWBOX - width) / 2,
    y: (VIEWBOX - height) / 2,
    width,
    height,
  };
}

function TileShape(props: { ratio?: RatioTileShape }) {
  // No ratio: a dashed square, read as "any shape".
  const rect =
    props.ratio === undefined
      ? {
          x: (VIEWBOX - SHAPE_BOX) / 2,
          y: (VIEWBOX - SHAPE_BOX) / 2,
          width: SHAPE_BOX,
          height: SHAPE_BOX,
        }
      : fitShape(props.ratio);
  return (
    <svg
      aria-hidden="true"
      className="size-5 shrink-0"
      data-slot="ratio-tile-shape"
      viewBox={`0 0 ${VIEWBOX} ${VIEWBOX}`}
    >
      <rect
        fill="none"
        height={rect.height}
        rx={1.5}
        stroke="currentColor"
        strokeDasharray={props.ratio === undefined ? "2.5 2" : undefined}
        strokeWidth={1.5}
        width={rect.width}
        x={rect.x}
        y={rect.y}
      />
    </svg>
  );
}

/**
 * A single-choice group of tiles, each drawing its option's width:height.
 * For option sets too long for a SegmentedControl track, where the shape
 * itself is the fastest way to tell the options apart.
 */
export function RatioTileGroup(props: RatioTileGroupProps) {
  return (
    <TileGroup
      // 2.5rem puts eight tiles on a row of the LLM card's 352px settings
      // column, so auto plus seven ratios is one row instead of seven and a
      // stray.
      className={cn(
        "grid-cols-[repeat(auto-fit,minmax(2.5rem,1fr))]",
        props.className
      )}
      disabled={props.disabled}
      groupSlot="ratio-tile-group"
      items={props.items.map((item) => ({
        value: item.value,
        label: item.label,
        ariaLabel: item.ariaLabel,
        glyph: <TileShape ratio={item.ratio} />,
      }))}
      onValueChange={props.onValueChange}
      onValueReselect={props.onValueReselect}
      tileSlot="ratio-tile"
      value={props.value}
    />
  );
}
