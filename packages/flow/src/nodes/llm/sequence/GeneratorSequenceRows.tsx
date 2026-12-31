import {
  Button,
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  ExpandableTextarea,
  ExpandBlock,
  MOTION_SPRING,
  Node,
  useMotionReduced,
} from "@splayflo/uikit";
import { ChevronDown as ChevronDownIcon } from "@splayflo/uikit/icons";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import type { FlowLlmHistoryRecord } from "@/llmHistory/types";
import { cn } from "@/utils/cn";
import type { SequenceRowAction } from "./prepareSequenceChildren";
import type { GeneratorSequence } from "./readGeneratorSequence";
import { sequenceRowHistory } from "./sequenceRowHistory";

type Props = {
  sequence: GeneratorSequence;
  history: FlowLlmHistoryRecord | null;
  disabled: boolean;
  currentDisabled: boolean;
  runCount: number;
  onRun: (action: SequenceRowAction) => void;
  onPairPrompt: (key: string, text: string) => void;
  sharedPrompt: string;
};

export function GeneratorSequenceRows({
  sequence,
  history,
  disabled,
  currentDisabled,
  runCount,
  onRun,
  onPairPrompt,
  sharedPrompt,
}: Props) {
  const reduced = useMotionReduced();
  const [open, setOpen] = useState(true);
  const [expanded, setExpanded] = useState<string | null>(null);
  const image = sequence.kind === "prompt";
  const noun = image ? "image" : "clip";
  return (
    <Collapsible onOpenChange={setOpen} open={open}>
      <Node.Section className="nodrag nopan">
        <CollapsibleTrigger
          className="min-h-9 text-section uppercase"
          data-sequence-prompt-disclosure
        >
          {image ? "Prompts" : "Frame pairs"} · {sequence.rows.length}
          <ChevronDownIcon
            aria-hidden
            className="size-3 transition-transform"
          />
        </CollapsibleTrigger>
        <CollapsibleContent
          className="overflow-visible data-[state=closed]:block"
          forceMount
        >
          <AnimatePresence initial={false}>
            {open && (
              <ExpandBlock key="sequence-rows">
                <div className="flex flex-col gap-2">
                  <AnimatePresence initial={false}>
                    {sequence.error && (
                      <ExpandBlock key="sequence-error">
                        <Node.StatusPanel tone="warning">
                          {sequence.error}
                        </Node.StatusPanel>
                      </ExpandBlock>
                    )}
                  </AnimatePresence>
                  <AnimatePresence initial={false}>
                    {sequence.rows.map((row) => {
                      const stats = sequenceRowHistory(history, row);
                      const isOpen = expanded === row.key;
                      return (
                        <ExpandBlock key={row.key} reveal="whole">
                          <motion.div
                            className="flex flex-col"
                            layout={reduced ? false : "position"}
                            transition={MOTION_SPRING.settle}
                          >
                            <div className="flex items-center gap-2">
                              <button
                                aria-expanded={isOpen}
                                className="flex min-h-8 min-w-0 flex-1 items-center gap-1.5 break-words text-left text-foreground text-xs"
                                data-sequence-prompt-key={row.key}
                                onClick={() =>
                                  setExpanded(isOpen ? null : row.key)
                                }
                                type="button"
                              >
                                <ChevronDownIcon
                                  aria-hidden
                                  className={cn(
                                    "size-3 shrink-0",
                                    !isOpen && "-rotate-90"
                                  )}
                                />
                                {row.label}
                              </button>
                              <span className="shrink-0 font-mono text-meta text-muted-foreground">
                                {stats.count} {noun}
                                {stats.count === 1 ? "" : "s"}
                              </span>
                              <Button
                                aria-label={`Add one ${noun} for ${row.label}`}
                                disabled={disabled || currentDisabled}
                                onClick={() =>
                                  onRun({ key: row.key, recipe: "current" })
                                }
                                size="xs"
                              >
                                +1 {noun}
                              </Button>
                            </div>
                            <AnimatePresence initial={false}>
                              {isOpen && (
                                <ExpandBlock
                                  key="row-detail"
                                  reveal={
                                    row.kind === "prompt" ? "clip" : "whole"
                                  }
                                >
                                  <div className="pt-1.5">
                                    {row.kind === "prompt" ? (
                                      <p className="whitespace-pre-wrap break-words ps-4.5 text-muted-foreground text-xs">
                                        {row.prompt}
                                      </p>
                                    ) : (
                                      <ExpandableTextarea
                                        label={`Motion for ${row.label}`}
                                        onValueChange={(value) =>
                                          onPairPrompt(row.key, value)
                                        }
                                        placeholder={
                                          sharedPrompt ||
                                          "Use the shared User prompt"
                                        }
                                        readOnly={disabled}
                                        value={row.prompt ?? ""}
                                      />
                                    )}
                                  </div>
                                </ExpandBlock>
                              )}
                            </AnimatePresence>
                          </motion.div>
                        </ExpandBlock>
                      );
                    })}
                  </AnimatePresence>
                  <AnimatePresence initial={false}>
                    {sequence.rows.length > 0 && (
                      <ExpandBlock key="sequence-totals" reveal="whole">
                        <div className="flex flex-col gap-2">
                          <p className="text-meta text-muted-foreground">
                            {sequence.rows.length} {image ? "prompts" : "pairs"}{" "}
                            × {runCount} = {sequence.rows.length * runCount}{" "}
                            {noun}
                            {sequence.rows.length * runCount === 1 ? "" : "s"}
                          </p>
                          {!image && (
                            <Node.Action
                              disabled={disabled || currentDisabled}
                              onClick={() => onRun({ recipe: "missing" })}
                              shape="text"
                            >
                              Run missing or changed pairs
                            </Node.Action>
                          )}
                        </div>
                      </ExpandBlock>
                    )}
                  </AnimatePresence>
                </div>
              </ExpandBlock>
            )}
          </AnimatePresence>
        </CollapsibleContent>
      </Node.Section>
    </Collapsible>
  );
}
