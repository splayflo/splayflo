import {
  MIME_EXTENSIONS,
  MODEL_MIME_EXTENSIONS,
} from "./generationMediaExtensions";
import { generationModelNamePart } from "./generationModelNamePart";
import { localTimestampParts } from "./localTimestampParts";

export type GenerationMediaNameInput = {
  /** The model id, with any provider prefix already removed by the caller. */
  modelId: string;
  operation: string;
  finishedAt: number;
  versionNumber: number;
  mock: boolean;
  mime: string;
  timeZone?: string;
};

function formatter(timeZone: string): Intl.DateTimeFormat {
  const options: Intl.DateTimeFormatOptions = {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  };
  try {
    return new Intl.DateTimeFormat("en-US", {
      ...options,
      timeZone: /^[+-]/.test(timeZone) ? "UTC" : timeZone,
    });
  } catch {
    return new Intl.DateTimeFormat("en-US", { ...options, timeZone: "UTC" });
  }
}

/** File names use the initiating zone, or the caller's local zone when omitted. */
export function generationMediaName(input: GenerationMediaNameInput): string {
  const at = new Date(input.finishedAt);
  let { date, time } = localTimestampParts(at);
  if (input.timeZone !== undefined) {
    const parts = new Map(
      formatter(input.timeZone)
        .formatToParts(at)
        .map(({ type, value }) => [type, value])
    );
    date = [
      parts.get("year")?.padStart(4, "0"),
      parts.get("month"),
      parts.get("day"),
    ].join("-");
    time = [parts.get("hour"), parts.get("minute"), parts.get("second")].join(
      "-"
    );
  }
  const base = input.mime.split(";", 1)[0].trim().toLowerCase();
  const extension =
    MIME_EXTENSIONS[base] ?? MODEL_MIME_EXTENSIONS[base] ?? "bin";
  const mock = input.mock ? "_mock" : "";
  return `${generationModelNamePart(input.modelId)}_${input.operation}_${date}_${time}_v${input.versionNumber}${mock}.${extension}`;
}
