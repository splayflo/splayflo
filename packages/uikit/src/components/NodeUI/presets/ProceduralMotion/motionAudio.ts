import {
  analyzeMotionAudio,
  MOTION_AUDIO_MAX_SECONDS,
  MOTION_AUDIO_SAMPLE_RATE,
  type MotionAudioFeatures,
} from "./analyzeMotionAudio";

import { sandModeAt } from "./sandResonances";

export type { MotionAudioFeatures } from "./analyzeMotionAudio";
export type PreparedMotionAudio = {
  buffer: AudioBuffer;
  features: MotionAudioFeatures;
};
export type MotionAudioAccess = {
  getBlob: (id: string) => Promise<Blob | null | undefined>;
  store: (file: File) => Promise<string>;
};

export function sampleMotionAudio(
  features: MotionAudioFeatures | undefined,
  time: number,
  source: "low" | "high" | "pitch",
  response: "quick" | "slow",
  pitch = 110
): number {
  if (
    !(features && Number.isFinite(time)) ||
    time < 0 ||
    time >= features.duration
  ) {
    return 0;
  }

  const frame = time * features.framesPerSecond;
  const lower = Math.floor(frame);
  const sample = (values: Float32Array | undefined) => {
    if (!values) {
      return 0;
    }
    const start = values[lower] ?? 0;
    return start + ((values[lower + 1] ?? start) - start) * (frame - lower);
  };
  if (source !== "pitch") {
    return sample(features[source][response]);
  }
  const { left, right, mix } = sandModeAt(pitch);
  const a = sample(features.pitched?.[left]?.[response]);
  return a + mix * (sample(features.pitched?.[right]?.[response]) - a);
}

async function decodeSource(blob: Blob): Promise<AudioBuffer> {
  if (!blob.size) {
    throw new Error("The soundtrack file is empty.");
  }
  if (blob.size > 100 * 1024 * 1024) {
    throw new Error("Choose a soundtrack under 100 MB.");
  }
  const decoder = new OfflineAudioContext(2, 1, MOTION_AUDIO_SAMPLE_RATE);
  const decoded = await decoder
    .decodeAudioData(await blob.arrayBuffer())
    .catch(() => {
      throw new Error("This browser could not decode the soundtrack.");
    });
  if (!(decoded.length && decoded.numberOfChannels)) {
    throw new Error("The soundtrack contains no audio samples.");
  }
  if (decoded.sampleRate !== MOTION_AUDIO_SAMPLE_RATE) {
    throw new Error("This browser could not decode the soundtrack at 48 kHz.");
  }
  if (decoded.numberOfChannels <= 2) {
    return decoded;
  }
  const mix = new OfflineAudioContext(2, decoded.length, decoded.sampleRate);
  const source = mix.createBufferSource();
  source.buffer = decoded;
  source.connect(mix.destination);
  source.start(0);
  return mix.startRendering();
}

// Keep the original PCM available for slipping. Only filter the passage in use.
export function prepareMotionExcerpt(
  source: AudioBuffer,
  duration: number,
  sourceStart = 0
): PreparedMotionAudio {
  const length = Math.min(
    source.length,
    Math.max(1, Math.round(duration * source.sampleRate))
  );
  const first = Math.max(
    0,
    Math.min(
      source.length - length,
      Math.round(sourceStart * source.sampleRate)
    )
  );
  let buffer = source;
  if (length < source.length) {
    buffer = new AudioBuffer({
      length,
      sampleRate: source.sampleRate,
      numberOfChannels: source.numberOfChannels,
    });
    for (let channel = 0; channel < source.numberOfChannels; channel++) {
      buffer
        .getChannelData(channel)
        .set(source.getChannelData(channel).subarray(first, first + length));
    }
  }
  return { buffer, features: analyzeMotionAudio(buffer) };
}

type CacheEntry = {
  access: MotionAudioAccess;
  id: string;
  source: Promise<AudioBuffer>;
  excerpt?: {
    start: number;
    duration: number;
    audio: Promise<PreparedMotionAudio>;
  };
};
const cache: CacheEntry[] = [];
function remember(
  access: MotionAudioAccess,
  id: string,
  source: Promise<AudioBuffer>
): CacheEntry {
  const old = cache.findIndex(
    (entry) => entry.access === access && entry.id === id
  );
  if (old >= 0) {
    cache.splice(old, 1);
  }
  const entry = { access, id, source };
  cache.unshift(entry);
  if (cache.length > 2) {
    cache.pop();
  }
  source.catch(() => {
    const index = cache.indexOf(entry);
    if (index >= 0) {
      cache.splice(index, 1);
    }
  });
  return entry;
}

function sourceEntry(id: string, access: MotionAudioAccess) {
  const index = cache.findIndex(
    (entry) => entry.access === access && entry.id === id
  );
  if (index >= 0) {
    const [entry] = cache.splice(index, 1);
    cache.unshift(entry);
    return entry;
  }
  return remember(
    access,
    id,
    access.getBlob(id).then((blob) => {
      if (!blob) {
        throw new Error("The soundtrack file is unavailable on this device.");
      }
      return decodeSource(blob);
    })
  );
}

export function loadMotionSource(id: string, access: MotionAudioAccess) {
  return sourceEntry(id, access).source;
}

export function loadMotionAudio(
  id: string,
  access: MotionAudioAccess,
  duration = MOTION_AUDIO_MAX_SECONDS,
  sourceStart = 0
): Promise<PreparedMotionAudio> {
  const entry = sourceEntry(id, access);
  if (
    entry.excerpt?.duration === duration &&
    entry.excerpt.start === sourceStart
  ) {
    return entry.excerpt.audio;
  }
  const audio = entry.source.then((source) =>
    prepareMotionExcerpt(source, duration, sourceStart)
  );
  entry.excerpt = { duration, start: sourceStart, audio };
  return audio;
}

export async function importMotionAudio(file: File, access: MotionAudioAccess) {
  const source = await decodeSource(file);
  const assetId = await access.store(file);
  remember(access, assetId, Promise.resolve(source));
  return { assetId, name: file.name };
}
