import type { GenerationAudioTakeSet } from "@splayflo/sync";
import { formatDuration, Node } from "@splayflo/uikit";
import { selectedAudioTrackId } from "@/llmHistory/effectiveLlmVersionMedia";
import { cn } from "@/utils/cn";

export function LlmAudioTakes({
  choices,
  onSelect,
  readOnly,
  takes,
  versionId,
}: {
  choices: unknown;
  onSelect: (versionId: string, trackId: string) => void;
  readOnly: boolean;
  takes: GenerationAudioTakeSet;
  versionId: string;
}) {
  const selected = selectedAudioTrackId(takes, versionId, choices);
  return (
    <fieldset
      aria-label="Audio takes"
      className="nodrag nopan mt-2 flex min-w-0 flex-wrap gap-1.5"
    >
      {takes.slots.map((slot) => {
        const label = `Take ${slot.position}`;
        const trackId = slot.trackId;
        const ready = slot.status === "ready" && trackId !== null;
        const current = ready && trackId === selected;
        return (
          <Node.Action
            aria-label={ready ? label : `${label} unavailable`}
            aria-pressed={current}
            className={cn(
              "gap-1.5",
              current && "bg-glass-inset-bg text-foreground ring-1 ring-ring/60"
            )}
            disabled={!ready || readOnly}
            key={slot.position}
            onClick={() => {
              if (ready && !current) {
                onSelect(versionId, trackId);
              }
            }}
            shape="text"
            title={ready ? slot.title || label : `${label} unavailable`}
          >
            {label}
            {slot.status === "ready" ? (
              <span className="text-meta text-muted-foreground tabular-nums">
                {formatDuration(slot.media.durationMs)}
              </span>
            ) : null}
          </Node.Action>
        );
      })}
    </fieldset>
  );
}
