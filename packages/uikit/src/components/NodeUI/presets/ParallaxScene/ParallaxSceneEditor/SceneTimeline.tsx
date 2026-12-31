import { Node } from "@/components/NodeUI/Node";
import { LabelledSlider } from "@/components/NodeUI/presets/ParallaxScene/LabelledSlider/LabelledSlider";
import type { SceneEditor } from "@/components/NodeUI/presets/ParallaxScene/useSceneEditor/useSceneEditor";
import { formatClock } from "@/components/NodeUI/presets/ParallaxScene/utils/formatClock";
import { Pause, Play } from "@/icons";

type SceneTimelineProps = {
  editor: SceneEditor;
  enabled: boolean;
  playing: boolean;
};

/** Play and pause, Start and End, a scrub over the whole clip and the clock. */
export function SceneTimeline({
  editor,
  enabled,
  playing,
}: SceneTimelineProps) {
  return (
    <div className="flex flex-col gap-3" data-slot="parallax-scene-timeline">
      <div className="flex items-end gap-2">
        <Node.Action
          aria-label={playing ? "Pause" : "Play"}
          disabled={!enabled}
          onClick={playing ? editor.pause : editor.play}
          shape="icon"
        >
          {playing ? <Pause aria-hidden /> : <Play aria-hidden />}
        </Node.Action>
        <Node.Action
          aria-pressed={editor.moment === "start"}
          disabled={!enabled}
          onClick={() => editor.showMoment("start")}
          shape="text"
        >
          Start
        </Node.Action>
        <div className="min-w-0 flex-1">
          <LabelledSlider
            disabled={!enabled}
            label="Time"
            onChange={editor.scrub}
            range={{ min: 0, max: editor.length, step: 0.01 }}
            readout={`${formatClock(editor.time)} / ${formatClock(editor.length)}`}
            value={editor.time}
            visualScale={{ mode: "full", majorStep: 1, minorStep: 0.25 }}
          />
        </div>
        <Node.Action
          aria-pressed={editor.moment === "end"}
          disabled={!enabled}
          onClick={() => editor.showMoment("end")}
          shape="text"
        >
          End
        </Node.Action>
      </div>
    </div>
  );
}
