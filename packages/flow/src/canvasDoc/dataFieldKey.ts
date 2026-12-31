import { DATA_KEY } from "./canvasDocLayout";

/** How a data key is named among an element's fields in the bridge's bookkeeping. */
export function dataFieldKey(key: string): string {
  return `${DATA_KEY}.${key}`;
}
