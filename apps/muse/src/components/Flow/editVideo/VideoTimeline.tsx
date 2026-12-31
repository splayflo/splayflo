import type { VideoTimelineProps } from "@splayflo/flow";
import {
  Button,
  EditorOverlay,
  ExpandBlock,
  MOTION_PATTERNS,
  useEditorKeyGuard,
  useMotionReduced,
} from "@splayflo/uikit";
import { ArrowUpFromLine, Clapperboard, Download, Square } from "@splayflo/uikit/icons";
import { AnimatePresence, motion, useIsPresent } from "motion/react";
import * as React from "react";
import { openJoinTracks } from "@/components/Flow/mergeVideo/openJoinTracks";
import { VIDEO_EDITOR_SLOT } from "./constants";
import { indexEditTracks } from "./indexEditTracks";
import { readEditAudio } from "./readEditAudio";
import { resolveEditFrameRate } from "./resolveEditFrameRate";
import type { EditVideoSources } from "./types";
import { VideoEditor } from "./VideoEditor";

type Props = VideoTimelineProps & {
  openOnLoad?: () => boolean;
  allowAudioImports?: boolean;
};

// The workspace takes over the guard as soon as the sources are ready.
function LoadingGuard({ children }: { children: React.ReactNode }) {
  const rootRef = React.useRef<HTMLDivElement>(null);
  const guard = useEditorKeyGuard({
    rootRef,
    slot: VIDEO_EDITOR_SLOT,
    onKey: () => false,
  });
  React.useLayoutEffect(() => {
    rootRef.current?.focus();
  }, []);
  return (
    <div
      {...guard}
      className="flex flex-1 outline-none"
      ref={rootRef}
      role="presentation"
      tabIndex={-1}
    >
      {children}
    </div>
  );
}

/** The closed card owns no demuxers, waveforms or audio buffers. Each opening
 * reads the sources once. Timeline edits never restart a fetch or a decoder. */
function VideoSources({
  settings,
  onRenderReady,
}: {
  settings: Props;
  onRenderReady?: (ready: boolean) => void;
}) {
  const { getBlob } = settings;
  const [assetIds] = React.useState(() =>
    settings.clips.map((clip) => clip.assetId)
  );
  const [request, retry] = React.useState(0);
  const [loaded, setLoaded] = React.useState<{
    sources: EditVideoSources;
    rates: number[];
  } | null>(null);
  const fps =
    loaded &&
    resolveEditFrameRate(
      settings.layout,
      settings.clips.map((clip) => clip.edgeId),
      loaded.rates
    );
  const sources = React.useMemo(
    () => (loaded && fps ? { ...loaded.sources, fps } : null),
    [loaded, fps]
  );
  const [failure, setFailure] = React.useState<string | null>(null);
  React.useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    let close: (() => void) | undefined;
    const load = async () => {
      const blobs: Blob[] = [];
      for (const [i, id] of assetIds.entries()) {
        const blob = await getBlob(id);
        signal.throwIfAborted();
        if (!blob) {
          throw new Error(`Input ${i + 1} is unavailable on this device`);
        }
        blobs.push(blob);
      }
      const opened = await openJoinTracks(blobs, signal, "edit");
      if (!opened.ok) {
        throw new Error(opened.error);
      }
      close = opened.close;
      const indexed = await indexEditTracks(opened.tracks, signal);
      const tracks: EditVideoSources["tracks"] = [];
      for (const [i, track] of indexed.entries()) {
        try {
          tracks.push({
            ...track,
            audio: await readEditAudio(opened.tracks[i].track, signal),
          });
        } catch (error) {
          signal.throwIfAborted();
          tracks.push({
            ...track,
            audio: null,
            audioError:
              error instanceof Error
                ? error.message
                : "Clip audio is unavailable",
          });
        }
      }
      signal.throwIfAborted();
      setLoaded({
        sources: {
          tracks,
          width: opened.width,
          height: opened.height,
          fps: opened.fps,
        },
        rates: opened.tracks.map((track) => track.fps ?? opened.fps),
      });
    };
    load().catch((error) => {
      if (!signal.aborted) {
        close?.();
        close = undefined;
        setFailure(
          error instanceof Error ? error.message : "Could not open the videos"
        );
      }
    });
    return () => {
      controller.abort();
      close?.();
    };
  }, [assetIds, getBlob, request]);
  if (sources) {
    return (
      <VideoEditor
        {...settings}
        onRenderReady={onRenderReady}
        sources={sources}
      />
    );
  }
  return (
    <LoadingGuard>
      <div className="grid min-h-32 flex-1 place-content-center gap-3 p-4 text-center">
        <output className="text-muted-foreground text-sm">
          {failure ?? "Reading video frames…"}
        </output>
        <AnimatePresence initial={false}>
          {failure && (
            <ExpandBlock key="retry">
              <Button
                onClick={() => {
                  setFailure(null);
                  retry((n) => n + 1);
                }}
                size="sm"
                variant="outline"
              >
                Retry preview
              </Button>
            </ExpandBlock>
          )}
        </AnimatePresence>
      </div>
    </LoadingGuard>
  );
}

