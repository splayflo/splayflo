import { AnimatePresence } from "motion/react";
import { Checkbox } from "@/components/Checkbox";
import { ExpandBlock } from "@/components/ExpandBlock";
import { ChoiceSelect } from "@/components/NodeUI/presets/ParallaxScene/ChoiceSelect/ChoiceSelect";
import { ProceduralMotionParameter } from "./ProceduralMotionParameter";
import type { MotionBinding } from "./timelineTypes";

export function MotionBindingControls({
  binding,
  portalContainer,
  onChange,
  onCommit,
}: {
  binding?: MotionBinding;
  portalContainer: HTMLElement | null;
  onChange: (binding: MotionBinding | undefined, final: boolean) => void;
  onCommit: () => void;
}) {
  return (
    <section
      aria-label="Audio response"
      className="flex flex-col gap-2 border-border border-t pt-3"
    >
      <div className="flex items-center justify-between gap-3">
        <h3 className="font-medium text-sm">Audio response</h3>
        <label className="flex items-center gap-2 text-meta text-muted-foreground">
          <Checkbox
            aria-label="Enable audio response"
            checked={binding?.enabled ?? false}
            onCheckedChange={(checked) =>
              onChange(
                {
                  source: "low",
                  amount: 0.18,
                  response: "slow",
                  ...binding,
                  enabled: checked === true,
                },
                true
              )
            }
          />
          Enabled
        </label>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <ChoiceSelect<"none" | MotionBinding["source"]>
          label="Frequency"
          onChange={(source) => {
            if (source === "none") {
              onChange(undefined, true);
              return;
            }
            onChange(
              {
                amount: 0.18,
                response: source === "low" ? "slow" : "quick",
                ...binding,
                source,
                enabled: true,
              },
              true
            );
          }}
          options={[
            { value: "none", label: "None" },
            { value: "low", label: "Low energy" },
            { value: "high", label: "High energy" },
          ]}
          portalContainer={portalContainer}
          value={binding?.source ?? "none"}
        />
        <ChoiceSelect<MotionBinding["response"]>
          disabled={!binding}
          label="Response"
          onChange={(response) => {
            if (binding) {
              onChange({ ...binding, response }, true);
            }
          }}
          options={[
            { value: "quick", label: "Quick" },
            { value: "slow", label: "Slow" },
          ]}
          portalContainer={portalContainer}
          value={binding?.response ?? "slow"}
        />
      </div>
      <AnimatePresence initial={false}>
        {binding && (
          <ExpandBlock key="amount" reveal="whole">
            <ProceduralMotionParameter
              label="Response amount"
              max={100}
              min={-100}
              onChange={(amount) =>
                onChange({ ...binding, amount: amount / 100 }, false)
              }
              onCommit={onCommit}
              step={1}
              unit="%"
              value={100 * binding.amount}
            />
          </ExpandBlock>
        )}
      </AnimatePresence>
    </section>
  );
}
