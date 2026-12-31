import { Button, ExpandBlock, Node } from "@splayflo/uikit";
import { AnimatePresence } from "motion/react";

export function GenerationStatusRow({
  label,
  onAcknowledge,
}: {
  label?: string | null;
  onAcknowledge?: () => void;
}) {
  return (
    <AnimatePresence initial={false}>
      {label == null ? null : (
        <ExpandBlock key="generation-status">
          <Node.Section className="space-y-2 pt-0">
            <p
              aria-live="polite"
              className="text-muted-foreground text-xs"
              data-slot="llm-generation-status"
            >
              {label}
            </p>
            <AnimatePresence initial={false}>
              {onAcknowledge === undefined ? null : (
                <ExpandBlock className="space-y-2" key="generation-uncertainty">
                  <p className="text-muted-foreground text-xs">
                    The original run may have executed. Acknowledging lets you
                    start a new run.
                  </p>
                  <Button onClick={onAcknowledge} size="sm" variant="outline">
                    Acknowledge uncertainty
                  </Button>
                </ExpandBlock>
              )}
            </AnimatePresence>
          </Node.Section>
        </ExpandBlock>
      )}
    </AnimatePresence>
  );
}
