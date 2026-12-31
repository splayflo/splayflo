import { useEffect } from "react";
import { Button } from "@/components/Button";
import { Checkbox } from "@/components/Checkbox";
import { RotateCcw } from "@/icons";
import { cn } from "@/utils/cn";
import { IMAGE_TRANSITION_SETTINGS } from "./constants";
import type {
  ImageTransitionScene,
  ImageTransitionSegment,
  ImageTransitionSettings,
} from "./ImageTransition.types";
import { IMAGE_TRANSITION_PRESETS } from "./presets";
import { imageTransitionPairKey } from "./utils/imageTransitionPairKey";
import { toggleImageTransitionPreset } from "./utils/toggleImageTransitionPreset";

export function ImageTransitionPresetPicker({
  scene,
  selected,
  previousValues,
  onChange,
}: {
  scene: ImageTransitionScene;
  selected: ImageTransitionSegment;
  previousValues: Map<string, ImageTransitionSettings>;
  onChange: (settings: ImageTransitionSettings) => void;
}) {
  const key = imageTransitionPairKey(selected.from, selected.to);
  const settings = { ...IMAGE_TRANSITION_SETTINGS, ...scene.transitions[key] };
  useEffect(() => {
    for (const preset of IMAGE_TRANSITION_PRESETS) {
      if (
        Object.entries(preset.disabledSettings).some(
          ([field, value]) => Reflect.get(settings, field) !== value
        )
      ) {
        previousValues.set(JSON.stringify([key, preset.id]), settings);
      }
    }
  }, [settings, key, previousValues]);
  return (
    <section
      className="flex flex-col gap-2.5"
      data-slot="image-transition-presets"
    >
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-medium text-sm">Presets</h3>
        <Button
          aria-label="Reset modifiers"
          onClick={() =>
            onChange({
              ...settings,
              connection: true,
              style: "dive",
              spin: 0,
              distortion: 0,
              shear: 0,
              angle: 0,
              glitch: 0,
              chromatic: 0,
              stutter: 0,
            })
          }
          size="xs"
          variant="plain"
        >
          <RotateCcw aria-hidden className="size-3" /> Clear effects
        </Button>
      </div>
      <fieldset
        aria-label="Transition presets"
        className="m-0 grid min-w-0 grid-cols-2 gap-1.5 border-0 p-0"
      >
        {IMAGE_TRANSITION_PRESETS.map((preset) => {
          const matching = Object.entries(preset.disabledSettings).some(
            ([field, value]) => Reflect.get(settings, field) !== value
          );
          const historyKey = JSON.stringify([key, preset.id]);
          return (
            <label
              className={cn(
                "flex h-9 min-w-0 cursor-pointer items-center gap-2 rounded-field border px-2 text-meta transition-colors hover:bg-glass-inset-bg",
                matching
                  ? "border-foreground/40 bg-glass-inset-bg"
                  : "border-border"
              )}
              key={preset.id}
              title={preset.description}
            >
              <Checkbox
                aria-label={`${preset.name} preset`}
                checked={matching}
                onCheckedChange={(checked) => {
                  if (checked === true) {
                    onChange(
                      toggleImageTransitionPreset(
                        settings,
                        preset.id,
                        true,
                        previousValues.get(historyKey)
                      )
                    );
                  } else {
                    previousValues.set(historyKey, settings);
                    onChange(
                      toggleImageTransitionPreset(settings, preset.id, false)
                    );
                  }
                }}
              />
              <span>{preset.name}</span>
            </label>
          );
        })}
      </fieldset>
      <p className="text-meta text-muted-foreground">
        Toggle effects on or off. Your tuned values return when re-enabled.
      </p>
    </section>
  );
}
