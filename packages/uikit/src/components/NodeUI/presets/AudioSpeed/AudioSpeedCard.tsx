import { AnimatePresence } from "motion/react";
import { type ReactNode, useId, useState } from "react";
import { Collapsible, CollapsibleTrigger } from "@/components/Collapsible";
import { ExpandBlock } from "@/components/ExpandBlock";
import {
  Node,
  type NodeCardLayout,
  type NodeNamingProps,
  type NodeState,
} from "@/components/NodeUI/Node";
import { DownloadMenu } from "@/components/NodeUI/presets/ParallaxScene/ParallaxSceneCard/DownloadMenu";
import { triggerDownload } from "@/components/NodeUI/presets/ViewerNode/utils/triggerDownload";
import { ChevronDown } from "@/icons";
import { AudioSpeedDisclosureContent } from "./AudioSpeedDisclosureContent";
import {
  AudioSpeedEditor,
  type AudioSpeedEditorProps,
} from "./AudioSpeedEditor";
import { AudioSpeedOutputControls } from "./AudioSpeedOutputControls";
import { audioSpeedMixKey } from "./audioSpeedMixKey";
import {
  AUDIO_SPEED_AUDIO,
  AUDIO_SPEED_OUT,
  AUDIO_SPEED_VIDEO,
  DEFAULT_AUDIO_SPEED_OUTPUT,
} from "./constants";
import type {
  AudioSpeedOutputSettings,
  AudioSpeedRenderFile,
  AudioSpeedRenderInput,
} from "./types";
import { useAudioSpeedRender } from "./useAudioSpeedRender/useAudioSpeedRender";

export type AudioSpeedCardProps = Omit<
  AudioSpeedEditorProps,
  "inputs" | "onRenderInputChange"
> & {
  onRenderFile?: (file: AudioSpeedRenderFile) => void;
  naming?: NodeNamingProps;
  headerActions?: ReactNode;
  lifted?: boolean;
  outputWired?: boolean;
  layoutControl?: {
    value: NodeCardLayout;
    onChange: (layout: NodeCardLayout) => void;
    disabled?: boolean;
  };
  renderControl?: {
    state: NodeState;
    canRun: boolean;
    progress: { done: number; total: number } | null;
    error?: string | null;
    outputLabel?: string;
    stale?: boolean;
    run: (input: AudioSpeedRenderInput) => void;
    stop: () => void;
    download?: () => void;
  };
};

