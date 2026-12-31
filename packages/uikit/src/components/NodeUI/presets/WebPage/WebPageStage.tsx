import {
  createDepthScene,
  type DepthScene,
  loadImage,
  validateDepthDimensions,
} from "@splayflo/depth-scene";
import { useEffect, useRef, useState } from "react";
import { DEPTH_STAGE_MAX_PX } from "@/components/NodeUI/presets/DepthPreviewNode/constants";
import type {
  DepthImageSize,
  DepthPreviewInput,
} from "@/components/NodeUI/presets/DepthPreviewNode/DepthPreviewNode.types";
import { validateDepthPair } from "@/components/NodeUI/presets/DepthPreviewNode/utils/validateDepthPair";
import type { DepthConvention } from "@/components/NodeUI/presets/depthMap/types";
import { StageFrame } from "@/components/NodeUI/presets/StageFrame";
import { useMotionReduced } from "@/motion";
import { cn } from "@/utils/cn";
import { WEB_PAGE_WORDS } from "./constants";
import type { WebPageStageStatus } from "./WebPageCard.types";

type WebPageStageProps = {
  picture: DepthPreviewInput;
  depth: DepthPreviewInput;
  convention: DepthConvention;
  /** The picture's size as the host knows it, until the picture loads. */
  size: DepthImageSize;
  /** The card was resized, so the stage fills it instead of the cap. */
  sized: boolean;
  onStatus: (status: WebPageStageStatus) => void;
};

/**
 * The room as the page draws it on a computer: the kit's scene, following the
 * pointer and easing back to center when it leaves. The card keeps the
 * picture's whole shape (`contain`), so it has no pan to drag; the page's cover
 * crop is the page's own.
 */
export function WebPageStage({
  picture,
  depth,
  convention,
  size,
  sized,
  onStatus,
}: WebPageStageProps) {
  const roomRef = useRef<HTMLDivElement>(null);
  const reducedMotion = useMotionReduced();
  const [ready, setReady] = useState(false);
  // The loaded pixels are the final word on shape; metadata only stands in.
  const [natural, setNatural] = useState<DepthImageSize | null>(null);
  // The inputs as last rendered: a rename only relabels the room and never
  // rebuilds it, so the build reads names from here, not from its dependencies.
  const inputsRef = useRef({ picture, depth });
  inputsRef.current = { picture, depth };

  useEffect(() => {
    const room = roomRef.current;
    if (!room) {
      return;
    }
    const controller = new AbortController();
    let scene: DepthScene | null = null;
    setReady(false);
    onStatus({ phase: "loading" });
    const start = async () => {
      try {
        validateDepthPair(inputsRef.current.picture, inputsRef.current.depth);
        const [image, map] = await Promise.all([
          loadImage(picture.src, controller.signal),
          loadImage(depth.src, controller.signal),
        ]);
        if (controller.signal.aborted) {
          return;
        }
        validateDepthDimensions(
          image.naturalWidth,
          image.naturalHeight,
          map.naturalWidth,
          map.naturalHeight
        );
        image.alt = inputsRef.current.picture.name;
        setNatural({ width: image.naturalWidth, height: image.naturalHeight });
        scene = createDepthScene(room, {
          picture: image,
          depth: map,
          convention,
          fit: "contain",
          drag: false,
          reducedMotion,
        });
        // The kit shows the still picture when the renderer refuses the pair.
        // The page keeps that fallback for a phone's limits; the card does
        // not, so a pair that cannot draw is never published.
        if (scene.flat) {
          throw new Error(WEB_PAGE_WORDS.stageFailed);
        }
        setReady(true);
        onStatus({ phase: "ready" });
      } catch (error) {
        if (controller.signal.aborted) {
          return;
        }
        scene?.dispose();
        scene = null;
        onStatus({
          phase: "error",
          message:
            error instanceof Error ? error.message : WEB_PAGE_WORDS.stageFailed,
        });
      }
    };
    // A lost WebGL context turns the kit's scene flat for good, and the kit
    // reports it to no one: the canvas's event, caught on its way down.
    const onContextLost = () => {
      if (!scene) {
        return;
      }
      scene.dispose();
      scene = null;
      setReady(false);
      onStatus({ phase: "error", message: WEB_PAGE_WORDS.stageFailed });
    };
    room.addEventListener("webglcontextlost", onContextLost, {
      capture: true,
      signal: controller.signal,
    });
    start();
    return () => {
      controller.abort();
      scene?.dispose();
    };
  }, [
    picture.src,
    picture.pairId,
    depth.src,
    depth.pairId,
    convention,
    reducedMotion,
    onStatus,
  ]);

  const frameSize =
    natural && natural.width > 0 && natural.height > 0 ? natural : size;

  return (
    <div
      className={cn(
        "nodrag nokey nopan flex flex-col",
        sized && "min-h-0 flex-1"
      )}
      data-slot="web-page-stage"
    >
      <StageFrame
        bare
        maxHeight={DEPTH_STAGE_MAX_PX}
        size={frameSize}
        sized={sized}
      >
        {/* Swap the placeholder in place once the room is ready to draw. */}
        {!ready && (
          <img
            alt={picture.name}
            className="absolute inset-0 size-full object-contain"
            height={picture.height}
            src={picture.src}
            width={picture.width}
          />
        )}
        <div
          aria-label={`${WEB_PAGE_WORDS.roomOf} ${picture.name}`}
          className="absolute inset-0"
          data-slot="web-page-room"
          ref={roomRef}
          role="img"
        />
      </StageFrame>
    </div>
  );
}
