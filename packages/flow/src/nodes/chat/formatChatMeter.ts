import { formatChatTokens } from "./formatChatTokens";
import type { ChatMeter } from "./types";

const MILLION = 1_000_000;

/** A context window as the meter shows it: "1M", "200k". */
function formatContextLength(tokens: number): string {
  if (tokens < MILLION) {
    return formatChatTokens(tokens);
  }
  return `${Math.round(tokens / 100_000) / 10}M`;
}

/**
 * The meter's one line, "48k / 1M · 41k cached · 3 images · cache warm, ~40
 * min left", with each part that is unknown left out; null when no part is known.
 */
export function formatChatMeter(meter: ChatMeter): string | null {
  const parts: string[] = [];
  if (meter.tokens !== null) {
    parts.push(
      meter.contextLength > 0
        ? `${meter.tokens} / ${formatContextLength(meter.contextLength)}`
        : meter.tokens
    );
  }
  if (meter.cached !== null) {
    parts.push(meter.cached);
  }
  if (meter.images > 0) {
    parts.push(`${meter.images} ${meter.images === 1 ? "image" : "images"}`);
  }
  if (meter.cache?.kind === "warm") {
    parts.push(`cache warm, ~${meter.cache.minutesLeft} min left`);
  } else if (meter.cache?.kind === "expired") {
    parts.push("cache expired");
  }
  return parts.length === 0 ? null : parts.join(" · ");
}
