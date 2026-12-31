export type SelectJoinFramesArgs<T> = {
  /** One opener per input, in join order. An input opens only when reached. */
  inputs: readonly (() => AsyncIterable<T>)[];
  seamless: boolean;
  loop: boolean;
  /** Receives every frame left out, so the caller can release it. */
  drop: (frame: T) => void;
};

/**
 * The frames of a join, in order. Seamless leaves out the first frame of
 * every input after the first: clip N ends on the picture clip N + 1 starts
 * with. Loop leaves out the final frame of the whole join, which repeats the
 * first input's opening picture. The final frame is found by holding one
 * frame back, never from a frame count. A frame is yielded or dropped exactly
 * once, also when the consumer stops early.
 */
export async function* selectJoinFrames<T>({
  inputs,
  seamless,
  loop,
  drop,
}: SelectJoinFramesArgs<T>): AsyncGenerator<T> {
  let held: { frame: T } | null = null;
  try {
    for (const [position, open] of inputs.entries()) {
      let first = true;
      for await (const frame of open()) {
        if (seamless && position > 0 && first) {
          first = false;
          drop(frame);
          continue;
        }
        first = false;
        const previous = held;
        held = { frame };
        if (previous !== null) {
          yield previous.frame;
        }
      }
    }
    const last = held;
    held = null;
    if (last !== null) {
      if (loop) {
        drop(last.frame);
      } else {
        yield last.frame;
      }
    }
  } finally {
    if (held !== null) {
      drop(held.frame);
    }
  }
}
