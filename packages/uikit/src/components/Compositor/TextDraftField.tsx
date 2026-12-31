import { motion, useMotionValue } from "motion/react";
import * as React from "react";
import {
  COMPOSITION_LIMITS,
  PALETTE_TEXT_CLASS,
  TEXT_SIZE_CLASS,
} from "@/components/Compositor/constants";
import type { StageView, TextDraft } from "@/components/Compositor/types";
import { worldToScreen } from "@/components/Compositor/utils/worldToScreen";
import { cn } from "@/utils/cn";

export type TextDraftFieldProps = {
  draft: TextDraft;
  view: StageView;
  onChange: (text: string) => void;
  onCommit: () => void;
  onCancel: () => void;
};

/**
 * Typing a text mark in place. Static font size per step; everything that
 * changes at runtime (screen position, zoom, rotation) goes through motion
 * values. Keys stop here, so native undo works inside the draft and nothing
 * else in the editor sees Escape or Enter.
 */
export function TextDraftField({
  draft,
  view,
  onChange,
  onCommit,
  onCancel,
}: TextDraftFieldProps) {
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const scale = useMotionValue(1);
  const rotate = useMotionValue(0);
  const settled = React.useRef(false);

  React.useLayoutEffect(() => {
    const point = worldToScreen(view, draft);
    x.set(point.x);
    y.set(point.y);
    scale.set(view.scale);
    rotate.set(draft.rotation);
  }, [view, draft, x, y, scale, rotate]);

  const settle = (finish: () => void) => {
    if (!settled.current) {
      settled.current = true;
      finish();
    }
  };

  return (
    <motion.textarea
      aria-label="Text"
      autoFocus
      className={cn(
        "absolute top-0 left-0 z-10 min-w-[8ch] origin-top-left resize-none bg-transparent leading-[1.2] outline-none [field-sizing:content]",
        TEXT_SIZE_CLASS[draft.size],
        PALETTE_TEXT_CLASS[draft.color]
      )}
      maxLength={COMPOSITION_LIMITS.textLength}
      onBlur={() => settle(onCommit)}
      onChange={(event) => onChange(event.target.value)}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === "Escape") {
          event.preventDefault();
          settle(onCancel);
        } else if (event.key === "Enter" && !event.shiftKey) {
          event.preventDefault();
          settle(onCommit);
        }
      }}
      rows={1}
      style={{ x, y, scale, rotate }}
      value={draft.text}
    />
  );
}
