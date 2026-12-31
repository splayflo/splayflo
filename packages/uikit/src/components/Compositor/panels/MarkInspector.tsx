import { Button } from "@/components/Button";
import {
  COLOUR_WORDS,
  COMPOSITION_LIMITS,
  KIND_TITLES,
  LINE_WIDTH_LABELS,
  LINE_WIDTHS,
  PALETTE_COLORS,
  PALETTE_SWATCH_CLASS,
  TEXT_SIZE_LABELS,
  TEXT_SIZES,
} from "@/components/Compositor/constants";
import type {
  CompositionAction,
  CompositionMark,
} from "@/components/Compositor/types";
import { SegmentedControl } from "@/components/SegmentedControl";
import { Textarea } from "@/components/Textarea";
import { cn } from "@/utils/cn";
import { HoverName } from "./HoverName";
import { useGestureSender } from "./useGestureSender";

export type MarkInspectorProps = {
  mark: CompositionMark;
  number: number | undefined;
  onAction: (action: CompositionAction) => void;
  onEditText: () => void;
  readOnly: boolean;
};

export function MarkInspector({
  mark,
  number,
  onAction,
  onEditText,
  readOnly,
}: MarkInspectorProps) {
  const gesture = useGestureSender(onAction);
  return (
    <div className="flex flex-col gap-4">
      <p className="font-medium text-sm">
        {KIND_TITLES[mark.kind]}
        {number === undefined ? "" : ` · tag ${number}`}
      </p>
      <fieldset
        aria-label="Mark colour"
        className="flex min-w-0 flex-wrap items-center gap-1"
      >
        <span className="mr-1 text-muted-foreground text-xs">Colour</span>
        {PALETTE_COLORS.map((color) => (
          <HoverName key={color} name={COLOUR_WORDS[color]}>
            <button
              aria-label={`Mark colour ${COLOUR_WORDS[color]}`}
              aria-pressed={mark.color === color}
              className={cn(
                "size-5 rounded-full border border-border disabled:pointer-events-none disabled:opacity-50",
                PALETTE_SWATCH_CLASS[color],
                mark.color === color && "ring-2 ring-ring ring-offset-1"
              )}
              disabled={readOnly}
              onClick={() =>
                onAction({
                  type: "marks.style",
                  ids: [mark.id],
                  patch: { color },
                })
              }
              type="button"
            />
          </HoverName>
        ))}
      </fieldset>
      {mark.kind === "text" ? (
        <>
          <SegmentedControl
            disabled={readOnly}
            items={TEXT_SIZES.map((value) => ({
              value,
              label: TEXT_SIZE_LABELS[value],
            }))}
            onValueChange={(value) => {
              const size = TEXT_SIZES.find((name) => name === value);
              if (size) {
                onAction({ type: "mark.update", id: mark.id, patch: { size } });
              }
            }}
            value={mark.size}
          />
          <Button
            disabled={readOnly}
            onClick={onEditText}
            size="xs"
            variant="outline"
          >
            Edit text
          </Button>
        </>
      ) : (
        <SegmentedControl
          disabled={readOnly}
          items={LINE_WIDTHS.map((value) => ({
            value,
            label: LINE_WIDTH_LABELS[value],
          }))}
          onValueChange={(value) => {
            const lineWidth = LINE_WIDTHS.find((name) => name === value);
            if (lineWidth) {
              onAction({
                type: "marks.style",
                ids: [mark.id],
                patch: { lineWidth },
              });
            }
          }}
          value={mark.lineWidth}
        />
      )}
      <label className="flex flex-col gap-1 text-xs">
        <span>Note</span>
        <Textarea
          aria-label="Note"
          maxLength={COMPOSITION_LIMITS.textLength}
          onBlur={() => gesture.finish()}
          onChange={(event) =>
            gesture.change({
              type: "mark.update",
              id: mark.id,
              patch: { note: event.target.value },
            })
          }
          placeholder="add a red scarf here"
          readOnly={readOnly}
          value={mark.note}
        />
      </label>
    </div>
  );
}
