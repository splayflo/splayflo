import { useIsPresent } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { claimAudioPlayback } from "@/components/AudioPlayer/claimAudioPlayback";
import { observeAudioPlayback } from "@/components/AudioPlayer/observeAudioPlayback";
/** Media events, rather than a separate timer, are the playback clock. */
export function useAudioPlayback(src: string) {
  const present = useIsPresent();
  const ref = useRef<HTMLAudioElement>(null);
  const [state, setState] = useState({
    duration: Number.NaN,
    time: 0,
    paused: true,
    muted: false,
    volume: 1,
    loop: false,
    error: "",
  });
  useEffect(() => {
    const audio = ref.current;
    if (!audio) {
      return;
    }
    const stopObserving = observeAudioPlayback(audio.ownerDocument);
    let release: (() => void) | undefined;
    const update = () =>
      setState({
        duration:
          Number.isFinite(audio.duration) && audio.duration > 0
            ? audio.duration
            : Number.NaN,
        time: audio.currentTime,
        paused: audio.paused,
        muted: audio.muted,
        volume: audio.volume,
        loop: audio.loop,
        error: audio.error
          ? "Audio is unavailable or could not be decoded."
          : "",
      });
    const play = () => {
      release?.();
      release = claimAudioPlayback(audio);
      update();
    };
    const events = [
      "loadedmetadata",
      "durationchange",
      "timeupdate",
      "pause",
      "ended",
      "volumechange",
      "error",
      "seeked",
    ];
    audio.pause();
    audio.currentTime = 0;
    audio.loop = false;
    audio.volume = 1;
    audio.muted = false;
    update();
    for (const event of events) {
      audio.addEventListener(event, update);
    }
    audio.addEventListener("play", play);
    return () => {
      audio.pause();
      release?.();
      stopObserving();
      for (const event of events) {
        audio.removeEventListener(event, update);
      }
      audio.removeEventListener("play", play);
    };
  }, [src]);
  useEffect(() => {
    if (!present) {
      ref.current?.pause();
    }
  }, [present]);
  const toggle = async () => {
    const audio = ref.current;
    if (!audio) {
      return;
    }
    if (!audio.paused) {
      audio.pause();
      return;
    }
    try {
      await audio.play();
    } catch {
      setState((previous) => ({
        ...previous,
        error: "Playback could not start. Try Play again.",
      }));
    }
  };
  const seek = (time: number) => {
    const audio = ref.current;
    if (audio && Number.isFinite(audio.duration) && audio.duration > 0) {
      audio.currentTime = Math.max(0, Math.min(audio.duration, time));
      setState((previous) => ({ ...previous, time: audio.currentTime }));
    }
  };
  const setVolume = (volume: number) => {
    const audio = ref.current;
    if (audio) {
      audio.volume = volume;
      setState((previous) => ({ ...previous, volume: audio.volume }));
    }
  };
  const loop = () => {
    const audio = ref.current;
    if (audio) {
      audio.loop = !audio.loop;
      setState((previous) => ({ ...previous, loop: audio.loop }));
    }
  };
  return { ref, state, toggle, seek, setVolume, loop };
}
