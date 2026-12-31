import type { RoutingOperation } from "@splayflo/models/contracts/types";
import {
  ExpandBlock,
  Input,
  Label,
  Node,
  Switch,
  Textarea,
} from "@splayflo/uikit";
import { AnimatePresence } from "motion/react";
import { useId } from "react";
import type { LlmModalitySettings } from "@/nodes/llm/types";
import { contractDurationRange } from "./contractDurationRange";
import { DurationField } from "./DurationField";

type MusicSettings = NonNullable<LlmModalitySettings["sunoMusic"]>;

export function SunoMusicSettings({
  operation,
  settings,
  disabled,
  onChange,
}: {
  operation?: RoutingOperation;
  settings: MusicSettings;
  disabled: boolean;
  onChange: (patch: Partial<MusicSettings>) => void;
}) {
  const titleId = useId();
  const instrumentalId = useId();
  const lyricsId = useId();
  const instrumental = settings.instrumental ?? true;
  const duration = operation?.settings.duration;
  const range = duration && contractDurationRange(duration, true);
  return (
    <Node.Section
      aria-label="Music settings"
      className="nodrag nopan flex flex-col gap-3"
    >
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={titleId}>Title</Label>
        <Input
          disabled={disabled}
          id={titleId}
          onChange={(event) => onChange({ title: event.target.value })}
          value={settings.title ?? ""}
        />
      </div>
      <div className="flex items-center justify-between gap-3">
        <Label htmlFor={instrumentalId}>Instrumental</Label>
        <Switch
          checked={instrumental}
          disabled={disabled}
          id={instrumentalId}
          onCheckedChange={(value) => onChange({ instrumental: value })}
        />
      </div>
      <AnimatePresence initial={false}>
        {!instrumental && (
          <ExpandBlock className="flex flex-col gap-1.5" key="lyrics">
            <Label htmlFor={lyricsId}>Lyrics</Label>
            <Textarea
              className="nowheel"
              disabled={disabled}
              id={lyricsId}
              onChange={(event) => onChange({ lyrics: event.target.value })}
              placeholder="Words to sing"
              value={settings.lyrics ?? ""}
            />
          </ExpandBlock>
        )}
      </AnimatePresence>
      {range && (
        <DurationField
          disabled={disabled}
          durationsSeconds={[]}
          label="Target duration"
          onChange={(value) => onChange({ duration: value })}
          range={range}
          value={settings.duration}
          wholeSeconds
        />
      )}
    </Node.Section>
  );
}