function OutputCommand({ children }: { children: React.ReactNode }) {
  const visible = useIsPresent();
  const reduced = useMotionReduced();
  return (
    <motion.div
      {...MOTION_PATTERNS.popover}
      aria-hidden={!visible}
      inert={!visible}
      initial={reduced ? false : MOTION_PATTERNS.popover.initial}
    >
      {children}
    </motion.div>
  );
}

function OutputActions({
  readOnly,
  output,
  ready,
}: Props & { ready: boolean }) {
  if (!output) {
    return null;
  }
  const download = output.current && output.download;
  const showPrevious = !output.current && !!output.download;
  const action = output.rendering
    ? "Stop render"
    : download
      ? "Download MP4"
      : output.current
        ? "Rendered"
        : "Render MP4";
  const icon = output.rendering
    ? Square
    : download
      ? Download
      : ArrowUpFromLine;
  const invoke = output.rendering ? output.stop : download || output.render;
  return (
    <>
      <AnimatePresence initial={false}>
        {readOnly && (
          <OutputCommand key="reader">
            <span className="whitespace-nowrap text-muted-foreground text-xs">
              Read only
            </span>
          </OutputCommand>
        )}
      </AnimatePresence>
      <AnimatePresence initial={false}>
        {showPrevious && (
          <OutputCommand key="previous">
            <Button
              aria-label="Download previous MP4"
              leftIcon={Download}
              onClick={output.download}
              size="sm"
              title="Download previous MP4"
              variant="plain"
            >
              <span className="hidden sm:inline">Download previous MP4</span>
            </Button>
          </OutputCommand>
        )}
      </AnimatePresence>
      <AnimatePresence initial={false}>
        {(!readOnly || download) && (
          <OutputCommand key="action">
            <Button
              aria-label={action}
              disabled={
                !download &&
                (readOnly || !(output.rendering || (ready && output.canRender)))
              }
              leftIcon={icon}
              onClick={invoke}
              size="sm"
              title={action}
              variant={output.rendering ? "outline" : "solid"}
            >
              <span className="hidden min-w-[12ch] min-[380px]:inline">
                {action}
              </span>
            </Button>
          </OutputCommand>
        )}
      </AnimatePresence>
    </>
  );
}

export function VideoTimeline(props: Props) {
  const connected = props.clips.length > 0;
  const trigger = React.useRef<HTMLButtonElement>(null);
  const [editorOpen, setEditorOpen] = React.useState(false);
  const [renderReady, setRenderReady] = React.useState(false);
  const { openOnLoad } = props;
  React.useEffect(() => {
    if (connected && openOnLoad?.()) {
      setEditorOpen(true);
    }
  }, [openOnLoad, connected]);
  const key = JSON.stringify(
    props.clips.map((clip) => [clip.edgeId, clip.assetId])
  );
  return (
    <>
      <Button
        className="w-full"
        disabled={!connected}
        leftIcon={Clapperboard}
        onClick={() => setEditorOpen(true)}
        ref={trigger}
        size="sm"
      >
        Open editor
      </Button>
      <AnimatePresence
        initial={false}
        onExitComplete={() => trigger.current?.focus()}
      >
        {editorOpen && (
          <EditorOverlay
            dataSlot={VIDEO_EDITOR_SLOT}
            headerActions={<OutputActions {...props} ready={renderReady} />}
            key="editor"
            onClose={() => {
              setRenderReady(false);
              setEditorOpen(false);
            }}
            title="Edit video"
          >
            <VideoSources
              key={key}
              onRenderReady={setRenderReady}
              settings={props}
            />
          </EditorOverlay>
        )}
      </AnimatePresence>
    </>
  );
}
