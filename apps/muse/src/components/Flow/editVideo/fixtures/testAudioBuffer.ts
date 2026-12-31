import { afterAll, beforeAll } from "bun:test";

// Bun's DOM has no Web Audio buffer. Use planar sample storage for these
// clock tests; the browser/export check uses the real browser codecs.
const original = Object.getOwnPropertyDescriptor(globalThis, "AudioBuffer");
beforeAll(() => {
  class Samples {
    readonly numberOfChannels: number;
    readonly sampleRate: number;
    readonly length: number;
    readonly planes: Float32Array[];
    constructor(opts: AudioBufferOptions) {
      this.numberOfChannels = opts.numberOfChannels ?? 1;
      this.sampleRate = opts.sampleRate;
      this.length = opts.length;
      this.planes = Array.from(
        { length: this.numberOfChannels },
        () => new Float32Array(this.length)
      );
    }
    getChannelData(ch: number) {
      return this.planes[ch];
    }
    copyToChannel(data: Float32Array, ch: number, offset = 0) {
      this.planes[ch].set(data, offset);
    }
  }
  Object.defineProperty(globalThis, "AudioBuffer", {
    configurable: true,
    value: Samples,
  });
});
afterAll(() => {
  if (original) {
    Object.defineProperty(globalThis, "AudioBuffer", original);
  } else {
    Reflect.deleteProperty(globalThis, "AudioBuffer");
  }
});
