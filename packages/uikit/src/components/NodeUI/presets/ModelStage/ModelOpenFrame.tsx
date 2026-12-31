import { motion } from "motion/react";
import * as React from "react";
import { POP_OPEN_TRANSITION } from "@/components/InlineExpand/constants";
import { useMotionReduced } from "@/motion";
import { modelInCanvas } from "./modelInCanvas";
import type { ModelPictureFrame, ModelRect } from "./types";

const percent = (rect: ModelRect) => ({
  left: `${rect.left}%`,
  top: `${rect.top}%`,
  width: `${rect.width}%`,
  height: `${rect.height}%`,
});

/**
 * The card's picture inside the shell as the live view grows out of the card:
 * it moves from where it sat on the card (`from`, percentages of the shell)
 * to where the live view will draw the model (`modelInCanvas`, in the canvas
 * the shell holds at its full size, above the Light and Shading rows), on the
 * pop's own open timing. It stays there, over the view, until the view has
 * drawn the model; then it goes, and the two are the same picture.
 */
export function ModelOpenFrame({
  src,
  from,
  frame,
  targetSize,
}: {
  src: string;
  from: ModelRect;
  frame: ModelPictureFrame;
  targetSize: { w: number; h: number };
}) {
  const reduced = useMotionReduced();
  const picture = React.useRef<HTMLImageElement>(null);
  const [to, setTo] = React.useState<ModelRect | null>(null);
  React.useLayoutEffect(() => {
    let frameId = 0;
    // The rows are the live view's, which may still be loading: until they
    // are on the page, the picture aims at the whole shell and then turns.
    const aim = () => {
      const shell = picture.current?.closest('[data-slot="inline-expand-pop"]');
      if (!(shell instanceof HTMLElement)) {
        return;
      }
      const rows = shell.querySelector('[data-slot="model-look"]');
      const border = shell.offsetWidth - shell.clientWidth;
      const content = {
        width: Math.max(1, targetSize.w - border),
        height: Math.max(1, targetSize.h - border),
      };
      const rowsHeight = rows?.getBoundingClientRect().height ?? 0;
      const model = modelInCanvas(frame, {
        width: content.width,
        height: Math.max(1, content.height - rowsHeight),
      });
      setTo({
        left: (model.left / content.width) * 100,
        top: (model.top / content.height) * 100,
        width: (model.width / content.width) * 100,
        height: (model.height / content.height) * 100,
      });
      if (rows === null) {
        frameId = requestAnimationFrame(aim);
      }
    };
    aim();
    return () => cancelAnimationFrame(frameId);
  }, [frame, targetSize]);
  return (
    // biome-ignore lint/correctness/useImageSize: sized by the growing shell
    <motion.img
      alt=""
      animate={percent(to ?? from)}
      className="pointer-events-none absolute z-10 max-w-none object-fill"
      data-slot="model-stage-open"
      draggable={false}
      initial={reduced ? false : percent(from)}
      ref={picture}
      src={src}
      transition={POP_OPEN_TRANSITION}
    />
  );
}
