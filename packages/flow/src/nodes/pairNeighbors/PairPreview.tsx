import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  ExpandBlock,
  instantIfReduced,
  MOTION_SPRING,
  useMotionReduced,
} from "@splayflo/uikit";
import { ArrowRight, ChevronDown } from "@splayflo/uikit/icons";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { useKeyframeThumbs } from "@/nodes/llm/keyframes/useKeyframeThumbs";
import type { SequencePair } from "@/nodes/sequences/types";
import type { PairMode } from "./types";

function FrameThumb({ name, url }: { name: string; url?: string }) {
  return (
    <span className="size-8 shrink-0 rounded-field bg-muted">
      {url && (
        <img
          alt={name}
          className="size-8 rounded-field object-contain"
          draggable={false}
          height={32}
          src={url}
          width={32}
        />
      )}
    </span>
  );
}

export function PairPreview({
  mode,
  pairs,
}: {
  mode: PairMode;
  pairs: readonly SequencePair[];
}) {
  const [open, setOpen] = useState(true);
  const reduced = useMotionReduced();
  const thumbs = useKeyframeThumbs(
    pairs.flatMap((pair) => [pair.first.assetId, pair.last.assetId])
  );
  return (
    <AnimatePresence initial={false}>
      {pairs.length === 0 ? (
        <ExpandBlock key="empty">
          <p className="text-meta text-muted-foreground">
            {mode === "each"
              ? "Select an image for each loop."
              : "Select at least two images to pair."}
          </p>
        </ExpandBlock>
      ) : (
        <ExpandBlock key="preview">
          <Collapsible onOpenChange={setOpen} open={open}>
            <CollapsibleTrigger className="text-meta text-muted-foreground">
              {pairs.length} frame {pairs.length === 1 ? "pair" : "pairs"}
              <ChevronDown
                aria-hidden="true"
                className="size-3.5 transition-transform"
              />
            </CollapsibleTrigger>
            <CollapsibleContent
              className="overflow-visible data-[state=closed]:block"
              forceMount
            >
              <AnimatePresence initial={false}>
                {open && (
                  <ExpandBlock key="roster">
                    <ol aria-label="Frame pairs" className="list-none">
                      <AnimatePresence initial={false}>
                        {pairs.map((pair) => (
                          <motion.li
                            key={pair.key}
                            layout={reduced ? false : "position"}
                            transition={instantIfReduced(
                              MOTION_SPRING.settle,
                              reduced
                            )}
                          >
                            <ExpandBlock>
                              <div className="flex items-center gap-2 pt-1.5">
                                <FrameThumb
                                  name={`First frame: ${pair.first.name}`}
                                  url={thumbs.get(pair.first.assetId)}
                                />
                                <ArrowRight
                                  aria-hidden="true"
                                  className="shrink-0 text-muted-foreground"
                                  size={13}
                                />
                                <FrameThumb
                                  name={`Last frame: ${pair.last.name}`}
                                  url={thumbs.get(pair.last.assetId)}
                                />
                                <span className="min-w-0 break-words text-meta">
                                  {pair.label}
                                </span>
                              </div>
                            </ExpandBlock>
                          </motion.li>
                        ))}
                      </AnimatePresence>
                    </ol>
                  </ExpandBlock>
                )}
              </AnimatePresence>
            </CollapsibleContent>
          </Collapsible>
        </ExpandBlock>
      )}
    </AnimatePresence>
  );
}
