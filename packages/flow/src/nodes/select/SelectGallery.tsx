import {
  cn,
  ExpandBlock,
  MOTION_PATTERNS,
  Node,
  useMotionReduced,
} from "@splayflo/uikit";
import { ArrowUpRight, Check, Image as ImageIcon } from "@splayflo/uikit/icons";
import { AnimatePresence, motion } from "motion/react";
import type { SelectGroup } from "./selectCandidates";
import { selectItemLabel } from "./selectItemLabel";
import type { SelectPick } from "./types";

export function SelectGallery({
  groups,
  selectedKeys,
  urls,
  locked,
  toggle,
  onGoToPrompt,
}: {
  groups: readonly SelectGroup[];
  selectedKeys: ReadonlySet<string>;
  urls: ReadonlyMap<string, string>;
  locked: boolean;
  toggle: (pick: SelectPick) => void;
  onGoToPrompt?: (key?: string) => void;
}) {
  const reduced = useMotionReduced();
  return (
    <AnimatePresence initial={false}>
      {groups.length > 0 && (
        <ExpandBlock key="gallery">
          <Node.Section className="nodrag nopan nowheel">
            <AnimatePresence initial={false}>
              {groups.map((group) => (
                <ExpandBlock key={group.key}>
                  <fieldset className="min-w-0">
                    <legend className="mb-1.5 font-medium text-muted-foreground text-xs">
                      {group.label}
                      {onGoToPrompt && group.candidates[0]?.item.sequence && (
                        <Node.Action
                          aria-label={`Go to ${group.label} in Generate Image`}
                          onClick={() =>
                            onGoToPrompt(
                              group.candidates[0]?.item.sequence?.key
                            )
                          }
                          shape="inline"
                        >
                          <ArrowUpRight aria-hidden />
                        </Node.Action>
                      )}
                    </legend>
                    <div className="grid grid-cols-4 gap-1.5">
                      <AnimatePresence initial={false}>
                        {group.candidates.map((pick) => {
                          const label = selectItemLabel(pick.item);
                          const chosen = selectedKeys.has(pick.socketKey);
                          const url = urls.get(pick.item.payload.assetId);
                          return (
                            <motion.button
                              {...MOTION_PATTERNS.popover}
                              aria-label={label}
                              aria-pressed={chosen}
                              className={cn(
                                "relative flex min-w-0 flex-col items-center gap-0.5 rounded-field border border-glass-inset-border bg-glass-inset-bg p-1 text-meta transition-colors focus-visible:outline-2 focus-visible:outline-ring",
                                chosen && "border-primary bg-accent"
                              )}
                              disabled={locked}
                              initial={
                                reduced
                                  ? false
                                  : MOTION_PATTERNS.popover.initial
                              }
                              key={pick.socketKey}
                              onClick={() => toggle(pick)}
                              title={label}
                              type="button"
                            >
                              {url ? (
                                <img
                                  alt=""
                                  className="h-14 w-full rounded-sm object-contain"
                                  draggable={false}
                                  height={56}
                                  src={url}
                                  width={56}
                                />
                              ) : (
                                <ImageIcon
                                  aria-hidden
                                  className="h-14 w-4 text-muted-foreground"
                                />
                              )}
                              <span className="max-w-full truncate">
                                {pick.item.versionNumber
                                  ? `v${pick.item.versionNumber}`
                                  : pick.item.payload.name}
                              </span>
                              {chosen && (
                                <Check
                                  aria-hidden
                                  className="absolute top-0.5 right-0.5 size-3.5 rounded-sm bg-primary text-primary-foreground"
                                />
                              )}
                            </motion.button>
                          );
                        })}
                      </AnimatePresence>
                    </div>
                  </fieldset>
                </ExpandBlock>
              ))}
            </AnimatePresence>
          </Node.Section>
        </ExpandBlock>
      )}
    </AnimatePresence>
  );
}
