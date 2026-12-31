import { AnimatePresence } from "motion/react";
import { useLayoutEffect, useRef } from "react";
import { Button, IconButton } from "@/components/Button";
import { ExpandBlock } from "@/components/ExpandBlock";
import { AudioLines, Plus, Replace, Volume2, VolumeX, X } from "@/icons";
import { MotionSoundtrackWaveform } from "./MotionSoundtrackWaveform";
import type { ProceduralMotionScene } from "./ProceduralMotion.types";
import type { MotionTransport } from "./useMotionTransport";

type Props = {
  duration: number;
  soundtrack?: ProceduralMotionScene["soundtrack"];
  transport: MotionTransport;
};

/** The waveform uses the lane's scene-time scale even for short or trimmed clips. */
export function MotionSoundtrackLane({
  duration,
  soundtrack,
  transport,
}: Props) {
  const file = useRef<HTMLInputElement>(null);
  const waveformTrack = useRef<HTMLDivElement>(null);
  const choose = useRef<HTMLButtonElement>(null);
  const mute = useRef<HTMLButtonElement>(null);
  const remove = useRef<HTMLButtonElement>(null);
  const canMute = Boolean(soundtrack);
  const canRemove = canMute || transport.importing;
  const removeLabel =
    transport.importing && !soundtrack
      ? "Cancel audio import"
      : "Remove soundtrack";
  const muteLabel = transport.muted
    ? "Unmute preview audio"
    : "Mute preview audio";
  useLayoutEffect(() => {
    const chooser = choose.current;
    const active = chooser?.ownerDocument.activeElement;
    if (
      (!canMute && active === mute.current) ||
      (!canRemove && active === remove.current)
    ) {
      (chooser?.disabled ? waveformTrack.current : chooser)?.focus();
    }
  }, [canMute, canRemove]);
  return (
    <section
      aria-label="Soundtrack"
      className="space-y-1 border-border border-t py-2"
      data-slot="motion-soundtrack-lane"
    >
      <div className="grid grid-cols-[7.5rem_minmax(0,1fr)] items-center gap-y-1 sm:grid-cols-[10rem_minmax(0,1fr)]">
        <div className="flex items-center gap-2 pr-2 font-medium text-xs">
          <AudioLines
            aria-hidden="true"
            className="size-3.5 text-muted-foreground"
          />
          Soundtrack
        </div>
        <MotionSoundtrackWaveform
          duration={duration}
          key={JSON.stringify([soundtrack?.assetId, duration])}
          trackRef={waveformTrack}
          transport={transport}
        />
      </div>
      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-1 text-meta">
        <output
          aria-atomic="true"
          className="flex min-w-0 items-baseline gap-1 text-muted-foreground"
        >
          <span className="truncate" title={soundtrack?.name}>
            {transport.loading ? "Reading audio…" : soundtrack?.name}
          </span>
        </output>
        <div className="flex shrink-0 items-center gap-1">
          <input
            accept="audio/*,.wav,.mp3,.m4a,.aac,.ogg,.flac"
            aria-label="Soundtrack audio file"
            className="hidden"
            onChange={(event) => {
              const picked = event.currentTarget.files?.[0];
              event.currentTarget.value = "";
              if (picked) {
                transport.chooseFile(picked);
              }
            }}
            ref={file}
            type="file"
          />
          <IconButton
            aria-disabled={!canMute}
            aria-pressed={transport.muted}
            className="aria-disabled:pointer-events-none aria-disabled:opacity-40"
            icon={transport.muted ? VolumeX : Volume2}
            label={muteLabel}
            onClick={() => {
              if (canMute) {
                transport.setMuted(!transport.muted);
              }
            }}
            ref={mute}
            size="xs"
            tabIndex={canMute ? 0 : -1}
            title={muteLabel}
            variant="plain"
          />
          <Button
            className="w-36"
            disabled={!transport.canImport}
            leftIcon={soundtrack ? Replace : Plus}
            onClick={() => file.current?.click()}
            ref={choose}
            size="xs"
            variant="outline"
          >
            {soundtrack ? "Replace audio" : "Add audio"}
          </Button>
          <IconButton
            aria-disabled={!canRemove}
            className="aria-disabled:pointer-events-none aria-disabled:opacity-40"
            icon={X}
            label={removeLabel}
            onClick={() => {
              if (canRemove) {
                transport.removeSoundtrack();
              }
            }}
            ref={remove}
            size="xs"
            tabIndex={canRemove ? 0 : -1}
            title={removeLabel}
            variant="plain"
          />
        </div>
      </div>
      <AnimatePresence initial={false}>
        {transport.error && (
          <ExpandBlock key="soundtrack-error">
            <p className="text-destructive text-meta" role="alert">
              {transport.error}
            </p>
          </ExpandBlock>
        )}
      </AnimatePresence>
    </section>
  );
}
