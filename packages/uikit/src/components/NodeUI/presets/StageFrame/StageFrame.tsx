import type { ReactNode } from "react";
import { cn } from "@/utils/cn";
import { STAGE_MAX_PX } from "./constants";
import { fitStageFrame } from "./fitStageFrame";
import type { StageSize } from "./types";
import { useSlotSize } from "./useSlotSize/useSlotSize";

type StageFrameProps = {
  /** Pixel size of the image; only its ratio shapes the frame. */
  size: StageSize;
  /** The card was resized, so the panel fills the slot instead of the cap. */
  sized: boolean;
  /** Fills the whole panel, such as the status box. */
  panel?: ReactNode;
  /** Fills the image-shaped frame centered in the panel, such as the canvas. */
  children?: ReactNode;
  /** The live image sits straight on the card's glass, with no inset fill around it. */
  bare?: boolean;
  /** The frame is at most `STAGE_MAX_PX` wide too, so its long side never passes the cap on a wider card. */
  capWidth?: boolean;
  /** Height limit before manual resize, e.g. the full width of a square preview. */
  maxHeight?: number;
};

/**
 * The stage: a panel as wide as the card, with an image-shaped frame centered
 * in it.
 *
 * The panel is as tall as the image drawn at full width, capped at
 * `maxHeight` while the card hugs its content; a resized card hands
 * it the slot's whole height. The frame is the image fitted inside the panel,
 * so a portrait image sits centered on the panel's glass rather than leaving
 * bare card beside it (`bare` leaves out the panel's fill, so a picture that
 * brings its own rounded corners reads as an image on the card's glass). Both sizes reach the DOM as sizer SVG attributes, so
 * no inline style carries them.
 */
export function StageFrame({
  size,
  sized,
  panel,
  children,
  bare = false,
  capWidth = false,
  maxHeight = STAGE_MAX_PX,
}: StageFrameProps) {
  const slot = useSlotSize();
  const frameWidth = capWidth
    ? Math.min(slot.size.width, STAGE_MAX_PX)
    : slot.size.width;
  // Fit once. Fitting again to the rounded height shaves pixels off wide images.
  const fit = fitStageFrame(size, {
    width: frameWidth,
    height: sized ? slot.size.height : maxHeight,
  });
  const panelHeight = sized ? slot.size.height : fit.height;

  return (
    <div
      className={cn("flex w-full flex-col", sized && "min-h-0 flex-1")}
      data-slot="stage-slot"
      ref={slot.ref}
    >
      <div
        className={cn(
          "relative grid w-full grid-cols-1 rounded-media",
          // A status box brings its own surface; the live image sits on this one.
          !(panel || bare) && "bg-glass-inset-bg"
        )}
        data-slot="stage-panel"
      >
        <svg
          aria-hidden="true"
          className="col-start-1 row-start-1 block"
          data-slot="stage-panel-sizer"
          height={panelHeight}
          width="100%"
        />
        {panel}
        <div className="absolute inset-0 flex items-center justify-center">
          <div
            className="relative grid grid-cols-[min-content]"
            data-slot="stage-frame-box"
          >
            <svg
              aria-hidden="true"
              className="col-start-1 row-start-1 block"
              data-slot="stage-frame"
              height={fit.height}
              viewBox={`0 0 ${size.width} ${size.height}`}
              width={fit.width}
            />
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}
