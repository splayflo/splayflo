import { useState } from "react";
import { Button } from "@/components/Button";
import { ChoiceSelect } from "@/components/NodeUI/presets/ParallaxScene/ChoiceSelect/ChoiceSelect";
import { Slider } from "@/components/Slider";
import { Scan } from "@/icons";
import { cn } from "@/utils/cn";
import { MotionCropGuide } from "./MotionCropGuide";
import type { MotionAudioFeatures } from "./motionAudio";
import type { ProceduralMotionScene } from "./ProceduralMotion.types";
import { ProceduralMotionView } from "./ProceduralMotionView";
import { getMotionFraming } from "./utils/getMotionFraming";

type Framing = NonNullable<ProceduralMotionScene["framing"]>;
type Props = {
  scene: ProceduralMotionScene;
  time: number;
  features?: MotionAudioFeatures;
  onReady: (ready: boolean) => void;
  onFraming: (framing: Framing, final: boolean) => void;
  onCommit: () => void;
  portalContainer: HTMLElement | null;
};

export function ProceduralMotionStage({
  scene,
  time,
  features,
  onReady,
  onFraming,
  onCommit,
  portalContainer,
}: Props) {
  const framing = getMotionFraming(scene);
  const source = scene.framing?.source ?? "native";
  const cropX = scene.framing?.cropX ?? 0.5;
  const nativePortrait =
    scene.generator === "ink-flow" || scene.generator === "folded-surface";
  const [showGuide, setShowGuide] = useState(true);
  const moveCrop = (next: number) => {
    setShowGuide(true);
    onFraming({ source, cropX: next }, false);
  };

  return (
    <section
      aria-label="Preview"
      className="flex min-w-0 flex-col gap-2 rounded-box border border-border bg-muted/25 p-2"
    >
      <div className="flex h-[clamp(205px,36dvh,470px)] min-w-0 flex-col sm:h-[clamp(245px,41dvh,500px)] lg:h-[clamp(275px,42dvh,535px)]">
        <ProceduralMotionView
          features={features}
          guide={
            framing.wide &&
            showGuide && (
              <MotionCropGuide
                framing={framing}
                onCommit={onCommit}
                onMove={moveCrop}
              />
            )
          }
          label="Procedural live result"
          onReady={onReady}
          scene={scene}
          time={time}
        />
      </div>
      <div className="flex min-h-10 min-w-0 flex-wrap items-end gap-x-4 gap-y-1.5 px-1 pb-1">
        <div className="w-36 shrink-0">
          <ChoiceSelect<Framing["source"]>
            disabled={!nativePortrait}
            label="Source canvas"
            onChange={(next) => onFraming({ source: next, cropX }, true)}
            options={[
              { value: "native", label: "Original portrait" },
              { value: "wide", label: "Landscape · 16:9" },
            ]}
            portalContainer={portalContainer}
            value={nativePortrait ? source : "wide"}
          />
        </div>
        <div
          aria-hidden={!framing.wide}
          className={cn(
            "flex min-w-44 flex-1 flex-wrap items-center gap-x-3 gap-y-1 transition-opacity",
            !framing.wide && "pointer-events-none opacity-0"
          )}
          inert={!framing.wide}
        >
          <Button
            aria-label="Show 9:16 export guide"
            aria-pressed={showGuide}
            leftIcon={Scan}
            onClick={() => setShowGuide(!showGuide)}
            size="xs"
            variant={showGuide ? "subtle" : "plain"}
          >
            9:16 guide
          </Button>
          <div className="flex min-w-36 max-w-72 flex-1 items-center gap-2 self-center">
            <span className="whitespace-nowrap text-meta text-muted-foreground">
              Crop position
            </span>
            <Slider
              aria-label="Crop position"
              className="min-w-16 flex-1"
              max={100}
              min={0}
              onValueChange={([position]) => {
                if (position !== undefined) {
                  moveCrop(position / 100);
                }
              }}
              onValueCommit={onCommit}
              step={0.1}
              value={[cropX * 100]}
            />
          </div>
        </div>
      </div>
    </section>
  );
}