export function AudioSpeedCard({
  onRenderFile,
  naming,
  headerActions,
  lifted,
  outputWired,
  layoutControl,
  renderControl,
  ...props
}: AudioSpeedCardProps) {
  const [localLayout, setLocalLayout] = useState<NodeCardLayout>("compact");
  const [settingsOpen, setSettingsOpen] = useState(true);
  const settingsId = useId();
  const layout = layoutControl?.value ?? localLayout;
  const [input, setInput] = useState<AudioSpeedRenderInput | null>(null);
  const settings = props.value.output ?? DEFAULT_AUDIO_SPEED_OUTPUT;
  // The editor publishes its prepared input after commit. A job can finish
  // in the same commit as a control edit, before the new input arrives.
  const currentInput =
    input &&
    input.audio === props.audio?.src &&
    input.video === props.video?.src &&
    input.mixKey === audioSpeedMixKey(props.value)
      ? input
      : null;
  const render = useAudioSpeedRender(
    renderControl ? null : currentInput,
    settings,
    onRenderFile
  );
  const { file } = render;
  const progress = renderControl ? renderControl.progress : render.progress;
  const error = renderControl ? renderControl.error : render.error;
  const localState = progress
    ? "running"
    : file
      ? "complete"
      : currentInput
        ? "ready"
        : "idle";
  const state = renderControl?.state ?? localState;
  const outputLabel =
    renderControl?.outputLabel ??
    (file ? `MP4 · ${file.width}×${file.height} · ${file.fps} fps` : "MP4");
  const canDownload = renderControl ? !!renderControl.download : !!file;
  const outputDescription = progress
    ? `Rendering… ${Math.round((progress.done / Math.max(1, progress.total)) * 100)}%`
    : canDownload
      ? renderControl?.stale
        ? `${outputLabel} · Render to update`
        : outputLabel
      : "Not rendered yet";

  function changeOutput(next: AudioSpeedOutputSettings) {
    props.onChange({ ...props.value, output: next });
  }

  function download() {
    if (renderControl) {
      renderControl.download?.();
      return;
    }
    if (file) {
      const url = URL.createObjectURL(file.blob);
      triggerDownload(url, file.name);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
  }

  function run() {
    if (renderControl && currentInput) {
      renderControl.run(currentInput);
    } else if (!renderControl) {
      render.start();
    }
  }

  return (
    <Node.Layout
      className="[--node-compact-width:clamp(24rem,calc(100vw-2.5rem),28rem)] [--node-wide-width:56rem]"
      layout={layout}
    >
      <Node className="w-full" lifted={lifted} state={state}>
        <Node.Header>
          <Node.Status hint="Use a soundtrack to drive the speed of a video." />
          {naming ? (
            <Node.Title {...naming} />
          ) : (
            <Node.Title>Audio Speed</Node.Title>
          )}
          <Node.HeaderActions>
            <Node.LayoutToggle
              disabled={layoutControl?.disabled}
              layout={layout}
              onLayoutChange={layoutControl?.onChange ?? setLocalLayout}
            />
            {headerActions}
          </Node.HeaderActions>
        </Node.Header>
        <Node.Section>
          <div className="nodrag nokey nopan">
            <AudioSpeedEditor
              {...props}
              inputs={
                <div
                  className="flex min-w-0 flex-col gap-3.5"
                  data-slot="audio-speed-inputs"
                >
                  <Node.Row
                    binding="wired"
                    handleId={AUDIO_SPEED_AUDIO}
                    label="Soundtrack"
                    labelVisibility="sr-only"
                    required
                    shape="diamond"
                    socketState={props.audio ? "wired" : "idle"}
                    subtype="audio"
                    wiredValue={
                      props.audio
                        ? `Soundtrack · ${props.audio.name}`
                        : "Soundtrack"
                    }
                  />
                  <Node.Row
                    binding="wired"
                    handleId={AUDIO_SPEED_VIDEO}
                    label="Source video"
                    labelVisibility="sr-only"
                    required
                    shape="diamond"
                    socketState={props.video ? "wired" : "idle"}
                    subtype="video"
                    wiredValue={
                      props.video
                        ? `Source video · ${props.video.name}`
                        : "Source video"
                    }
                  />
                </div>
              }
              onRenderInputChange={setInput}
            />
          </div>
        </Node.Section>
        <Node.Section
          aria-label="Output settings"
          className="border-border border-t"
          data-slot="audio-speed-output-settings"
        >
          <Collapsible
            className="nodrag nokey nopan"
            onOpenChange={setSettingsOpen}
            open={settingsOpen}
          >
            <CollapsibleTrigger
              aria-controls={settingsId}
              className="min-h-7 font-medium text-foreground text-sm normal-case tracking-normal"
            >
              Output settings
              <span className="ml-auto font-normal text-meta text-muted-foreground tabular-nums">
                {settings.resolution} max · {settings.fps} fps
              </span>
              <ChevronDown aria-hidden size={14} />
            </CollapsibleTrigger>
            <AudioSpeedDisclosureContent id={settingsId} open={settingsOpen}>
              <div className="pt-2">
                <AudioSpeedOutputControls
                  onChange={changeOutput}
                  value={settings}
                />
              </div>
            </AudioSpeedDisclosureContent>
          </Collapsible>
        </Node.Section>
        <section aria-label="Video output" data-slot="audio-speed-output">
          <Node.Section className="border-border border-t">
            <Node.OutputRow
              handleId={AUDIO_SPEED_OUT}
              isConnectable={Boolean(renderControl || file)}
              label="Video"
              shape="diamond"
              socketState={outputWired ? "wired" : "idle"}
              subtype="video"
            />
            <p
              aria-live="polite"
              className="text-meta text-muted-foreground tabular-nums"
            >
              {outputDescription}
            </p>
            <AnimatePresence initial={false}>
              {error && (
                <ExpandBlock key="render-error">
                  <Node.StatusPanel role="status" tone="warning">
                    {error}
                  </Node.StatusPanel>
                </ExpandBlock>
              )}
            </AnimatePresence>
          </Node.Section>
          <Node.RunFooter
            canRun={Boolean(currentInput) && (renderControl?.canRun ?? true)}
            isRunning={Boolean(progress)}
            leading={
              <DownloadMenu
                disabled={!canDownload || Boolean(progress)}
                mp4Enabled={canDownload}
                onMp4={download}
              />
            }
            onRun={run}
            onStop={renderControl?.stop ?? render.stop}
            runLabel="Render"
            runningLabel="Rendering…"
            runProgress={
              progress
                ? {
                    completed: progress.done,
                    failed: 0,
                    unresolved: 0,
                    total: progress.total,
                  }
                : undefined
            }
          />
        </section>
      </Node>
    </Node.Layout>
  );
}
