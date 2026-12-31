import { useStore } from "@nanostores/react";
import { Switch } from "@/components/Switch";
import { $llmMock } from "@/stores/llmMock";

/** Canvas chrome control for the browser-wide mock LLM flag. */
export function CanvasMockToggle() {
  const enabled = useStore($llmMock);

  return (
    <div className="absolute top-[15.625px] right-[39px] z-[11] flex select-none items-center gap-[7px]">
      <span className="text-meta text-muted-foreground">Mock LLM</span>
      <Switch
        aria-label="Mock LLM"
        checked={enabled}
        onCheckedChange={(next) => $llmMock.set(next)}
        size="sm"
      />
    </div>
  );
}
