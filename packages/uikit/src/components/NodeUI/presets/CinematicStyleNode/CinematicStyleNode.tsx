import { useId } from "react";
import { Button } from "@/components/Button";
import { Node } from "@/components/NodeUI/Node";
import { SegmentedControl } from "@/components/SegmentedControl";
import { Switch } from "@/components/Switch";
import { Plus } from "@/icons";
import { cn } from "@/utils/cn";
import { pickImageColors, sampleImageColor } from "@/utils/color";
import { CinematicStyleColorList } from "./CinematicStyleColorList";
import { CinematicStyleColorPicker } from "./CinematicStyleColorPicker";
import { CinematicStyleImage } from "./CinematicStyleImage";
import type { CinematicStyleNodeProps } from "./CinematicStyleNode.types";
import { CinematicStylePicker } from "./CinematicStylePicker";
import {
  CINEMATIC_STYLE_NEW_COLOR,
  CINEMATIC_STYLE_NEW_POINT,
  CINEMATIC_STYLE_SOURCE_OPTIONS,
} from "./constants";
import { useImagePixels } from "./useImagePixels/useImagePixels";

const ADD_CLASS =
  "flex h-7 w-full items-center justify-center gap-1.5 rounded-field border border-input/80 border-dashed text-muted-foreground text-xs hover:text-foreground";

/** Presentational card; the host owns the wires, the data and the undo steps. */
export function CinematicStyleNode({
  source,
  onSourceChange,
  presets,
  presetId,
  presetMissing = false,
  onPresetChange,
  presetColors,
  presetEdited = false,
  onPresetColorsChange,
  image,
  imageNotice,
  imagePoints,
  onImagePointsChange,
  restyle,
  onRestyleChange,
  handles,
  imageWired = false,
  styleWired = false,
  state,
  title = "Cinematic Style",
  naming,
  lifted,
  headerActions,
  className,
}: CinematicStyleNodeProps) {
  const restyleId = useId();
  const chosen = presets.find((preset) => preset.id === presetId);
  const src = image?.src;
  const grid = useImagePixels(source === "image" ? src : undefined);

  let wiredValue = "Optional: a picture to pick colors from";
  if (image) {
    wiredValue = image.name ?? "Picture";
  } else if (imageWired) {
    wiredValue = "Waiting for image";
  }

  return (
    <Node className={cn("w-72", className)} lifted={lifted} state={state}>
      <Node.Header>
        <Node.Status
          hint="A color palette for a generator, from a preset or picked from a picture."
          label={state === "complete" ? "COMPLETE" : ""}
        />
        {naming ? <Node.Title {...naming} /> : <Node.Title>{title}</Node.Title>}
        <Node.HeaderActions>{headerActions}</Node.HeaderActions>
      </Node.Header>

      <Node.Section>
        <Node.Row
          binding="wired"
          handleId={handles.image}
          label="Image"
          shape="diamond"
          socketState={imageWired ? "wired" : "idle"}
          subtype="raster"
          wiredValue={wiredValue}
        />
      </Node.Section>

      <Node.Section className="nodrag nokey nopan">
        <fieldset>
          <legend className="mb-2 text-meta text-muted-foreground">
            Colors from
          </legend>
          <SegmentedControl
            items={CINEMATIC_STYLE_SOURCE_OPTIONS}
            onValueChange={(value) => {
              const option = CINEMATIC_STYLE_SOURCE_OPTIONS.find(
                (item) => item.value === value
              );
              if (option) {
                onSourceChange(option.value);
              }
            }}
            value={source}
          />
        </fieldset>

        {source === "preset" ? (
          <>
            <CinematicStylePicker
              onPresetChange={onPresetChange}
              presetEdited={presetEdited}
              presetId={presetId}
              presetMissing={presetMissing}
              presets={presets}
            />
            {chosen && chosen.finish !== "" ? (
              <p className="text-meta text-muted-foreground">
                Plus: {chosen.finish}
              </p>
            ) : null}
            <CinematicStyleColorList
              colors={presetColors}
              emptyHint="No colors yet. Choose a preset or add a color."
              onRemove={(index) =>
                onPresetColorsChange(
                  presetColors.filter((_, at) => at !== index)
                )
              }
              renderSwatch={(swatch, index) => (
                <CinematicStyleColorPicker
                  actionLabel="Change"
                  color={presetColors[index] ?? CINEMATIC_STYLE_NEW_COLOR}
                  onApply={(color) =>
                    onPresetColorsChange(
                      presetColors.map((current, at) =>
                        at === index ? color : current
                      )
                    )
                  }
                >
                  <button
                    aria-label="Change this color"
                    className="grid shrink-0 place-items-center"
                    type="button"
                  >
                    {swatch}
                  </button>
                </CinematicStyleColorPicker>
              )}
            />
            <CinematicStyleColorPicker
              actionLabel="Add"
              color={presetColors.at(-1) ?? CINEMATIC_STYLE_NEW_COLOR}
              onApply={(color) =>
                onPresetColorsChange([...presetColors, color])
              }
            >
              <button className={ADD_CLASS} type="button">
                <Plus aria-hidden className="size-3.5" />
                Add color
              </button>
            </CinematicStyleColorPicker>
          </>
        ) : (
          <>
            {src ? (
              <CinematicStyleImage
                grid={grid}
                height={image?.height}
                name={image?.name}
                onCommit={onImagePointsChange}
                points={imagePoints}
                src={src}
                width={image?.width}
              />
            ) : null}
            {imageNotice || !image ? (
              <p className="text-meta text-muted-foreground">
                {imageNotice ?? "Wire a picture into Image to pick its colors."}
              </p>
            ) : null}
            {src ? (
              <Button
                aria-disabled={grid === undefined}
                className="w-full"
                onClick={() => {
                  if (grid) {
                    onImagePointsChange(pickImageColors(grid));
                  }
                }}
                size="xs"
                variant="outline"
              >
                {grid ? "Pick colors" : "Reading the picture…"}
              </Button>
            ) : null}
            <CinematicStyleColorList
              colors={imagePoints.map((point) => point.hex)}
              emptyHint={
                src
                  ? "Press Pick colors, or add circles by hand."
                  : "No colors yet."
              }
              onRemove={(index) =>
                onImagePointsChange(imagePoints.filter((_, at) => at !== index))
              }
            />
            {src ? (
              <button
                aria-disabled={grid === undefined}
                className={ADD_CLASS}
                onClick={() => {
                  if (grid) {
                    onImagePointsChange([
                      ...imagePoints,
                      {
                        ...CINEMATIC_STYLE_NEW_POINT,
                        hex: sampleImageColor(
                          grid,
                          CINEMATIC_STYLE_NEW_POINT.x,
                          CINEMATIC_STYLE_NEW_POINT.y
                        ),
                      },
                    ]);
                  }
                }}
                type="button"
              >
                <Plus aria-hidden className="size-3.5" />
                Add color
              </button>
            ) : null}
          </>
        )}

        <div className="flex items-center justify-between gap-3">
          <label className="flex flex-col" htmlFor={restyleId}>
            <span className="text-foreground text-xs">
              Restyle the supplied image
            </span>
            <span className="text-meta text-muted-foreground">
              Keeps its subjects and composition
            </span>
          </label>
          <Switch
            checked={restyle}
            id={restyleId}
            onCheckedChange={onRestyleChange}
          />
        </div>
      </Node.Section>

      <Node.Section>
        <Node.OutputRow
          handleId={handles.style}
          label="Style"
          shape="circle"
          socketState={styleWired ? "wired" : "idle"}
          subtype="text"
        />
      </Node.Section>
    </Node>
  );
}
