import { encodeReplacementPixels } from "./encodeReplacementPixels";

self.onmessage = async (event: MessageEvent<unknown>) => {
  try {
    if (!(event.data instanceof ImageData)) {
      throw new Error("Could not read the marked source pixels.");
    }
    const bytes = await encodeReplacementPixels(event.data);
    self.postMessage(bytes, { transfer: [bytes] });
  } catch (cause) {
    self.postMessage(
      cause instanceof Error
        ? cause.message
        : "Could not encode the marked source."
    );
  }
};
