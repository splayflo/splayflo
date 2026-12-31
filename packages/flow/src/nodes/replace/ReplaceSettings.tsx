import type { RoutingOperation } from "@splayflo/models/contracts/types";
import { Node } from "@splayflo/uikit";
import { LlmSettingsSection } from "@/nodes/llm/LlmSettingsSection";
import { REPLACE_MUSE_MODEL, REPLACE_MUSE_SIZE_NOTICE } from "./constants";
import type { readReplaceResolution } from "./readReplaceResolution";

/** Reuse the selected edit operation's declared size and resolution controls. */
export function ReplaceSettings({
  operation,
  resolution,
  disabled,
  onChange,
}: {
  operation: RoutingOperation | undefined;
  resolution: ReturnType<typeof readReplaceResolution>;
  disabled: boolean;
  onChange: (
    value: string | undefined,
    imageResolution: string | undefined
  ) => void;
}) {
  const imageSize = operation?.settings.imageSize;
  const imageResolution = operation?.settings.imageResolution;
  return (
    <div data-slot="replace-settings">
      <LlmSettingsSection
        disabled={disabled}
        disabledMediaSettingKeys={
          resolution.value ? undefined : ["imageResolution"]
        }
        imageOutputOnly
        modality="image"
        onChange={(next) =>
          onChange(next.image?.imageSize, next.image?.imageResolution)
        }
        onOpenChange={() => undefined}
        open={false}
        operation={
          operation
            ? {
                ...operation,
                settings: {
                  ...(imageSize && resolution.options.length
                    ? { imageSize }
                    : {}),
                  ...(imageResolution ? { imageResolution } : {}),
                },
              }
            : undefined
        }
        settings={{
          image: {
            imageSize: resolution.value,
            imageResolution: resolution.imageResolution,
          },
        }}
      />
      <Node.Section className="nodrag nopan pt-0">
        {resolution.issue && resolution.options.length === 0 ? (
          <Node.Action
            disabled={disabled}
            onClick={() => onChange(undefined, undefined)}
            shape="text"
          >
            Reset image settings
          </Node.Action>
        ) : null}
        <p className="text-muted-foreground text-xs">
          {imageResolution
            ? "fal chooses a size close to the source by default. Select a size preset to choose 1K or 2K."
            : resolution.options.length
              ? `${resolution.defaultLabel}. Larger sizes may cost more.`
              : operation?.modelRef === REPLACE_MUSE_MODEL
                ? REPLACE_MUSE_SIZE_NOTICE
                : operation
                  ? "Provider default. This operation does not declare a size or resolution control."
                  : "Image settings need an available editor."}
        </p>
      </Node.Section>
    </div>
  );
}
