import { TAKE_OVER_AFTER_MS } from "@/nodes/llm/video/constants";

export const TAKE_OVER_TITLE = "The device running these jobs has gone quiet";
export const TAKE_OVER_BODY = `It has not saved them for ${TAKE_OVER_AFTER_MS / 60_000} minutes. Take over to carry them on from this device; if that device comes back, it leaves them to this one.`;
export const TAKE_OVER_NOTICES_TITLE = "Another device holds these notices";
export const TAKE_OVER_NOTICES_BODY =
  "Take over to check them from this device; that device then leaves them to this one.";
export const TAKE_OVER_LABEL = "Take over";
export const CONFIRM_TAKE_OVER_LABEL = "Yes, take over";
export const CANCEL_TAKE_OVER_LABEL = "Cancel";
